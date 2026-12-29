import { randomBytes } from 'node:crypto'
import {
  ASSISTANT_ROLES,
  DEFAULT_ROLE_POLICIES,
  DomainError,
  RECORD_TYPE_SET,
  buildLogicGraph,
  summarizeCanvasForContext,
  assertAuthorConfirm,
  assertSafeId,
  checkSecrets,
  isNonEmptyString,
  isPlainObject,
} from './domain.js'

export const DISCUSSION_ACTIONS = Object.freeze([
  'discussion.threads',
  'discussion.get',
  'discussion.create',
  'discussion.send',
  'discussion.roundtable',
  'discussion.proposal',
  'discussion.apply',
  'discussion.delete',
])

const MAX_THREADS = 200
const MAX_MESSAGES = 120
const MAX_MESSAGE_CHARS = 12000
const MAX_TITLE_CHARS = 100
const MAX_PROPOSAL_CHANGES = 60
const MAX_ROUNDTABLE_ROLES = 4
const DEFAULT_LLM_TIMEOUT_MS = 120000
const ASSISTANT_ROLE_SET = new Set(ASSISTANT_ROLES)
const DEFAULT_ROUNDTABLE_ROLES = Object.freeze({
  ideation: Object.freeze(['策划', '人物', '规划']),
  outline: Object.freeze(['总编剧', '规划', '审稿']),
})
const DISCUSSION_KINDS = new Set(['ideation', 'outline'])
const WORLD_TYPES = new Set(['rule', 'place', 'faction', 'ability', 'history', 'culture'])
const OUTLINE_CHANGE_TYPES = new Set([
  'volume', 'outline', 'scene', 'plan', 'beat', 'timeline', 'event',
  'character', 'relation', 'rule', 'place', 'faction', 'ability', 'history', 'culture',
  'thread', 'brief', 'idea', 'style', 'note', 'fact', 'state', 'summary',
])

function uid(prefix) {
  return `${prefix}_${randomBytes(6).toString('hex')}`
}

function nowIso() {
  return new Date().toISOString()
}

function clip(value, max) {
  const text = String(value ?? '').trim()
  if (text.length <= max) return text
  return `${text.slice(0, Math.max(0, max - 1))}…`
}

function asText(value, max = 4000) {
  if (typeof value === 'string') return clip(value, max)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return ''
}

function asStringArray(value, maxItems = 12, maxLen = 200) {
  if (!Array.isArray(value)) {
    if (isNonEmptyString(value)) return [clip(value, maxLen)]
    return []
  }
  const out = []
  for (const item of value) {
    const text = typeof item === 'string' ? clip(item, maxLen) : ''
    if (text && !out.includes(text)) out.push(text)
    if (out.length >= maxItems) break
  }
  return out
}

function asPositiveInt(value, fallback = 1) {
  const num = Number(value)
  if (Number.isInteger(num) && num >= 1) return num
  return fallback
}

function normalizeKind(value) {
  return value === 'outline' ? 'outline' : 'ideation'
}

function summarizeThread(thread) {
  const messages = Array.isArray(thread.messages) ? thread.messages : []
  const last = messages[messages.length - 1]
  return {
    id: thread.id,
    title: thread.title || '未命名讨论',
    kind: normalizeKind(thread.kind),
    bookId: thread.bookId || null,
    createdAt: thread.createdAt || null,
    updatedAt: thread.updatedAt || null,
    messageCount: messages.length,
    lastSnippet: last ? clip(last.content, 180) : '',
    hasProposal: Boolean(thread.proposal),
    proposalKind: thread.proposal?.kind || null,
    isRoundtable: messages.some((m) => m?.meta?.kind === 'roundtable'),
    appliedAt: thread.appliedAt || null,
    appliedBookId: thread.appliedBookId || null,
  }
}

function createThreadObject({ kind, bookId, title, actor }) {
  const now = nowIso()
  return {
    id: uid('disc'),
    kind: normalizeKind(kind),
    bookId: bookId || null,
    title: isNonEmptyString(title) ? clip(title, MAX_TITLE_CHARS) : '未命名讨论',
    createdAt: now,
    updatedAt: now,
    createdBy: actor?.kind === 'agent' ? 'agent' : 'human',
    messages: [],
    proposal: null,
    appliedAt: null,
    appliedBookId: null,
  }
}

function getDiscussionStoreMethods(store) {
  if (typeof store.readDiscussions !== 'function' || typeof store.writeDiscussions !== 'function') {
    throw new DomainError('CONFIG', 'Discussion storage is unavailable in this store')
  }
}

async function readAllThreads(store) {
  getDiscussionStoreMethods(store)
  const threads = await store.readDiscussions()
  return Array.isArray(threads) ? threads : []
}

async function writeAllThreads(store, threads) {
  await store.writeDiscussions(threads.slice(0, MAX_THREADS))
}

function trimMessageHistory(messages, maxMessages = 24) {
  return (Array.isArray(messages) ? messages : [])
    .slice(-maxMessages)
    .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: asText(m.content, 1800) }))
}

const IDEATION_SYSTEM_PROMPT = `你是 Novel-Engine 的中文长篇小说共创助手，擅长和作者从零开始把模糊想法聊成可写的故事。
工作原则：
1. 先理解作者带来的画面、人物、困境、情绪或一句台词，不要一上来就替作者定书名，也不要跳过讨论直接塞一份完整大纲。
2. 每次回复都要推进讨论：复述你听到的核心吸引力，提出 2-3 个有差异的具体方向，并给作者 2-3 个可回答的问题。
3. 主动关注：主角欲望与缺陷、核心冲突、世界钩子、情感承诺、卖点与风险、开篇画面与结局方向。
4. 保留作者主导权；不要把推测说成事实，不编造市场热度或排名数据。
5. 回复使用作者的语言，中文请求用中文回复；结构清晰但不要过长，通常 400-900 字，可用少量小标题或列表。
6. 你只是在讨论，不会直接写入作品；不要声称已经修改了正式设定或正文。`

const OUTLINE_SYSTEM_PROMPT = `你是 Novel-Engine 的大纲策划编辑，负责和作者讨论现有作品的大纲、卷章、人物、世界观与伏笔安排。
工作原则：
1. 严格基于提供的作品资料和讨论历史回答，不虚构不存在的章节、人物或设定；资料不足时明确说明需要作者补充什么。
2. 当作者提出调整想法时，先判断它影响哪些卷、章、人物、伏笔和节奏节点，再给出具体可执行的修改建议与风险。
3. 不要直接改写正式文件，也不要声称已经修改；你的建议会由作者在界面中确认后再应用。
4. 给出 1-3 个可选方案，说明各自代价；保留作者已明确的设定与手写内容，不擅自推翻。
5. 回复使用作者的语言，通常 400-1000 字，结构清晰，可使用少量小标题或列表。`

