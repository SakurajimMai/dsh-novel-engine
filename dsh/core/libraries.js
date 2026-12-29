import { randomBytes } from 'node:crypto'
import {
  DomainError,
  RECORD_TYPE_SET,
  assertAuthorConfirm,
  assertSafeId,
  checkSecrets,
  isNonEmptyString,
  isPlainObject,
} from './domain.js'

export const LIBRARY_ACTIONS = Object.freeze([
  'prompts.list',
  'prompts.save',
  'prompts.toggle',
  'prompts.render',
  'prompts.rollback',
  'prompts.delete',
  'genres.list',
  'genres.save',
  'genres.delete',
  'genres.apply',
  'samples.list',
  'samples.save',
  'samples.copyToBook',
  'samples.delete',
])

export const PROMPT_TASKS = Object.freeze(['continue', 'expand', 'polish', 'review', 'discussion', 'roundtable', 'proposal'])
const TASK_SET = new Set(PROMPT_TASKS)
const SAMPLE_KINDS = Object.freeze(['character', 'faction', 'place', 'rule', 'ability', 'history', 'culture'])
const SAMPLE_KIND_SET = new Set(SAMPLE_KINDS)
const MAX_TEMPLATES = 100
const MAX_VERSIONS = 30
const MAX_CONTENT_CHARS = 8000
const MAX_SAMPLES = 300
const PROMPT_PLACEHOLDERS = Object.freeze([
  'task', 'role', 'agentName', 'description', 'genre', 'title', 'author', 'instruction',
  'context', 'selection', 'chapterTitle', 'bookTitle', 'language',
])
const PLACEHOLDER_SET = new Set(PROMPT_PLACEHOLDERS)

function uid(prefix) {
  return `${prefix}_${randomBytes(6).toString('hex')}`
}

function nowIso() {
  return new Date().toISOString()
}

function clip(value, max) {
  const text = String(value ?? '').trim()
  return text.length > max ? text.slice(0, max) : text
}

export const BUILTIN_GENRE_TEMPLATES = Object.freeze([
  {
    id: 'builtin:xuanhuan-upgrade', builtIn: true, name: '玄幻升级', genre: '玄幻',
    summary: '少年/废柴开局，获得金手指，宗门与秘境层层升级，最终对抗更高位面。',
    structure: ['开局困境与金手指', '初入宗门/势力', '秘境试炼与第一次大逆转', '宗门大战/身份揭露', '位面真相与终局'],
    tropes: ['退婚/逐出', '秘境夺宝', '越级挑战', '底牌反转', '宗门大比'],
    archetypes: ['隐忍天才主角', '亦师亦友的老者', '傲慢同门', '幕后大反派'],
    pacing: '每 3–5 章一个小爽点，每卷一次大反转，卷末抛出更大世界钩子。',
  },
  {
    id: 'builtin:mystery', builtIn: true, name: '悬疑推理', genre: '悬疑',
    summary: '一桩核心案件牵出旧案，主角在调查中不断发现自己的秘密，双线收束。',
    structure: ['异常事件/无名尸', '调查与嫌疑人网络', '第二起案件/伪解答', '旧案真相浮出', '主角身份反转与终局选择'],
    tropes: ['雨夜', '旧照片', '匿名警告', '不可靠叙述者', '看似无关的细节回收'],
    archetypes: ['执念调查者', '沉默知情者', '提供错误方向的搭档', '隐藏最深的真凶'],
    pacing: '每章至少一个新线索或误导，每 3 章一次信息反转，结局前回收所有关键伏笔。',
  },
  {
    id: 'builtin:urban-romance', builtIn: true, name: '都市言情', genre: '都市言情',
    summary: '两个各有困境的人在现实压力中靠近、误解、分离再重逢，完成自我成长。',
    structure: ['意外相遇', '被迫合作/同居', '心动与误会', '现实压力与短暂分离', '成长后的双向奔赴'],
    tropes: ['雨夜共伞', '误会冷战', '前任回归', '事业危机', '多年后重逢'],
    archetypes: ['独立坚韧女主', '外冷内热男主', '毒舌闺蜜/兄弟', '制造压力的长辈或对手'],
    pacing: '感情推进与事业线交替，每 2–3 章一次小事升温，每卷末设置情感转折。',
  },
  {
    id: 'builtin:sci-fi', builtIn: true, name: '科幻冒险', genre: '科幻',
    summary: '一艘船/一座城/一次跃迁引发危机，主角团队在规则限制下破解真相。',
    structure: ['日常与异常信号', '出发/探索', '规则揭示与代价', '团队分裂与背叛', '真相抉择'],
    tropes: ['未知坐标', 'AI 异常', '舱室故障', '文明遗迹', '牺牲式选择'],
    archetypes: ['理性舰长', '天才工程师', '冲动战斗员', '隐藏议程的乘客'],
    pacing: '每章一个技术悬念或生存压力，每卷揭开一层世界规则。',
  },
  {
    id: 'builtin:historical', builtIn: true, name: '历史权谋', genre: '历史',
    summary: '小人物被卷入朝堂更迭，在多方势力间借势、破局并承担代价。',
    structure: ['卷入风波', '站队与第一次博弈', '权力真空', '盟友背叛/身份暴露', '新秩序与个人抉择'],
    tropes: ['密诏', '朝堂辩论', '边关告急', '粮道与情报战', '功高震主'],
    archetypes: ['寒门谋士', '铁血将军', '深宫棋子', '老谋深算的相国'],
    pacing: '以事件推进权谋，每 2–3 章一次立场变化，卷末改变权力格局。',
  },
])

