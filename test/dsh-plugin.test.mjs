import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { defineTool } from '@deepseek-ai/dsh-tools'

import * as plugin from '../dsh/index.js'
import {
  NOVEL_HTTP_PATH,
  NovelEngineError,
  TOOL_NAMES,
  createNovelService,
  createNovelToolSpecs,
  loadBundledSkills,
} from '../dsh/index.js'

const ROOT_DIR = fileURLToPath(new URL('..', import.meta.url))

function makeTempDir(prefix = 'novel-dsh-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function makeDefinedTools(service) {
  return new Map(createNovelToolSpecs(service).map((spec) => [spec.name, defineTool(spec)]))
}

function makeExec(callId, agentId = 'session-main') {
  return {
    callId,
    rootCallId: callId,
    agent: agentId ? { id: agentId } : undefined,
    signal: new AbortController().signal,
  }
}

test('pure Node.js backend has zero Python, bridge, or subprocess spawn dependencies', () => {
  const files = [
    'dsh/index.js',
    'dsh/tools.js',
    'dsh/http.js',
    'dsh/core/domain.js',
    'dsh/core/store.js',
    'dsh/core/service.js',
  ]
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8')
    assert.doesNotMatch(src, /child_process/, `${rel} must not import child_process`)
    assert.doesNotMatch(src, /bridge\.js/, `${rel} must not reference legacy bridge.js`)
    assert.doesNotMatch(src, /python3|dsh_bridge\.py/, `${rel} must not reference Python bridge`)
  }
})

