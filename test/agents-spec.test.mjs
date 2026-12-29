import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { createNovelService } from '../dsh/core/service.js'
import { createNovelHttpRoute, NOVEL_HTTP_PATH } from '../dsh/http.js'

const HUMAN = { kind: 'human', confirm: true }
const AGENT = { kind: 'agent', confirm: false, sessionId: 'agent-sess' }

function makeTmp(prefix = 'novel-agents-spec-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

test('F01 + F02: same-title book isolation and unconfirmed brief/idea suggestion confirm gate', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const b1 = (await svc.dispatch({ action: 'book.create', args: { title: '同名作品', genre: '玄幻' } }, HUMAN)).data.book
    const b2 = (await svc.dispatch({ action: 'book.create', args: { title: '同名作品', genre: '科幻' } }, HUMAN)).data.book
    assert.notEqual(b1.id, b2.id)

    await svc.dispatch({ action: 'chapter.save', args: { bookId: b1.id, chapterId: 'ch_1', title: '第一章', text: '他蓦然抬头，看见禁词天雷。' } }, HUMAN)
    await svc.dispatch({ action: 'chapter.save', args: { bookId: b2.id, chapterId: 'ch_1', title: '第一章', text: '星舰跃迁。' } }, HUMAN)

    // Unconfirmed AI suggestion brief with banned word '天雷' MUST be excluded from prompt, context.pack, and review
    const sugBrief = (await svc.dispatch({
      action: 'record.save',
      args: {
        bookId: b1.id,
        id: 'brief_sug',
        type: 'brief',
        title: 'AI推测立项',
        text: '这是模型推测的禁写约束',
        fields: { suggestion: true, ban: ['天雷'] },
      },
    }, AGENT)).data.record
    assert.equal(sugBrief.fields.suggestion, true)

    await svc.dispatch({ action: 'book.focus', args: { bookId: b1.id, sessionId: 's1' } }, HUMAN)
    const promptBefore = await svc.buildPromptSection('s1')
    assert.doesNotMatch(promptBefore, /AI推测立项/)
    assert.doesNotMatch(promptBefore, /天雷/)

    const packBefore = (await svc.dispatch({ action: 'context.pack', args: { bookId: b1.id, chapterId: 'ch_1' } }, AGENT)).data
    assert.doesNotMatch(packBefore.prompt, /AI推测立项/)
    assert.doesNotMatch(packBefore.prompt, /天雷/)

    const revBefore = (await svc.dispatch({ action: 'review.run', args: { bookId: b1.id } }, AGENT)).data
    assert.equal(revBefore.stats.bannedHits, 0)

    // Agent cannot confirm suggestion
    const agentConfirm = await svc.dispatch({ action: 'record.confirm', args: { bookId: b1.id, id: 'brief_sug' } }, AGENT)
    assert.equal(agentConfirm.ok, false)
    assert.equal(agentConfirm.code, 'CONFIRMATION_REQUIRED')

    // Author confirms suggestion -> now active across prompt, context.pack, and review!
    const confirmed = await svc.dispatch({ action: 'record.confirm', args: { bookId: b1.id, id: 'brief_sug' } }, HUMAN)
    assert.equal(confirmed.ok, true)
    assert.equal(confirmed.data.record.fields.suggestion, false)

    const promptAfter = await svc.buildPromptSection('s1')
    assert.match(promptAfter, /AI推测立项/)
    assert.match(promptAfter, /天雷/)

    const revAfter = (await svc.dispatch({ action: 'review.run', args: { bookId: b1.id } }, AGENT)).data
    assert.equal(revAfter.stats.bannedHits, 1)

    // Book 2 remains completely isolated
    const b2Search = (await svc.dispatch({ action: 'search.query', args: { bookId: b2.id, keyword: '天雷' } }, HUMAN)).data
    assert.equal(b2Search.results.length, 0)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('F03 + F04 + F24: handwritten protectedSpans, impact.preview, stale previewDigest rejection, and delete affected list', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '保护与影响', genre: '武侠' } }, HUMAN)).data.book.id

    const ch1 = (await svc.dispatch({
      action: 'chapter.save',
      args: { bookId, chapterId: 'ch_1', title: '第一章', text: '手写核心段落不可覆写。后续可编辑内容。' },
    }, HUMAN)).data.chapter

    // Mark [0, 11] ("手写核心段落不可覆写。") as protected handwritten span
    const prot = await svc.dispatch({
      action: 'chapter.protect',
      args: { bookId, chapterId: ch1.id, spans: [{ start: 0, end: 11, label: '作者手写' }] },
    }, HUMAN)
    assert.equal(prot.ok, true)
    assert.equal(prot.data.chapter.protectedSpans.length, 1)

    // Overlapping range edit blocked with PROTECTED_SPAN
    const overlapRange = await svc.dispatch({
      action: 'chapter.save',
      args: { bookId, chapterId: ch1.id, mode: 'range', span: [2, 6], text: '篡改' },
    }, AGENT)
    assert.equal(overlapRange.ok, false)
    assert.equal(overlapRange.code, 'PROTECTED_SPAN')

    // Full replace overwriting protected span blocked even with force: true for agent
    const overlapReplace = await svc.dispatch({
      action: 'chapter.save',
      args: { bookId, chapterId: ch1.id, mode: 'replace', text: '全部覆盖', force: true },
    }, AGENT)
    assert.equal(overlapReplace.ok, false)
    assert.equal(overlapReplace.code, 'PROTECTED_SPAN')

    // Non-overlapping edit outside protected span succeeds!
    const okRange = await svc.dispatch({
      action: 'chapter.save',
      args: { bookId, chapterId: ch1.id, mode: 'range', span: [11, 19], text: '精修后的后续。' },
    }, AGENT)
    assert.equal(okRange.ok, true)
    assert.equal(okRange.data.chapter.text, '手写核心段落不可覆写。精修后的后续。')

    // Build character + referencing outline, relation, timeline, memory, thread
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'char_a', type: 'character', title: '沈言', text: '主角' } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'char_b', type: 'character', title: '沈言', fields: { alias: '影卫' } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'rel_1', type: 'relation', title: '师徒', fields: { endpoint1: 'char_a', endpoint2: 'char_b' } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'out_1', type: 'outline', title: '章纲一', refs: ['char_a', 'ch_1'] } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'tl_1', type: 'timeline', title: '初遇', source: 'ch_1', fields: { year: 100, participants: ['char_a'] } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'th_1', type: 'thread', title: '佩剑秘密', source: 'ch_1', refs: ['char_a'] } }, HUMAN)

    const preview = (await svc.dispatch({ action: 'impact.preview', args: { bookId, ids: ['char_a'] } }, HUMAN)).data
    assert.ok(preview.previewDigest)
    assert.ok(preview.byCategory.relations.some((r) => r.id === 'rel_1'))
    assert.ok(preview.byCategory.outlines.some((r) => r.id === 'out_1'))
    assert.ok(preview.byCategory.timelines.some((r) => r.id === 'tl_1'))
    assert.ok(preview.byCategory.threads.some((r) => r.id === 'th_1'))

    // Modify book after preview -> old previewDigest MUST fail with STALE_PREVIEW
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'note_bump', type: 'note', title: '变更', text: '触发版本号推进' } }, HUMAN)
    const staleDel = await svc.dispatch({
      action: 'record.delete',
      args: { bookId, id: 'char_a', previewDigest: preview.previewDigest },
    }, HUMAN)
    assert.equal(staleDel.ok, false)
    assert.equal(staleDel.code, 'STALE_PREVIEW')

    // Recompute fresh preview -> delete succeeds and returns affected records
    const freshPreview = (await svc.dispatch({ action: 'impact.preview', args: { bookId, ids: ['char_a'] } }, HUMAN)).data
    const delOk = await svc.dispatch({
      action: 'record.delete',
      args: { bookId, id: 'char_a', previewDigest: freshPreview.previewDigest },
    }, HUMAN)
    assert.equal(delOk.ok, true)
    assert.equal(delOk.data.deleted, true)
    assert.ok(delOk.data.affected.length >= 4)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('F05 + F06 + F07 + F08 + F13 + F15: candidate drafts, empty rejection, ungrounded 待核实, atomic commit, partial adoption, rewrite, branch trials, and dependencies', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '审批与分支', genre: '悬疑' } }, HUMAN)).data.book.id

    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'sty_1', type: 'style', title: '禁词', ban: ['突然'] } }, HUMAN)

    // F05: empty candidate prose rejected with EMPTY
    const emptyDraft = await svc.dispatch({
      action: 'draft.propose',
      args: {
        bookId,
        changes: [{ targetType: 'chapter', op: 'create', chapterId: 'ch_1', title: '第一章', text: '   ' }],
      },
    }, AGENT)
    assert.equal(emptyDraft.ok, false)
    assert.equal(emptyDraft.code, 'EMPTY')

    // F06: ungrounded AI finding auto-tagged verified: false & label: '待核实'
    const savedF = (await svc.dispatch({
      action: 'review.saveFindings',
      args: {
        bookId,
        findings: [
          { id: 'f_ungrounded', category: 'plot', message: '疑似存在未说明的动机跳跃' },
          { id: 'f_grounded', category: 'style', message: '命中禁词', recordId: 'sty_1', chapterId: 'ch_1', quote: '突然' },
        ],
      },
    }, AGENT)).data
    const ungrounded = savedF.findings.find((f) => f.id === 'f_ungrounded')
    const grounded = savedF.findings.find((f) => f.id === 'f_grounded')
    assert.equal(ungrounded.verified, false)
    assert.equal(ungrounded.label, '待核实')
    assert.equal(grounded.verified, true)

    // Propose Branch A and Branch B from same baseline
    const branchA = (await svc.dispatch({
      action: 'draft.propose',
      args: {
        bookId,
        branchLabel: '分支A',
        changes: [
          { itemId: 'chg_ch1', targetType: 'chapter', op: 'create', chapterId: 'ch_1', title: '第一章 雨夜', text: '窗外突然雷鸣。' },
          { itemId: 'chg_sum1', targetType: 'record', op: 'create', recordId: 'sum_1', recordType: 'summary', title: '第一章摘要', text: '雨夜雷鸣', source: 'ch_1' },
          { itemId: 'chg_thr1', targetType: 'record', op: 'create', recordId: 'thr_1', recordType: 'thread', title: '雷声伏笔', text: '异响来源', source: 'ch_1', quote: '雷鸣' },
        ],
      },
    }, AGENT)).data.draft

    assert.equal(branchA.proseDiffs.length, 1)
    assert.equal(branchA.memoryDiffs.length, 2)
    assert.equal(branchA.review.stats.bannedHits, 1) // detected banned word '突然' in candidate without mutating official book!

    // Candidate review via review.run(draftId) never mutates official book
    const candRev = (await svc.dispatch({ action: 'review.run', args: { bookId, draftId: branchA.id } }, AGENT)).data
    assert.equal(candRev.stats.bannedHits, 1)
    assert.equal((await svc.dispatch({ action: 'workbench.view', args: { bookId } }, HUMAN)).data.book.chapters.length, 0)

    // F13: book.export MUST exclude pending drafts
    const expBefore = (await svc.dispatch({ action: 'book.export', args: { bookId } }, HUMAN)).data
    assert.equal(expBefore.package.chapters.length, 0)
    assert.equal(expBefore.package.drafts, undefined)

    const branchB = (await svc.dispatch({
      action: 'draft.propose',
      args: {
        bookId,
        branchLabel: '分支B',
        changes: [
          { itemId: 'chg_ch1_b', targetType: 'chapter', op: 'create', chapterId: 'ch_1', title: '第一章 晴空', text: '晴空万里。' },
          { itemId: 'chg_sum_b', targetType: 'record', op: 'create', recordId: 'sum_b', recordType: 'summary', title: '晴空摘要', text: '晴空', source: 'ch_1' },
        ],
      },
    }, AGENT)).data.draft

    // F15: compare branches
    const cmp = (await svc.dispatch({ action: 'draft.compare', args: { bookId, draftIds: [branchA.id, branchB.id] } }, AGENT)).data
    assert.equal(cmp.sameBase, true)
    assert.equal(cmp.conflicts.length, 1)
    assert.equal(cmp.conflicts[0].targetId, 'ch_1')

    // F07: rewrite creates linked child draft and marks old draft superseded so it cannot be accidentally approved!
    const rewritten = (await svc.dispatch({
      action: 'draft.rewrite',
      args: {
        bookId,
        draftId: branchA.id,
        reason: '去掉禁词突然',
        changes: [
          { itemId: 'chg_ch1', targetType: 'chapter', op: 'create', chapterId: 'ch_1', title: '第一章 雨夜', text: '窗外骤然雷鸣。' },
          { itemId: 'chg_sum1', targetType: 'record', op: 'create', recordId: 'sum_1', recordType: 'summary', title: '第一章摘要', text: '雨夜雷鸣', source: 'ch_1' },
          { itemId: 'chg_thr1', targetType: 'record', op: 'create', recordId: 'thr_1', recordType: 'thread', title: '雷声伏笔', text: '异响来源', source: 'ch_1', quote: '雷鸣' },
        ],
      },
    }, HUMAN)).data
    assert.equal(rewritten.supersededDraft.status, 'superseded')
    assert.equal(rewritten.draft.parentDraftId, branchA.id)

    const approveSuperseded = await svc.dispatch({ action: 'draft.approve', args: { bookId, draftId: branchA.id } }, HUMAN)
    assert.equal(approveSuperseded.ok, false)
    assert.equal(approveSuperseded.code, 'TERMINAL_STATE')

    // Partial adoption: adopt ONLY chg_ch1 and chg_sum1 (leaving chg_thr1 unselected!)
    const partialApprove = (await svc.dispatch({
      action: 'draft.approve',
      args: { bookId, draftId: rewritten.draft.id, selectedIds: ['chg_ch1', 'chg_sum1'] },
    }, HUMAN)).data
    assert.equal(partialApprove.draft.status, 'approved')
    assert.equal(partialApprove.draft.parentDraftId, rewritten.draft.id)
    assert.equal(partialApprove.parentDraft.status, 'superseded')
    assert.ok(partialApprove.staleSiblingIds.includes(branchB.id))

    // Verify atomic commit: ch_1 & sum_1 exist; unselected thr_1 was NOT silently committed!
    const viewAfter = (await svc.dispatch({ action: 'workbench.view', args: { bookId } }, HUMAN)).data.book
    assert.equal(viewAfter.chapters.length, 1)
    assert.ok(viewAfter.records.some((r) => r.id === 'sum_1'))
    assert.ok(!viewAfter.records.some((r) => r.id === 'thr_1'))

    // Terminal draft cannot be approved twice
    const reApprove = await svc.dispatch({ action: 'draft.approve', args: { bookId, draftId: partialApprove.draft.id } }, HUMAN)
    assert.equal(reApprove.ok, false)
    assert.equal(reApprove.code, 'TERMINAL_STATE')

    // Sibling branchB is stale -> approving directly blocked with CONFLICT until rebased
    const approveStaleB = await svc.dispatch({ action: 'draft.approve', args: { bookId, draftId: branchB.id } }, HUMAN)
    assert.equal(approveStaleB.ok, false)
    assert.equal(approveStaleB.code, 'CONFLICT')

    // Reject branchB -> official book unchanged, sum_b never enters memory
    const rejectedB = (await svc.dispatch({ action: 'draft.reject', args: { bookId, draftId: branchB.id, reason: '不采纳晴空线' } }, HUMAN)).data
    assert.equal(rejectedB.draft.status, 'rejected')
    assert.equal((await svc.dispatch({ action: 'search.query', args: { bookId, keyword: '晴空摘要' } }, HUMAN)).data.results.length, 0)

    // Upstream dependency check: draft depending on rejected branchB fails with DEPENDENCY_REVIEW
    const depDraft = (await svc.dispatch({
      action: 'draft.propose',
      args: {
        bookId,
        dependencies: [branchB.id],
        changes: [{ targetType: 'chapter', op: 'create', chapterId: 'ch_2', title: '第二章', text: '续晴空线。' }],
      },
    }, AGENT)).data.draft
    const depApprove = await svc.dispatch({ action: 'draft.approve', args: { bookId, draftId: depDraft.id } }, HUMAN)
    assert.equal(depApprove.ok, false)
    assert.equal(depApprove.code, 'DEPENDENCY_REVIEW')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('F09 + F11: budgeted & version-scoped retrieval, book snapshots, preview-confirm rollback, memory.history/rollback, and corrupt-safe backup/restore', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '快照与备份', genre: '奇幻' } }, HUMAN)).data.book.id

    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', title: '第一章', text: '初版正文星河初开。' } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'char_1', type: 'character', title: '林远', text: '初始档案'.repeat(30) } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'rule_1', type: 'rule', title: '法则一', text: '规则详细说明'.repeat(30) } }, HUMAN)
    await svc.dispatch({ action: 'memory.saveMd', args: { bookId, text: '# V1 记忆' } }, HUMAN)

    const snapV2 = (await svc.dispatch({ action: 'book.snapshot', args: { bookId, label: 'v1-stable' } }, HUMAN)).data.snapshot

    // Advance to V2 state
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', text: '新版正文暗潮涌动。' } }, HUMAN)
    await svc.dispatch({ action: 'memory.saveMd', args: { bookId, text: '# V2 记忆' } }, HUMAN)

    // F09: version-scoped search & context.pack + budget omitted reporting
    const vSearch = (await svc.dispatch({ action: 'search.query', args: { bookId, keyword: '星河', version: snapV2.version } }, AGENT)).data
    assert.equal(vSearch.version, snapV2.version)
    assert.deepEqual(vSearch.sources, ['ch_1'])

    const budgetedSearch = (await svc.dispatch({ action: 'search.query', args: { bookId, budget: 60 } }, AGENT)).data
    assert.equal(budgetedSearch.budget, 60)
    assert.ok(budgetedSearch.omitted.length >= 1)

    const budgetedPack = (await svc.dispatch({ action: 'context.pack', args: { bookId, chapterId: 'ch_1', budget: 420 } }, AGENT)).data
    assert.ok(budgetedPack.prompt.length <= 420)
    assert.ok(Array.isArray(budgetedPack.sources))
    assert.ok(budgetedPack.omitted.length >= 1)

    // F11: memory.history & memory.rollback
    const memHist = (await svc.dispatch({ action: 'memory.history', args: { bookId } }, HUMAN)).data.revisions
    assert.ok(memHist.length >= 1)
    const memRolled = (await svc.dispatch({ action: 'memory.rollback', args: { bookId, revId: memHist[0].revId } }, HUMAN)).data
    assert.equal(memRolled.memoryMd, '# V1 记忆')

    // F11: book.rollbackPreview & book.rollback (previewDigest required & invalidated on change)
    const rbPreview = (await svc.dispatch({ action: 'book.rollbackPreview', args: { bookId, version: snapV2.version } }, HUMAN)).data
    assert.ok(rbPreview.previewDigest)
    assert.equal(rbPreview.diff.chaptersDiff.length, 1)

    const rbOk = (await svc.dispatch({
      action: 'book.rollback',
      args: { bookId, version: snapV2.version, previewDigest: rbPreview.previewDigest },
    }, HUMAN)).data
    assert.equal(rbOk.restoredFromVersion, snapV2.version)
    const chAfterRb = (await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'ch_1' } }, HUMAN)).data.chapter
    assert.equal(chAfterRb.text, '初版正文星河初开。')
    // History still preserved!
    const allSnaps = (await svc.dispatch({ action: 'book.snapshots', args: { bookId } }, HUMAN)).data.snapshots
    assert.ok(allSnaps.length >= 4)

    // F11: library backup.create, corrupt backup rejection, and restore to independent store
    const bak = (await svc.dispatch({ action: 'backup.create', args: { label: 'daily' } }, HUMAN)).data.backup
    const bakList = (await svc.dispatch({ action: 'backup.list', args: {} }, HUMAN)).data.backups
    assert.equal(bakList.length, 1)

    // Restore to independent store directory
    const restoredDir = path.join(tmp, 'restored-lib')
    const resOk = (await svc.dispatch({ action: 'backup.restore', args: { backupId: bak.id, targetDir: restoredDir } }, HUMAN)).data
    assert.equal(resOk.restored, true)
    assert.equal(resOk.bookCount, 1)
    const restoredSvc = createNovelService({ dataDir: restoredDir })
    const restoredCh = (await restoredSvc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'ch_1' } }, HUMAN)).data.chapter
    assert.equal(restoredCh.text, '初版正文星河初开。')

    // Corrupt the backup file -> restore MUST fail with CORRUPT_BACKUP without affecting original library!
    const bakFile = path.join(tmp, 'lib', 'backups', `${bak.id}.json`)
    const tampered = JSON.parse(fs.readFileSync(bakFile, 'utf8'))
    tampered.books[0].meta.title = '被篡改书名'
    fs.writeFileSync(bakFile, JSON.stringify(tampered))

    const corruptRes = await svc.dispatch({ action: 'backup.restore', args: { backupId: bak.id, targetDir: path.join(tmp, 'bad-lib') } }, HUMAN)
    assert.equal(corruptRes.ok, false)
    assert.equal(corruptRes.code, 'CORRUPT_BACKUP')
    const origView = (await svc.dispatch({ action: 'workbench.view', args: { bookId } }, HUMAN)).data.book
    assert.equal(origView.meta.title, '快照与备份')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('F10 + F21 + F22 + F28 + F29: 8 assistants + edit route, allowlisted skills, multi-chapter staged director, one-time tickets, usage/budget, and permanent cancel', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '多助手导演', genre: '仙侠' } }, HUMAN)).data.book.id
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', volume: 1, order: 1, title: '第一章', text: '旧稿一' } }, HUMAN)
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_2', volume: 1, order: 2, title: '第二章', text: '旧稿二' } }, HUMAN)

    // F22: model routing validates testedModels
    await svc.dispatch({ action: 'models.save', args: { testedModels: ['deepseek-chat', 'deepseek-reasoner'] } }, HUMAN)
    const badModel = await svc.dispatch({ action: 'staff.save', args: { bookId, role: '写作', model: 'untested-model' } }, HUMAN)
    assert.equal(badModel.ok, false)
    assert.equal(badModel.code, 'UNTESTED_MODEL')

    // F28: read-only role cannot widen permissions
    const widenDenied = await svc.dispatch({ action: 'staff.save', args: { bookId, role: '审稿', allowWrite: true } }, HUMAN)
    assert.equal(widenDenied.ok, false)
    assert.equal(widenDenied.code, 'DENIED')

    const staffOk = await svc.dispatch({ action: 'staff.save', args: { bookId, role: '写作', name: '执笔官', model: 'deepseek-chat' } }, HUMAN)
    assert.equal(staffOk.ok, true)
    assert.equal(staffOk.data.config.name, '执笔官')

    // F29: allowlisted SKILL.md, missing diagnostics, symlink rejection, disabled skill omission
    const skillDir = path.join(tmp, 'my-skill')
    fs.mkdirSync(skillDir, { recursive: true })
    const validSkillPath = path.join(skillDir, 'SKILL.md')
    fs.writeFileSync(validSkillPath, '# Writing Skill\n保持古风克制。\n', 'utf8')
    const missingSkillPath = path.join(tmp, 'missing-dir', 'SKILL.md')
    const symlinkPath = path.join(tmp, 'link-dir', 'SKILL.md')
    fs.mkdirSync(path.dirname(symlinkPath), { recursive: true })
    fs.symlinkSync(validSkillPath, symlinkPath)

    const symDenied = await svc.dispatch({
      action: 'skills.save',
      args: { bookId, skills: [{ id: 'sk_sym', name: '符号链接', path: symlinkPath, enabled: true, roles: ['写作'] }] },
    }, HUMAN)
    assert.equal(symDenied.ok, false)
    assert.equal(symDenied.code, 'DENIED')

    await svc.dispatch({
      action: 'skills.save',
      args: {
        bookId,
        skills: [
          { id: 'sk_file', name: '古风技巧', path: validSkillPath, enabled: true, roles: ['写作'] },
          { id: 'sk_missing', name: '缺失文件', path: missingSkillPath, enabled: true, roles: ['写作'] },
          { id: 'sk_disabled', name: '停用提示', inline: '不应注入', enabled: false, roles: ['写作'] },
        ],
      },
    }, HUMAN)
    const assembled = (await svc.dispatch({ action: 'skills.assemble', args: { bookId, role: '写作' } }, AGENT)).data
    assert.equal(assembled.activeSkills.length, 1)
    assert.equal(assembled.missingSkills.length, 1)
    assert.match(assembled.prompt, /保持古风克制/)
    assert.doesNotMatch(assembled.prompt, /不应注入/)

    // F10 + F21 + F22 + F28: multi-chapter staged director with candidateChain & budget cap
    const started = (await svc.dispatch({
      action: 'task.start',
      args: {
        bookId,
        chapters: ['ch_1', 'ch_2'],
        route: ['写作', '审稿', '记忆管理'],
        stage: 'staged',
        candidateChain: true,
        budget: { chapter: 100, task: 150 },
      },
    }, HUMAN)).data.task
    assert.equal(started.chapters.length, 2)
    assert.ok(started.styleVersion)

    // Step 0 (写作) submits chapter 1 candidate + usage 60
    const t0 = started.ticket
    const s0 = (await svc.dispatch({
      action: 'task.submit',
      args: {
        bookId,
        taskId: started.id,
        step: 0,
        ticket: t0,
        report: '第一章试写完成',
        changes: [{ targetType: 'chapter', op: 'update', chapterId: 'ch_1', text: '第一章候选新稿。' }],
        usage: { totalTokens: 60 },
      },
    }, AGENT)).data
    assert.equal(s0.task.currentRole, '审稿')

    // Ticket replay rejected!
    const replay = await svc.dispatch({
      action: 'task.submit',
      args: { bookId, taskId: started.id, step: 1, ticket: t0, report: '重放' },
    }, AGENT)
    assert.equal(replay.ok, false)
    assert.equal(replay.code, 'INVALID_TICKET')

    // Read-only 审稿 attempting to write chapter MUST be rejected with DENIED!
    const reviewerWrite = await svc.dispatch({
      action: 'task.submit',
      args: {
        bookId,
        taskId: started.id,
        step: 1,
        ticket: s0.task.ticket,
        report: '越权写正文',
        changes: [{ targetType: 'chapter', op: 'update', chapterId: 'ch_1', text: '非法写入' }],
        usage: { totalTokens: 10 },
      },
    }, AGENT)
    assert.equal(reviewerWrite.ok, false)
    assert.equal(reviewerWrite.code, 'DENIED')

    // Failure + Retry records usage (missing usage tagged unknown), invalidates old ticket, resumes at step 1!
    const failed = (await svc.dispatch({
      action: 'task.fail',
      args: { bookId, taskId: started.id, reason: '模型超时' },
    }, AGENT)).data.task
    assert.equal(failed.status, 'failed')
    const retried = (await svc.dispatch({
      action: 'task.retry',
      args: { bookId, taskId: started.id, usage: { totalTokens: 20 } },
    }, AGENT)).data.task
    assert.equal(retried.status, 'running')
    assert.notEqual(retried.ticket, s0.task.ticket)

    // Step 1 (审稿) read-only submit pushes chapter usage to 60+10+20+25=115 >= chapter cap 100 -> auto-pauses with failure='budget'!
    const s1 = (await svc.dispatch({
      action: 'task.submit',
      args: {
        bookId,
        taskId: started.id,
        step: 1,
        ticket: retried.ticket,
        report: '审稿通过',
        usage: { totalTokens: 25 },
      },
    }, AGENT)).data
    assert.equal(s1.pausedForBudget, true)
    assert.equal(s1.task.status, 'paused')
    assert.equal(s1.task.failure, 'budget')
    assert.equal(s1.task.stepIndex, 2) // checkpoint advanced to unfinished step 2 (记忆管理)

    // Agent cannot resume budget-blocked task; author confirms higher budget and resumes from checkpoint!
    const agentResume = await svc.dispatch({ action: 'task.resume', args: { bookId, taskId: started.id, budget: { chapter: 300, task: 500 } } }, AGENT)
    assert.equal(agentResume.code, 'CONFIRMATION_REQUIRED')
    const resumed = (await svc.dispatch({ action: 'task.resume', args: { bookId, taskId: started.id, budget: { chapter: 300, task: 500 } } }, HUMAN)).data.task
    assert.equal(resumed.status, 'running')
    assert.equal(resumed.currentRole, '记忆管理')

    // Step 2 (记忆管理) completes chapter 1 -> creates candidate draft & pauses for staged confirmation!
    const s2 = (await svc.dispatch({
      action: 'task.submit',
      args: {
        bookId,
        taskId: started.id,
        step: 2,
        ticket: resumed.ticket,
        report: '归档摘要',
        changes: [{ targetType: 'record', op: 'create', recordId: 'sum_dir_1', recordType: 'summary', title: '第一章摘要', text: '新稿摘要', source: 'ch_1' }],
        usage: { totalTokens: 15 },
      },
    }, AGENT)).data
    assert.ok(s2.draft)
    assert.equal(s2.task.status, 'paused')
    assert.equal(s2.task.pendingStageConfirm, true)
    // Stage pause NEVER approves official chapter!
    assert.equal((await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'ch_1' } }, HUMAN)).data.chapter.text, '旧稿一')

    // Stage confirm resumes chapter 2 -> still does NOT approve official chapter 1!
    const stageResumed = (await svc.dispatch({ action: 'task.resume', args: { bookId, taskId: started.id, stageConfirm: true } }, HUMAN)).data.task
    assert.equal(stageResumed.currentChapterId, 'ch_2')
    assert.equal((await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'ch_1' } }, HUMAN)).data.chapter.text, '旧稿一')

    // Run chapter 2 steps -> stops automatically at range end and links dependencies to ch_1 draft!
    const c2s0 = (await svc.dispatch({
      action: 'task.submit',
      args: {
        bookId,
        taskId: started.id,
        step: 0,
        ticket: stageResumed.ticket,
        report: '第二章试写',
        changes: [{ targetType: 'chapter', op: 'update', chapterId: 'ch_2', text: '第二章候选新稿。' }],
        usage: { totalTokens: 30 },
      },
    }, AGENT)).data
    const c2s1 = (await svc.dispatch({
      action: 'task.submit',
      args: { bookId, taskId: started.id, step: 1, ticket: c2s0.task.ticket, report: '二章审稿', usage: { totalTokens: 10 } },
    }, AGENT)).data
    const c2s2 = (await svc.dispatch({
      action: 'task.submit',
      args: { bookId, taskId: started.id, step: 2, ticket: c2s1.task.ticket, report: '二章归档' },
    }, AGENT)).data
    assert.equal(c2s2.task.status, 'completed')
    assert.deepEqual(c2s2.draft.dependencies, [s2.draft.id])

    // Usage query includes known + unknown entries across planning/review/retry/failure
    const usage = (await svc.dispatch({ action: 'usage.query', args: { bookId, taskId: started.id } }, HUMAN)).data
    assert.ok(usage.totals.known > 0)
    assert.ok(usage.totals.unknown >= 2)

    // Permanent cancel rejects late result
    const cancelTask = (await svc.dispatch({ action: 'task.start', args: { bookId, target: 'ch_1', edit: true } }, HUMAN)).data.task
    const lateTicket = cancelTask.ticket
    await svc.dispatch({ action: 'task.cancel', args: { bookId, taskId: cancelTask.id } }, HUMAN)
    const lateSub = await svc.dispatch({
      action: 'task.submit',
      args: { bookId, taskId: cancelTask.id, step: 0, ticket: lateTicket, report: '迟到提交' },
    }, AGENT)
    assert.equal(lateSub.ok, false)
    assert.equal(lateSub.code, 'CANCELLED')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('F12 + F17: declarative type plugins (duplicate/role-ceiling/disable-keeps-data) & isolated executable plugins (timeout/crash/isolation)', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '插件隔离验收', genre: '奇幻' } }, HUMAN)).data.book.id
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', title: '第一章', text: '正稿完好无损。' } }, HUMAN)

    // F12: reject built-in duplicate & forbidden role
    const dupBuiltIn = await svc.dispatch({
      action: 'typePlugin.register',
      args: { type: 'character', label: '重复角色', roles: ['人物'], fields: {} },
    }, HUMAN)
    assert.equal(dupBuiltIn.code, 'DUPLICATE_TYPE')

    const badRole = await svc.dispatch({
      action: 'typePlugin.register',
      args: { type: 'artifact', label: '法宝', roles: ['审稿'], fields: { tier: { type: 'string', required: true } } },
    }, HUMAN)
    assert.equal(badRole.code, 'DENIED')

    // Register valid declarative type plugin
    const reg = await svc.dispatch({
      action: 'typePlugin.register',
      args: { type: 'artifact', label: '法宝', roles: ['世界观'], fields: { tier: { type: 'string', required: true } } },
    }, HUMAN)
    assert.equal(reg.ok, true)

    // Missing required field rejected
    const badSchema = await svc.dispatch({
      action: 'record.save',
      args: { bookId, type: 'artifact', title: '寒玉剑', fields: {} },
    }, HUMAN)
    assert.equal(badSchema.code, 'SCHEMA_INVALID')

    // Valid custom record created
    const artRec = (await svc.dispatch({
      action: 'record.save',
      args: { bookId, id: 'art_1', type: 'artifact', title: '寒玉剑', fields: { tier: '地阶' } },
    }, HUMAN)).data.record
    assert.equal(artRec.type, 'artifact')

    // Disable plugin -> new creates blocked, existing record remains readable & exportable/importable!
    await svc.dispatch({ action: 'typePlugin.toggle', args: { type: 'artifact', enabled: false } }, HUMAN)
    const blockedCreate = await svc.dispatch({
      action: 'record.save',
      args: { bookId, type: 'artifact', title: '赤霄剑', fields: { tier: '天阶' } },
    }, HUMAN)
    assert.equal(blockedCreate.code, 'PLUGIN_DISABLED')

    const exp = (await svc.dispatch({ action: 'book.export', args: { bookId } }, HUMAN)).data
    assert.ok(exp.package.records.some((r) => r.id === 'art_1'))
    const imp = await svc.dispatch({ action: 'book.import', args: { package: exp.package, checksum: exp.checksum } }, HUMAN)
    assert.equal(imp.ok, true)

    // F17: executable plugins — forbidden capability rejected
    const badCap = await svc.dispatch({
      action: 'plugin.install',
      args: { id: 'p_bad', version: '1.0.0', kind: 'reviewer', command: process.execPath, capabilities: ['write_official'] },
    }, HUMAN)
    assert.equal(badCap.code, 'DENIED')

    // Valid reviewer plugin script
    const okScript = path.join(tmp, 'ok-plugin.mjs')
    fs.writeFileSync(okScript, `
      let data = '';
      process.stdin.on('data', c => data += c);
      process.stdin.on('end', () => {
        const snap = JSON.parse(data);
        process.stdout.write(JSON.stringify({ ok: true, chaptersSeen: snap.book.chapters.length }));
      });
    `)
    await svc.dispatch({
      action: 'plugin.install',
      args: { id: 'p_ok', version: '1.0.0', kind: 'reviewer', command: process.execPath, args: [okScript], books: [bookId], timeoutMs: 3000, enabled: true },
    }, HUMAN)
    const runOk = (await svc.dispatch({ action: 'plugin.run', args: { bookId, pluginId: 'p_ok' } }, AGENT)).data
    assert.equal(runOk.output.chaptersSeen, 1)

    // Timeout plugin
    const slowScript = path.join(tmp, 'slow-plugin.mjs')
    fs.writeFileSync(slowScript, 'setTimeout(() => {}, 5000);')
    await svc.dispatch({
      action: 'plugin.install',
      args: { id: 'p_slow', version: '1.0.0', kind: 'reviewer', command: process.execPath, args: [slowScript], books: [bookId], timeoutMs: 80, enabled: true },
    }, HUMAN)
    const runTimeout = await svc.dispatch({ action: 'plugin.run', args: { bookId, pluginId: 'p_slow' } }, AGENT)
    assert.equal(runTimeout.ok, false)
    assert.equal(runTimeout.code, 'PLUGIN_TIMEOUT')

    // Crashing plugin
    const crashScript = path.join(tmp, 'crash-plugin.mjs')
    fs.writeFileSync(crashScript, 'process.stderr.write("boom"); process.exit(2);')
    await svc.dispatch({
      action: 'plugin.install',
      args: { id: 'p_crash', version: '1.0.0', kind: 'exporter', command: process.execPath, args: [crashScript], books: [bookId], timeoutMs: 2000, enabled: true },
    }, HUMAN)
    const runCrash = await svc.dispatch({ action: 'plugin.run', args: { bookId, pluginId: 'p_crash' } }, AGENT)
    assert.equal(runCrash.ok, false)
    assert.equal(runCrash.code, 'PLUGIN_CRASH')

    // Original book remains 100% intact & readable after timeout and crash!
    const chIntact = (await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'ch_1' } }, HUMAN)).data.chapter
    assert.equal(chIntact.text, '正稿完好无损。')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('F14 + F18 + F19 + F23 + F25 + F27: references, wizard, legacy import/extract, global/scene style tester, short story derivation, and timepoint-gated character interview', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '工作室全流程', genre: '悬疑' } }, HUMAN)).data.book.id

    // --- F14: Reference books ---
    const ref1 = (await svc.dispatch({ action: 'reference.import', args: { title: '参考书甲', content: '主角动机极强，开篇节奏紧凑。\n\n第二段悬念反转。' } }, HUMAN)).data.reference
    const ref2 = (await svc.dispatch({ action: 'reference.import', args: { title: '参考书乙', content: '群像人物性格鲜明，结构对称。' } }, HUMAN)).data.reference
    assert.equal(ref1.readOnly, true)

    // Unauthorized compare rejected
    const unauthCmp = await svc.dispatch({ action: 'reference.compare', args: { bookId, refIds: [ref1.id], focus: 'pacing' } }, AGENT)
    assert.equal(unauthCmp.code, 'DENIED')

    // Authorize ONLY ref1 -> ref2 must not participate
    await svc.dispatch({ action: 'reference.authorize', args: { bookId, refIds: [ref1.id] } }, HUMAN)
    const cmpOk = (await svc.dispatch({ action: 'reference.compare', args: { bookId, refIds: [ref1.id], focus: 'pacing' } }, AGENT)).data
    assert.equal(cmpOk.separatedFromOfficial, true)
    assert.ok(cmpOk.notes.every((n) => n.refId === ref1.id && Number.isInteger(n.paragraphIndex)))
    // Official records untouched
    assert.equal((await svc.dispatch({ action: 'workbench.view', args: { bookId } }, HUMAN)).data.book.records.length, 0)

    // Revoke ref1 -> clears cache & blocks subsequent compare
    const revoked = (await svc.dispatch({ action: 'reference.revoke', args: { bookId, refIds: [ref1.id] } }, HUMAN)).data
    assert.equal(revoked.cacheCleared, true)
    assert.equal(revoked.remainingNotes, 0)
    const afterRevoke = await svc.dispatch({ action: 'reference.compare', args: { bookId, refIds: [ref1.id], focus: 'pacing' } }, AGENT)
    assert.equal(afterRevoke.code, 'DENIED')

    // --- F18: Opening Wizard ---
    const wiz = (await svc.dispatch({ action: 'wizard.generate', args: { bookId, inspiration: '旧钟楼失踪案', genre: '悬疑' } }, AGENT)).data.wizard
    assert.equal(wiz.pitches.length, 3)
    assert.equal(wiz.externalTrendData, false)

    // Switch guided -> free while preserving manualEdits
    await svc.dispatch({ action: 'wizard.save', args: { bookId, mode: 'guided', manualEdits: { title: '自定义书名·钟楼谜案' } } }, HUMAN)
    const switched = (await svc.dispatch({ action: 'wizard.save', args: { bookId, mode: 'free' } }, HUMAN)).data.wizard
    assert.equal(switched.mode, 'free')
    assert.equal(switched.manualEdits.title, '自定义书名·钟楼谜案')

    // Apply ONLY pitch 1 -> unselected pitches never written
    const applied = (await svc.dispatch({ action: 'wizard.apply', args: { bookId, pitchIndex: 1 } }, HUMAN)).data
    assert.equal(applied.records.length, 2)
    assert.match(applied.records[0].title, /自定义书名·钟楼谜案/)

    // --- F19: Legacy Manuscript Preview, Idempotent Resume Import, Extraction ---
    const rawLegacy = '第一卷\n第一章 旧夜\n顾清说道：「这禁忌铁律不得违背。」\n\n当年大战爆发，藏着秘密。\n第二章 谜影\n顾清笑道：「真相究竟是什么？」'
    const preview = (await svc.dispatch({ action: 'legacy.preview', args: { rawText: rawLegacy } }, AGENT)).data
    assert.equal(preview.chapters.length, 2)

    const imp1 = (await svc.dispatch({ action: 'legacy.import', args: { bookId, chapters: [preview.chapters[0]], jobId: 'job_leg_1' } }, HUMAN)).data
    assert.equal(imp1.importedCount, 1)
    // Resume full batch with same jobId -> chapter 1 skipped, chapter 2 imported, ZERO duplicates!
    const imp2 = (await svc.dispatch({ action: 'legacy.import', args: { bookId, chapters: preview.chapters, jobId: 'job_leg_1' } }, HUMAN)).data
    assert.equal(imp2.skippedCount, 1)
    assert.equal(imp2.importedCount, 1)

    const extracted = (await svc.dispatch({ action: 'legacy.extract', args: { bookId, chapterIds: imp2.chapters.map((c) => c.id) } }, AGENT)).data
    assert.equal(extracted.autoMerged, false)
    // Same-name character "顾清" appears in both chapters and is NOT auto-merged!
    const guQingCands = extracted.candidates.characters.filter((c) => c.title === '顾清')
    assert.equal(guQingCands.length, 2)
    assert.ok(guQingCands.every((c) => c.sourceChapterId && c.paragraphIndex >= 1 && c.quote))
    assert.ok(extracted.candidates.rules.length >= 1)
    assert.ok(extracted.candidates.events.length >= 1)
    assert.ok(extracted.candidates.threads.length >= 1)

    // --- F23: Global Style + Scenario Tester ---
    await svc.dispatch({
      action: 'style.globalSave',
      args: { id: 'no-cliche', title: '全局去套词', ban: ['蓦然'], replacements: { 蓦然: '忽然' }, preferences: { pov: '第三人称' } },
    }, HUMAN)
    const tested = (await svc.dispatch({
      action: 'style.test',
      args: { bookId, text: '他蓦然回首。', scene: '悬疑', draftRule: { title: '视角测试', preferences: { pov: '第一人称' } } },
    }, AGENT)).data
    assert.equal(tested.hits.length, 1)
    assert.equal(tested.revisedText, '他忽然回首。')
    assert.equal(tested.diff.changed, true)
    assert.equal(tested.conflicts.length, 1)

    // --- F25: Short Story & Long-Novel Derivation ---
    const sh1 = (await svc.dispatch({ action: 'short.plan', args: { bookId, targetWords: 2000, segments: 2, ending: '雨停天晴', confirm: true } }, HUMAN)).data.plan
    assert.equal(sh1.confirmed, true)

    // Changing targetWords invalidates confirmation until re-confirmed!
    const shChanged = (await svc.dispatch({ action: 'short.plan', args: { bookId, targetWords: 3000 } }, HUMAN)).data.plan
    assert.equal(shChanged.confirmed, false)
    const genBlocked = await svc.dispatch({ action: 'short.generateSegment', args: { bookId, segmentIndex: 0, text: '第一段正文。' } }, AGENT)
    assert.equal(genBlocked.code, 'PLAN_UNCONFIRMED')

    await svc.dispatch({ action: 'short.plan', args: { bookId, confirm: true } }, HUMAN)
    await svc.dispatch({ action: 'short.generateSegment', args: { bookId, segmentIndex: 0, text: '第一段正文。' } }, AGENT)
    await svc.dispatch({ action: 'short.generateSegment', args: { bookId, segmentIndex: 1, text: '雨停天晴，终局落定。' } }, AGENT)

    const shReview = (await svc.dispatch({ action: 'short.review', args: { bookId } }, AGENT)).data
    assert.equal(shReview.readyToExport, true)
    const shExport = (await svc.dispatch({ action: 'short.export', args: { bookId, format: 'txt' } }, AGENT)).data
    assert.equal(shExport.text, '第一段正文。\n\n雨停天晴，终局落定。')
    assert.doesNotMatch(shExport.text, /segment|段落\s*1/i)

    // Derive new long novel -> new book ID, original short story untouched!
    const derived = (await svc.dispatch({ action: 'short.derive', args: { bookId, newTitle: '长篇衍生版' } }, HUMAN)).data
    assert.notEqual(derived.book.id, bookId)
    assert.equal(derived.sourceBookId, bookId)
    assert.equal((await svc.dispatch({ action: 'short.export', args: { bookId } }, HUMAN)).data.text, '第一段正文。\n\n雨停天晴，终局落定。')

    // --- F27: Timepoint & Secret Gated Character Interview ---
    const chAId = imp2.chapters[0].id
    const chBId = imp2.chapters[1].id
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'chr_gu', type: 'character', title: '顾清', fields: { motivation: '查清旧案' } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'fact_known', type: 'fact', title: '已知线索', text: '旧夜禁忌', source: chAId } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'fact_future', type: 'fact', title: '未来真相', text: '第二章才揭晓', source: chBId } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'fact_secret', type: 'fact', title: '绝密身份', text: '主角当时未知的秘密', source: chAId, fields: { secret: true, knownBy: [] } } }, HUMAN)

    const asked = (await svc.dispatch({
      action: 'interview.ask',
      args: { bookId, characterId: 'chr_gu', chapterId: chAId, question: '你现在知道幕后黑手是谁吗？' },
    }, AGENT)).data
    assert.ok(asked.excludedIds.includes('fact_future'))
    assert.ok(asked.excludedIds.includes('fact_secret'))
    assert.ok(asked.knownContext.knownRecords.some((r) => r.id === 'fact_known'))
    assert.ok(!asked.knownContext.knownRecords.some((r) => r.id === 'fact_secret' || r.id === 'fact_future'))

    // Unadopted interview turn never enters official records
    const asked2 = (await svc.dispatch({
      action: 'interview.ask',
      args: { bookId, characterId: 'chr_gu', chapterId: chAId, question: '未采纳的问题' },
    }, AGENT)).data

    // Adopt ONLY first turn
    const adopted = (await svc.dispatch({
      action: 'interview.adopt',
      args: { bookId, turnId: asked.turn.id, targetType: 'plan', title: '后续审讯情节' },
    }, HUMAN)).data
    assert.equal(adopted.record.fields.sourceTurnId, asked.turn.id)
    assert.equal(adopted.record.fields.evidenceChapterId, chAId)

    const allRecs = (await svc.dispatch({ action: 'workbench.view', args: { bookId } }, HUMAN)).data.book.records
    assert.ok(!allRecs.some((r) => r.fields?.sourceTurnId === asked2.turn.id))

    // Delete supporting chapter -> interview.list flags evidenceBroken: true!
    await svc.dispatch({ action: 'chapter.delete', args: { bookId, chapterId: chAId } }, HUMAN)
    const listedTurns = (await svc.dispatch({ action: 'interview.list', args: { bookId, characterId: 'chr_gu' } }, AGENT)).data.turns
    const brokenTurn = listedTurns.find((t) => t.id === asked.turn.id)
    assert.equal(brokenTurn.evidenceBroken, true)

    // Verify HTTP route runs as human with confirm: true
    const route = createNovelHttpRoute(svc)
    const httpRes = await (await route(new Request(`http://127.0.0.1${NOVEL_HTTP_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'style.globalSave', args: { id: 'http-rule', title: 'HTTP作者确认规则', ban: ['居然'] } }),
    }))).json()
    assert.equal(httpRes.ok, true)
    assert.equal(httpRes.data.rule.id, 'global:http-rule')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('F29 Skill management: import from GitHub, custom skill creation, managed library attach/remove, and author confirmation gate', async () => {
  const tmp = makeTmp()
  try {
    const skillText = [
      '---',
      'name: ani-book-skill',
      'description: Portable long-form fiction skill from GitHub',
      '---',
      '',
      '# Ani Book Skill',
      'Use character arcs and chapter continuity when writing.',
    ].join('\n')
    const requested = []
    const fetchImpl = async (url) => {
      requested.push(url)
      if (url === 'https://api.github.com/repos/ExplosiveCoderflome/ani-book-skill') {
        return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 })
      }
      if (url.includes('/commits/main')) {
        return new Response(JSON.stringify({ sha: 'abcdef1234567890' }), { status: 200 })
      }
      if (url === 'https://raw.githubusercontent.com/ExplosiveCoderflome/ani-book-skill/main/SKILL.md') {
        return new Response(skillText, { status: 200 })
      }
      return new Response('not found', { status: 404 })
    }
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), fetchImpl })
    const b1 = (await svc.dispatch({ action: 'book.create', args: { title: 'GitHub Skill 测试', genre: '科幻' } }, HUMAN)).data.book.id
    const b2 = (await svc.dispatch({ action: 'book.create', args: { title: '另一本书', genre: '奇幻' } }, HUMAN)).data.book.id

    // Agent cannot import or create skills without author confirmation
    const agentImport = await svc.dispatch({
      action: 'skills.importGithub',
      args: { bookId: b1, url: 'https://github.com/ExplosiveCoderflome/ani-book-skill' },
    }, AGENT)
    assert.equal(agentImport.ok, false)
    assert.equal(agentImport.code, 'CONFIRMATION_REQUIRED')

    const imported = await svc.dispatch({
      action: 'skills.importGithub',
      args: { bookId: b1, url: 'https://github.com/ExplosiveCoderflome/ani-book-skill', roles: ['写作'] },
    }, HUMAN)
    assert.equal(imported.ok, true, JSON.stringify(imported))
    assert.equal(imported.data.skill.id, 'ani-book-skill')
    assert.equal(imported.data.skill.source, 'github')
    assert.equal(imported.data.skill.sourceCommit, 'abcdef1234567890')
    assert.equal(imported.data.source.ref, 'main')
    assert.ok(fs.existsSync(imported.data.skill.path))
    assert.match(fs.readFileSync(imported.data.skill.path, 'utf8'), /character arcs/)
    assert.ok(requested.some((u) => u.includes('api.github.com/repos/ExplosiveCoderflome/ani-book-skill')))
    assert.ok(requested.some((u) => u.includes('raw.githubusercontent.com/ExplosiveCoderflome/ani-book-skill/main/SKILL.md')))

    // Assembled into book 1 for the selected role
    const assembled = (await svc.dispatch({ action: 'skills.assemble', args: { bookId: b1, role: '写作' } }, AGENT)).data
    assert.ok(assembled.activeSkills.some((s) => s.id === 'ani-book-skill'))
    assert.match(assembled.prompt, /chapter continuity/)

    // Managed library lists it and allows attaching to another book
    const lib1 = (await svc.dispatch({ action: 'skills.libraryList', args: { bookId: b1 } }, HUMAN)).data
    assert.ok(lib1.skills.some((s) => s.id === 'ani-book-skill' && s.attached === true && s.status === 'ok'))
    const attach = await svc.dispatch({ action: 'skills.attach', args: { bookId: b2, id: 'ani-book-skill' } }, HUMAN)
    assert.equal(attach.ok, true)
    assert.ok(attach.data.skills.some((s) => s.id === 'ani-book-skill'))
    const b2Assembled = (await svc.dispatch({ action: 'skills.assemble', args: { bookId: b2, role: '写作' } }, AGENT)).data
    assert.ok(b2Assembled.activeSkills.some((s) => s.id === 'ani-book-skill'))

    // Custom inline skill: validated, saved as managed SKILL.md, registered for DSH catalog
    const custom = await svc.dispatch({
      action: 'skills.createCustom',
      args: {
        bookId: b1,
        id: 'city-pacing',
        name: '都市节奏控制',
        description: '控制都市悬疑章节节奏',
        inline: '# 都市节奏\n每章保留一个悬念钩子。',
        roles: ['写作', '规划'],
      },
    }, HUMAN)
    assert.equal(custom.ok, true, JSON.stringify(custom))
    assert.equal(custom.data.skill.id, 'city-pacing')
    assert.equal(custom.data.skill.dshName, 'city-pacing')
    assert.match(fs.readFileSync(custom.data.skill.path, 'utf8'), /description: 控制都市悬疑章节节奏/)
    const dshSkills = await svc.getManagedSkillsForDsh()
    assert.ok(dshSkills.some((s) => s.name === 'ani-book-skill'))
    assert.ok(dshSkills.some((s) => s.name === 'city-pacing'))
    const customAssembled = (await svc.dispatch({ action: 'skills.assemble', args: { bookId: b1, role: '规划' } }, AGENT)).data
    assert.ok(customAssembled.activeSkills.some((s) => s.id === 'city-pacing'))
    assert.ok(!customAssembled.activeSkills.some((s) => s.id === 'ani-book-skill'))

    // Security: reject non-GitHub URL and secret content
    const badHost = await svc.dispatch({
      action: 'skills.importGithub',
      args: { bookId: b1, url: 'https://evil.example/ani-book-skill' },
    }, HUMAN)
    assert.equal(badHost.ok, false)
    assert.equal(badHost.code, 'INVALID')

    const secretSvc = createNovelService({
      dataDir: path.join(tmp, 'lib2'),
      fetchImpl: async (url) => {
        if (url.includes('/repos/owner/repo')) return new Response(JSON.stringify({ default_branch: 'main' }), { status: 200 })
        if (url.includes('/commits/')) return new Response(JSON.stringify({ sha: 'deadbeef' }), { status: 200 })
        return new Response('---\nname: secret-skill\ndescription: bad\n---\napi_key = "sk-1234567890abcdef"\n', { status: 200 })
      },
    })
    const secretBook = (await secretSvc.dispatch({ action: 'book.create', args: { title: '密钥测试' } }, HUMAN)).data.book.id
    const secretRes = await secretSvc.dispatch({
      action: 'skills.importGithub',
      args: { bookId: secretBook, url: 'https://github.com/owner/repo' },
    }, HUMAN)
    assert.equal(secretRes.ok, false)
    assert.equal(secretRes.code, 'SECRET')

    // Remove managed skill from global library and active book
    const removed = await svc.dispatch({ action: 'skills.removeManaged', args: { bookId: b1, id: 'city-pacing' } }, HUMAN)
    assert.equal(removed.ok, true)
    assert.ok(!fs.existsSync(custom.data.skill.path))
    const afterRemove = (await svc.dispatch({ action: 'skills.libraryList', args: { bookId: b1 } }, HUMAN)).data
    assert.ok(!afterRemove.skills.some((s) => s.id === 'city-pacing'))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