const SAMPLE_FIELD_KEYS = Object.freeze([
  'alias', 'role', 'age', 'birthYear', 'appearance', 'personality', 'backstory', 'motivation', 'growth', 'tags',
  'era', 'region', 'scope', 'ban', 'contradictions', 'affinity',
])

function normalizePromptTemplate(raw, existing = null) {
  if (!isPlainObject(raw)) throw new DomainError('INVALID', 'template must be an object')
  const task = isNonEmptyString(raw.task) ? raw.task.trim() : ''
  if (!TASK_SET.has(task)) throw new DomainError('INVALID', `task must be one of ${PROMPT_TASKS.join(' | ')}`)
  const name = clip(raw.name, 80) || '未命名模板'
  const content = typeof raw.content === 'string' ? raw.content.trim() : ''
  if (!content) throw new DomainError('INVALID', 'content must be a non-empty string')
  if (content.length > MAX_CONTENT_CHARS) throw new DomainError('INVALID', `content exceeds ${MAX_CONTENT_CHARS} characters`)
  checkSecrets(content, 'SECRET')
  const now = nowIso()
  const id = existing?.id || uid('tpl')
  const versions = Array.isArray(existing?.versions) ? [...existing.versions] : []
  const latest = versions[versions.length - 1]
  if (!latest || latest.content !== content) {
    versions.push({
      version: (latest?.version || 0) + 1,
      content,
      note: clip(raw.note, 200) || '',
      createdAt: now,
    })
  }
  if (versions.length > MAX_VERSIONS) versions.splice(0, versions.length - MAX_VERSIONS)
  return {
    id,
    name,
    description: clip(raw.description, 300),
    task,
    role: clip(raw.role, 40),
    genre: clip(raw.genre, 40),
    enabled: raw.enabled !== undefined ? raw.enabled !== false : (existing ? existing.enabled !== false : true),
    versions,
    currentVersion: versions[versions.length - 1].version,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  }
}

export function renderPromptTemplateContent(content, vars = {}) {
  const source = String(content ?? '')
  const replaced = []
  const unknown = []
  const out = source.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key) => {
    if (!PLACEHOLDER_SET.has(key)) {
      if (!unknown.includes(key)) unknown.push(key)
      return match
    }
    replaced.push(key)
    const value = vars[key]
    return value === undefined || value === null ? '' : String(value)
  })
  return { text: out, replaced: [...new Set(replaced)], unknownPlaceholders: unknown }
}

