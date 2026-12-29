import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { createNovelService } from '../dsh/core/service.js'
import { applyVariableOps, diffVariableStates, parsePointer } from '../dsh/core/variables.js'

const HUMAN = { kind: 'human', confirm: true }
const AGENT = { kind: 'agent', confirm: false, sessionId: 'agent-vars' }

function makeTmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'novel-vars-'))
}

test('variable ops: JSON pointer safety, set/add/remove, arrays and diffs', () => {
  assert.deepEqual(parsePointer('/人物/主角/等级'), ['人物', '主角', '等级'])
  assert.throws(() => parsePointer('人物'), /JSON Pointer/)
  assert.throws(() => parsePointer('/a/__proto__/b'), /not allowed/)
  assert.throws(() => parsePointer('/' + 'a/'.repeat(10) + 'b'), /depth/)
  const base = { 人物: { 主角: { 等级: 3 } }, 背包: ['剑'] }
  const { state } = applyVariableOps(base, [
    { op: 'add', path: '/人物/主角/等级', value: 2 },
    { op: 'add', path: '/背包', value: '药水' },
    { op: 'set', path: '/任务/旗标', value: true },
    { op: 'remove', path: '/背包/0' },
  ])
  assert.equal(state.人物.主角.等级, 5)
  assert.deepEqual(state.背包, ['药水'])
  assert.equal(state.任务.旗标, true)
  assert.equal(base.人物.主角.等级, 3, 'base state must not be mutated')
  assert.throws(() => applyVariableOps(base, [{ op: 'add', path: '/人物/主角/等级', value: 'x' }]), /number or an array/)
  assert.throws(() => applyVariableOps(base, [{ op: 'remove', path: '/不存在' }]), /not found/i)
  assert.throws(() => applyVariableOps(base, [{ op: 'set', path: '/密钥', value: 'api_key: sk-1234567890abcdef' }]), /secret/i)
  const changes = diffVariableStates(base, state)
  assert.ok(changes.some((c) => c.path === '/人物/主角/等级' && c.kind === 'changed' && c.after === 5))
  assert.ok(changes.some((c) => c.path === '/任务/旗标' && c.kind === 'added'))
})