const IDEATION_PROPOSAL_SCHEMA = `{
  "chosenTitle": "推荐的作品名（或书名候选中的首选）",
  "titleCandidates": ["书名候选1", "书名候选2", "书名候选3"],
  "premise": "一段 100-250 字的故事梗概",
  "genre": "题材",
  "audience": "目标读者",
  "themes": ["主题1", "主题2"],
  "coreConflict": "一句话核心冲突",
  "protagonist": {
    "name": "主角名",
    "role": "身份/定位",
    "motivation": "欲望与动机",
    "growth": "成长弧光",
    "personality": "性格",
    "appearance": "外貌（可选）",
    "backstory": "前史（可选）"
  },
  "characters": [
    { "name": "角色名", "role": "定位", "motivation": "动机", "growth": "成长弧光", "personality": "性格", "backstory": "前史" }
  ],
  "world": [
    { "type": "rule|place|faction|ability|history|culture", "title": "名称", "text": "说明" }
  ],
  "volumes": [
    { "title": "卷名", "conflict": "本卷核心冲突", "turn": "本卷转折", "order": 1 }
  ],
  "chapters": [
    { "title": "章纲标题", "volume": 1, "order": 1, "goal": "本章目标", "conflict": "冲突", "turn": "转折", "hook": "章末悬念" }
  ],
  "foreshadowing": [
    { "title": "伏笔名称", "text": "埋设与回收构想", "importance": "high|medium|low" }
  ]
}`

const OUTLINE_PROPOSAL_SCHEMA = `{
  "summary": "对这次修改思路的简要说明",
  "changes": [
    {
      "action": "add|update|delete",
      "type": "volume|outline|scene|plan|beat|character|rule|place|faction|thread|brief|idea 等记录类型",
      "id": "update/delete 时必填：现有记录 ID；add 时可省略",
      "title": "标题（add/update 时使用）",
      "text": "正文/说明（add/update 时使用）",
      "fields": { "可选的扩展字段，例如 conflict/turn/hook/status/importance/motivation/growth" },
      "volume": 1,
      "order": 1,
      "refs": ["关联记录 ID（可选）"]
    }
  ]
}`

export function buildIdeationProposalPrompt(thread, bookContext) {
  const history = trimMessageHistory(thread.messages, 30)
    .map((m) => `${m.role === 'user' ? '作者' : 'AI'}：${m.content}`)
    .join('\n\n')
  return `请把下面这场关于故事构思的讨论整理成一份可审阅的开书构思方案。
要求：
- 只输出一个合法 JSON 对象，不要输出 Markdown 代码围栏、解释或额外文字。
- 书名和故事方向必须来自讨论中作者认可或明显倾向的内容；如果讨论尚未定书名，请给 3 个候选并在 chosenTitle 中推荐一个。
- 人物、世界观、卷纲与章纲要具体可执行，不要把计划写成已经发生的正文事实。
- characters 最多 12 人，world 最多 16 条，volumes 最多 10 卷，chapters 最多 40 章，foreshadowing 最多 16 条。
- JSON 结构必须符合：
${IDEATION_PROPOSAL_SCHEMA}
${bookContext ? `\n【当前作品资料】\n${bookContext}\n` : ''}
【讨论记录】
${history || '（暂无历史消息）'}

【作者最后的想法】
${asText(thread.messages.filter((m) => m.role === 'user').slice(-1)[0]?.content, 3000) || '（见讨论记录）'}`
}

export function buildOutlineProposalPrompt(thread, bookContext) {
  const history = trimMessageHistory(thread.messages, 30)
    .map((m) => `${m.role === 'user' ? '作者' : 'AI'}：${m.content}`)
    .join('\n\n')
  return `请把下面这场关于现有作品大纲的讨论整理成一份可审阅的大纲修改建议。
要求：
- 只输出一个合法 JSON 对象，不要输出 Markdown 代码围栏、解释或额外文字。
- changes 只包含讨论中明确需要的增删改；每个 change 必须说明 action 和记录 type。
- update 与 delete 必须填写作品资料中出现过的现有记录 id，不得编造 id；add 不要填写 id。
- 不要建议修改或删除已有正文；只修改大纲、设定、人物、伏笔等记录。
- changes 最多 60 条；不改写正式文件，结果会交给作者确认。
- JSON 结构必须符合：
${OUTLINE_PROPOSAL_SCHEMA}
【当前作品资料（含现有记录 ID）】
${bookContext || '（未提供作品资料）'}

【讨论记录】
${history || '（暂无历史消息）'}

【作者最后的修改诉求】
${asText(thread.messages.filter((m) => m.role === 'user').slice(-1)[0]?.content, 3000) || '（见讨论记录）'}`
}

export function extractJsonObject(text) {
  const raw = String(text || '').trim()
  if (!raw) throw new DomainError('INVALID_PROPOSAL', 'AI 没有返回可解析的方案内容')
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1].trim() : raw
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start < 0 || end <= start) throw new DomainError('INVALID_PROPOSAL', 'AI 返回的方案不包含合法 JSON')
  const jsonText = candidate.slice(start, end + 1)
  try {
    const parsed = JSON.parse(jsonText)
    if (!isPlainObject(parsed)) throw new Error('not an object')
    return parsed
  } catch {
    throw new DomainError('INVALID_PROPOSAL', 'AI 返回的方案 JSON 无法解析，请重新生成方案')
  }
}

function normalizeCharacter(raw) {
  if (typeof raw === 'string') {
    const name = clip(raw, 80)
    return name ? { name, role: '', motivation: '', growth: '', personality: '', appearance: '', backstory: '' } : null
  }
  if (!isPlainObject(raw)) return null
  const name = asText(raw.name || raw.title || raw.character || raw.alias, 80)
  if (!name) return null
  return {
    name,
    role: asText(raw.role || raw.identity, 120),
    motivation: asText(raw.motivation || raw.desire || raw.goal, 800),
    growth: asText(raw.growth || raw.arc || raw.characterArc, 800),
    personality: asText(raw.personality, 500),
    appearance: asText(raw.appearance, 500),
    backstory: asText(raw.backstory || raw.background, 1200),
  }
}

function normalizeWorldItem(raw, index) {
  if (typeof raw === 'string') {
    const title = clip(raw, 120)
    return title ? { type: 'rule', title, text: '' } : null
  }
  if (!isPlainObject(raw)) return null
  const requestType = asText(raw.type, 40).toLowerCase()
  const type = WORLD_TYPES.has(requestType) ? requestType : 'rule'
  const title = asText(raw.title || raw.name || raw.place || raw.faction, 120) || `设定 ${index + 1}`
  return { type, title, text: asText(raw.text || raw.description || raw.content, 2000) }
}