function normalizeSample(raw, existing = null) {
  if (!isPlainObject(raw)) throw new DomainError('INVALID', 'sample must be an object')
  const kind = isNonEmptyString(raw.kind) ? raw.kind.trim() : ''
  if (!SAMPLE_KIND_SET.has(kind)) throw new DomainError('INVALID', `kind must be one of ${SAMPLE_KINDS.join(' | ')}`)
  const title = clip(raw.title, 120)
  if (!title) throw new DomainError('INVALID', 'title must be a non-empty string')
  const text = typeof raw.text === 'string' ? clip(raw.text, 4000) : ''
  const fields = {}
  if (isPlainObject(raw.fields)) {
    for (const key of SAMPLE_FIELD_KEYS) {
      if (raw.fields[key] !== undefined) fields[key] = raw.fields[key]
    }
  }
  checkSecrets({ title, text, fields }, 'SECRET')
  const now = nowIso()
  return {
    id: existing?.id || uid('smp'),
    kind,
    title,
    text,
    fields,
    tags: Array.isArray(raw.tags) ? raw.tags.filter(isNonEmptyString).map((t) => clip(t, 24)).slice(0, 12) : (existing?.tags || []),
    ...(isNonEmptyString(raw.sourceBookId) ? { sourceBookId: assertSafeId(raw.sourceBookId.trim(), 'sourceBookId') } : (existing?.sourceBookId ? { sourceBookId: existing.sourceBookId } : {})),
    ...(isNonEmptyString(raw.sourceRecordId) ? { sourceRecordId: assertSafeId(raw.sourceRecordId.trim(), 'sourceRecordId') } : {}),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  }
}