test('plot variables: enable gate, preview/commit with digest, idempotency, conflicts, chapter-scoped reads and review marks', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '变量测试' } }, HUMAN)).data.book.meta.id
    for (const [id, order] of [['ch_1', 1], ['ch_2', 2], ['ch_3', 3]]) {
      await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: id, title: `第${order}章`, text: `正文${order}`, volume: 1, order } }, HUMAN)
    }

    const initial = await svc.dispatch({ action: 'variables.get', args: { bookId } }, HUMAN)
    assert.equal(initial.ok, true)
    assert.equal(initial.data.enabled, false)
    assert.deepEqual(initial.data.state, {})

    const agentEnable = await svc.dispatch({ action: 'variables.enable', args: { bookId } }, AGENT)
    assert.equal(agentEnable.code, 'CONFIRMATION_REQUIRED')

    const previewDisabled = await svc.dispatch({ action: 'variables.preview', args: { bookId, anchor: { chapterId: 'ch_1' }, ops: [{ op: 'set', path: '/等级', value: 1 }] } }, HUMAN)
    assert.equal(previewDisabled.ok, true)
    const commitDisabled = await svc.dispatch({
      action: 'variables.commit',
      args: { bookId, anchor: { chapterId: 'ch_1' }, ops: [{ op: 'set', path: '/等级', value: 1 }], previewDigest: previewDisabled.data.previewDigest, baseRevision: 0 },
    }, HUMAN)
    assert.equal(commitDisabled.code, 'DISABLED')

    assert.equal((await svc.dispatch({ action: 'variables.enable', args: { bookId } }, HUMAN)).ok, true)

    const commit = async (chapterId, ops, baseRevision, extra = {}) => {
      const anchor = { chapterId, position: 'end' }
      const prev = await svc.dispatch({ action: 'variables.preview', args: { bookId, anchor, ops } }, HUMAN)
      assert.equal(prev.ok, true, JSON.stringify(prev))
      return svc.dispatch({
        action: 'variables.commit',
        args: { bookId, anchor, ops, previewDigest: prev.data.previewDigest, baseRevision, ...extra },
      }, HUMAN)
    }

    const c1 = await commit('ch_1', [{ op: 'set', path: '/主角/等级', value: 1 }, { op: 'set', path: '/背包', value: ['木剑'] }], 0, { reason: '开局', requestId: 'req_1' })
    assert.equal(c1.ok, true, JSON.stringify(c1))
    assert.equal(c1.data.revision, 1)
    const dup = await commit('ch_1', [{ op: 'set', path: '/主角/等级', value: 1 }, { op: 'set', path: '/背包', value: ['木剑'] }], 1, { requestId: 'req_1' })
    // Same requestId → the original commit is returned and nothing is written twice.
    assert.equal(dup.ok, true)
    assert.equal(dup.data.duplicate, true)
    assert.equal((await svc.dispatch({ action: 'variables.history', args: { bookId } }, HUMAN)).data.snapshots.length, 1)

    const c2 = await commit('ch_2', [{ op: 'add', path: '/主角/等级', value: 4 }], 1, { reason: '升级' })
    assert.equal(c2.ok, true, JSON.stringify(c2))
    const c3 = await commit('ch_3', [{ op: 'add', path: '/主角/等级', value: 10 }], 2)
    assert.equal(c3.ok, true)

    // Stale baseline & stale preview are rejected
    const stale = await commit('ch_3', [{ op: 'add', path: '/主角/等级', value: 1 }], 0)
    assert.equal(stale.code, 'CONFLICT')
    const prev = await svc.dispatch({ action: 'variables.preview', args: { bookId, anchor: { chapterId: 'ch_3' }, ops: [{ op: 'add', path: '/主角/等级', value: 1 }] } }, HUMAN)
    const staleDigest = await svc.dispatch({
      action: 'variables.commit',
      args: { bookId, anchor: { chapterId: 'ch_3' }, ops: [{ op: 'add', path: '/主角/等级', value: 2 }], previewDigest: prev.data.previewDigest, baseRevision: 3 },
    }, HUMAN)
    assert.equal(staleDigest.code, 'STALE_PREVIEW')
    const agentCommit = await svc.dispatch({
      action: 'variables.commit',
      args: { bookId, anchor: { chapterId: 'ch_3' }, ops: [{ op: 'add', path: '/主角/等级', value: 1 }], previewDigest: prev.data.previewDigest, baseRevision: 3 },
    }, AGENT)
    assert.equal(agentCommit.code, 'CONFIRMATION_REQUIRED')

    // Chapter-scoped reads: never see values from later chapters
    const at = async (chapterId, position) => (await svc.dispatch({ action: 'variables.get', args: { bookId, chapterId, position } }, HUMAN)).data.state
    assert.deepEqual(await at('ch_1', 'start'), {})
    assert.equal((await at('ch_1', 'end')).主角.等级, 1)
    assert.equal((await at('ch_2', 'start')).主角.等级, 1)
    assert.equal((await at('ch_2', 'end')).主角.等级, 5)
    assert.equal((await at('ch_3', 'start')).主角.等级, 5)
    assert.equal((await at('ch_3', 'end')).主角.等级, 15)

    // Context pack uses chapter START state (no leaking of the chapter's own or later values)
    const pack2 = await svc.dispatch({ action: 'context.pack', args: { bookId, chapterId: 'ch_2', task: 'continue' } }, HUMAN)
    assert.equal(pack2.ok, true, JSON.stringify(pack2))
    assert.match(pack2.data.prompt, /剧情变量/)
    assert.match(pack2.data.variables, /\/主角\/等级: 1/)
    assert.doesNotMatch(pack2.data.variables, /: 15|: 5\b/)

    // Path history
    const hist = await svc.dispatch({ action: 'variables.history', args: { bookId, path: '/主角/等级' } }, HUMAN)
    assert.equal(hist.data.snapshots.length, 3)
    assert.ok(hist.data.snapshots.every((snap) => snap.changes.every((c) => c.path.startsWith('/主角/等级'))))

    // Editing ch_2 marks ch_2 and later snapshots as needing review; earlier ones stay clean
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_2', text: '改动后的第二章' } }, HUMAN)
    const marked = (await svc.dispatch({ action: 'variables.get', args: { bookId } }, HUMAN)).data
    const byChapter = Object.fromEntries(marked.snapshots.map((snap) => [snap.anchor.chapterId, snap]))
    assert.equal(byChapter.ch_1.needsReview, false)
    assert.equal(byChapter.ch_2.needsReview, true)
    assert.equal(byChapter.ch_3.needsReview, true)
    assert.equal(marked.needsReviewCount, 2)
    const reviewed = await svc.dispatch({ action: 'variables.review', args: { bookId, snapshotIds: [byChapter.ch_2.id, byChapter.ch_3.id] } }, HUMAN)
    assert.equal(reviewed.ok, true)
    assert.equal((await svc.dispatch({ action: 'variables.get', args: { bookId } }, HUMAN)).data.needsReviewCount, 0)

    // Restore creates a NEW snapshot, keeps the old history
    const before = (await svc.dispatch({ action: 'variables.history', args: { bookId } }, HUMAN)).data
    const restored = await svc.dispatch({ action: 'variables.restore', args: { bookId, snapshotId: before.snapshots[0].id, baseRevision: before.revision, anchor: { chapterId: 'ch_3', position: 'end' } } }, HUMAN)
    assert.equal(restored.ok, true, JSON.stringify(restored))
    assert.equal(restored.data.snapshot.source, 'restore')
    assert.equal(restored.data.snapshot.restoredFrom, before.snapshots[0].id)
    const after = (await svc.dispatch({ action: 'variables.history', args: { bookId } }, HUMAN)).data
    assert.equal(after.snapshots.length, before.snapshots.length + 1)
    assert.equal((await at('ch_3', 'end')).主角.等级, 1)

    // Export/import keeps snapshots but imports DISABLED; no secrets/requests leak
    const exported = await svc.dispatch({ action: 'book.export', args: { bookId } }, HUMAN)
    assert.equal(exported.ok, true)
    assert.ok(exported.data.package.variables.snapshots.length >= 4)
    assert.deepEqual(exported.data.package.variables.requests, {})
    const imported = await svc.dispatch({ action: 'book.import', args: { package: exported.data.package, checksum: exported.data.checksum } }, HUMAN)
    assert.equal(imported.ok, true, JSON.stringify(imported))
    const newVars = (await svc.dispatch({ action: 'variables.get', args: { bookId: imported.data.book.meta.id } }, HUMAN)).data
    assert.equal(newVars.enabled, false)
    assert.ok(newVars.snapshots.length >= 4)
    // Cross-book isolation
    const otherBook = (await svc.dispatch({ action: 'book.create', args: { title: '另一本' } }, HUMAN)).data.book.meta.id
    assert.equal((await svc.dispatch({ action: 'variables.get', args: { bookId: otherBook } }, HUMAN)).data.snapshots.length, 0)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('plot variables: initial anchor, chapter-start preview/commit, reorder review flags and idempotent retry', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '时序测试' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', title: '第一章', text: '一', volume: 1, order: 1 } }, HUMAN)
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_2', title: '第二章', text: '二', volume: 1, order: 2 } }, HUMAN)
    await svc.dispatch({ action: 'variables.enable', args: { bookId, enabled: true } }, HUMAN)

    const commit = async (anchor, ops, baseRevision, extra = {}) => {
      const prev = await svc.dispatch({ action: 'variables.preview', args: { bookId, anchor, ops } }, HUMAN)
      assert.equal(prev.ok, true, JSON.stringify(prev))
      return svc.dispatch({ action: 'variables.commit', args: { bookId, anchor, ops, previewDigest: prev.data.previewDigest, baseRevision, ...extra } }, HUMAN)
    }

    // Initial snapshot before all chapters.
    const c0 = await commit({ chapterId: null, position: 'end' }, [{ op: 'set', path: '/等级', value: 1 }], 0, { requestId: 'req_init' })
    assert.equal(c0.ok, true, JSON.stringify(c0))
    // Initial position read is before that snapshot; chapter 1 start includes it.
    assert.deepEqual((await svc.dispatch({ action: 'variables.get', args: { bookId, chapterId: null } }, HUMAN)).data.state, {})
    assert.equal((await svc.dispatch({ action: 'variables.get', args: { bookId, chapterId: 'ch_1', position: 'start' } }, HUMAN)).data.state.等级, 1)

    const c1 = await commit({ chapterId: 'ch_1', position: 'end' }, [{ op: 'add', path: '/等级', value: 1 }], 1)
    assert.equal(c1.ok, true, JSON.stringify(c1))
    const c2 = await commit({ chapterId: 'ch_2', position: 'end' }, [{ op: 'add', path: '/等级', value: 2 }], 2)
    assert.equal(c2.ok, true, JSON.stringify(c2))

    // Preview/commit at chapter 2 start must use the state before ch_2, not ch_2 end.
    const startPreview = await svc.dispatch({ action: 'variables.preview', args: { bookId, anchor: { chapterId: 'ch_2', position: 'start' }, ops: [{ op: 'add', path: '/等级', value: 10 }] } }, HUMAN)
    assert.equal(startPreview.ok, true, JSON.stringify(startPreview))
    assert.equal(startPreview.data.before.等级, 2)
    assert.equal(startPreview.data.after.等级, 12)
    const startCommit = await svc.dispatch({ action: 'variables.commit', args: { bookId, anchor: { chapterId: 'ch_2', position: 'start' }, ops: [{ op: 'add', path: '/等级', value: 10 }], previewDigest: startPreview.data.previewDigest, baseRevision: 3 } }, HUMAN)
    assert.equal(startCommit.ok, true, JSON.stringify(startCommit))
    assert.equal((await svc.dispatch({ action: 'variables.get', args: { bookId, chapterId: 'ch_2', position: 'start' } }, HUMAN)).data.state.等级, 12)
    assert.equal((await svc.dispatch({ action: 'variables.get', args: { bookId, chapterId: 'ch_2', position: 'end' } }, HUMAN)).data.state.等级, 12)

    // Reorder bumps chapter revisions and flags snapshots for review.
    const reorder = await svc.dispatch({ action: 'chapter.reorder', args: { bookId, order: [{ id: 'ch_2', volume: 1, order: 1 }, { id: 'ch_1', volume: 1, order: 2 }] } }, HUMAN)
    assert.equal(reorder.ok, true, JSON.stringify(reorder))
    const afterReorder = (await svc.dispatch({ action: 'variables.get', args: { bookId } }, HUMAN)).data
    assert.ok(afterReorder.needsReviewCount > 0)
    assert.ok(afterReorder.snapshots.some((s) => s.needsReview))

    // Idempotent retry succeeds even after the anchor chapter is deleted.
    const retryAnchor = { chapterId: 'ch_1', position: 'end' }
    const retryOps = [{ op: 'set', path: '/标记', value: 'ok' }]
    const retryPrev = await svc.dispatch({ action: 'variables.preview', args: { bookId, anchor: retryAnchor, ops: retryOps } }, HUMAN)
    assert.equal(retryPrev.ok, true, JSON.stringify(retryPrev))
    const idem = await svc.dispatch({
      action: 'variables.commit',
      args: { bookId, anchor: retryAnchor, ops: retryOps, previewDigest: retryPrev.data.previewDigest, baseRevision: afterReorder.revision, requestId: 'req_retry' },
    }, HUMAN)
    assert.equal(idem.ok, true, JSON.stringify(idem))
    await svc.dispatch({ action: 'chapter.delete', args: { bookId, chapterId: 'ch_1' } }, HUMAN)
    const retry = await svc.dispatch({
      action: 'variables.commit',
      args: { bookId, anchor: retryAnchor, ops: retryOps, previewDigest: retryPrev.data.previewDigest, baseRevision: idem.data.revision, requestId: 'req_retry' },
    }, HUMAN)
    assert.equal(retry.ok, true, JSON.stringify(retry))
    assert.equal(retry.data.duplicate, true)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