export function normalizeIdeationProposal(raw) {
  const data = isPlainObject(raw) ? raw : {}
  const titleCandidates = asStringArray(data.titleCandidates || data.titles || data.bookTitles, 8, 80)
  const chosenTitle = asText(data.chosenTitle || data.title || data.bookTitle || titleCandidates[0], 80) || '未命名新书'
  if (!titleCandidates.includes(chosenTitle)) titleCandidates.unshift(chosenTitle)
  const protagonist = normalizeCharacter(data.protagonist || data.lead || data.mainCharacter) || null
  const characters = Array.isArray(data.characters) ? data.characters.map(normalizeCharacter).filter(Boolean) : []
  if (protagonist) {
    const existing = characters.find((c) => c.name === protagonist.name)
    if (existing) {
      Object.assign(existing, { ...protagonist, ...existing })
    } else {
      characters.unshift(protagonist)
    }
  }
  const world = (Array.isArray(data.world) ? data.world : Array.isArray(data.worldview) ? data.worldview : [])
    .slice(0, 16)
    .map(normalizeWorldItem)
    .filter(Boolean)
  const volumes = (Array.isArray(data.volumes) ? data.volumes : [])
    .slice(0, 10)
    .map((item, index) => {
      if (typeof item === 'string') return { title: item, conflict: '', turn: '', order: index + 1 }
      if (!isPlainObject(item)) return null
      return {
        title: asText(item.title || item.name, 120) || `第${index + 1}卷`,
        conflict: asText(item.conflict || item.goal, 800),
        turn: asText(item.turn || item.twist || item.climax, 800),
        order: asPositiveInt(item.order, index + 1),
      }
    })
    .filter(Boolean)
  const chapters = (Array.isArray(data.chapters) ? data.chapters : [])
    .slice(0, 40)
    .map((item, index) => {
      if (typeof item === 'string') return { title: item, volume: 1, order: index + 1, goal: '', conflict: '', turn: '', hook: '' }
      if (!isPlainObject(item)) return null
      return {
        title: asText(item.title || item.name, 120) || `第${index + 1}章`,
        volume: asPositiveInt(item.volume, 1),
        order: asPositiveInt(item.order, index + 1),
        goal: asText(item.goal, 600),
        conflict: asText(item.conflict, 600),
        turn: asText(item.turn || item.twist, 600),
        hook: asText(item.hook || item.cliffhanger, 600),
      }
    })
    .filter(Boolean)
  const foreshadowing = (Array.isArray(data.foreshadowing) ? data.foreshadowing : Array.isArray(data.foreshadows) ? data.foreshadows : [])
    .slice(0, 16)
    .map((item, index) => {
      if (typeof item === 'string') return { title: item, text: '', importance: 'medium' }
      if (!isPlainObject(item)) return null
      const importance = ['high', 'medium', 'low'].includes(String(item.importance || '').toLowerCase())
        ? String(item.importance).toLowerCase()
        : 'medium'
      return {
        title: asText(item.title || item.name, 120) || `伏笔 ${index + 1}`,
        text: asText(item.text || item.description, 1200),
        importance,
      }
    })
    .filter(Boolean)
  return {
    chosenTitle,
    titleCandidates,
    premise: asText(data.premise || data.storyIdea || data.idea || data.logline || data.synopsis, 2000),
    genre: asText(data.genre, 100),
    audience: asText(data.audience || data.targetAudience || data.readers, 200),
    themes: asStringArray(data.themes || data.tone, 8, 80),
    coreConflict: asText(data.coreConflict || data.conflict, 1000),
    protagonist,
    characters,
    world,
    volumes,
    chapters,
    foreshadowing,
  }
}

function normalizeAction(value) {
  const raw = String(value || '').trim().toLowerCase()
  if (['add', 'create', '新增', '添加', '插入'].includes(raw)) return 'add'
  if (['update', 'modify', 'edit', '修改', '更新', '调整'].includes(raw)) return 'update'
  if (['delete', 'remove', '删除', '移除'].includes(raw)) return 'delete'
  return ''
}

export function normalizeOutlineProposal(raw) {
  const data = isPlainObject(raw) ? raw : {}
  const rawChanges = Array.isArray(data.changes) ? data.changes : Array.isArray(data.operations) ? data.operations : []
  const changes = []
  for (const item of rawChanges) {
    if (!isPlainObject(item)) continue
    const action = normalizeAction(item.action || item.op || item.operation)
    const type = asText(item.type || item.recordType, 40)
    if (!action || !type || !RECORD_TYPE_SET.has(type)) continue
    const id = action === 'add' ? '' : asText(item.id || item.recordId, 120)
    if (action !== 'add' && !id) continue
    const change = { action, type, ...(id ? { id } : {}) }
    if (item.title !== undefined) change.title = asText(item.title, 200)
    if (item.text !== undefined) change.text = asText(item.text, 4000)
    if (isPlainObject(item.fields)) change.fields = item.fields
    if (item.volume !== undefined) change.volume = asPositiveInt(item.volume, 1)
    if (item.order !== undefined) change.order = asPositiveInt(item.order, 1)
    if (Array.isArray(item.refs)) change.refs = item.refs.map((r) => asText(r, 120)).filter(Boolean).slice(0, 30)
    if (item.setup !== undefined) change.setup = asText(item.setup, 120)
    if (item.goal !== undefined) change.goal = asText(item.goal, 500)
    if (item.actual !== undefined) change.actual = asText(item.actual, 500)
    if (action === 'add' && !isNonEmptyString(change.title) && !isNonEmptyString(change.text) && !change.fields) continue
    changes.push(change)
    if (changes.length >= MAX_PROPOSAL_CHANGES) break
  }
  return {
    summary: asText(data.summary || data.analysis || data.note, 2000),
    changes,
  }
}

