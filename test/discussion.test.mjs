import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { createNovelService } from '../dsh/core/service.js'

const HUMAN = { kind: 'human', confirm: true }
const AGENT = { kind: 'agent', confirm: false, sessionId: 'agent-discussion' }

function makeTmp(prefix = 'novel-discussion-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

function makeLlmRunner(responses = []) {
  const queue = [...responses]
  const calls = []
  const runner = async (request) => {
    calls.push(request)
    const next = queue.shift()
    if (next instanceof Error) throw next
    if (typeof next === 'function') return next(request)
    return {
      text: next ?? '',
      provider: 'mock-provider',
      model: 'mock-model',
      usage: { inputTokens: 12, outputTokens: 34, totalTokens: 46 },
    }
  }
  runner.calls = calls
  runner.queue = queue
  return runner
}

const SAMPLE_IDEATION_JSON = `\`\`\`json
{
  "chosenTitle": "听尸人",
  "titleCandidates": ["听尸人", "最后一句话"],
  "premise": "能听见死者最后一句话的殡仪馆化妆师，在一具无名尸的记忆里听见了自己的名字。",
  "genre": "都市悬疑",
  "audience": "喜欢强悬疑与情感反转的读者",
  "themes": ["真相与记忆", "与死者告别"],
  "coreConflict": "主角越接近真相，越发现自己可能就是下一具无名尸。",
  "protagonist": {
    "name": "沈默",
    "role": "殡仪馆化妆师",
    "motivation": "找出母亲死亡真相",
    "growth": "从逃避能力到主动承担",
    "personality": "克制、敏锐",
    "backstory": "童年时第一次听见死者遗言"
  },
  "characters": [
    { "name": "林夏", "role": "刑警", "motivation": "追查连环失踪案", "growth": "学会相信直觉之外的人" }
  ],
  "world": [
    { "type": "rule", "title": "遗言回响", "text": "只有触碰遗体时才能听见最后一句遗言。" },
    { "type": "place", "title": "北岸殡仪馆", "text": "故事主要发生地。" }
  ],
  "volumes": [
    { "title": "第一卷 无名尸", "conflict": "无名尸与主角同名", "turn": "遗言指向殡仪馆旧案", "order": 1 },
    { "title": "第二卷 回声", "conflict": "证据被系统性销毁", "turn": "主角发现自己也被监听", "order": 2 }
  ],
  "chapters": [
    { "title": "第一章 最后一句话", "volume": 1, "order": 1, "goal": "展示能力与规则", "conflict": "无名尸开口", "hook": "遗言喊出主角名字" },
    { "title": "第二章 空白的档案", "volume": 1, "order": 2, "goal": "调查无名尸身份", "conflict": "档案被封锁", "hook": "母亲旧照片出现" }
  ],
  "foreshadowing": [
    { "title": "母亲留下的录音", "text": "第一卷埋设，第二卷回收", "importance": "high" }
  ]
}
\`\`\``

const SAMPLE_OUTLINE_JSON = JSON.stringify({
  summary: '加强第一卷反转并新增关键角色',
  changes: [
    { action: 'update', type: 'outline', id: 'out_1', title: '第一章 雨夜来客', text: '主角在雨夜第一次听见遗言，并发现无名尸与自己同名。' },
    { action: 'add', type: 'character', title: '陈砚', text: '殡仪馆老馆长，知道旧案真相。', fields: { role: '知情者', motivation: '保护主角' } },
    { action: 'delete', type: 'note', id: 'note_old' }
  ],
})

test('AI ideation discussion: chat, structured proposal, author confirm, and creating a new book', async () => {
  const tmp = makeTmp()
  try {
    const runner = makeLlmRunner([
      '这个画面很有力量。先不急着起书名，我想先确认三点：主角为什么能听见遗言？她最怕失去什么？无名尸为什么喊出她的名字？',
      SAMPLE_IDEATION_JSON,
    ])
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), llmRunner: runner })

    const empty = await svc.dispatch({ action: 'discussion.threads', args: {} }, HUMAN)
    assert.equal(empty.ok, true)
    assert.equal(empty.data.threads.length, 0)

    const created = await svc.dispatch({
      action: 'discussion.create',
      args: { kind: 'ideation', title: '殡仪馆化妆师的想法' },
    }, HUMAN)
    assert.equal(created.ok, true)
    const threadId = created.data.thread.id

    const sent = await svc.dispatch({
      action: 'discussion.send',
      args: { threadId, message: '我只有一个画面：殡仪馆化妆师能听见死者最后一句话，而一具无名尸喊出了她的名字。先别起名，我想先聊聊。' },
    }, HUMAN)
    assert.equal(sent.ok, true, JSON.stringify(sent))
    assert.equal(sent.data.thread.messages.length, 2)
    assert.equal(sent.data.thread.messages[0].role, 'user')
    assert.equal(sent.data.thread.messages[1].role, 'assistant')
    assert.match(sent.data.thread.messages[1].content, /先不急着起书名/)
    assert.equal(sent.data.thread.messages[1].meta.model, 'mock-model')
    assert.match(runner.calls[0].system, /不要一上来就替作者定书名/)
    assert.match(runner.calls[0].messages[0].content[0].text, /先别起名/)

    const proposal = await svc.dispatch({ action: 'discussion.proposal', args: { threadId } }, HUMAN)
    assert.equal(proposal.ok, true, JSON.stringify(proposal))
    assert.equal(proposal.data.proposal.kind, 'ideation')
    assert.equal(proposal.data.proposal.data.chosenTitle, '听尸人')
    assert.equal(proposal.data.proposal.data.characters.length, 2)
    assert.equal(proposal.data.proposal.data.volumes.length, 2)
    assert.equal(proposal.data.proposal.data.chapters.length, 2)
    assert.equal(proposal.data.proposal.data.world.length, 2)
    assert.equal(proposal.data.thread.proposal.id, proposal.data.proposal.id)
    assert.match(runner.calls[1].messages[0].content[0].text, /只输出一个合法 JSON 对象/)

    // Agent cannot apply proposal without author confirmation
    const agentApply = await svc.dispatch({ action: 'discussion.apply', args: { threadId } }, AGENT)
    assert.equal(agentApply.ok, false)
    assert.equal(agentApply.code, 'CONFIRMATION_REQUIRED')

    // Author applies with an edited title: creates a new book and writes structured records
    const applied = await svc.dispatch({
      action: 'discussion.apply',
      args: { threadId, title: '听尸人（作者定名）' },
    }, HUMAN)
    assert.equal(applied.ok, true, JSON.stringify(applied))
    assert.ok(applied.data.bookId)
    assert.equal(applied.data.book.meta.title, '听尸人（作者定名）')
    assert.ok(applied.data.appliedCount >= 8)
    const bookId = applied.data.bookId
    const records = await svc.store.readRecords(bookId)
    const types = Object.values(records).map((r) => r.type)
    assert.ok(types.includes('brief'))
    assert.ok(types.includes('idea'))
    assert.ok(types.includes('character'))
    assert.ok(types.includes('rule'))
    assert.ok(types.includes('place'))
    assert.ok(types.includes('volume'))
    assert.ok(types.includes('outline'))
    assert.ok(types.includes('thread'))
    const brief = records.brief_discussion
    assert.ok(brief)
    assert.equal(brief.fields.suggestion, false)
    assert.equal(brief.fields.confirmedBy, 'human')
    assert.equal(records.idea_discussion.title, '故事构思：听尸人（作者定名）')
    const outlines = Object.values(records).filter((r) => r.type === 'outline')
    assert.equal(outlines.length, 2)
    assert.equal(outlines.find((r) => r.title === '第一章 最后一句话').volume, 1)
    assert.equal(outlines.find((r) => r.title === '第二章 空白的档案').order, 2)

    const threads = await svc.dispatch({ action: 'discussion.threads', args: { bookId } }, HUMAN)
    assert.equal(threads.data.threads.length, 1)
    assert.equal(threads.data.threads[0].bookId, bookId)
    assert.equal(threads.data.threads[0].appliedBookId, bookId)
    assert.equal(threads.data.threads[0].hasProposal, true)

    // Threads can be deleted only by the author
    const agentDelete = await svc.dispatch({ action: 'discussion.delete', args: { threadId } }, AGENT)
    assert.equal(agentDelete.ok, false)
    assert.equal(agentDelete.code, 'CONFIRMATION_REQUIRED')
    const deleted = await svc.dispatch({ action: 'discussion.delete', args: { threadId } }, HUMAN)
    assert.equal(deleted.ok, true)
    const after = await svc.dispatch({ action: 'discussion.threads', args: {} }, HUMAN)
    assert.equal(after.data.threads.length, 0)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('outline discussion: reads current outline, produces revision suggestions, rejects stale baseline, and applies changes', async () => {
  const tmp = makeTmp()
  try {
    const runner = makeLlmRunner([
      '当前第一卷节奏偏慢，建议让第一章提前抛出同名悬念，并加入老馆长这个知情者。',
      SAMPLE_OUTLINE_JSON,
      SAMPLE_OUTLINE_JSON,
    ])
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), llmRunner: runner })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '大纲讨论测试', genre: '悬疑' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'vol_1', type: 'volume', title: '第一卷 雨夜', text: '主角卷入旧案。', order: 1 } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'out_1', type: 'outline', title: '第一章 旧稿', text: '主角收到神秘来信。', volume: 1, order: 1, fields: { hook: '旧钩子' } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'note_old', type: 'note', title: '临时备注', text: '稍后删除' } }, HUMAN)
    const baseState = await svc.store.readBookState(bookId)
    const baseRevision = baseState.revision

    const created = await svc.dispatch({ action: 'discussion.create', args: { kind: 'outline', bookId, title: '第一卷大纲讨论' } }, HUMAN)
    const threadId = created.data.thread.id
    const sent = await svc.dispatch({
      action: 'discussion.send',
      args: { threadId, message: '我觉得第一卷节奏太慢，主角动机也不够强，怎么调整？' },
    }, HUMAN)
    assert.equal(sent.ok, true, JSON.stringify(sent))
    assert.match(runner.calls[0].system, /大纲策划编辑/)
    assert.match(runner.calls[0].messages[0].content[0].text, /\[卷纲:vol_1\]/)
    assert.match(runner.calls[0].messages[0].content[0].text, /\[章纲:out_1\]/)
    assert.match(runner.calls[0].messages[0].content[0].text, /\[备注:note_old\]/)

    const proposal1 = await svc.dispatch({ action: 'discussion.proposal', args: { threadId, bookId } }, HUMAN)
    assert.equal(proposal1.ok, true, JSON.stringify(proposal1))
    assert.equal(proposal1.data.proposal.kind, 'outline')
    assert.equal(proposal1.data.proposal.baseRevision, baseRevision)
    assert.equal(proposal1.data.proposal.data.changes.length, 3)
    assert.match(runner.calls[1].messages[0].content[0].text, /update 与 delete 必须填写作品资料中出现过的现有记录 id/)

    // Author edits the outline after proposal generation: applying the stale proposal must fail
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'out_1', type: 'outline', title: '第一章 旧稿（作者手改）', text: '作者手动修改。', volume: 1, order: 1 } }, HUMAN)
    const stale = await svc.dispatch({ action: 'discussion.apply', args: { threadId, bookId } }, HUMAN)
    assert.equal(stale.ok, false)
    assert.equal(stale.code, 'STALE_PROPOSAL')

    // Regenerate from latest baseline and apply
    const proposal2 = await svc.dispatch({ action: 'discussion.proposal', args: { threadId, bookId } }, HUMAN)
    assert.equal(proposal2.ok, true, JSON.stringify(proposal2))
    const applied = await svc.dispatch({ action: 'discussion.apply', args: { threadId, bookId } }, HUMAN)
    assert.equal(applied.ok, true, JSON.stringify(applied))
    assert.equal(applied.data.appliedCount, 3)
    const records = await svc.store.readRecords(bookId)
    assert.equal(records.out_1.title, '第一章 雨夜来客')
    assert.match(records.out_1.text, /同名/)
    assert.equal(records.out_1.revision, 3)
    assert.equal(records.out_1.fields.hook, '旧钩子')
    assert.equal(records.note_old, undefined)
    const newCharacter = Object.values(records).find((r) => r.type === 'character' && r.title === '陈砚')
    assert.ok(newCharacter)
    assert.equal(newCharacter.fields.role, '知情者')

    // With a book selected, threads filter returns this outline thread
    const listed = await svc.dispatch({ action: 'discussion.threads', args: { bookId } }, HUMAN)
    assert.ok(listed.data.threads.some((t) => t.id === threadId && t.kind === 'outline' && t.appliedAt))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('discussion actions fail cleanly when no DSH model runner is connected or LLM errors', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const created = await svc.dispatch({ action: 'discussion.create', args: { kind: 'ideation', title: '无模型测试' } }, HUMAN)
    const threadId = created.data.thread.id
    const noModel = await svc.dispatch({ action: 'discussion.send', args: { threadId, message: '帮我聊聊这个故事' } }, HUMAN)
    assert.equal(noModel.ok, false)
    assert.equal(noModel.code, 'MODEL_UNAVAILABLE')
    const got = await svc.dispatch({ action: 'discussion.get', args: { threadId } }, HUMAN)
    assert.equal(got.data.thread.messages.length, 0, 'failed model call must not leave a half-written turn')

    const failing = createNovelService({ dataDir: path.join(tmp, 'lib2'), llmRunner: makeLlmRunner([new Error('provider down')]) })
    const created2 = await failing.dispatch({ action: 'discussion.create', args: { kind: 'ideation' } }, HUMAN)
    const failed = await failing.dispatch({ action: 'discussion.send', args: { threadId: created2.data.thread.id, message: '试试' } }, HUMAN)
    assert.equal(failed.ok, false)
    assert.equal(failed.code, 'MODEL_ERROR')
    assert.match(failed.message, /provider down/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('multi-agent roundtable: configured assistant names/skills, ordered replies, role metadata, and validation', async () => {
  const tmp = makeTmp()
  try {
    const runner = makeLlmRunner([
      '策划视角：核心卖点是“能听见死者遗言”，风险是设定需要清晰边界。建议开篇三章内展示一次规则与代价。',
      '人物视角：主角沈默的缺陷是逃避能力，建议把母亲的旧案与无名尸同名直接绑定，让动机更直接。',
      '规划视角：第一卷围绕无名尸身份展开，第二卷转入旧案，每卷末给出一次反转。',
      '策划补充：同意把遗言规则放在第一章开头。',
      '人物补充：可以让老馆长成为知情但不说破的角色。',
      '规划补充：建议第一卷只在末章揭示主角与旧案的联系。',
    ])
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), llmRunner: runner })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '圆桌讨论测试', genre: '悬疑' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'staff.save', args: { bookId, role: '策划', name: '军师' } }, HUMAN)
    await svc.dispatch({
      action: 'skills.save',
      args: {
        bookId,
        skills: [{ id: 'pitch-skill', name: '卖点梳理', inline: '先列核心卖点，再列风险与差异化。', enabled: true, roles: ['策划'] }],
      },
    }, HUMAN)
    const created = await svc.dispatch({ action: 'discussion.create', args: { kind: 'ideation', bookId, title: '故事卖点圆桌' } }, HUMAN)
    const threadId = created.data.thread.id

    const failedMin = await svc.dispatch({ action: 'discussion.roundtable', args: { threadId, message: '只有一位', roles: ['策划'] } }, HUMAN)
    assert.equal(failedMin.ok, false)
    assert.equal(failedMin.code, 'INVALID')
    const failedMax = await svc.dispatch({ action: 'discussion.roundtable', args: { threadId, message: '五人', roles: ['策划', '人物', '世界观', '规划', '审稿'] } }, HUMAN)
    assert.equal(failedMax.ok, false)
    assert.equal(failedMax.code, 'INVALID')
    const failedEmpty = await svc.dispatch({ action: 'discussion.roundtable', args: { threadId, roles: ['策划', '人物'] } }, HUMAN)
    assert.equal(failedEmpty.ok, false)
    assert.equal(failedEmpty.code, 'INVALID')
    const unknown = await svc.dispatch({ action: 'discussion.roundtable', args: { threadId, message: 'x', roles: ['策划', '不存在'] } }, HUMAN)
    assert.equal(unknown.ok, false)
    assert.equal(unknown.code, 'INVALID')

    const res = await svc.dispatch({
      action: 'discussion.roundtable',
      args: { threadId, message: '请各位从自己的角度评价这个故事的卖点与风险。', roles: ['策划', '人物', '规划'] },
    }, HUMAN)
    assert.equal(res.ok, true, JSON.stringify(res))
    assert.equal(res.data.replies.length, 3)
    const messages = res.data.thread.messages
    assert.equal(messages.length, 4)
    assert.equal(messages[0].role, 'user')
    assert.deepEqual(messages.slice(1).map((m) => m.meta.role), ['策划', '人物', '规划'])
    assert.equal(messages[1].meta.agentName, '军师')
    assert.equal(messages[1].meta.kind, 'roundtable')
    assert.deepEqual(messages[1].meta.skills, ['pitch-skill'])
    assert.match(messages[1].content, /核心卖点/)
    assert.match(runner.calls[0].system, /军师/)
    assert.match(runner.calls[0].system, /先列核心卖点/)
    // Later rounds see previous roundtable speakers and the book outline/memory context
    assert.match(runner.calls[1].messages[0].content[0].text, /【圆桌成员已发言】/)
    assert.match(runner.calls[1].messages[0].content[0].text, /军师/)
    assert.match(runner.calls[1].messages[0].content[0].text, /策划视角/)
    assert.match(runner.calls[2].messages[0].content[0].text, /人物视角/)
    assert.match(runner.calls[0].messages[0].content[0].text, /当前作品资料/)

    const list = await svc.dispatch({ action: 'discussion.threads', args: { bookId } }, HUMAN)
    const summary = list.data.threads.find((t) => t.id === threadId)
    assert.equal(summary.isRoundtable, true)
    assert.equal(summary.messageCount, 4)

    // Default roles (3) work without explicit roles, using the latest user message
    const res2 = await svc.dispatch({ action: 'discussion.roundtable', args: { threadId } }, HUMAN)
    assert.equal(res2.ok, true, JSON.stringify(res2))
    assert.deepEqual(res2.data.replies.map((m) => m.meta.role), ['策划', '人物', '规划'])
    assert.equal(res2.data.thread.messages.length, 7)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('logic.graph exposes cross-record relations/references/missing endpoints, and discussion threads are scoped per book', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const b1 = (await svc.dispatch({ action: 'book.create', args: { title: '逻辑关系书', genre: '悬疑' } }, HUMAN)).data.book.meta.id
    const b2 = (await svc.dispatch({ action: 'book.create', args: { title: '另一本书', genre: '奇幻' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'chapter.save', args: { bookId: b1, chapterId: 'ch_1', title: '第一章 雨夜', text: '林青在雨夜出发。', volume: 1, order: 1 } }, HUMAN)
    await svc.dispatch({ action: 'chapter.save', args: { bookId: b1, chapterId: 'ch_2', title: '第二章 回响', text: '真相浮现。', volume: 1, order: 2 } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'char_1', type: 'character', title: '林青', text: '领航员' } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'place_1', type: 'place', title: '雨夜码头', text: '故事起点' } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'out_1', type: 'outline', title: '第一章 雨夜来客', text: '章纲', volume: 1, order: 1, refs: ['char_1', 'place_1'] } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'thread_1', type: 'thread', title: '旧案线索', text: '伏笔', fields: { status: 'planted', targetChapter: 'ch_2', revealChapter: 'ch_2' } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'rel_1', type: 'relation', title: '执念 → 雨夜', text: '她的执念推动她闯入雨夜。', fields: { endpoint1: 'char_1', endpoint2: 'ch_1', label: '执念推动行动', category: 'causal', affinity: 'neutral' } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'rel_missing', type: 'relation', title: '失效端点', text: '', fields: { endpoint1: 'char_1', endpoint2: 'ghost_id', label: '未连接', category: 'conflict' } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'timeline_1', type: 'timeline', title: '雨夜事件', text: '事件', fields: { dependsOn: ['ch_1'] } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId: b1, id: 'beat_1', type: 'beat', title: '揭露节点', text: '', setup: 'ch_1', goal: 'ch_2', fields: { status: 'planned' } } }, HUMAN)

    const graphRes = await svc.dispatch({ action: 'logic.graph', args: { bookId: b1 } }, HUMAN)
    assert.equal(graphRes.ok, true, JSON.stringify(graphRes))
    const graph = graphRes.data
    assert.equal(graph.bookId, b1)
    assert.ok(graph.nodes.some((n) => n.id === 'ch_1' && n.kind === 'chapter' && n.group === 'story'))
    assert.ok(graph.nodes.some((n) => n.id === 'char_1' && n.group === 'character'))
    assert.ok(graph.nodes.some((n) => n.id === 'place_1' && n.group === 'world'))
    assert.ok(graph.nodes.some((n) => n.id === 'timeline_1' && n.group === 'timeline'))
    assert.ok(!graph.nodes.some((n) => n.type === 'relation'))
    const relationEdge = graph.edges.find((e) => e.recordId === 'rel_1')
    assert.ok(relationEdge)
    assert.equal(relationEdge.kind, 'relation')
    assert.equal(relationEdge.category, 'causal')
    assert.equal(relationEdge.from, 'char_1')
    assert.equal(relationEdge.to, 'ch_1')
    assert.equal(relationEdge.label, '执念推动行动')
    assert.ok(graph.edges.some((e) => e.recordId === 'out_1' && e.kind === 'reference' && e.to === 'char_1'))
    assert.ok(graph.edges.some((e) => e.recordId === 'thread_1' && e.kind === 'thread_target' && e.to === 'ch_2'))
    assert.ok(graph.edges.some((e) => e.recordId === 'thread_1' && e.kind === 'thread_reveal' && e.to === 'ch_2'))
    assert.ok(graph.edges.some((e) => e.recordId === 'timeline_1' && e.kind === 'depends_on' && e.to === 'ch_1'))
    assert.ok(graph.edges.some((e) => e.recordId === 'beat_1' && e.kind === 'beat_setup' && e.to === 'ch_1'))
    assert.ok(graph.edges.some((e) => e.recordId === 'beat_1' && e.kind === 'beat_goal' && e.to === 'ch_2'))
    const missingEdge = graph.edges.find((e) => e.recordId === 'rel_missing')
    assert.ok(missingEdge)
    assert.equal(missingEdge.missing, true)
    assert.equal(graph.stats.missingEndpoints, 1)
    assert.equal(graph.stats.relationCount, 2)
    const node = graph.nodes.find((n) => n.id === 'char_1')
    assert.ok(node.degree >= 3)

    // Thread scoping: no-book listing only shows global threads; book listing excludes other books' threads
    const tg = await svc.dispatch({ action: 'discussion.create', args: { kind: 'ideation', title: '全局构思' } }, HUMAN)
    const t1 = await svc.dispatch({ action: 'discussion.create', args: { kind: 'ideation', bookId: b1, title: '书一讨论' } }, HUMAN)
    const t2 = await svc.dispatch({ action: 'discussion.create', args: { kind: 'outline', bookId: b2, title: '书二讨论' } }, HUMAN)
    const globalList = await svc.dispatch({ action: 'discussion.threads', args: {} }, HUMAN)
    assert.deepEqual(globalList.data.threads.map((t) => t.id), [tg.data.thread.id])
    const b1List = await svc.dispatch({ action: 'discussion.threads', args: { bookId: b1 } }, HUMAN)
    assert.ok(b1List.data.threads.some((t) => t.id === t1.data.thread.id))
    assert.ok(b1List.data.threads.some((t) => t.id === tg.data.thread.id))
    assert.ok(!b1List.data.threads.some((t) => t.id === t2.data.thread.id))
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('discussion threads cannot be fed context from another book', async () => {
  const tmp = makeTmp()
  try {
    const runner = makeLlmRunner(['reply', 'reply', '{"summary":"x","changes":[]}'])
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), llmRunner: runner })
    const bookA = (await svc.dispatch({ action: 'book.create', args: { title: '书A' } }, HUMAN)).data.book.meta.id
    const bookB = (await svc.dispatch({ action: 'book.create', args: { title: '书B' } }, HUMAN)).data.book.meta.id
    const thread = (await svc.dispatch({ action: 'discussion.create', args: { kind: 'ideation', bookId: bookA, title: 'A 的讨论' } }, HUMAN)).data.thread
    const sendWrong = await svc.dispatch({ action: 'discussion.send', args: { threadId: thread.id, bookId: bookB, message: '用 B 的设定' } }, HUMAN)
    assert.equal(sendWrong.ok, false)
    assert.equal(sendWrong.code, 'BOOK_MISMATCH')
    const rtWrong = await svc.dispatch({ action: 'discussion.roundtable', args: { threadId: thread.id, bookId: bookB, message: '圆桌' } }, HUMAN)
    assert.equal(rtWrong.ok, false)
    assert.equal(rtWrong.code, 'BOOK_MISMATCH')
    // Same book works normally.
    const sendOk = await svc.dispatch({ action: 'discussion.send', args: { threadId: thread.id, bookId: bookA, message: '继续 A 的讨论' } }, HUMAN)
    assert.equal(sendOk.ok, true, JSON.stringify(sendOk))
    const proposalWrong = await svc.dispatch({ action: 'discussion.proposal', args: { threadId: thread.id, bookId: bookB } }, HUMAN)
    assert.equal(proposalWrong.ok, false)
    assert.equal(proposalWrong.code, 'BOOK_MISMATCH')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