export function createLibraryHandlers(deps) {
  const {
    store,
    requireBookExists,
    saveRecord,
    findPromptTemplate,
    findGenreTemplate,
  } = deps

  // ---------- F38 Prompt templates ----------
  async function handlePromptsList() {
    const templates = await store.readPromptTemplates()
    return {
      templates: templates.map((tpl) => ({
        ...tpl,
        versionCount: Array.isArray(tpl.versions) ? tpl.versions.length : 0,
        currentContent: tpl.versions?.[tpl.versions.length - 1]?.content || '',
      })),
      tasks: [...PROMPT_TASKS],
      placeholders: [...PROMPT_PLACEHOLDERS],
    }
  }

  async function handlePromptsSave(args = {}, actor) {
    assertAuthorConfirm(actor, 'Saving a prompt template requires author confirmation')
    return store.withLibraryLock(async () => {
      const templates = await store.readPromptTemplates()
      let existing = null
      if (isNonEmptyString(args.id)) {
        const id = assertSafeId(args.id.trim(), 'id')
        existing = templates.find((t) => t.id === id) || null
        if (!existing) throw new DomainError('NOT_FOUND', `Prompt template not found: ${id}`)
      } else if (templates.length >= MAX_TEMPLATES) {
        throw new DomainError('INVALID', `At most ${MAX_TEMPLATES} prompt templates`)
      }
      const tpl = normalizePromptTemplate(args, existing)
      if (existing) {
        const idx = templates.findIndex((t) => t.id === existing.id)
        templates[idx] = tpl
      } else {
        templates.push(tpl)
      }
      await store.writePromptTemplates(templates)
      return { template: tpl, templates }
    })
  }

  async function handlePromptsToggle(args = {}, actor) {
    assertAuthorConfirm(actor, 'Toggling a prompt template requires author confirmation')
    const id = assertSafeId(String(args.id || ''), 'id')
    return store.withLibraryLock(async () => {
      const templates = await store.readPromptTemplates()
      const tpl = templates.find((t) => t.id === id)
      if (!tpl) throw new DomainError('NOT_FOUND', `Prompt template not found: ${id}`)
      tpl.enabled = args.enabled !== false
      tpl.updatedAt = nowIso()
      await store.writePromptTemplates(templates)
      return { template: tpl }
    })
  }

  async function handlePromptsRender(args = {}) {
    const id = assertSafeId(String(args.id || ''), 'id')
    const templates = await store.readPromptTemplates()
    const tpl = templates.find((t) => t.id === id)
    if (!tpl) throw new DomainError('NOT_FOUND', `Prompt template not found: ${id}`)
    const versionArg = args.version
    let version = tpl.versions[tpl.versions.length - 1]
    if (versionArg !== undefined && versionArg !== null) {
      if (!Number.isInteger(versionArg) || versionArg < 1) throw new DomainError('INVALID', 'version must be a positive integer')
      version = tpl.versions.find((v) => v.version === versionArg)
      if (!version) throw new DomainError('NOT_FOUND', `Template version not found: ${versionArg}`)
    }
    const vars = isPlainObject(args.vars) ? args.vars : {}
    const safeVars = {}
    for (const key of PROMPT_PLACEHOLDERS) {
      if (vars[key] !== undefined && vars[key] !== null) {
        const value = String(vars[key])
        checkSecrets(value, 'SECRET')
        safeVars[key] = value.slice(0, 4000)
      }
    }
    const rendered = renderPromptTemplateContent(version.content, safeVars)
    return { id: tpl.id, name: tpl.name, task: tpl.task, version: version.version, ...rendered, enabled: tpl.enabled !== false }
  }

  async function handlePromptsRollback(args = {}, actor) {
    assertAuthorConfirm(actor, 'Rolling back a prompt template requires author confirmation')
    const id = assertSafeId(String(args.id || ''), 'id')
    if (!Number.isInteger(args.version) || args.version < 1) throw new DomainError('INVALID', 'version must be a positive integer')
    return store.withLibraryLock(async () => {
      const templates = await store.readPromptTemplates()
      const tpl = templates.find((t) => t.id === id)
      if (!tpl) throw new DomainError('NOT_FOUND', `Prompt template not found: ${id}`)
      const target = tpl.versions.find((v) => v.version === args.version)
      if (!target) throw new DomainError('NOT_FOUND', `Template version not found: ${args.version}`)
      const current = tpl.versions[tpl.versions.length - 1]
      if (current && current.content === target.content) throw new DomainError('NO_CHANGE', 'This version is already the current version')
      const now = nowIso()
      tpl.versions.push({ version: (current?.version || 0) + 1, content: target.content, note: `rollback to v${args.version}`, createdAt: now })
      if (tpl.versions.length > MAX_VERSIONS) tpl.versions.splice(0, tpl.versions.length - MAX_VERSIONS)
      tpl.currentVersion = tpl.versions[tpl.versions.length - 1].version
      tpl.updatedAt = now
      await store.writePromptTemplates(templates)
      return { template: tpl }
    })
  }

  async function handlePromptsDelete(args = {}, actor) {
    assertAuthorConfirm(actor, 'Deleting a prompt template requires author confirmation')
    const id = assertSafeId(String(args.id || ''), 'id')
    return store.withLibraryLock(async () => {
      const templates = await store.readPromptTemplates()
      const next = templates.filter((t) => t.id !== id)
      if (next.length === templates.length) throw new DomainError('NOT_FOUND', `Prompt template not found: ${id}`)
      await store.writePromptTemplates(next)
      return { deleted: true, id }
    })
  }

  // ---------- F39 Genre templates ----------
  async function handleGenresList() {
    const custom = await store.readGenreTemplates()
    return { templates: [...BUILTIN_GENRE_TEMPLATES, ...custom.map((t) => ({ ...t, builtIn: false }))] }
  }

  async function handleGenresSave(args = {}, actor) {
    assertAuthorConfirm(actor, 'Saving a genre template requires author confirmation')
    return store.withLibraryLock(async () => {
      const templates = await store.readGenreTemplates()
      let existing = null
      if (isNonEmptyString(args.id)) {
        const id = assertSafeId(args.id.trim(), 'id')
        existing = templates.find((t) => t.id === id) || null
        if (!existing) throw new DomainError('NOT_FOUND', `Genre template not found: ${id}`)
      } else if (templates.length >= MAX_TEMPLATES) {
        throw new DomainError('INVALID', `At most ${MAX_TEMPLATES} custom genre templates`)
      }
      const name = clip(args.name, 80)
      if (!name) throw new DomainError('INVALID', 'name must be a non-empty string')
      const toArray = (v) => Array.isArray(v) ? v.filter(isNonEmptyString).map((x) => clip(x, 200)).slice(0, 30) : []
      const doc = {
        id: existing?.id || uid('gnr'),
        name,
        genre: clip(args.genre, 40),
        summary: clip(args.summary, 600),
        structure: toArray(args.structure),
        tropes: toArray(args.tropes),
        archetypes: toArray(args.archetypes),
        pacing: clip(args.pacing, 600),
        enabled: args.enabled !== undefined ? args.enabled !== false : (existing?.enabled !== false),
        createdAt: existing?.createdAt || nowIso(),
        updatedAt: nowIso(),
      }
      checkSecrets(doc, 'SECRET')
      if (existing) templates[templates.findIndex((t) => t.id === existing.id)] = doc
      else templates.push(doc)
      await store.writeGenreTemplates(templates)
      return { template: doc, templates }
    })
  }

  async function handleGenresDelete(args = {}, actor) {
    assertAuthorConfirm(actor, 'Deleting a genre template requires author confirmation')
    const id = assertSafeId(String(args.id || ''), 'id')
    if (id.startsWith('builtin:')) throw new DomainError('DENIED', 'Built-in genre templates cannot be deleted')
    return store.withLibraryLock(async () => {
      const templates = await store.readGenreTemplates()
      const next = templates.filter((t) => t.id !== id)
      if (next.length === templates.length) throw new DomainError('NOT_FOUND', `Genre template not found: ${id}`)
      await store.writeGenreTemplates(next)
      return { deleted: true, id }
    })
  }

  async function handleGenresApply(args = {}, actor) {
    assertAuthorConfirm(actor, 'Applying a genre template as a project suggestion requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    await requireBookExists(bookId)
    const templateId = isNonEmptyString(args.templateId) ? assertSafeId(args.templateId.trim(), 'templateId') : ''
    const tpl = typeof findGenreTemplate === 'function' ? await findGenreTemplate(templateId) : null
    if (tpl && tpl.enabled === false) throw new DomainError('PLUGIN_DISABLED', `Genre template is disabled: ${templateId}`)
    if (!tpl) throw new DomainError('NOT_FOUND', `Genre template not found: ${templateId}`)
    const contentLines = [
      tpl.summary,
      tpl.structure?.length ? `结构参考：${tpl.structure.join(' → ')}` : '',
      tpl.tropes?.length ? `常见桥段：${tpl.tropes.join('、')}` : '',
      tpl.archetypes?.length ? `人物原型：${tpl.archetypes.join('、')}` : '',
      tpl.pacing ? `节奏建议：${tpl.pacing}` : '',
    ].filter(Boolean)
    return store.withBookLock(bookId, async () => {
      const recordsMap = await store.readRecords(bookId)
      const existing = recordsMap['brief_genre_template'] || null
      const now = nowIso()
      const record = {
        id: 'brief_genre_template',
        type: 'brief',
        title: `题材模板建议：${tpl.name}`,
        text: contentLines.join('\n'),
        fields: {
          templateId: tpl.id,
          templateName: tpl.name,
          genre: tpl.genre || '',
          structure: tpl.structure || [],
          tropes: tpl.tropes || [],
          archetypes: tpl.archetypes || [],
          pacing: tpl.pacing || '',
          suggestion: true,
          suggestionSource: 'genre_template',
        },
        refs: [],
        source: null,
        quote: null,
        enabled: true,
        resolved: false,
        revision: (existing?.revision ?? 0) + 1,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        updatedBy: actor?.kind === 'agent' ? 'agent' : 'human',
      }
      recordsMap[record.id] = record
      await store.writeRecords(bookId, recordsMap)
      return { bookId, record, template: tpl }
    })
  }

  // ---------- F40 Cross-book samples ----------
  async function handleSamplesList(args = {}) {
    let samples = await store.readWorldSamples()
    if (isNonEmptyString(args.kind)) {
      if (!SAMPLE_KIND_SET.has(args.kind.trim())) throw new DomainError('INVALID', `kind must be one of ${SAMPLE_KINDS.join(' | ')}`)
      samples = samples.filter((s) => s.kind === args.kind.trim())
    }
    return { samples, kinds: [...SAMPLE_KINDS] }
  }

  async function handleSamplesSave(args = {}, actor) {
    assertAuthorConfirm(actor, 'Saving a reusable sample requires author confirmation')
    return store.withLibraryLock(async () => {
      const samples = await store.readWorldSamples()
      let source = null
      if (isNonEmptyString(args.bookId) && isNonEmptyString(args.recordId)) {
        const bookId = assertSafeId(args.bookId.trim(), 'bookId')
        const recordId = assertSafeId(args.recordId.trim(), 'recordId')
        await requireBookExists(bookId)
        const recordsMap = await store.readRecords(bookId)
        const rec = recordsMap[recordId]
        if (!rec) throw new DomainError('NOT_FOUND', `Record not found: ${recordId}`)
        if (!SAMPLE_KIND_SET.has(rec.type)) throw new DomainError('INVALID', `Only ${SAMPLE_KINDS.join(', ')} records can be saved as samples`)
        source = {
          kind: rec.type,
          title: rec.title || rec.id,
          text: rec.text || '',
          fields: rec.fields || {},
          sourceBookId: bookId,
          sourceRecordId: recordId,
        }
      }
      let existing = null
      if (isNonEmptyString(args.id)) {
        const id = assertSafeId(args.id.trim(), 'id')
        existing = samples.find((s) => s.id === id) || null
        if (!existing) throw new DomainError('NOT_FOUND', `Sample not found: ${id}`)
      } else if (samples.length >= MAX_SAMPLES) {
        throw new DomainError('INVALID', `At most ${MAX_SAMPLES} samples`)
      }
      const sample = normalizeSample(source || args, existing)
      if (existing) samples[samples.findIndex((s) => s.id === existing.id)] = sample
      else samples.push(sample)
      await store.writeWorldSamples(samples)
      return { sample, samples }
    })
  }

  async function handleSamplesCopyToBook(args = {}, actor) {
    assertAuthorConfirm(actor, 'Copying a sample into a book requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const sampleId = assertSafeId(String(args.sampleId || ''), 'sampleId')
    await requireBookExists(bookId)
    const samples = await store.readWorldSamples()
    const sample = samples.find((s) => s.id === sampleId)
    if (!sample) throw new DomainError('NOT_FOUND', `Sample not found: ${sampleId}`)
    const saved = await saveRecord({
      bookId,
      type: sample.kind,
      title: sample.title,
      text: sample.text,
      fields: {
        ...(isPlainObject(sample.fields) ? sample.fields : {}),
        sampleSource: {
          sampleId: sample.id,
          title: sample.title,
          ...(sample.sourceBookId ? { sourceBookId: sample.sourceBookId } : {}),
        },
      },
    }, actor)
    return { bookId, sample: { ...sample, copiedRecordId: saved.record.id }, record: saved.record }
  }

  async function handleSamplesDelete(args = {}, actor) {
    assertAuthorConfirm(actor, 'Deleting a reusable sample requires author confirmation')
    const id = assertSafeId(String(args.id || ''), 'id')
    return store.withLibraryLock(async () => {
      const samples = await store.readWorldSamples()
      const next = samples.filter((s) => s.id !== id)
      if (next.length === samples.length) throw new DomainError('NOT_FOUND', `Sample not found: ${id}`)
      await store.writeWorldSamples(next)
      return { deleted: true, id }
    })
  }

  return {
    'prompts.list': handlePromptsList,
    'prompts.save': handlePromptsSave,
    'prompts.toggle': handlePromptsToggle,
    'prompts.render': handlePromptsRender,
    'prompts.rollback': handlePromptsRollback,
    'prompts.delete': handlePromptsDelete,
    'genres.list': handleGenresList,
    'genres.save': handleGenresSave,
    'genres.delete': handleGenresDelete,
    'genres.apply': handleGenresApply,
    'samples.list': handleSamplesList,
    'samples.save': handleSamplesSave,
    'samples.copyToBook': handleSamplesCopyToBook,
    'samples.delete': handleSamplesDelete,
  }
}

/** Fetch an enabled prompt template for a task (most specific role/genre match wins) and render it. */
export async function resolvePromptTemplate(store, { task, role = '', genre = '', vars = {} } = {}) {
  let templates = []
  try {
    templates = await store.readPromptTemplates()
  } catch {
    return null
  }
  const candidates = templates.filter((tpl) => tpl && tpl.enabled !== false && tpl.task === task
    && (!tpl.role || tpl.role === role)
    && (!tpl.genre || tpl.genre === genre))
  if (candidates.length === 0) return null
  const score = (tpl) => (tpl.role ? 2 : 0) + (tpl.genre ? 2 : 0)
  const best = [...candidates].sort((a, b) => score(b) - score(a) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0]
  const version = best.versions?.[best.versions.length - 1]
  if (!version) return null
  const rendered = renderPromptTemplateContent(version.content, vars)
  return {
    id: best.id,
    name: best.name,
    task: best.task,
    version: version.version,
    text: rendered.text,
    replaced: rendered.replaced,
    unknownPlaceholders: rendered.unknownPlaceholders,
  }
}