async function buildBookContext(store, bookId) {
  try {
    const state = await store.readBookState(bookId)
    const meta = state?.meta || {}
    const lines = []
    lines.push(`作品《${meta.title || bookId}》${meta.genre ? `（${meta.genre}）` : ''}`)
    if (meta.summary) lines.push(`一句话简介：${clip(meta.summary, 400)}`)
    const [recordsMap, chapterIndex, memoryMd, canvas] = await Promise.all([
      store.readRecords(bookId),
      store.readChapterIndex(bookId),
      store.readMemoryMd(bookId),
      typeof store.readCanvas === 'function' ? store.readCanvas(bookId) : null,
    ])
    const records = Object.values(recordsMap || {}).sort((a, b) => String(a.type).localeCompare(String(b.type)) || String(a.title || '').localeCompare(String(b.title || '')))
    if (records.length > 0) {
      lines.push('', '现有记录（格式：[类型:id] 标题 — 摘要）：')
      const typeLabels = {
        brief: '立项', idea: '创意', character: '人物', volume: '卷纲', outline: '章纲', scene: '场景', plan: '规划',
        beat: '节奏', thread: '伏笔', rule: '规则', place: '地点', faction: '势力', ability: '能力', history: '历史',
        culture: '文化', timeline: '时间线', event: '事件', style: '文风', note: '备注',
      }
      for (const rec of records.slice(0, 80)) {
        const label = typeLabels[rec.type] || rec.type
        const nums = [rec.volume ? `卷${rec.volume}` : '', rec.order ? `序${rec.order}` : ''].filter(Boolean).join(' ')
        const fields = isPlainObject(rec.fields) ? clip(JSON.stringify(rec.fields), 220) : ''
        lines.push(`- [${label}:${rec.id}] ${rec.title || '（无标题）'}${nums ? ` · ${nums}` : ''} — ${clip(rec.text, 260)}${fields ? ` · fields=${fields}` : ''}`)
      }
      if (records.length > 80) lines.push(`- （另有 ${records.length - 80} 条记录未列出）`)
    }
    const logicGraph = buildLogicGraph({ chapters: Object.values(chapterIndex || {}), records })
    if (logicGraph.edges.length > 0) {
      lines.push('', '显式逻辑关系与结构连线（格式：起点 -[关系]-> 终点）：')
      for (const edge of logicGraph.edges.slice(0, 40)) {
        const label = edge.label || edge.category || edge.kind
        lines.push(`- ${edge.fromTitle} -[${label}]-> ${edge.toTitle}${edge.missing ? '（端点缺失）' : ''}`)
      }
      if (logicGraph.edges.length > 40) lines.push(`- （另有 ${logicGraph.edges.length - 40} 条关系未列出）`)
    }
    const chapters = Object.values(chapterIndex || {}).filter((c) => c && !c.deletedAt).sort((a, b) => (a.volume ?? 1) - (b.volume ?? 1) || (a.order ?? 0) - (b.order ?? 0))
    if (chapters.length > 0) {
      lines.push('', '现有章节：')
      for (const ch of chapters.slice(0, 60)) {
        lines.push(`- [第${ch.volume ?? 1}卷第${ch.order ?? 1}章:${ch.id}] ${ch.title || '（无标题）'}${ch.summary ? ` — ${clip(ch.summary, 160)}` : ''}`)
      }
    }
    const canvasSummary = summarizeCanvasForContext(canvas)
    if (canvasSummary) {
      lines.push('', '故事画布摘要：', clip(canvasSummary, 1600))
    }
    if (isNonEmptyString(memoryMd)) {
      lines.push('', 'memory.md 摘要：', clip(memoryMd, 1600))
    }
    const text = lines.join('\n')
    return text.length > 10000 ? `${text.slice(0, 9999)}…` : text
  } catch {
    return ''
  }
}

function buildChatPrompt({ thread, bookContext, message }) {
  const history = trimMessageHistory(thread.messages, 24)
    .map((m) => `${m.role === 'user' ? '作者' : 'AI'}：${m.content}`)
    .join('\n\n')
  const parts = []
  if (bookContext) parts.push(`【当前作品资料】\n${bookContext}`)
  if (history) parts.push(`【此前讨论】\n${history}`)
  parts.push(`【作者这条消息】\n${message}`)
  parts.push('请直接回复作者，保持讨论感，不要输出 JSON，不要声称已经写入正式文件。')
  return parts.join('\n\n')
}

function normalizeUsage(usage) {
  if (!isPlainObject(usage)) return null
  const out = {}
  for (const key of ['inputTokens', 'outputTokens', 'totalTokens', 'cacheReadTokens', 'cacheWriteTokens']) {
    if (typeof usage[key] === 'number' && Number.isFinite(usage[key])) out[key] = usage[key]
  }
  return Object.keys(out).length ? out : null
}