test('all 9 native DSH tools execute cleanly, auto-resolve focused bookId, and enforce callId idempotency', async () => {
  const tmpDir = makeTempDir()
  try {
    const service = createNovelService({ dataDir: path.join(tmpDir, 'lib') })
    const tools = makeDefinedTools(service)
    assert.deepEqual([...tools.keys()], [...TOOL_NAMES])
    assert.equal(tools.size, 9)

    // No focused book yet -> helpful NO_BOOK_FOCUSED error
    const noFocus = await tools.get('novel_chapters').execute({ action: 'list' }, makeExec('call-0', 'sess-1'))
    assert.equal(noFocus.ok, false)
    assert.equal(noFocus.code, 'NO_BOOK_FOCUSED')

    // 1. novel_books: create (idempotent by callId), list, update, focus, export
    const c1 = await tools.get('novel_books').execute(
      { action: 'create', args: { title: '青灯夜语', genre: '志怪', summary: '古巷怪谈' } },
      makeExec('call-create-1', 'sess-1'),
    )
    assert.equal(c1.ok, true)
    const book1Id = c1.data.book.meta.id

    // Replay same callId -> returns exact same book without creating duplicate
    const c1Replay = await tools.get('novel_books').execute(
      { action: 'create', args: { title: '青灯夜语', genre: '志怪', summary: '古巷怪谈' } },
      makeExec('call-create-1', 'sess-1'),
    )
    assert.equal(c1Replay.ok, true)
    assert.equal(c1Replay.data.book.meta.id, book1Id)

    const c2 = await tools.get('novel_books').execute(
      { action: 'create', args: { title: '霜刃行', genre: '武侠', focus: false } },
      makeExec('call-create-2', 'sess-2'),
    )
    const book2Id = c2.data.book.meta.id
    await tools.get('novel_books').execute(
      { action: 'focus', args: { bookId: book2Id } },
      makeExec('call-focus-2', 'sess-2'),
    )

    const listSess1 = await tools.get('novel_books').execute({ action: 'list' }, makeExec('call-list-1', 'sess-1'))
    assert.equal(listSess1.data.books.length, 2)
    assert.equal(listSess1.data.focusedBookId, book1Id)
    const listSess2 = await tools.get('novel_books').execute({ action: 'list' }, makeExec('call-list-2', 'sess-2'))
    assert.equal(listSess2.data.focusedBookId, book2Id)

    // Update uses auto-resolved focused bookId for sess-1
    const updated = await tools.get('novel_books').execute(
      { action: 'update', args: { summary: '古巷旧闻录' } },
      makeExec('call-upd-1', 'sess-1'),
    )
    assert.equal(updated.ok, true)
    assert.equal(updated.data.book.meta.id, book1Id)
    assert.equal(updated.data.book.meta.summary, '古巷旧闻录')

    // 2. novel_chapters: save, get, list, reorder, history, rollback, delete, restore
    const ch1Save = await tools.get('novel_chapters').execute(
      { action: 'save', args: { title: '第一章 雨巷', text: '细雨打湿青石板。', summary: '开篇' } },
      makeExec('call-ch-1', 'sess-1'),
    )
    assert.equal(ch1Save.ok, true)
    assert.equal(ch1Save.data.chapter.updatedBy, 'agent')
    const ch1Id = ch1Save.data.chapter.id

    const ch1Edit = await tools.get('novel_chapters').execute(
      { action: 'save', args: { chapterId: ch1Id, mode: 'append', text: '灯笼摇晃。', expectedRevision: 1 } },
      makeExec('call-ch-2', 'sess-1'),
    )
    assert.equal(ch1Edit.ok, true)
    assert.equal(ch1Edit.data.chapter.text, '细雨打湿青石板。灯笼摇晃。')

    const ch1Get = await tools.get('novel_chapters').execute(
      { action: 'get', args: { chapterId: ch1Id } },
      makeExec('call-ch-get', 'sess-1'),
    )
    assert.equal(ch1Get.data.chapter.revision, 2)

    const ch1Hist = await tools.get('novel_chapters').execute(
      { action: 'history', args: { chapterId: ch1Id } },
      makeExec('call-ch-hist', 'sess-1'),
    )
    assert.equal(ch1Hist.data.revisions.length, 1)

    const ch1Roll = await tools.get('novel_chapters').execute(
      { action: 'rollback', args: { chapterId: ch1Id, revId: ch1Hist.data.revisions[0].revId } },
      makeExec('call-ch-roll', 'sess-1'),
    )
    assert.equal(ch1Roll.data.chapter.text, '细雨打湿青石板。')

    const ch2Save = await tools.get('novel_chapters').execute(
      { action: 'save', args: { title: '第二章 古井', text: '井水映月。' } },
      makeExec('call-ch-3', 'sess-1'),
    )
    const ch2Id = ch2Save.data.chapter.id

    const reordered = await tools.get('novel_chapters').execute(
      { action: 'reorder', args: { order: [{ id: ch2Id, volume: 1, order: 1 }, { id: ch1Id, volume: 1, order: 2 }] } },
      makeExec('call-ch-reord', 'sess-1'),
    )
    assert.deepEqual(reordered.data.chapters.map((c) => c.id), [ch2Id, ch1Id])

    await tools.get('novel_chapters').execute({ action: 'delete', args: { chapterId: ch2Id } }, makeExec('call-ch-del', 'sess-1'))
    const listedCh = await tools.get('novel_chapters').execute({ action: 'list' }, makeExec('call-ch-list', 'sess-1'))
    assert.equal(listedCh.data.chapters.length, 1)
    assert.equal(listedCh.data.deletedChapters.length, 1)

    await tools.get('novel_chapters').execute({ action: 'restore', args: { chapterId: ch2Id } }, makeExec('call-ch-res', 'sess-1'))

    // 3. novel_outline: save, list, beats, delete
    const beatSave = await tools.get('novel_outline').execute(
      { action: 'save', args: { type: 'beat', title: '井中秘宝', setup: ch2Id, goal: ch1Id, refs: [ch2Id, ch1Id] } },
      makeExec('call-out-1', 'sess-1'),
    )
    assert.equal(beatSave.ok, true)
    const outList = await tools.get('novel_outline').execute({ action: 'list' }, makeExec('call-out-list', 'sess-1'))
    assert.equal(outList.data.records.length, 1)
    const beats = await tools.get('novel_outline').execute({ action: 'beats' }, makeExec('call-out-beats', 'sess-1'))
    assert.equal(beats.data.beats.length, 1)
    assert.equal(beats.data.beats[0].status, 'planned')

    // 4. novel_world: save, list, history, rollback, delete
    const charSave = await tools.get('novel_world').execute(
      { action: 'save', args: { type: 'character', title: '顾清', text: '守夜人' } },
      makeExec('call-w-1', 'sess-1'),
    )
    const charId = charSave.data.record.id
    await tools.get('novel_world').execute(
      { action: 'save', args: { id: charId, type: 'character', text: '资深守夜人' } },
      makeExec('call-w-2', 'sess-1'),
    )
    const wHist = await tools.get('novel_world').execute({ action: 'history', args: { id: charId } }, makeExec('call-w-h', 'sess-1'))
    assert.equal(wHist.data.revisions.length, 1)
    const wRoll = await tools.get('novel_world').execute(
      { action: 'rollback', args: { id: charId, revId: wHist.data.revisions[0].revId } },
      makeExec('call-w-r', 'sess-1'),
    )
    assert.equal(wRoll.data.record.text, '守夜人')
    const wList = await tools.get('novel_world').execute({ action: 'list' }, makeExec('call-w-l', 'sess-1'))
    assert.equal(wList.data.records.length, 1)

    // Reject wrong record type in scoped tool
    const badType = await tools.get('novel_world').execute(
      { action: 'save', args: { type: 'thread', text: '不应允许' } },
      makeExec('call-w-bad', 'sess-1'),
    )
    assert.equal(badType.ok, false)
    assert.equal(badType.code, 'INVALID')

    // 5. novel_memory: save, list, get_md, save_md, delete
    const threadSave = await tools.get('novel_memory').execute(
      { action: 'save', args: { type: 'thread', title: '青灯来历', text: '灯芯不灭', source: ch1Id, quote: '青石板' } },
      makeExec('call-m-1', 'sess-1'),
    )
    assert.equal(threadSave.ok, true)
    const memList = await tools.get('novel_memory').execute(
      { action: 'list', args: { unresolvedOnly: true } },
      makeExec('call-m-l', 'sess-1'),
    )
    assert.equal(memList.data.records.length, 1)
    assert.equal(memList.data.unresolvedThreads, 1)

    const saveMd = await tools.get('novel_memory').execute(
      { action: 'save_md', args: { text: '# 记忆\n- 顾清携青灯夜巡', expectedRevision: 0 } },
      makeExec('call-m-md', 'sess-1'),
    )
    assert.equal(saveMd.ok, true)
    const getMd = await tools.get('novel_memory').execute({ action: 'get_md' }, makeExec('call-m-gmd', 'sess-1'))
    assert.equal(getMd.data.memoryMd, '# 记忆\n- 顾清携青灯夜巡')
    assert.equal(getMd.data.revision, 1)

    // 6. novel_review: search, review, render + novel_books export
    const searched = await tools.get('novel_review').execute(
      { action: 'search', args: { keyword: '青石板' } },
      makeExec('call-r-s', 'sess-1'),
    )
    assert.ok(searched.data.results.some((r) => r.id === ch1Id))

    const reviewed = await tools.get('novel_review').execute({ action: 'review' }, makeExec('call-r-rev', 'sess-1'))
    assert.equal(reviewed.ok, true)
    assert.equal(reviewed.data.stats.unresolvedThreads, 1)

    const rendered = await tools.get('novel_review').execute(
      { action: 'render', args: { format: 'md' } },
      makeExec('call-r-ren', 'sess-1'),
    )
    assert.match(rendered.data.text, /# 青灯夜语/)
    assert.match(rendered.data.text, /青石板/)

    const exported = await tools.get('novel_books').execute({ action: 'export' }, makeExec('call-b-exp', 'sess-1'))
    assert.equal(exported.ok, true)
    assert.equal(exported.data.package.meta.title, '青灯夜语')
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('upgraded DSH tools support character_graph, history/culture/timeline types, foreshadow_board, timeline_board, context_pack, and AI findings', async () => {
  const tmpDir = makeTempDir()
  try {
    const service = createNovelService({ dataDir: path.join(tmpDir, 'lib') })
    const tools = makeDefinedTools(service)

    const created = await tools.get('novel_books').execute(
      { action: 'create', args: { title: '工具升级验收', genre: '仙侠' } },
      makeExec('v2-book-1', 'sess-v2'),
    )
    assert.equal(created.ok, true)
    const bookId = created.data.book.meta.id

    const ch1 = await tools.get('novel_chapters').execute(
      { action: 'save', args: { chapterId: 'ch_1', title: '第一章 破晓', text: '楚风踏雪而来。' } },
      makeExec('v2-ch-1', 'sess-v2'),
    )
    const ch2 = await tools.get('novel_chapters').execute(
      { action: 'save', args: { chapterId: 'ch_2', title: '第二章 寒渊', text: '剑气贯长虹。' } },
      makeExec('v2-ch-2', 'sess-v2'),
    )
    assert.equal(ch1.ok, true)
    assert.equal(ch2.ok, true)

    // novel_world: history, culture, rich character fields, relation, character_graph
    const histRes = await tools.get('novel_world').execute(
      { action: 'save', args: { id: 'hist_1', type: 'history', title: '寒渊古战', text: '百年前宗门决战', fields: { era: '旧历' } } },
      makeExec('v2-w-hist', 'sess-v2'),
    )
    assert.equal(histRes.ok, true)
    const cultRes = await tools.get('novel_world').execute(
      { action: 'save', args: { id: 'cult_1', type: 'culture', title: '雪原祭礼', text: '冬至燃灯' } },
      makeExec('v2-w-cult', 'sess-v2'),
    )
    assert.equal(cultRes.ok, true)

    const c1 = await tools.get('novel_world').execute(
      {
        action: 'save',
        args: {
          id: 'char_chu',
          type: 'character',
          title: '楚风',
          alias: '孤雪剑',
          role: '主角',
          birthYear: 980,
          appearance: '玄衣佩剑',
          personality: '冷静果敢',
          backstory: '寒渊幸存者',
          tags: ['剑修', '主角'],
        },
      },
      makeExec('v2-w-c1', 'sess-v2'),
    )
    assert.equal(c1.ok, true)
    const c2 = await tools.get('novel_world').execute(
      { action: 'save', args: { id: 'char_bai', type: 'character', title: '白芷', fields: { birthYear: 985, role: '丹师' } } },
      makeExec('v2-w-c2', 'sess-v2'),
    )
    assert.equal(c2.ok, true)
    await tools.get('novel_world').execute(
      { action: 'save', args: { id: 'rel_cb', type: 'relation', title: '师兄妹', fields: { endpoint1: 'char_chu', endpoint2: 'char_bai', affinity: 'ally' } } },
      makeExec('v2-w-rel', 'sess-v2'),
    )

    const graph = await tools.get('novel_world').execute(
      { action: 'character_graph' },
      makeExec('v2-w-graph', 'sess-v2'),
    )
    assert.equal(graph.ok, true)
    assert.equal(graph.data.nodes.length, 2)
    assert.equal(graph.data.edges.length, 1)
    assert.equal(graph.data.nodes.find((n) => n.id === 'char_chu').alias, '孤雪剑')

    const logicGraph = await tools.get('novel_world').execute(
      { action: 'logic_graph' },
      makeExec('v2-w-logic', 'sess-v2'),
    )
    assert.equal(logicGraph.ok, true)
    assert.ok(logicGraph.data.edges.some((e) => e.recordId === 'rel_cb' && e.kind === 'relation'))
    assert.ok(logicGraph.data.nodes.some((n) => n.id === 'char_chu' && n.group === 'character'))

    // novel_outline: timeline record, timeline_board, foreshadow_board
    const tlSave = await tools.get('novel_outline').execute(
      {
        action: 'save',
        args: {
          id: 'tl_1',
          type: 'timeline',
          title: '寒渊初战',
          source: 'ch_1',
          fields: { era: '新历', year: 1000, participants: ['char_chu', 'char_bai'] },
        },
      },
      makeExec('v2-o-tl', 'sess-v2'),
    )
    assert.equal(tlSave.ok, true)

    await tools.get('novel_memory').execute(
      {
        action: 'save',
        args: {
          id: 'th_1',
          type: 'thread',
          title: '残剑铭文',
          source: 'ch_1',
          quote: '踏雪而来',
          fields: { status: 'developing', importance: 'core', targetChapter: 'ch_1' },
        },
      },
      makeExec('v2-m-th', 'sess-v2'),
    )

    const fBoard = await tools.get('novel_outline').execute(
      { action: 'foreshadow_board' },
      makeExec('v2-o-fb', 'sess-v2'),
    )
    assert.equal(fBoard.ok, true)
    assert.equal(fBoard.data.stats.developing, 1)
    assert.equal(fBoard.data.stats.overdue, 1)

    const tlBoard = await tools.get('novel_outline').execute(
      { action: 'timeline_board' },
      makeExec('v2-o-tb', 'sess-v2'),
    )
    assert.equal(tlBoard.ok, true)
    assert.equal(tlBoard.data.events.length, 1)
    assert.equal(tlBoard.data.events[0].participants.find((p) => p.id === 'char_chu').age, 20)
    assert.equal(tlBoard.data.events[0].participants.find((p) => p.id === 'char_bai').age, 15)

    // novel_review: context_pack, save_findings, list_findings, resolve_finding
    const pack = await tools.get('novel_review').execute(
      { action: 'context_pack', args: { chapterId: 'ch_1', task: 'check' } },
      makeExec('v2-r-pack', 'sess-v2'),
    )
    assert.equal(pack.ok, true)
    assert.equal(pack.data.task, 'check')
    assert.match(pack.data.prompt, new RegExp(bookId))
    assert.match(pack.data.prompt, /save_findings/)

    const saveF = await tools.get('novel_review').execute(
      {
        action: 'save_findings',
        args: {
          replaceOpen: true,
          findings: [
            { id: 'ai_t1', category: 'character', severity: 'warning', code: 'AI_VOICE', message: '对白偏现代', chapterId: 'ch_1' },
          ],
        },
      },
      makeExec('v2-r-sf', 'sess-v2'),
    )
    assert.equal(saveF.ok, true)
    assert.equal(saveF.data.openCount, 1)

    const listF = await tools.get('novel_review').execute(
      { action: 'list_findings', args: { openOnly: true } },
      makeExec('v2-r-lf', 'sess-v2'),
    )
    assert.equal(listF.ok, true)
    assert.equal(listF.data.findings.length, 1)

    const resF = await tools.get('novel_review').execute(
      { action: 'resolve_finding', args: { findingId: 'ai_t1', resolved: true } },
      makeExec('v2-r-rf', 'sess-v2'),
    )
    assert.equal(resF.ok, true)
    assert.equal(resF.data.openCount, 0)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('plugin apply works in minimal mock context, validates config, hooks prompt assembly, and registers all 5 bundled skills', async () => {
  const tmpDir = makeTempDir()
  try {
    const dataDir = path.join(tmpDir, 'lib')

    // Relative dataDir rejected
    assert.throws(
      () => plugin.apply({ tools: { register() {} } }, { dataDir: 'relative/lib' }),
      (err) => err instanceof NovelEngineError && err.code === 'NOVEL_CONFIG',
    )

    // Minimal context with ONLY tools.register (no connection, no skills, no on, no inject)
    const minRegistered = []
    plugin.apply({ tools: { register(t) { minRegistered.push(t.name) } } }, { dataDir })
    assert.deepEqual(minRegistered, [...TOOL_NAMES])

    // Full mock context exercising tools + connection + system-prompt/assemble + skills
    const registeredTools = new Map()
    const registeredSkills = new Map()
    let registeredRoute = null
    let promptHook = null

    const mockCtx = {
      tools: { register(t) { registeredTools.set(t.name, t); return () => registeredTools.delete(t.name) } },
      connection: { fetch: { register(route) { registeredRoute = route; return () => { registeredRoute = null } } } },
      skills: { register(skill) { registeredSkills.set(skill.name, skill); return () => registeredSkills.delete(skill.name) } },
      on(event, fn) { if (event === 'system-prompt/assemble') promptHook = fn },
      effect(fn) { return fn() },
      inject(deps, cb) { cb(mockCtx) },
    }

    plugin.apply(mockCtx, { dataDir })
    assert.deepEqual([...registeredTools.keys()], [...TOOL_NAMES])
    assert.equal(registeredRoute.path, NOVEL_HTTP_PATH)
    assert.deepEqual(registeredRoute.methods, ['POST'])
    assert.ok(typeof promptHook === 'function')

    const bundled = loadBundledSkills()
    assert.deepEqual(
      bundled.map((s) => s.name),
      ['novel-memory', 'novel-planning', 'novel-review', 'novel-world', 'novel-writing'],
    )
    assert.equal(registeredSkills.size, 5)

    // Write via HTTP route, then verify agent tool & system-prompt hook read the same in-process store
    const createRes = await registeredRoute.fetch(new Request(`http://127.0.0.1${NOVEL_HTTP_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'book.create', args: { title: '山月记', genre: '奇幻' }, sessionId: 'chat-x' }),
    }))
    const { data: { book } } = await createRes.json()

    await registeredRoute.fetch(new Request(`http://127.0.0.1${NOVEL_HTTP_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'chapter.save',
        args: { bookId: book.meta.id, title: '第一章', text: '绝密章节正文内容不应出现在系统提示中' },
      }),
    }))
    await registeredRoute.fetch(new Request(`http://127.0.0.1${NOVEL_HTTP_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'record.save',
        args: { bookId: book.meta.id, type: 'style', title: '禁用套词', text: '避免套话', fields: { ban: ['蓦然'] } },
      }),
    }))
    await registeredRoute.fetch(new Request(`http://127.0.0.1${NOVEL_HTTP_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'memory.saveMd',
        args: { bookId: book.meta.id, text: '- 主角怕火' },
      }),
    }))

    const assembled = await promptHook(
      { sections: [], contexts: [], variables: {} },
      { agent: { id: 'chat-x' } },
      async () => ({ sections: [], contexts: [], variables: {} }),
    )
    const section = assembled.sections.find((s) => s.name === 'novel-engine:active-book')
    assert.ok(section)
    assert.match(section.text, /山月记/)
    assert.match(section.text, /蓦然/)
    assert.match(section.text, /主角怕火/)
    assert.doesNotMatch(section.text, /绝密章节正文内容不应出现在系统提示中/)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('managed skill library registers imported/custom skills into the DSH skill catalog on apply', async () => {
  const tmpDir = makeTempDir()
  try {
    const dataDir = path.join(tmpDir, 'lib')
    const skillDir = path.join(dataDir, 'skills', 'ani-book-skill')
    fs.mkdirSync(skillDir, { recursive: true })
    const skillPath = path.join(skillDir, 'SKILL.md')
    fs.writeFileSync(skillPath, '---\nname: ani-book-skill\ndescription: Long-form fiction skill\n---\n\n# Ani\nUse chapter continuity.\n', 'utf8')
    fs.writeFileSync(path.join(dataDir, 'skills_library.json'), JSON.stringify({
      skills: [{
        id: 'ani-book-skill',
        name: 'ani-book-skill',
        description: 'Long-form fiction skill',
        dshName: 'ani-book-skill',
        path: skillPath,
        source: 'github',
        enabled: true,
        roles: ['写作'],
      }],
    }, null, 2), 'utf8')

    const registeredSkills = new Map()
    const mockCtx = {
      tools: { register() { return () => {} } },
      connection: { fetch: { register() { return () => {} } } },
      skills: { register(skill) { registeredSkills.set(skill.name, skill); return () => registeredSkills.delete(skill.name) } },
      on() {},
      effect(fn) { return fn() },
      inject(deps, cb) { cb(mockCtx) },
    }
    plugin.apply(mockCtx, { dataDir })
    await new Promise((resolve) => setTimeout(resolve, 50))
    const skill = registeredSkills.get('ani-book-skill')
    assert.ok(skill, 'expected managed skill to register in DSH skills registry')
    assert.equal(skill.description, 'Long-form fiction skill')
    assert.match(skill.content, /Use chapter continuity/)
    assert.equal(skill.provider, 'novel-engine')
    // Bundled skills remain registered alongside managed skills
    assert.equal(registeredSkills.size, 6)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('DSH default model runner is wired into discussion actions during plugin apply', async () => {
  const tmpDir = makeTempDir()
  try {
    const dataDir = path.join(tmpDir, 'lib')
    let route = null
    let llmOptions = null
    const mockCtx = {
      tools: { register() { return () => {} } },
      connection: { fetch: { register(r) { route = r; return () => { route = null } } } },
      llm: {
        stream(options) {
          llmOptions = options
          return (async function* () {
            yield { type: 'text-delta', index: 0, text: '这是一个关于记忆与告别的故事方向。' }
            yield { type: 'usage', usage: { inputTokens: 5, outputTokens: 9, totalTokens: 14 } }
            yield { type: 'finish', reason: { kind: 'stop' } }
          })()
        },
      },
      agentDefaultModel: {
        currentSelection() { return { provider: 'mock-provider', model: 'mock-model' } },
      },
      on() {},
      effect(fn) { return fn() },
      inject(deps, cb) { cb(mockCtx) },
    }
    plugin.apply(mockCtx, { dataDir })
    assert.ok(route)
    const post = async (body) => {
      const res = await route.fetch(new Request(`http://127.0.0.1${NOVEL_HTTP_PATH}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }))
      return res.json()
    }
    const created = await post({ action: 'discussion.create', args: { kind: 'ideation', title: '模型接线测试' } })
    assert.equal(created.ok, true, JSON.stringify(created))
    const sent = await post({
      action: 'discussion.send',
      args: { threadId: created.data.thread.id, message: '我只有一个画面，帮我聊聊。' },
    })
    assert.equal(sent.ok, true, JSON.stringify(sent))
    assert.match(sent.data.reply.content, /记忆与告别/)
    assert.equal(sent.data.reply.meta.provider, 'mock-provider')
    assert.equal(sent.data.reply.meta.model, 'mock-model')
    assert.equal(sent.data.reply.meta.usage.totalTokens, 14)
    assert.equal(llmOptions.provider, 'mock-provider')
    assert.equal(llmOptions.model, 'mock-model')
    assert.match(llmOptions.system, /不要一上来就替作者定书名/)
    assert.match(llmOptions.messages[0].content[0].text, /我只有一个画面/)

    // Editor AI assist also goes through the same DSH default model runner and only creates a candidate draft.
    const book = await post({ action: 'book.create', args: { title: 'AI 写作辅助接线' } })
    assert.equal(book.ok, true, JSON.stringify(book))
    const bookId = book.data.book.meta.id
    const chapter = await post({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', title: '第一章', text: '夜色渐深。' } })
    assert.equal(chapter.ok, true, JSON.stringify(chapter))
    const assist = await post({ action: 'assist.run', args: { bookId, chapterId: 'ch_1', task: 'continue' } })
    assert.equal(assist.ok, true, JSON.stringify(assist))
    assert.equal(assist.data.task, 'continue')
    assert.equal(assist.data.draft.status, 'pending')
    assert.equal(assist.data.meta.model, 'mock-model')
    assert.equal((await post({ action: 'chapter.get', args: { bookId, chapterId: 'ch_1' } })).data.chapter.text, '夜色渐深。')
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('new native DSH tools (novel_drafts, novel_workflow, novel_studio) and agent confirm-gate enforcement', async () => {
  const tmpDir = makeTempDir()
  try {
    const service = createNovelService({ dataDir: path.join(tmpDir, 'lib') })
    const tools = makeDefinedTools(service)

    const c = await tools.get('novel_books').execute(
      { action: 'create', args: { title: '工具全功能验收', genre: '奇幻' } },
      makeExec('g-book-1', 'sess-g'),
    )
    assert.equal(c.ok, true)
    const bookId = c.data.book.meta.id

    // novel_books: snapshots, backup_list, import
    const snaps = await tools.get('novel_books').execute({ action: 'snapshots' }, makeExec('g-snaps', 'sess-g'))
    assert.equal(snaps.ok, true)
    assert.ok(snaps.data.snapshots.length >= 1)
    const bList = await tools.get('novel_books').execute({ action: 'backup_list' }, makeExec('g-blist', 'sess-g'))
    assert.equal(bList.ok, true)
    assert.ok(Array.isArray(bList.data.backups))

    // novel_drafts: agent can propose & compare, never approve
    const d1 = await tools.get('novel_drafts').execute(
      {
        action: 'propose',
        args: {
          branchLabel: 'A线',
          changes: [{ targetType: 'chapter', op: 'create', chapterId: 'ch_1', title: '第一章', text: '风起云涌。' }],
        },
      },
      makeExec('g-d1', 'sess-g'),
    )
    assert.equal(d1.ok, true)
    const d2 = await tools.get('novel_drafts').execute(
      {
        action: 'propose',
        args: {
          branchLabel: 'B线',
          changes: [{ targetType: 'chapter', op: 'create', chapterId: 'ch_1', title: '第一章', text: '月落星沉。' }],
        },
      },
      makeExec('g-d2', 'sess-g'),
    )
    assert.equal(d2.ok, true)
    const cmp = await tools.get('novel_drafts').execute(
      { action: 'compare', args: { draftIds: [d1.data.draft.id, d2.data.draft.id] } },
      makeExec('g-cmp', 'sess-g'),
    )
    assert.equal(cmp.ok, true)
    assert.equal(cmp.data.sameBase, true)
    assert.equal(cmp.data.conflicts.length, 1)

    // Agent actor MUST be rejected with CONFIRMATION_REQUIRED on all author-only decisions
    const agentActor = { kind: 'agent', confirm: false, sessionId: 'sess-g' }
    const approveDenied = await service.dispatch(
      { action: 'draft.approve', args: { bookId, draftId: d1.data.draft.id } },
      agentActor,
    )
    assert.equal(approveDenied.ok, false)
    assert.equal(approveDenied.code, 'CONFIRMATION_REQUIRED')

    const rejectDenied = await service.dispatch(
      { action: 'draft.reject', args: { bookId, draftId: d1.data.draft.id } },
      agentActor,
    )
    assert.equal(rejectDenied.code, 'CONFIRMATION_REQUIRED')

    const rollbackDenied = await service.dispatch(
      { action: 'book.rollback', args: { bookId, version: 1, previewDigest: 'x' } },
      agentActor,
    )
    assert.equal(rollbackDenied.code, 'CONFIRMATION_REQUIRED')

    const backupResDenied = await service.dispatch(
      { action: 'backup.restore', args: { backupId: 'bak_none' } },
      agentActor,
    )
    assert.equal(backupResDenied.code, 'CONFIRMATION_REQUIRED')

    const styleGlobalDenied = await service.dispatch(
      { action: 'style.globalSave', args: { title: '全局规则', ban: ['蓦然'] } },
      agentActor,
    )
    assert.equal(styleGlobalDenied.code, 'CONFIRMATION_REQUIRED')

    const shortConfirmDenied = await tools.get('novel_studio').execute(
      { action: 'short_plan', args: { targetWords: 2000, segments: 2, ending: '归来', confirm: true } },
      makeExec('g-sh-deny', 'sess-g'),
    )
    assert.equal(shortConfirmDenied.ok, false)
    assert.equal(shortConfirmDenied.code, 'CONFIRMATION_REQUIRED')

    // novel_workflow: task_start with budget cap -> auto-pause -> agent resume MUST fail with CONFIRMATION_REQUIRED
    const started = await tools.get('novel_workflow').execute(
      { action: 'task_start', args: { route: ['写作', '审稿'], budget: { task: 100 } } },
      makeExec('g-t-start', 'sess-g'),
    )
    assert.equal(started.ok, true)
    const taskId = started.data.task.id
    const tkt = started.data.task.ticket

    const sub = await tools.get('novel_workflow').execute(
      {
        action: 'task_submit',
        args: {
          taskId,
          step: 0,
          ticket: tkt,
          report: '起草完成',
          changes: [{ targetType: 'chapter', op: 'create', chapterId: 'ch_t1', title: '第一章', text: '测试正文。' }],
          usage: { totalTokens: 120 },
        },
      },
      makeExec('g-t-sub', 'sess-g'),
    )
    assert.equal(sub.ok, true)
    assert.equal(sub.data.pausedForBudget, true)
    assert.equal(sub.data.task.failure, 'budget')

    const resumeDenied = await tools.get('novel_workflow').execute(
      { action: 'task_resume', args: { taskId, budget: { task: 300 } } },
      makeExec('g-t-res-deny', 'sess-g'),
    )
    assert.equal(resumeDenied.ok, false)
    assert.equal(resumeDenied.code, 'CONFIRMATION_REQUIRED')

    // novel_studio: wizard_generate, legacy_preview, style_test, type_plugins, plugins_list
    const wiz = await tools.get('novel_studio').execute(
      { action: 'wizard_generate', args: { inspiration: '残月下的古钟楼', genre: '悬疑' } },
      makeExec('g-wiz', 'sess-g'),
    )
    assert.equal(wiz.ok, true)
    assert.equal(wiz.data.wizard.pitches.length, 3)

    const legPrev = await tools.get('novel_studio').execute(
      { action: 'legacy_preview', args: { rawText: '第一卷\n第一章 开端\n雨夜点灯。\n第二章 谜影\n钟声骤响。' } },
      makeExec('g-leg', 'sess-g'),
    )
    assert.equal(legPrev.ok, true)
    assert.equal(legPrev.data.chapters.length, 2)

    const styTest = await tools.get('novel_studio').execute(
      { action: 'style_test', args: { text: '他蓦然回首。', draftRule: { title: '禁词', ban: ['蓦然'], replacements: { 蓦然: '忽然' } } } },
      makeExec('g-sty', 'sess-g'),
    )
    assert.equal(styTest.ok, true)
    assert.equal(styTest.data.hits.length, 1)
    assert.equal(styTest.data.revisedText, '他忽然回首。')

    const tp = await tools.get('novel_studio').execute({ action: 'type_plugins' }, makeExec('g-tp', 'sess-g'))
    assert.equal(tp.ok, true)
    const pl = await tools.get('novel_studio').execute({ action: 'plugins_list' }, makeExec('g-pl', 'sess-g'))
    assert.equal(pl.ok, true)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('manifest engines.dsh compatibility range accepts DSH >= 0.3.0-rc.2 and rejects older versions', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'))
  const dshDir = process.env.DSH_INSTALL_DIR
    || '/root/.local/share/dsh-upgrade-030/lib/node_modules/@deepseek-ai/dsh'
  const appBootDir = path.join(path.dirname(dshDir), 'dsh-app-boot')
  const candidates = [
    appBootDir,
    path.join(dshDir, 'node_modules/@deepseek-ai/dsh-app-boot'),
  ]
  const resolvedAppBoot = candidates.find((dir) => fs.existsSync(path.join(dir, 'lib/index.js')))
  assert.ok(resolvedAppBoot, 'dsh-app-boot must be resolvable from the installed DSH')
  const { evaluatePluginCompatibility } = await import(pathToFileURL(path.join(resolvedAppBoot, 'lib/index.js')).href)

  for (const version of ['0.3.0-rc.2', '0.3.0', '0.4.0-rc.1', '0.4.0', '0.5.0-rc.1', '0.5.0']) {
    assert.equal(evaluatePluginCompatibility(manifest, {}, version), undefined, `DSH ${version} must be accepted`)
  }
  for (const version of ['0.2.1-rc.2', '0.3.0-rc.1']) {
    const issue = evaluatePluginCompatibility(manifest, {}, version)
    assert.ok(issue, `DSH ${version} must be rejected`)
    assert.equal(issue.requirements['engines.dsh'], manifest.engines.dsh)
  }
  assert.match(manifest.repository.url, /SakurajimMai\/dsh-novel-engine/)
})

test('isolated DSH host registers plugin, executes all 9 native tools, skills, and system-prompt with 0 Python calls', (t) => {
  const candidates = []
  if (process.env.DSH_INSTALL_DIR) candidates.push(process.env.DSH_INSTALL_DIR)
  if (process.env.DSH_RUNTIME_DIR) {
    candidates.push(path.join(process.env.DSH_RUNTIME_DIR, 'node_modules/@deepseek-ai/dsh'))
  }
  candidates.push('/root/.local/share/dsh-upgrade-030/lib/node_modules/@deepseek-ai/dsh')
  const installDir = candidates.find((dir) => (
    fs.existsSync(path.join(dir, 'lib/profile-boot.js'))
    && fs.existsSync(path.join(dir, 'node_modules/@deepseek-ai/dsh-launch-environment/lib/index.js'))
  ))
  if (!installDir) {
    t.skip('Local DSH installation not found; skipping isolated host integration test')
    return
  }

  const profileBoot = path.join(installDir, 'lib/profile-boot.js')
  const launchEnvMod = path.join(installDir, 'node_modules/@deepseek-ai/dsh-launch-environment/lib/index.js')
  const dshNode = process.env.DSH_NODE_BIN || process.execPath
  const tmpDir = makeTempDir('novel-dsh-iso-')

  try {
    const isoHome = path.join(tmpDir, 'dsh-home')
    const dataDir = path.join(tmpDir, 'novel-lib')
    const profileDir = path.join(isoHome, 'profiles', 'test-novel-pure-node')
    fs.mkdirSync(profileDir, { recursive: true })
    fs.writeFileSync(path.join(profileDir, 'package.json'), JSON.stringify({
      name: 'dsh-profile-test-novel-pure-node',
      private: true,
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base'] } },
    }, null, 2))

    // Block python3 on PATH with a trap script to prove ZERO Python invocations occur
    const fakeBin = path.join(tmpDir, 'fake-bin')
    fs.mkdirSync(fakeBin, { recursive: true })
    const pyTrap = path.join(fakeBin, 'python3')
    fs.writeFileSync(pyTrap, '#!/bin/sh\necho "PYTHON MUST NOT BE CALLED" >&2\nexit 99\n', { mode: 0o755 })

    const verifyScript = `
import assert from 'node:assert/strict'
import { runProfile } from ${JSON.stringify(pathToFileURL(profileBoot).href)}
import { createLaunchEnvironmentSnapshot } from ${JSON.stringify(pathToFileURL(launchEnvMod).href)}
import * as novelPlugin from ${JSON.stringify(pathToFileURL(path.join(ROOT_DIR, 'dsh/index.js')).href)}

const environment = createLaunchEnvironmentSnapshot([{ source: 'process', values: { ...process.env } }])
const { ctx } = await runProfile({ environment, profile: 'test-novel-pure-node', patchFiles: [], args: [] })
const fork = ctx.plugin(novelPlugin, { dataDir: ${JSON.stringify(dataDir)} })
try {
  await new Promise((resolve) => setTimeout(resolve, 50))
  const novelTools = ctx.tools.getAll().map((t) => t.name).filter((n) => n.startsWith('novel_'))
  assert.deepEqual(novelTools, ${JSON.stringify([...TOOL_NAMES])})

  const ac = new AbortController()
  const runTool = async (id, name, args) => {
    const batch = await ctx.tools.execute({
      calls: [{ type: 'tool-call', id, name, arguments: args }],
      signal: ac.signal,
    })
    return batch.results[0].result
  }

  const created = await runTool('t1', 'novel_books', { action: 'create', args: { title: '纯节点宿主验收', genre: '科幻' } })
  assert.equal(created.isError, false)
  assert.equal(created.value.ok, true)
  const bookId = created.value.data.book.meta.id

  const saved = await runTool('t2', 'novel_chapters', { action: 'save', args: { title: '第一章', text: '星舰点火起飞。' } })
  assert.equal(saved.isError, false)
  assert.equal(saved.value.ok, true)
  const chId = saved.value.data.chapter.id

  const outRes = await runTool('t3', 'novel_outline', { action: 'save', args: { type: 'outline', title: '卷一', text: '启航' } })
  assert.equal(outRes.isError, false)

  const worldRes = await runTool('t4', 'novel_world', { action: 'save', args: { type: 'character', title: '林船长', text: '果断' } })
  assert.equal(worldRes.isError, false)

  const memRes = await runTool('t5', 'novel_memory', { action: 'save_md', args: { text: '- 飞船名：星穹号' } })
  assert.equal(memRes.isError, false)

  const revRes = await runTool('t6', 'novel_review', { action: 'review', args: { chapterId: chId } })
  assert.equal(revRes.isError, false)
  assert.equal(revRes.value.ok, true)

  if (ctx.get('skills')) {
    const skillNames = (await ctx.skills.list()).map((s) => s.name)
    for (const expected of ['novel-writing', 'novel-planning', 'novel-world', 'novel-review', 'novel-memory']) {
      assert.ok(skillNames.includes(expected), 'missing bundled skill: ' + expected)
    }
  }

  if (ctx.get('systemPrompt')) {
    const assembly = await ctx.systemPrompt.assemble({})
    const novelSec = assembly.sections.find((s) => s.name === 'novel-engine:active-book')
    assert.ok(novelSec, 'expected novel-engine:active-book prompt section')
    assert.match(novelSec.text, /纯节点宿主验收/)
    assert.match(novelSec.text, /星穹号/)
    assert.doesNotMatch(novelSec.text, /星舰点火起飞/)
  }

  await fork.dispose()
  const afterDispose = ctx.tools.getAll().map((t) => t.name).filter((n) => n.startsWith('novel_'))
  assert.deepEqual(afterDispose, [])
} finally {
  try { await fork.dispose() } catch {}
  await ctx.fiber.dispose().catch(() => {})
}
`
    const run = spawnSync(dshNode, ['--input-type=module', '-e', verifyScript], {
      cwd: tmpDir,
      env: {
        ...process.env,
        DSH_HOME: isoHome,
        NOVEL_DATA_DIR: dataDir,
        PATH: `${fakeBin}${path.delimiter}${path.dirname(dshNode)}${path.delimiter}${process.env.PATH || ''}`,
      },
      encoding: 'utf8',
    })
    assert.equal(run.status, 0, `Isolated DSH host test failed:\nSTDOUT:\n${run.stdout}\nSTDERR:\n${run.stderr}`)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})
