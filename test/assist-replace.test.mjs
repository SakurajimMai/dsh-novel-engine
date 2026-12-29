import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { createNovelService } from '../dsh/core/service.js'
import { cleanModelOutput } from '../dsh/core/assist.js'

const HUMAN = { kind: 'human', confirm: true }
const AGENT = { kind: 'agent', confirm: false, sessionId: 'agent-assist' }

function makeTmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'novel-assist-'))
}

function makeRunner(responses) {
  const queue = [...responses]
  const calls = []
  const runner = async (req) => {
    calls.push(req)
    const next = queue.shift()
    if (next instanceof Error) throw next
    return { text: next, provider: 'mock', model: 'mock-model', usage: { inputTokens: 10, outputTokens: 20, totalTokens: 30 } }
  }
  runner.calls = calls
  return runner
}

test('editor AI assist: continue creates a candidate draft (never writes official text), polish respects selection & protection, review returns a report', async () => {
  const tmp = makeTmp()
  try {
    const runner = makeRunner([
      '雨声落在青石板上，她把伞收拢，推开了殡仪馆的后门。',
      '夜风里带着纸灰的味道，比往常更冷了一些。',
      '1. 位置：“他蓦然抬头”｜问题：套词｜依据：文风规则禁用“蓦然”｜建议：改为“他缓缓抬头”。',
      '```\n她慢慢转过身，灯光把影子拉得很长。\n```',
      'SHORT',
    ])
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), llmRunner: runner })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '辅助测试', genre: '悬疑' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', title: '第一章', text: '她站在殡仪馆门口，雨还没有停。' } }, HUMAN)

    // continue
    const cont = await svc.dispatch({ action: 'assist.run', args: { bookId, chapterId: 'ch_1', task: 'continue', instruction: '让气氛更冷一些' } }, HUMAN)
    assert.equal(cont.ok, true, JSON.stringify(cont))
    assert.equal(cont.data.task, 'continue')
    assert.ok(cont.data.draft)
    assert.equal(cont.data.draft.status, 'pending')
    assert.equal(cont.data.draft.changes.length, 1)
    assert.equal(cont.data.draft.changes[0].op, 'update')
    assert.equal(cont.data.draft.changes[0].targetType, 'chapter')
    assert.equal(cont.data.draft.changes[0].payload.mode, 'append')
    assert.match(cont.data.draft.changes[0].payload.text, /雨声落在青石板上/)
    assert.match(runner.calls[0].prompt || runner.calls[0].messages[0].content[0].text, /让气氛更冷一些/)
    assert.match(runner.calls[0].messages[0].content[0].text, /雨还没有停/)
    // official chapter is untouched
    const chAfter = (await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'ch_1' } }, HUMAN)).data.chapter
    assert.equal(chAfter.text, '她站在殡仪馆门口，雨还没有停。')
    // usage recorded
    const usage = (await svc.dispatch({ action: 'usage.query', args: { bookId } }, HUMAN)).data
    assert.ok(usage.entries.some((e) => e.chapterId === 'ch_1' && e.role === '写作' && e.status === 'known'))
    const draft = (await svc.dispatch({ action: 'draft.get', args: { bookId, draftId: cont.data.draft.id } }, HUMAN)).data.draft
    assert.equal(draft.createdBy, 'agent')

    // polish with range selection: official text unchanged, candidate updates range only
    const text = chAfter.text
    const start = text.indexOf('殡仪馆门口')
    const sel = { start, end: start + '殡仪馆门口'.length }
    const pol = await svc.dispatch({ action: 'assist.run', args: { bookId, chapterId: 'ch_1', task: 'polish', selection: sel } }, HUMAN)
    assert.equal(pol.ok, true, JSON.stringify(pol))
    assert.equal(pol.data.draft.changes[0].payload.mode, 'range')
    assert.deepEqual(pol.data.draft.changes[0].payload.span, [sel.start, sel.end])
    const modelPrompt = runner.calls[1].messages[0].content[0].text
    assert.match(modelPrompt, /需要处理的文本/)
    assert.match(modelPrompt, /殡仪馆门口/)

    // expand requires selection
    const expNoSel = await svc.dispatch({ action: 'assist.run', args: { bookId, chapterId: 'ch_1', task: 'expand' } }, HUMAN)
    assert.equal(expNoSel.ok, false)
    assert.equal(expNoSel.code, 'INVALID')

    // review returns report and does not create a draft
    const rev = await svc.dispatch({ action: 'assist.run', args: { bookId, chapterId: 'ch_1', task: 'review' } }, HUMAN)
    assert.equal(rev.ok, true, JSON.stringify(rev))
    assert.match(rev.data.report, /待核实|套词|建议/)
    assert.equal(rev.data.draft, undefined)

    // code fence stripped
    const pol2 = await svc.dispatch({ action: 'assist.run', args: { bookId, chapterId: 'ch_1', task: 'polish' } }, HUMAN)
    assert.equal(pol2.ok, true, JSON.stringify(pol2))
    assert.equal(pol2.data.draft.changes[0].payload.text, '她慢慢转过身，灯光把影子拉得很长。')

    // suspiciously short polish is discarded
    const shortRes = await svc.dispatch({ action: 'assist.run', args: { bookId, chapterId: 'ch_1', task: 'polish' } }, HUMAN)
    assert.equal(shortRes.ok, false)
    assert.equal(shortRes.code, 'SHORT_RESULT')

    // locked chapter rejects rewrites but allows review
    await svc.dispatch({ action: 'chapter.lock', args: { bookId, chapterId: 'ch_1', locked: true } }, HUMAN)
    const lockedCont = await svc.dispatch({ action: 'assist.run', args: { bookId, chapterId: 'ch_1', task: 'continue' } }, HUMAN)
    assert.equal(lockedCont.code, 'LOCKED')

    // no-model error is explicit
    const svc2 = createNovelService({ dataDir: path.join(tmp, 'lib2') })
    const b2 = (await svc2.dispatch({ action: 'book.create', args: { title: '无模型' } }, HUMAN)).data.book.meta.id
    await svc2.dispatch({ action: 'chapter.save', args: { bookId: b2, chapterId: 'c1', title: '章', text: '正文内容。' } }, HUMAN)
    const noModel = await svc2.dispatch({ action: 'assist.run', args: { bookId: b2, chapterId: 'c1', task: 'continue' } }, HUMAN)
    assert.equal(noModel.code, 'MODEL_UNAVAILABLE')

    // cleanModelOutput rejects tool markup
    assert.throws(() => cleanModelOutput('<tool_call>{"name":"x"}</tool_call>'), /工具调用标记/)
    assert.equal(cleanModelOutput('  ```markdown\n正文\n```  '), '正文')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('whole-book replace: preview lists hits, requires author confirm, rejects stale preview, skips locked chapters and protected spans, keeps history', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '替换测试' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c1', title: '第一章', text: '夜风很冷。夜风里没有人。' } }, HUMAN)
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c2', title: '第二章', text: '夜风又起，夜风不停。' } }, HUMAN)
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c3', title: '第三章', text: '没有关键词。' } }, HUMAN)
    await svc.dispatch({ action: 'chapter.lock', args: { bookId, chapterId: 'c3', locked: true } }, HUMAN)
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c4', title: '第四章', text: '夜风与保护' } }, HUMAN)
    await svc.dispatch({ action: 'chapter.protect', args: { bookId, chapterId: 'c4', spans: [{ start: 0, end: 2, label: '手写' }] } }, HUMAN)

    const preview = await svc.dispatch({ action: 'replace.preview', args: { bookId, find: '夜风', replace: '寒风' } }, HUMAN)
    assert.equal(preview.ok, true, JSON.stringify(preview))
    assert.equal(preview.data.wholeBook, true)
    assert.equal(preview.data.totalChapters, 3) // c1, c2, c4 (c3 has no hits)
    assert.equal(preview.data.totalHits, 5)
    assert.equal(preview.data.chapters.find((c) => c.chapterId === 'c1').hits, 2)
    assert.equal(preview.data.chapters.find((c) => c.chapterId === 'c4').skippedHits, 1)
    assert.ok(preview.data.skipped.some((s) => s.chapterId === 'c4' && s.reason === 'PROTECTED_SPAN'))
    // locked chapter with hits is skipped entirely
    await svc.dispatch({ action: 'chapter.lock', args: { bookId, chapterId: 'c3', locked: false } }, HUMAN)
    assert.equal((await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c3', title: '第三章', text: '夜风锁定章' } }, HUMAN)).ok, true)
    await svc.dispatch({ action: 'chapter.lock', args: { bookId, chapterId: 'c3', locked: true } }, HUMAN)
    const preview2 = await svc.dispatch({ action: 'replace.preview', args: { bookId, find: '夜风', replace: '寒风' } }, HUMAN)
    assert.ok(preview2.data.skipped.some((s) => s.chapterId === 'c3' && s.reason === 'LOCKED'))
    assert.ok(!preview2.data.chapters.some((c) => c.chapterId === 'c3'))

    // Agent cannot commit
    const agent = await svc.dispatch({ action: 'replace.commit', args: { bookId, find: '夜风', replace: '寒风', previewDigest: preview2.data.previewDigest } }, AGENT)
    assert.equal(agent.code, 'CONFIRMATION_REQUIRED')
    // Stale digest rejected
    const stale = await svc.dispatch({ action: 'replace.commit', args: { bookId, find: '夜风', replace: '寒风', previewDigest: 'deadbeef' } }, HUMAN)
    assert.equal(stale.code, 'STALE_PREVIEW')
    // Wrong baseline (edit after preview) → STALE_PREVIEW
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c1', text: '夜风很冷。夜风里没有人。！（改动）' } }, HUMAN)
    const stale2 = await svc.dispatch({ action: 'replace.commit', args: { bookId, find: '夜风', replace: '寒风', previewDigest: preview2.data.previewDigest } }, HUMAN)
    assert.equal(stale2.code, 'STALE_PREVIEW')

    const preview3 = await svc.dispatch({ action: 'replace.preview', args: { bookId, find: '夜风', replace: '寒风' } }, HUMAN)
    const committed = await svc.dispatch({ action: 'replace.commit', args: { bookId, find: '夜风', replace: '寒风', previewDigest: preview3.data.previewDigest } }, HUMAN)
    assert.equal(committed.ok, true, JSON.stringify(committed))
    assert.ok(committed.data.updatedChapters.some((c) => c.chapterId === 'c1'))
    assert.ok(committed.data.updatedChapters.some((c) => c.chapterId === 'c2'))
    assert.ok(!committed.data.updatedChapters.some((c) => c.chapterId === 'c4'))
    const c1 = (await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'c1' } }, HUMAN)).data.chapter
    assert.equal(c1.text, '寒风很冷。寒风里没有人。！（改动）')
    const c4 = (await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'c4' } }, HUMAN)).data.chapter
    assert.equal(c4.text, '夜风与保护') // protected span occurrence untouched
    const c2 = (await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'c2' } }, HUMAN)).data.chapter
    assert.equal(c2.text, '寒风又起，寒风不停。')
    const hist = (await svc.dispatch({ action: 'chapter.history', args: { bookId, chapterId: 'c2' } }, HUMAN)).data
    assert.ok(hist.revisions.some((r) => (r.text || r.snapshot?.text || '').includes('夜风又起')))

    // Single-chapter replace only touches that chapter
    const pSingle = await svc.dispatch({ action: 'replace.preview', args: { bookId, chapterId: 'c2', find: '寒风', replace: '冷风' } }, HUMAN)
    assert.equal(pSingle.data.wholeBook, false)
    assert.ok(pSingle.data.chapters.every((c) => c.chapterId === 'c2'))
    const cSingle = await svc.dispatch({ action: 'replace.commit', args: { bookId, chapterId: 'c2', find: '寒风', replace: '冷风', previewDigest: pSingle.data.previewDigest } }, HUMAN)
    assert.equal(cSingle.ok, true, JSON.stringify(cSingle))
    assert.equal((await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'c2' } }, HUMAN)).data.chapter.text, '冷风又起，冷风不停。')

    // Deleting chapters (recycle bin) excluded
    await svc.dispatch({ action: 'chapter.delete', args: { bookId, chapterId: 'c2' } }, HUMAN)
    const pDeleted = await svc.dispatch({ action: 'replace.preview', args: { bookId, find: '冷风', replace: 'x' } }, HUMAN)
    assert.equal(pDeleted.data.totalHits, 0)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('chapter writing wizard: step state, missing outline block, candidate drafts, review report, author-confirmed finalize, reset and cross-book isolation', async () => {
  const tmp = makeTmp()
  try {
    const runner = makeRunner([
      '夜雨中的殡仪馆亮着一盏孤灯，林青推门而入。',
      '夜雨中的殡仪馆只亮着一盏昏黄的灯，林青推门而入，衣角滴着水。',
      '1. 位置：开篇｜问题：节奏略快｜依据：待核实｜建议：补充环境细节。',
    ])
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), llmRunner: runner })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '向导测试', genre: '悬疑' } }, HUMAN)).data.book.meta.id
    const otherBook = (await svc.dispatch({ action: 'book.create', args: { title: '另一本' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', title: '第一章 雨夜', text: '', volume: 1, order: 1 } }, HUMAN)

    const g0 = await svc.dispatch({ action: 'guide.get', args: { bookId, chapterId: 'ch_1' } }, HUMAN)
    assert.equal(g0.ok, true, JSON.stringify(g0))
    assert.equal(g0.data.steps.length, 7)
    assert.equal(g0.data.steps.find((s) => s.id === 'outline').done, false)
    assert.equal(g0.data.currentStep, 'outline')

    // Without an outline the wizard blocks drafting
    const blocked = await svc.dispatch({ action: 'guide.step', args: { bookId, chapterId: 'ch_1', step: 'outline' } }, HUMAN)
    assert.equal(blocked.ok, false)
    assert.equal(blocked.code, 'OUTLINE_MISSING')

    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'out_1', type: 'outline', title: '第一章 章纲', text: '林青进入殡仪馆。', volume: 1, order: 1, refs: ['ch_1'] } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'thread_1', type: 'thread', title: '旧案线索', text: '伏笔', fields: { status: 'planted' } } }, HUMAN)

    const outlineStep = await svc.dispatch({ action: 'guide.step', args: { bookId, chapterId: 'ch_1', step: 'outline' } }, HUMAN)
    assert.equal(outlineStep.ok, true, JSON.stringify(outlineStep))
    assert.equal(outlineStep.data.outline.linked.length, 1)
    assert.equal(outlineStep.data.outline.unresolvedThreads.length, 1)

    const ctx = await svc.dispatch({ action: 'guide.step', args: { bookId, chapterId: 'ch_1', step: 'context' } }, HUMAN)
    assert.equal(ctx.ok, true)
    assert.ok(Array.isArray(ctx.data.context.sources))

    // Draft step → candidate draft only; official chapter still empty
    const draftStep = await svc.dispatch({ action: 'guide.step', args: { bookId, chapterId: 'ch_1', step: 'draft' } }, HUMAN)
    assert.equal(draftStep.ok, true, JSON.stringify(draftStep))
    assert.ok(draftStep.data.draft)
    assert.equal(draftStep.data.draft.status, 'pending')
    assert.equal((await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'ch_1' } }, HUMAN)).data.chapter.text, '')

    // Author writes/finalizes the draft into the chapter, then polish & review steps
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', text: '夜雨中的殡仪馆亮着一盏孤灯，林青推门而入。' } }, HUMAN)
    const polishStep = await svc.dispatch({ action: 'guide.step', args: { bookId, chapterId: 'ch_1', step: 'polish' } }, HUMAN)
    assert.equal(polishStep.ok, true, JSON.stringify(polishStep))
    assert.ok(polishStep.data.draft)
    assert.equal(polishStep.data.view.steps.find((s) => s.id === 'polish').done, true)
    const reviewStep = await svc.dispatch({ action: 'guide.step', args: { bookId, chapterId: 'ch_1', step: 'review' } }, HUMAN)
    assert.equal(reviewStep.ok, true, JSON.stringify(reviewStep))
    assert.match(reviewStep.data.report, /建议/)
    assert.equal(reviewStep.data.view.steps.find((s) => s.id === 'review').done, true)

    // Agent cannot finalize
    const agentFinal = await svc.dispatch({ action: 'guide.step', args: { bookId, chapterId: 'ch_1', step: 'finalize' } }, AGENT)
    assert.equal(agentFinal.code, 'CONFIRMATION_REQUIRED')
    const final = await svc.dispatch({ action: 'guide.step', args: { bookId, chapterId: 'ch_1', step: 'finalize' } }, HUMAN)
    assert.equal(final.ok, true, JSON.stringify(final))
    assert.equal(final.data.finalized, true)
    assert.equal(final.data.view.steps.find((s) => s.id === 'finalize').done, true)

    // Cross-book isolation
    await svc.dispatch({ action: 'chapter.save', args: { bookId: otherBook, chapterId: 'ch_1', title: '另一本第一章', text: '另一本的正文。' } }, HUMAN)
    const otherView = await svc.dispatch({ action: 'guide.get', args: { bookId: otherBook, chapterId: 'ch_1' } }, HUMAN)
    assert.equal(otherView.ok, true)
    assert.equal(otherView.data.view?.state, undefined)
    assert.equal(otherView.data.state.finalizedRevision, null)
    assert.equal(otherView.data.steps.find((s) => s.id === 'outline').done, false)

    // Reset requires author and clears state
    assert.equal((await svc.dispatch({ action: 'guide.reset', args: { bookId, chapterId: 'ch_1' } }, AGENT)).code, 'CONFIRMATION_REQUIRED')
    const reset = await svc.dispatch({ action: 'guide.reset', args: { bookId, chapterId: 'ch_1' } }, HUMAN)
    assert.equal(reset.ok, true)
    assert.equal(reset.data.state.finalizedRevision, null)

    // Locked chapter blocks AI draft step
    await svc.dispatch({ action: 'chapter.lock', args: { bookId, chapterId: 'ch_1', locked: true } }, HUMAN)
    const locked = await svc.dispatch({ action: 'guide.step', args: { bookId, chapterId: 'ch_1', step: 'draft' } }, HUMAN)
    assert.equal(locked.code, 'LOCKED')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('replace and chapter edits handle Unicode code points and keep protected spans aligned', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: 'Unicode 保护测试' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c1', title: '第一章', text: '😀甲😀甲😀' } }, HUMAN)
    await svc.dispatch({ action: 'chapter.protect', args: { bookId, chapterId: 'c1', spans: [{ start: 0, end: 2, label: '手写' }] } }, HUMAN)

    const preview = await svc.dispatch({ action: 'replace.preview', args: { bookId, find: '甲', replace: '乙' } }, HUMAN)
    assert.equal(preview.ok, true, JSON.stringify(preview))
    const item = preview.data.chapters.find((c) => c.chapterId === 'c1')
    assert.equal(item.hits, 2)
    assert.equal(item.replaceableHits, 1)
    assert.equal(item.skippedHits, 1)
    assert.equal(preview.data.totalHits, 2)
    const committed = await svc.dispatch({ action: 'replace.commit', args: { bookId, find: '甲', replace: '乙', previewDigest: preview.data.previewDigest } }, HUMAN)
    assert.equal(committed.ok, true, JSON.stringify(committed))
    assert.equal(committed.data.replacedHits, 1)
    const chapter = (await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'c1' } }, HUMAN)).data.chapter
    assert.equal(chapter.text, '😀甲😀乙😀')
    assert.deepEqual(chapter.protectedSpans.map((s) => [s.start, s.end]), [[0, 2]])

    // Protected span after replaced matches must shift by the codepoint delta.
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c2', title: '第二章', text: '😀😀甲' } }, HUMAN)
    await svc.dispatch({ action: 'chapter.protect', args: { bookId, chapterId: 'c2', spans: [{ start: 2, end: 3, label: '手写' }] } }, HUMAN)
    const p2 = await svc.dispatch({ action: 'replace.preview', args: { bookId, chapterId: 'c2', find: '😀', replace: 'XY' } }, HUMAN)
    assert.equal(p2.ok, true, JSON.stringify(p2))
    const c2 = await svc.dispatch({ action: 'replace.commit', args: { bookId, chapterId: 'c2', find: '😀', replace: 'XY', previewDigest: p2.data.previewDigest } }, HUMAN)
    assert.equal(c2.ok, true, JSON.stringify(c2))
    const ch2 = (await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'c2' } }, HUMAN)).data.chapter
    assert.equal(ch2.text, 'XYXY甲')
    assert.deepEqual(ch2.protectedSpans.map((s) => [s.start, s.end]), [[4, 5]])

    // Case-insensitive replacement with accented chars and emoji offsets.
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c3', title: '第三章', text: '😀Café 😀CAFÉ' } }, HUMAN)
    const p3 = await svc.dispatch({ action: 'replace.preview', args: { bookId, chapterId: 'c3', find: 'café', replace: '茶' } }, HUMAN)
    assert.equal(p3.ok, true, JSON.stringify(p3))
    assert.equal(p3.data.chapters.find((c) => c.chapterId === 'c3').hits, 2)
    const c3 = await svc.dispatch({ action: 'replace.commit', args: { bookId, chapterId: 'c3', find: 'café', replace: '茶', previewDigest: p3.data.previewDigest } }, HUMAN)
    assert.equal(c3.ok, true, JSON.stringify(c3))
    assert.equal((await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'c3' } }, HUMAN)).data.chapter.text, '😀茶 😀茶')

    // Range insertion before a protected span shifts it.
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c4', title: '第四章', text: '甲乙丙' } }, HUMAN)
    await svc.dispatch({ action: 'chapter.protect', args: { bookId, chapterId: 'c4', spans: [{ start: 1, end: 2, label: '手写' }] } }, HUMAN)
    const rangeSave = await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c4', text: '😀', mode: 'range', span: [0, 0] } }, HUMAN)
    assert.equal(rangeSave.ok, true, JSON.stringify(rangeSave))
    const ch4 = (await svc.dispatch({ action: 'chapter.get', args: { bookId, chapterId: 'c4' } }, HUMAN)).data.chapter
    assert.equal(ch4.text, '😀甲乙丙')
    assert.deepEqual(ch4.protectedSpans.map((s) => [s.start, s.end]), [[2, 3]])
    const blocked = await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'c4', text: 'X', mode: 'range', span: [2, 3] } }, HUMAN)
    assert.equal(blocked.code, 'PROTECTED_SPAN')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
