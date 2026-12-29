import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { createNovelService } from '../dsh/core/service.js'
import { createNovelSlashCommands, NOVEL_SLASH_COMMAND_NAMES } from '../dsh/commands.js'
import * as plugin from '../dsh/index.js'

const HUMAN = { kind: 'human', confirm: true }
const SESSION = 'slash-session-1'

function makeTmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'novel-cmd-'))
}

function makeRunner(responses) {
  const queue = [...responses]
  const calls = []
  const runner = async (req) => {
    calls.push(req)
    const next = queue.shift()
    if (next instanceof Error) throw next
    return { text: next ?? '默认讨论回复。', provider: 'mock', model: 'mock-model', usage: { inputTokens: 1, outputTokens: 2, totalTokens: 3 } }
  }
  runner.calls = calls
  return runner
}

async function invoke(commands, name, rawInput = '') {
  const cmd = commands.find((c) => c.name === name)
  assert.ok(cmd, `missing command /${name}`)
  return cmd.handler({ agent: { id: SESSION }, rawInput, attachments: [], signal: new AbortController().signal })
}

test('slash command catalog: unique valid names, bilingual descriptions, registration through plugin apply', async () => {
  assert.equal(NOVEL_SLASH_COMMAND_NAMES.length, 21)
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const commands = createNovelSlashCommands({ service: svc })
    assert.equal(commands.length, 21)
    assert.deepEqual(commands.map((c) => c.name), [...NOVEL_SLASH_COMMAND_NAMES])
    for (const c of commands) {
      assert.match(c.name, /^[a-z][a-z0-9_-]*$/)
      assert.ok(c.description.length > 8)
      assert.match(c.description, /[\u4e00-\u9fff]/)
      assert.equal(typeof c.handler, 'function')
    }
    assert.equal(new Set(commands.map((c) => c.name)).size, commands.length)

    // plugin.apply wires the commands service when present
    const registered = new Map()
    const mockCtx = {
      tools: { register() { return () => {} } },
      commands: { register(def) { registered.set(def.name, def); return () => registered.delete(def.name) } },
      effect(fn) { return fn() },
      inject(deps, cb) { cb(mockCtx) },
    }
    plugin.apply(mockCtx, { dataDir: path.join(tmp, 'lib2') })
    assert.deepEqual([...registered.keys()].sort(), [...NOVEL_SLASH_COMMAND_NAMES].sort())
    assert.equal(registered.get('novel-discuss').name, 'novel-discuss')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('slash commands: help, books focus, discussion/AI outline, proposal candidates, roundtable and author-gate safety', async () => {
  const tmp = makeTmp()
  try {
    const runner = makeRunner([
      '建议从殡仪馆的一盏孤灯切入，让主角在雨夜中发现第一处矛盾。', // discussion.send ideation #1
      '继续讨论回复：主角动机可以先隐藏，再用旧照片逐步揭露。', // discussion.send ideation #2
      '新方向回复：也可以从殡仪馆的旧唱片切入。', // discussion.send ideation new
      '三卷结构建议：第一卷建立殡仪馆规则，第二卷揭开旧案，第三卷收束真相。', // discussion.send outline
      '{"summary":"三卷规划","changes":[{"action":"add","type":"volume","title":"第一卷 雨夜","text":"建立规则","volume":1,"order":1}]}', // discussion.proposal outline
      '审稿视角：开篇信息密度略高，建议先保留一个悬念。', // roundtable 审稿
      '规划视角：第一卷可在第 8 章设置第一次回收。', // roundtable 规划
    ])
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), llmRunner: runner })
    const commands = createNovelSlashCommands({ service: svc })

    const b1 = (await svc.dispatch({ action: 'book.create', args: { title: '雨夜殡仪馆', genre: '悬疑' }, sessionId: SESSION }, HUMAN)).data.book.meta.id
    const b2 = (await svc.dispatch({ action: 'book.create', args: { title: '第二本作品', genre: '科幻' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'book.focus', args: { bookId: b1 }, sessionId: SESSION }, HUMAN)
    await svc.dispatch({ action: 'chapter.save', args: { bookId: b1, chapterId: 'ch_1', title: '第一章 雨夜', text: '殡仪馆的灯亮着。她推门而入。', volume: 1, order: 1 } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'out_1', type: 'outline', title: '第一章章纲', text: '主角进入殡仪馆。', volume: 1, order: 1, refs: ['ch_1'] } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'char_1', type: 'character', title: '林青', text: '殡仪馆化妆师', fields: { role: '主角', motivation: '寻找母亲死亡真相' } } }, HUMAN)

    // Help
    const help = await invoke(commands, 'novel')
    assert.equal(help.kind, 'success')
    assert.match(help.text, /剧情讨论/)
    assert.match(help.text, /\/novel-discuss/)
    assert.match(help.text, /\/novel-outline/)
    assert.match(help.text, /雨夜殡仪馆/)

    // Books list & focus by index
    const list = await invoke(commands, 'novel-books', '')
    assert.equal(list.kind, 'success')
    assert.match(list.text, /雨夜殡仪馆/)
    assert.match(list.text, /第二本作品/)
    assert.match(list.text, /当前聚焦/)
    const focus = await invoke(commands, 'novel-books', `focus 2`)
    assert.equal(focus.kind, 'success', focus.text)
    assert.match(focus.text, /第二本作品/)
    // focus back by book ID
    assert.equal((await invoke(commands, 'novel-books', `focus ${b1}`)).kind, 'success')
    const noMatch = await invoke(commands, 'novel-books', 'focus 不存在的书')
    assert.equal(noMatch.kind, 'error')

    // Ideation discussion through AI
    const discuss = await invoke(commands, 'novel-discuss', '我只有一个画面：雨夜殡仪馆')
    assert.equal(discuss.kind, 'success', discuss.text)
    assert.match(discuss.text, /剧情讨论/)
    assert.match(discuss.text, /殡仪馆的一盏孤灯/)
    assert.match(discuss.text, /\/novel-propose ideation/)
    assert.match(runner.calls[0].messages[0].content[0].text, /我只有一个画面/)
    // Existing thread is reused on next send
    const discuss2 = await invoke(commands, 'novel-discuss', '继续聊主角动机')
    assert.equal(discuss2.kind, 'success', discuss2.text)
    assert.match(discuss2.text, /继续讨论回复/)
    const threads = (await svc.dispatch({ action: 'discussion.threads', args: { bookId: b1 } }, HUMAN)).data.threads
    assert.equal(threads.filter((t) => t.kind === 'ideation').length, 1)
    // new prefix creates a separate thread
    const discussNew = await invoke(commands, 'novel-discuss', 'new 换个方向重新想')
    assert.equal(discussNew.kind, 'success', discussNew.text)
    assert.match(discussNew.text, /换个方向重新想/)
    const threadsAfter = (await svc.dispatch({ action: 'discussion.threads', args: { bookId: b1 } }, HUMAN)).data.threads
    assert.equal(threadsAfter.filter((t) => t.kind === 'ideation').length, 2)

    // Outline list and AI outline discussion
    const outlineList = await invoke(commands, 'novel-outline', '')
    assert.equal(outlineList.kind, 'success')
    assert.match(outlineList.text, /第一章章纲/)
    assert.match(outlineList.text, /第一章 雨夜/)
    const outlineTalk = await invoke(commands, 'novel-outline', '帮我规划三卷结构')
    assert.equal(outlineTalk.kind, 'success', outlineTalk.text)
    assert.match(outlineTalk.text, /大纲讨论/)
    assert.match(outlineTalk.text, /三卷结构建议/)
    assert.doesNotMatch(outlineTalk.text, /角色=\S+ 名称=/)

    // Structured outline proposal is stored in the thread as candidate only (no formal changes)
    const recordsBefore = (await svc.dispatch({ action: 'workbench.view', args: { bookId: b1 } }, HUMAN)).data.book.records.length
    const propose = await invoke(commands, 'novel-propose', 'outline')
    assert.equal(propose.kind, 'success', propose.text)
    assert.match(propose.text, /大纲候选方案/)
    assert.match(propose.text, /尚未应用/)
    assert.match(propose.text, /第一卷 雨夜/)
    const recordsAfter = (await svc.dispatch({ action: 'workbench.view', args: { bookId: b1 } }, HUMAN)).data.book.records.length
    assert.equal(recordsAfter, recordsBefore, 'proposal must not apply formal records')
    const outlineThreads = (await svc.dispatch({ action: 'discussion.threads', args: { bookId: b1 } }, HUMAN)).data.threads
    const outlineThread = outlineThreads.find((t) => t.kind === 'outline')
    assert.equal(outlineThread.hasProposal, true)
    // Apply gate: slash-command actor is human confirm:false and cannot apply
    const applyViaService = await svc.dispatch({ action: 'discussion.apply', args: { threadId: outlineThread.id, bookId: b1 } }, { kind: 'human', confirm: false, sessionId: SESSION })
    assert.equal(applyViaService.ok, false)
    assert.equal(applyViaService.code, 'CONFIRMATION_REQUIRED')

    // Roundtable
    const roundtable = await invoke(commands, 'novel-roundtable', '大纲 请评估第一卷结构')
    assert.equal(roundtable.kind, 'success', roundtable.text)
    assert.match(roundtable.text, /多智能体圆桌/)
    assert.match(roundtable.text, /审稿视角/)
    assert.match(roundtable.text, /规划视角/)
    assert.match(roundtable.text, /不改正式稿/)

    // Character / world / outline / write / review / context / search / templates / samples
    const characters = await invoke(commands, 'novel-characters', '')
    assert.equal(characters.kind, 'success')
    assert.match(characters.text, /林青/)
    const charDetail = await invoke(commands, 'novel-characters', '林青')
    assert.match(charDetail.text, /寻找母亲死亡真相/)
    const worldEmpty = await invoke(commands, 'novel-world', '')
    assert.equal(worldEmpty.kind, 'success')
    assert.match(worldEmpty.text, /还没有世界观记录/)
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'rule_1', type: 'rule', title: '殡仪馆只在午夜开门', text: '规则内容' } }, HUMAN)
    assert.match((await invoke(commands, 'novel-world', '')).text, /殡仪馆只在午夜开门/)
    assert.match((await invoke(commands, 'novel-world', '午夜')).text, /规则内容/)
    const timeline = await invoke(commands, 'novel-timeline', '')
    assert.equal(timeline.kind, 'success')
    const foreshadow = await invoke(commands, 'novel-foreshadow', '')
    assert.equal(foreshadow.kind, 'success')
    assert.match(foreshadow.text, /伏笔看板/)
    const logic = await invoke(commands, 'novel-logic', '')
    assert.equal(logic.kind, 'success')
    assert.match(logic.text, /逻辑关系图/)
    const canvas = await invoke(commands, 'novel-canvas', '')
    assert.equal(canvas.kind, 'success')
    assert.match(canvas.text, /故事画布/)
    const variables = await invoke(commands, 'novel-variables', '')
    assert.equal(variables.kind, 'success')
    assert.match(variables.text, /未启用/)
    const write = await invoke(commands, 'novel-write', '')
    assert.equal(write.kind, 'success', write.text)
    assert.match(write.text, /写作向导/)
    assert.match(write.text, /第一章 雨夜/)
    const review = await invoke(commands, 'novel-review', '')
    assert.equal(review.kind, 'success', review.text)
    assert.match(review.text, /一致性审稿/)
    const context = await invoke(commands, 'novel-context', '')
    assert.equal(context.kind, 'success', context.text)
    assert.match(context.text, /写作上下文包/)
    assert.match(context.text, /第一章章纲|主要角色档案/)
    const search = await invoke(commands, 'novel-search', '殡仪馆')
    assert.equal(search.kind, 'success', search.text)
    assert.match(search.text, /命中/)
    assert.equal((await invoke(commands, 'novel-search', '')).kind, 'error')
    const templates = await invoke(commands, 'novel-templates', '')
    assert.equal(templates.kind, 'success')
    assert.match(templates.text, /题材模板/)
    const samples = await invoke(commands, 'novel-samples', '')
    assert.equal(samples.kind, 'success')
    assert.match(samples.text, /跨书样本/)
    const badSamples = await invoke(commands, 'novel-samples', '不存在的类型')
    assert.equal(badSamples.kind, 'error')

    // No focused book: commands requiring a book error cleanly
    await svc.dispatch({ action: 'book.focus', args: { bookId: null }, sessionId: SESSION }, HUMAN)
    const noBook = await invoke(commands, 'novel-outline', '')
    assert.equal(noBook.kind, 'error')
    assert.match(noBook.text, /尚未聚焦作品/)
    // Ideation works without a focused book but never writes official data
    const globalDiscuss = await invoke(commands, 'novel-discuss', '先不选书，只聊一个想法')
    assert.equal(globalDiscuss.kind, 'success', globalDiscuss.text)
    assert.match(globalDiscuss.text, /剧情讨论/)
    // Unknown/unavailable model surfaces a clean error result
    const svcNoModel = createNovelService({ dataDir: path.join(tmp, 'lib2') })
    const cmds2 = createNovelSlashCommands({ service: svcNoModel })
    await svcNoModel.dispatch({ action: 'book.create', args: { title: '无模型' }, sessionId: SESSION }, HUMAN)
    const noModel = await invoke(cmds2, 'novel-discuss', '聊聊')
    assert.equal(noModel.kind, 'error')
    assert.match(noModel.text, /MODEL_UNAVAILABLE|模型/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('slash commands: novel-market scan/analyze/trends/save/brief and novel-illustrate generation', async () => {
  const tmp = makeTmp()
  try {
    const { default: fsPromises } = await import('node:fs/promises')
    const reportJson = JSON.stringify({
      summary: '悬疑题材在选中作品中出现，差异化机会在殡葬职业视角。',
      signals: [
        { type: 'genre', name: '殡葬悬疑', summary: '殡仪馆切入的悬疑故事', heat: 'high', crowding: 'medium', evidence: ['雨夜殡仪馆'], trend: '当前高频' },
        { type: 'differentiation', name: '殡葬职业 × 旧案', summary: '职业细节与旧案调查结合', heat: 'medium', crowding: 'low', evidence: ['雨夜殡仪馆', '雾港旧案'] },
      ],
      productionFoundation: { genre: '悬疑', progression: '案件推进', notes: '建议' },
    })
    const briefJson = JSON.stringify({ premise: '殡仪馆化妆师发现无名遗体与母亲旧案有关。', goldenFinger: '尸体细节观察力', coreSellingPoints: ['殡葬细节', '旧案'], first30Promise: '前30章揭开旧案一角', genre: '悬疑', targetAudience: '悬疑读者', progression: '案件推进', titleCandidates: ['雨夜殡仪馆', '无声遗容'] })
    const runner = makeRunner([reportJson, briefJson])
    const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    const imageCalls = []
    const fetchImpl = async (url, options = {}) => {
      const u = String(url)
      if (u.endsWith('/images/generations')) {
        imageCalls.push({ url: u, body: options.body ? JSON.parse(options.body) : null })
        return Response.json({ data: [{ b64_json: PNG_B64 }] })
      }
      if (u === 'https://fanqienovel.com/rank' || u === 'https://fanqienovel.com/rank/1_1') {
        return new Response('<div class="rank-book-item"><div class="book-item-index"><h1>1</h1></div><div class="title"><a href="/page/1001">雨夜殡仪馆</a></div><div class="desc abstract">【悬疑+推理】简介</div><div class="author"><span>作者甲</span></div><div class="book-item-footer">连载中 · 在读10万</div></div></main>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
      }
      if (u.startsWith('https://m.qidian.com/rank/')) {
        return new Response('<a href="//m.qidian.com/book/20001/"><h2 title="新书榜第1位">港城夜航</h2><p class="subTitle">作者乙 · 悬疑 · 月票1000</p></a>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
      }
      if (u.startsWith('https://m.jjwxc.net/rank/naturalmore/')) {
        return new Response('<ul><li><a href="/book2/30001">长夜将明</a></li></ul>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
      }
      return new Response('not found', { status: 404 })
    }
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), fetchImpl, llmRunner: runner })
    svc.setImageRuntime({
      resolveCredential: async (ref) => (ref === 'OPENAI_API_KEY' ? 'sk-test-key-123456' : ''),
      describeCredential: async (ref) => ({ configured: ref === 'OPENAI_API_KEY', source: 'store', writable: true }),
      fetchImpl,
    })
    const commands = createNovelSlashCommands({ service: svc })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '新书', genre: '悬疑' }, sessionId: SESSION }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'book.focus', args: { bookId }, sessionId: SESSION }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'char_1', type: 'character', title: '林青', fields: { role: '主角', appearance: '黑色短发' } } }, HUMAN)

    // status before scan
    const before = await invoke(commands, 'novel-market', '')
    assert.equal(before.kind, 'success', before.text)
    assert.match(before.text, /还没有榜单快照/)
    assert.equal((await invoke(commands, 'novel-market', 'analyze')).kind, 'error')

    // scan
    const scan = await invoke(commands, 'novel-market', 'scan')
    assert.equal(scan.kind, 'success', scan.text)
    assert.match(scan.text, /扫榜完成/)
    assert.match(scan.text, /番茄小说/)
    assert.match(scan.text, /起点中文网/)
    assert.match(scan.text, /晋江文学城/)
    assert.equal(runner.calls.length, 0)

    // trends (first scan: current high frequency)
    const trends = await invoke(commands, 'novel-market', 'trends')
    assert.equal(trends.kind, 'success', trends.text)
    assert.match(trends.text, /首次扫榜/)

    // analyze default selection
    const analyzed = await invoke(commands, 'novel-market', 'analyze')
    assert.equal(analyzed.kind, 'success', analyzed.text)
    assert.match(analyzed.text, /热门题材分析/)
    assert.match(analyzed.text, /殡葬悬疑/)
    assert.match(analyzed.text, /差异化机会/)
    assert.match(runner.calls[0].messages[0].content[0].text, /雨夜殡仪馆/)

    // save favorites via explicit author slash command
    const saved = await invoke(commands, 'novel-market', 'save 1 2')
    assert.equal(saved.kind, 'success', saved.text)
    assert.match(saved.text, /已收藏 2 条/)
    const savedList = await invoke(commands, 'novel-market', 'saved')
    assert.match(savedList.text, /殡葬悬疑/)
    assert.match(savedList.text, /差异化机会/)

    // brief creation as author suggestion
    const brief = await invoke(commands, 'novel-market', 'brief 1 2')
    assert.equal(brief.kind, 'success', brief.text)
    assert.match(brief.text, /市场选题建议/)
    assert.match(brief.text, /殡仪馆化妆师/)
    const records = (await svc.dispatch({ action: 'workbench.view', args: { bookId } }, HUMAN)).data.book.records
    assert.ok(records.some((r) => r.type === 'brief' && r.fields?.source === 'market_radar' && r.fields?.suggestion === true))

    // status now shows report and favorites
    const status = await invoke(commands, 'novel-market', 'status')
    assert.match(status.text, /最新报告/)
    assert.match(status.text, /收藏：2 条/)

    // illustrate providers / list / character generation
    const providers = await invoke(commands, 'novel-illustrate', 'providers')
    assert.equal(providers.kind, 'success', providers.text)
    assert.match(providers.text, /OpenAI Images/)
    const emptyList = await invoke(commands, 'novel-illustrate', 'list')
    assert.match(emptyList.text, /还没有插画/)
    const gen = await invoke(commands, 'novel-illustrate', 'character 林青 anime 雨夜，冷色调')
    assert.equal(gen.kind, 'success', gen.text)
    assert.match(gen.text, /插画已生成/)
    assert.equal(imageCalls.length, 1)
    assert.match(imageCalls[0].body.prompt, /林青/)
    assert.match(imageCalls[0].body.prompt, /黑色短发/)
    assert.match(imageCalls[0].body.prompt, /雨夜，冷色调/)
    assert.match(imageCalls[0].body.prompt, /日系动漫/)
    const list = await invoke(commands, 'novel-illustrate', 'list')
    assert.match(list.text, /林青/)
    const bad = await invoke(commands, 'novel-illustrate', 'character 不存在')
    assert.equal(bad.kind, 'error')
    const help = await invoke(commands, 'novel-illustrate', '')
    assert.match(help.text, /插画工坊命令/)
    const marketHelp = await invoke(commands, 'novel')
    assert.match(marketHelp.text, /\/novel-market/)
    assert.match(marketHelp.text, /\/novel-illustrate/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