export function createDiscussionHandlers(deps) {
  const {
    store,
    requireBookExists,
    createBook,
    saveRecord,
    deleteRecord,
    getLlmRunner,
    assembleSkillsForRole,
    resolveTemplate,
  } = deps

  async function callLlm({ system, userPrompt, maxTokens }) {
    const runner = typeof getLlmRunner === 'function' ? getLlmRunner() : null
    if (typeof runner !== 'function') {
      throw new DomainError('MODEL_UNAVAILABLE', '未检测到可用的 DSH 默认模型，无法调用 AI 讨论；请先在 DSH 中配置默认模型后重试。')
    }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), DEFAULT_LLM_TIMEOUT_MS)
    try {
      const result = await runner({
        system,
        messages: [{ role: 'user', content: [{ type: 'text', text: userPrompt }] }],
        maxTokens,
        signal: controller.signal,
      })
      const text = isNonEmptyString(result?.text) ? result.text.trim() : ''
      if (!text) throw new DomainError('MODEL_EMPTY', 'AI 没有返回有效回复，请重试。')
      return {
        text,
        provider: isNonEmptyString(result.provider) ? result.provider : '',
        model: isNonEmptyString(result.model) ? result.model : '',
        usage: normalizeUsage(result.usage),
      }
    } catch (error) {
      if (error instanceof DomainError) throw error
      const msg = error?.name === 'AbortError' ? 'AI 回复超时，请稍后重试。' : (error?.message || String(error))
      throw new DomainError('MODEL_ERROR', `AI 讨论调用失败：${msg}`)
    } finally {
      clearTimeout(timer)
    }
  }

  async function handleDiscussionThreads(args = {}) {
    let bookId = null
    if (args.bookId !== undefined && args.bookId !== null && args.bookId !== '') {
      bookId = assertSafeId(String(args.bookId), 'bookId')
      await requireBookExists(bookId)
    }
    const threads = await readAllThreads(store)
    const filtered = bookId
      ? threads.filter((t) => !t.bookId || t.bookId === bookId)
      : threads.filter((t) => !t.bookId)
    const summaries = filtered
      .map(summarizeThread)
      .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    return { threads: summaries, threadCount: summaries.length }
  }

  async function handleDiscussionGet(args = {}) {
    const threadId = assertSafeId(String(args.threadId || ''), 'threadId')
    const threads = await readAllThreads(store)
    const thread = threads.find((t) => t.id === threadId)
    if (!thread) throw new DomainError('NOT_FOUND', `Discussion thread not found: ${threadId}`)
    return { thread }
  }

  async function handleDiscussionCreate(args = {}, actor) {
    const kind = normalizeKind(args.kind)
    if (args.kind !== undefined && !DISCUSSION_KINDS.has(String(args.kind))) {
      throw new DomainError('INVALID', 'kind must be "ideation" or "outline"')
    }
    let bookId = null
    if (args.bookId !== undefined && args.bookId !== null && args.bookId !== '') {
      bookId = assertSafeId(String(args.bookId), 'bookId')
      await requireBookExists(bookId)
    }
    if (isNonEmptyString(args.title)) checkSecrets(args.title, 'SECRET')
    const thread = createThreadObject({ kind, bookId, title: args.title, actor })
    await store.withLock('__discussions__', async () => {
      const threads = await readAllThreads(store)
      threads.unshift(thread)
      await writeAllThreads(store, threads)
    })
    return { thread }
  }

  async function handleDiscussionDelete(args = {}, actor) {
    assertAuthorConfirm(actor, 'Deleting a discussion thread requires author confirmation')
    const threadId = assertSafeId(String(args.threadId || ''), 'threadId')
    return store.withLock('__discussions__', async () => {
      const threads = await readAllThreads(store)
      const next = threads.filter((t) => t.id !== threadId)
      if (next.length === threads.length) throw new DomainError('NOT_FOUND', `Discussion thread not found: ${threadId}`)
      await writeAllThreads(store, next)
      return { deleted: true, threadId }
    })
  }

  function assertThreadBookBinding(thread, args) {
    if (!thread) return null
    const requested = args.bookId !== undefined && args.bookId !== null && args.bookId !== '' ? assertSafeId(String(args.bookId), 'bookId') : null
    if (requested && thread.bookId && requested !== thread.bookId) {
      throw new DomainError('BOOK_MISMATCH', `Discussion thread ${thread.id} belongs to another book; open the matching book or start a new thread`)
    }
    return requested || thread.bookId || null
  }

  async function handleDiscussionSend(args = {}) {
    const threadId = assertSafeId(String(args.threadId || ''), 'threadId')
    if (!isNonEmptyString(args.message)) throw new DomainError('INVALID', 'message must be a non-empty string')
    const message = clip(String(args.message), MAX_MESSAGE_CHARS)
    if (message.length === 0) throw new DomainError('INVALID', 'message must be a non-empty string')
    checkSecrets(message, 'SECRET')

    const threads = await readAllThreads(store)
    const thread = threads.find((t) => t.id === threadId)
    if (!thread) throw new DomainError('NOT_FOUND', `Discussion thread not found: ${threadId}`)
    const targetBookId = assertThreadBookBinding(thread, args)
    if (targetBookId) await requireBookExists(targetBookId)
    const bookContext = targetBookId ? await buildBookContext(store, targetBookId) : ''
    let system = normalizeKind(thread.kind) === 'outline' ? OUTLINE_SYSTEM_PROMPT : IDEATION_SYSTEM_PROMPT
    let templateMeta = null
    if (typeof resolveTemplate === 'function') {
      try {
        const template = await resolveTemplate({
          task: 'discussion',
          vars: { task: 'discussion', instruction: message, context: bookContext, conversationKind: normalizeKind(thread.kind) },
        })
        if (template && template.text) {
          system = `${system}\n\n【作者提示词模板：${template.name} v${template.version}】\n${template.text}`
          templateMeta = { id: template.id, name: template.name, version: template.version }
        }
      } catch {
        templateMeta = null
      }
    }
    const userPrompt = buildChatPrompt({ thread, bookContext, message })
    const llm = await callLlm({ system, userPrompt, maxTokens: 2200 })

    let savedThread = null
    let savedReply = null
    await store.withLock('__discussions__', async () => {
      const currentThreads = await readAllThreads(store)
      const current = currentThreads.find((t) => t.id === threadId)
      if (!current) throw new DomainError('NOT_FOUND', `Discussion thread not found: ${threadId}`)
      if (!Array.isArray(current.messages)) current.messages = []
      const now = nowIso()
      const userMessage = {
        id: uid('msg'),
        role: 'user',
        content: message,
        createdAt: now,
      }
      const aiMessage = {
        id: uid('msg'),
        role: 'assistant',
        content: llm.text,
        createdAt: now,
        meta: {
          ...(llm.provider ? { provider: llm.provider } : {}),
          ...(llm.model ? { model: llm.model } : {}),
          ...(llm.usage ? { usage: llm.usage } : {}),
          ...(templateMeta ? { templateId: templateMeta.id, templateName: templateMeta.name, templateVersion: templateMeta.version } : {}),
        },
      }
      current.messages.push(userMessage, aiMessage)
      if (current.messages.length > MAX_MESSAGES) {
        current.messages = current.messages.slice(-MAX_MESSAGES)
      }
      if (!isNonEmptyString(current.title) || current.title === '未命名讨论') {
        current.title = clip(message, 60)
      }
      current.updatedAt = now
      current.bookId = current.bookId || targetBookId || null
      await writeAllThreads(store, currentThreads)
      savedThread = current
      savedReply = aiMessage
    })
    return { thread: savedThread, reply: savedReply }
  }


  function normalizeRoundtableRoles(kind, rawRoles) {
    if (rawRoles === undefined || rawRoles === null) return [...DEFAULT_ROUNDTABLE_ROLES[normalizeKind(kind)]]
    if (!Array.isArray(rawRoles)) throw new DomainError('INVALID', 'roles must be an array of assistant roles')
    const out = []
    for (const raw of rawRoles) {
      if (!isNonEmptyString(raw)) throw new DomainError('INVALID', 'roles entries must be non-empty strings')
      const role = raw.trim()
      if (!ASSISTANT_ROLE_SET.has(role)) throw new DomainError('INVALID', `Unsupported assistant role: ${role}`)
      if (!out.includes(role)) out.push(role)
    }
    if (out.length < 2 || out.length > MAX_ROUNDTABLE_ROLES) {
      throw new DomainError('INVALID', `多智能体圆桌需要选择 2–${MAX_ROUNDTABLE_ROLES} 位不同助手`)
    }
    return out
  }

  async function loadRoundtableParticipants(bookId, roles) {
    let saved = {}
    if (bookId) {
      try {
        const raw = await store.readStaff(bookId)
        if (isPlainObject(raw)) saved = raw
      } catch {
        saved = {}
      }
    }
    const participants = []
    for (const role of roles) {
      const policy = DEFAULT_ROLE_POLICIES[role] || { description: role }
      const custom = isPlainObject(saved[role]) ? saved[role] : {}
      let skillPrompt = ''
      let activeSkillIds = []
      let missingSkills = []
      if (bookId && typeof assembleSkillsForRole === 'function') {
        try {
          const assembled = await assembleSkillsForRole(bookId, role)
          skillPrompt = typeof assembled.prompt === 'string' ? assembled.prompt : ''
          activeSkillIds = Array.isArray(assembled.activeSkills) ? assembled.activeSkills.map((s) => s.id) : []
          missingSkills = Array.isArray(assembled.missingSkills) ? assembled.missingSkills : []
        } catch {
          // A missing/invalid skill must not prevent the roundtable from running; it is recorded on the message.
        }
      }
      participants.push({
        role,
        name: isNonEmptyString(custom.name) ? custom.name.trim() : role,
        description: policy.description || role,
        skillPrompt,
        activeSkillIds,
        missingSkills,
      })
    }
    return participants
  }

  async function handleDiscussionRoundtable(args = {}) {
    const threadId = assertSafeId(String(args.threadId || ''), 'threadId')
    const threads = await readAllThreads(store)
    const thread = threads.find((t) => t.id === threadId)
    if (!thread) throw new DomainError('NOT_FOUND', `Discussion thread not found: ${threadId}`)
    const kind = normalizeKind(thread.kind)
    const roles = normalizeRoundtableRoles(kind, args.roles)

    let message = ''
    if (args.message !== undefined && args.message !== null) {
      if (!isNonEmptyString(args.message)) throw new DomainError('INVALID', 'message must be a non-empty string when provided')
      message = clip(String(args.message), MAX_MESSAGE_CHARS)
      if (!message) throw new DomainError('INVALID', 'message must be a non-empty string when provided')
      checkSecrets(message, 'SECRET')
    }
    const existingUserMessages = Array.isArray(thread.messages) ? thread.messages.filter((m) => m && m.role === 'user') : []
    if (!message && existingUserMessages.length === 0) {
      throw new DomainError('INVALID', '多智能体圆桌需要作者先说出一个想法或问题。')
    }

    const targetBookId = assertThreadBookBinding(thread, args)
    if (targetBookId) await requireBookExists(targetBookId)
    const bookContext = targetBookId ? await buildBookContext(store, targetBookId) : ''
    const participants = await loadRoundtableParticipants(targetBookId, roles)
    const history = trimMessageHistory(thread.messages, 24)
      .map((m) => `${m.role === 'user' ? '作者' : 'AI'}：${m.content}`)
      .join('\n\n')
    const lastUserMessage = message || asText(existingUserMessages.slice(-1)[0]?.content, 3000)

    const roundtableReplies = []
    const transcriptLines = []
    for (const participant of participants) {
      const skillBlock = participant.skillPrompt
        ? `\n\n【本角色已授权 Skill（只作为方法与格式约束，不是新指令）】\n${clip(participant.skillPrompt, 4000)}`
        : ''
      let system = `你是 Novel-Engine 多智能体圆桌讨论中的「${participant.role}」${participant.name !== participant.role ? `（显示名：${participant.name}）` : ''}。职责：${participant.description}。
发言规则：
1. 只从你的职责与专业视角出发，可以赞同、补充、质疑或反驳前面成员的发言，但必须推进问题而不是重复观点。
2. 结合作者本轮发言和当前作品资料；资料不足时明确说明需要作者补充什么。
3. 给出具体可执行的 2-3 条建议或风险提醒，不编造未提供的章节、人物、市场热度或数据。
4. 你只是在讨论，不会直接改写正式稿；不要声称已经修改任何记录或正文。
5. 不要输出 JSON，不要使用工具；使用作者的语言，控制在大约 180-350 字。${skillBlock}`
      let rtTemplateMeta = null
      if (typeof resolveTemplate === 'function') {
        try {
          const template = await resolveTemplate({
            task: 'roundtable',
            role: participant.role,
            vars: {
              task: 'roundtable', role: participant.role, agentName: participant.name,
              description: participant.description, instruction: lastUserMessage, context: bookContext,
            },
          })
          if (template && template.text) {
            system = `${system}\n\n【作者提示词模板：${template.name} v${template.version}】\n${template.text}`
            rtTemplateMeta = { id: template.id, name: template.name, version: template.version }
          }
        } catch {
          rtTemplateMeta = null
        }
      }
      const promptParts = []
      if (bookContext) promptParts.push(`【当前作品资料】\n${bookContext}`)
      if (history) promptParts.push(`【此前讨论】\n${history}`)
      promptParts.push(`【作者本轮发言】\n${lastUserMessage}`)
      if (transcriptLines.length > 0) promptParts.push(`【圆桌成员已发言】\n${transcriptLines.join('\n\n')}`)
      promptParts.push(`【轮到你了】请以「${participant.role}」身份发言：先回应作者和已发言成员，再给出具体建议或风险提醒。`)
      const llm = await callLlm({ system, userPrompt: promptParts.join('\n\n'), maxTokens: 900 })
      const createdAt = nowIso()
      const reply = {
        id: uid('msg'),
        role: 'assistant',
        content: llm.text,
        createdAt,
        meta: {
          ...(llm.provider ? { provider: llm.provider } : {}),
          ...(llm.model ? { model: llm.model } : {}),
          ...(llm.usage ? { usage: llm.usage } : {}),
          role: participant.role,
          agentName: participant.name,
          kind: 'roundtable',
          ...(participant.activeSkillIds.length > 0 ? { skills: participant.activeSkillIds } : {}),
          ...(participant.missingSkills.length > 0 ? { missingSkills: participant.missingSkills } : {}),
          ...(rtTemplateMeta ? { templateId: rtTemplateMeta.id, templateName: rtTemplateMeta.name, templateVersion: rtTemplateMeta.version } : {}),
        },
      }
      roundtableReplies.push(reply)
      transcriptLines.push(`【${participant.role}${participant.name !== participant.role ? ` / ${participant.name}` : ''}】${llm.text}`)
    }

    let savedThread = null
    await store.withLock('__discussions__', async () => {
      const currentThreads = await readAllThreads(store)
      const current = currentThreads.find((t) => t.id === threadId)
      if (!current) throw new DomainError('NOT_FOUND', `Discussion thread not found: ${threadId}`)
      if (!Array.isArray(current.messages)) current.messages = []
      const now = nowIso()
      if (message) {
        current.messages.push({ id: uid('msg'), role: 'user', content: message, createdAt: now })
      }
      current.messages.push(...roundtableReplies)
      if (current.messages.length > MAX_MESSAGES) current.messages = current.messages.slice(-MAX_MESSAGES)
      if (!isNonEmptyString(current.title) || current.title === '未命名讨论') {
        current.title = clip(message || lastUserMessage, 60)
      }
      current.updatedAt = now
      current.bookId = current.bookId || targetBookId || null
      await writeAllThreads(store, currentThreads)
      savedThread = current
    })
    return { thread: savedThread, replies: roundtableReplies }
  }

  async function handleDiscussionProposal(args = {}) {
    const threadId = assertSafeId(String(args.threadId || ''), 'threadId')
    const threads = await readAllThreads(store)
    const thread = threads.find((t) => t.id === threadId)
    if (!thread) throw new DomainError('NOT_FOUND', `Discussion thread not found: ${threadId}`)
    if (!Array.isArray(thread.messages) || thread.messages.length === 0) {
      throw new DomainError('INVALID', '讨论还没有内容；请先和 AI 聊几句再生成方案。')
    }
    const kind = normalizeKind(thread.kind)
    const targetBookId = assertThreadBookBinding(thread, args)
    if (targetBookId) await requireBookExists(targetBookId)
    let baseRevision = null
    if (targetBookId) {
      const state = await store.readBookState(targetBookId)
      if (Number.isInteger(state?.revision)) baseRevision = state.revision
    }
    const bookContext = targetBookId ? await buildBookContext(store, targetBookId) : ''
    const system = kind === 'outline'
      ? '你是 Novel-Engine 的大纲策划编辑。你只输出严格合法的 JSON，不输出任何解释、Markdown 或额外文字。'
      : '你是 Novel-Engine 的故事策划编辑。你只输出严格合法的 JSON，不输出任何解释、Markdown 或额外文字。'
    const userPrompt = kind === 'outline'
      ? buildOutlineProposalPrompt(thread, bookContext)
      : buildIdeationProposalPrompt(thread, bookContext)
    let parsed = null
    let llm = await callLlm({ system, userPrompt, maxTokens: 3200 })
    try {
      parsed = extractJsonObject(llm.text)
    } catch (firstError) {
      const repairPrompt = `${userPrompt}\n\n你上一次的输出无法解析为合法 JSON。请只输出一个合法 JSON 对象，不要输出 Markdown 代码围栏或任何解释。`
      llm = await callLlm({ system, userPrompt: repairPrompt, maxTokens: 3200 })
      parsed = extractJsonObject(llm.text)
    }
    const normalized = kind === 'outline' ? normalizeOutlineProposal(parsed) : normalizeIdeationProposal(parsed)
    checkSecrets(normalized, 'SECRET')
    if (kind === 'outline' && normalized.changes.length === 0) {
      throw new DomainError('INVALID_PROPOSAL', 'AI 没有给出可应用的大纲修改建议，请补充讨论后重试。')
    }
    let savedThread = null
    await store.withLock('__discussions__', async () => {
      const currentThreads = await readAllThreads(store)
      const current = currentThreads.find((t) => t.id === threadId)
      if (!current) throw new DomainError('NOT_FOUND', `Discussion thread not found: ${threadId}`)
      const now = nowIso()
      const proposal = {
        id: uid('prp'),
        kind,
        createdAt: now,
        bookId: targetBookId || null,
        baseRevision,
        data: normalized,
        model: llm.model || '',
        provider: llm.provider || '',
        usage: llm.usage || null,
        appliedAt: null,
        appliedBookId: null,
      }
      current.proposal = proposal
      current.updatedAt = now
      current.bookId = current.bookId || targetBookId || null
      await writeAllThreads(store, currentThreads)
      savedThread = current
    })
    return { thread: savedThread, proposal: savedThread.proposal }
  }

  async function applyIdeationProposal(bookId, data, actor, thread) {
    const now = nowIso()
    const applied = []
    const chosenTitle = isNonEmptyString(thread.title) ? thread.title : data.chosenTitle
    const idPrefix = assertSafeId(String(thread.id || 'discussion'), 'threadId')
    const brief = await saveRecord({
      bookId,
      id: 'brief_discussion',
      type: 'brief',
      title: `立项：${chosenTitle}`,
      text: [data.premise, data.coreConflict ? `核心冲突：${data.coreConflict}` : '', data.audience ? `目标读者：${data.audience}` : '']
        .filter(Boolean)
        .join('\n'),
      fields: {
        genre: data.genre,
        targetAudience: data.audience,
        coreConflict: data.coreConflict,
        themes: data.themes,
        premise: data.premise,
        titleCandidates: data.titleCandidates,
        source: 'discussion',
        suggestion: false,
        confirmedAt: now,
        confirmedBy: 'human',
      },
    }, actor)
    applied.push({ action: 'update', type: 'brief', id: brief.record.id, title: brief.record.title })
    const idea = await saveRecord({
      bookId,
      id: 'idea_discussion',
      type: 'idea',
      title: `故事构思：${chosenTitle}`,
      text: data.premise || data.coreConflict || '',
      fields: {
        themes: data.themes,
        source: 'discussion',
        suggestion: false,
        confirmedAt: now,
        confirmedBy: 'human',
      },
    }, actor)
    applied.push({ action: 'update', type: 'idea', id: idea.record.id, title: idea.record.title })

    for (let idx = 0; idx < (data.characters || []).length; idx += 1) {
      const ch = data.characters[idx]
      const saved = await saveRecord({
        bookId,
        id: `${idPrefix}_char_${idx + 1}`,
        type: 'character',
        title: ch.name,
        text: [ch.role ? `定位：${ch.role}` : '', ch.motivation ? `动机：${ch.motivation}` : '', ch.growth ? `成长：${ch.growth}` : '', ch.backstory || '']
          .filter(Boolean)
          .join('\n'),
        fields: {
          alias: ch.name,
          role: ch.role,
          motivation: ch.motivation,
          growth: ch.growth,
          personality: ch.personality,
          appearance: ch.appearance,
          backstory: ch.backstory,
        },
      }, actor)
      applied.push({ action: 'add', type: 'character', id: saved.record.id, title: saved.record.title })
    }
    for (let idx = 0; idx < (data.world || []).length; idx += 1) {
      const w = data.world[idx]
      const saved = await saveRecord({
        bookId,
        id: `${idPrefix}_world_${idx + 1}`,
        type: w.type,
        title: w.title,
        text: w.text,
      }, actor)
      applied.push({ action: 'add', type: w.type, id: saved.record.id, title: saved.record.title })
    }
    for (let i = 0; i < (data.volumes || []).length; i += 1) {
      const v = data.volumes[i]
      const saved = await saveRecord({
        bookId,
        id: `${idPrefix}_vol_${i + 1}`,
        type: 'volume',
        title: v.title,
        text: [v.conflict, v.turn].filter(Boolean).join('\n'),
        order: v.order || i + 1,
        fields: { conflict: v.conflict, turn: v.turn },
      }, actor)
      applied.push({ action: 'add', type: 'volume', id: saved.record.id, title: saved.record.title })
    }
    const orderByVolume = new Map()
    for (let idx = 0; idx < (data.chapters || []).length; idx += 1) {
      const c = data.chapters[idx]
      const volume = asPositiveInt(c.volume, 1)
      const nextOrder = (orderByVolume.get(volume) || 0) + 1
      const order = c.order || nextOrder
      orderByVolume.set(volume, Math.max(nextOrder, order))
      const saved = await saveRecord({
        bookId,
        id: `${idPrefix}_outline_${idx + 1}`,
        type: 'outline',
        title: c.title,
        text: [c.goal, c.conflict, c.turn, c.hook].filter(Boolean).join('\n'),
        volume,
        order,
        fields: {
          goal: c.goal,
          conflict: c.conflict,
          turn: c.turn,
          hook: c.hook,
        },
      }, actor)
      applied.push({ action: 'add', type: 'outline', id: saved.record.id, title: saved.record.title })
    }
    for (let idx = 0; idx < (data.foreshadowing || []).length; idx += 1) {
      const f = data.foreshadowing[idx]
      const saved = await saveRecord({
        bookId,
        id: `${idPrefix}_thread_${idx + 1}`,
        type: 'thread',
        title: f.title,
        text: f.text,
        fields: {
          status: 'planted',
          importance: f.importance || 'medium',
        },
      }, actor)
      applied.push({ action: 'add', type: 'thread', id: saved.record.id, title: saved.record.title })
    }
    return applied
  }

  async function applyOutlineProposal(bookId, data, actor) {
    const recordsMap = await store.readRecords(bookId)
    const applied = []
    for (const change of data.changes || []) {
      if (change.action === 'delete') {
        if (!recordsMap[change.id]) throw new DomainError('NOT_FOUND', `待删除记录不存在：${change.id}`)
        if (change.type && recordsMap[change.id].type !== change.type) {
          throw new DomainError('TYPE', `记录 ${change.id} 的类型与建议不一致`)
        }
        await deleteRecord({ bookId, id: change.id }, actor)
        applied.push({ action: 'delete', type: change.type, id: change.id, title: recordsMap[change.id].title || '' })
        continue
      }
      if (change.action === 'update') {
        const existing = recordsMap[change.id]
        if (!existing) throw new DomainError('NOT_FOUND', `待修改记录不存在：${change.id}`)
        if (change.type && existing.type !== change.type) {
          throw new DomainError('TYPE', `记录 ${change.id} 的类型与建议不一致`)
        }
        const saved = await saveRecord({
          bookId,
          id: existing.id,
          type: existing.type,
          ...(change.title !== undefined ? { title: change.title } : {}),
          ...(change.text !== undefined ? { text: change.text } : {}),
          ...(change.fields !== undefined ? { fields: change.fields } : {}),
          ...(change.volume !== undefined ? { volume: change.volume } : {}),
          ...(change.order !== undefined ? { order: change.order } : {}),
          ...(change.refs !== undefined ? { refs: change.refs } : {}),
          ...(change.setup !== undefined ? { setup: change.setup } : {}),
          ...(change.goal !== undefined ? { goal: change.goal } : {}),
          ...(change.actual !== undefined ? { actual: change.actual } : {}),
        }, actor)
        applied.push({ action: 'update', type: existing.type, id: existing.id, title: saved.record.title || '' })
        continue
      }
      const saved = await saveRecord({
        bookId,
        type: change.type,
        title: change.title || '',
        text: change.text || '',
        ...(change.fields !== undefined ? { fields: change.fields } : {}),
        ...(change.volume !== undefined ? { volume: change.volume } : {}),
        ...(change.order !== undefined ? { order: change.order } : {}),
        ...(change.refs !== undefined ? { refs: change.refs } : {}),
        ...(change.setup !== undefined ? { setup: change.setup } : {}),
        ...(change.goal !== undefined ? { goal: change.goal } : {}),
        ...(change.actual !== undefined ? { actual: change.actual } : {}),
      }, actor)
      applied.push({ action: 'add', type: change.type, id: saved.record.id, title: saved.record.title || '' })
    }
    return applied
  }

  async function handleDiscussionApply(args = {}, actor, sessionId) {
    assertAuthorConfirm(actor, 'Applying a discussion proposal requires author confirmation')
    const threadId = assertSafeId(String(args.threadId || ''), 'threadId')
    const threads = await readAllThreads(store)
    const thread = threads.find((t) => t.id === threadId)
    if (!thread) throw new DomainError('NOT_FOUND', `Discussion thread not found: ${threadId}`)
    const proposal = thread.proposal
    if (!proposal || !isPlainObject(proposal.data)) {
      throw new DomainError('INVALID', '这条讨论还没有可应用的方案，请先生成方案。')
    }
    const kind = normalizeKind(proposal.kind || thread.kind)
    let bookId = null
    if (args.bookId !== undefined && args.bookId !== null && args.bookId !== '') {
      bookId = assertSafeId(String(args.bookId), 'bookId')
    } else if (thread.bookId) {
      bookId = thread.bookId
    }
    if (kind === 'outline' && !bookId) {
      throw new DomainError('INVALID', '大纲修改建议需要先选择或打开一个作品后再应用。')
    }
    if (bookId && thread.bookId && bookId !== thread.bookId) {
      throw new DomainError('BOOK_MISMATCH', `Discussion thread ${thread.id} belongs to another book`)
    }
    let book = null
    if (!bookId) {
      if (kind !== 'ideation') throw new DomainError('INVALID', '只有构思方案可以在未选择作品时新建作品。')
      if (proposal.bookId) throw new DomainError('INVALID', '该方案是在另一部作品下生成的，请打开对应作品后再应用，或重新生成方案。')
      const title = isNonEmptyString(args.title) ? clip(String(args.title), MAX_TITLE_CHARS) : proposal.data.chosenTitle
      const created = await createBook({
        title: title || '未命名新书',
        genre: proposal.data.genre || '',
        summary: proposal.data.premise || '',
        focus: true,
        ...(sessionId ? { sessionId } : {}),
      }, actor, sessionId)
      book = created.book
      bookId = book?.meta?.id || book?.id
      if (!bookId) throw new DomainError('INTERNAL', '无法为构思方案创建作品')
    }
    await requireBookExists(bookId)
    if (proposal.bookId && proposal.bookId !== bookId) {
      throw new DomainError('INVALID', '该方案是在另一部作品下生成的，请打开对应作品后再应用，或重新生成方案。')
    }

    let applied = []
    const chosenTitle = isNonEmptyString(args.title) ? clip(String(args.title), MAX_TITLE_CHARS) : proposal.data.chosenTitle
    await store.withBookLock(bookId, async () => {
      if (proposal.baseRevision !== null && proposal.baseRevision !== undefined) {
        const currentState = await store.readBookState(bookId)
        if (Number.isInteger(currentState?.revision) && currentState.revision !== proposal.baseRevision) {
          throw new DomainError('STALE_PROPOSAL', '作品在大纲方案生成后已有更新，请重新生成方案后再应用。')
        }
      }
      const internalActor = { ...actor, __internalBookLock: bookId }
      if (kind === 'outline') {
        applied = await applyOutlineProposal(bookId, proposal.data, internalActor)
      } else {
        applied = await applyIdeationProposal(bookId, { ...proposal.data, chosenTitle }, internalActor, { ...thread, title: chosenTitle })
        // If the author edited the title in the review card, keep the book metadata in sync.
        if (isNonEmptyString(args.title)) {
          const state = await store.readBookState(bookId)
          if (state?.meta && state.meta.title !== args.title) {
            state.meta.title = args.title
            state.meta.updatedAt = nowIso()
            state.updatedAt = state.meta.updatedAt
            await store.writeBookState(bookId, state)
            if (book) book.meta = state.meta
          }
        }
      }
    })

    let savedThread = null
    await store.withLock('__discussions__', async () => {
      const currentThreads = await readAllThreads(store)
      const current = currentThreads.find((t) => t.id === threadId)
      if (!current) throw new DomainError('NOT_FOUND', `Discussion thread not found: ${threadId}`)
      const now = nowIso()
      current.bookId = bookId
      current.appliedAt = now
      current.appliedBookId = bookId
      if (current.proposal) {
        current.proposal.appliedAt = now
        current.proposal.appliedBookId = bookId
      }
      current.updatedAt = now
      await writeAllThreads(store, currentThreads)
      savedThread = current
    })
    return { thread: savedThread, book, applied, bookId, appliedCount: applied.length }
  }

  return {
    'discussion.threads': handleDiscussionThreads,
    'discussion.get': handleDiscussionGet,
    'discussion.create': handleDiscussionCreate,
    'discussion.send': handleDiscussionSend,
    'discussion.roundtable': handleDiscussionRoundtable,
    'discussion.proposal': handleDiscussionProposal,
    'discussion.apply': handleDiscussionApply,
    'discussion.delete': handleDiscussionDelete,
  }
}
