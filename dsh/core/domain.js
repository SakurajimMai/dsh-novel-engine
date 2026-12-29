import { createHash } from 'node:crypto'

export class DomainError extends Error {
  constructor(code, message, details) {
    super(message || code)
    this.name = 'DomainError'
    this.code = code
    if (details !== undefined) {
      this.details = details
    }
  }
}

export const RECORD_TYPES = Object.freeze([
  'brief',
  'idea',
  'rule',
  'place',
  'faction',
  'ability',
  'history',
  'culture',
  'character',
  'relation',
  'volume',
  'outline',
  'scene',
  'plan',
  'beat',
  'timeline',
  'style',
  'summary',
  'event',
  'fact',
  'state',
  'thread',
  'note',
])

export const RECORD_TYPE_SET = new Set(RECORD_TYPES)
export const OUTLINE_TYPES = Object.freeze(['volume', 'outline', 'scene', 'plan', 'beat', 'timeline'])
export const WORLD_TYPES = Object.freeze(['rule', 'place', 'faction', 'ability', 'history', 'culture', 'character', 'relation'])
export const MEMORY_TYPES = Object.freeze(['brief', 'idea', 'style', 'summary', 'event', 'fact', 'state', 'thread', 'note'])
export const STORY_MEMORY_TYPES = Object.freeze(['summary', 'event', 'fact', 'state', 'thread'])
export const REVIEW_CATEGORIES = Object.freeze(['world', 'character', 'timeline', 'plot', 'style'])
export const CONTEXT_TASKS = Object.freeze(['continue', 'expand', 'polish', 'draft', 'check'])
export const THREAD_STATUSES = Object.freeze(['planted', 'developing', 'hinted', 'resolved'])
export const ASSISTANT_ROLES = Object.freeze([
  '总编剧',
  '策划',
  '世界观',
  '人物',
  '规划',
  '写作',
  '审稿',
  '记忆管理',
  '编辑',
])
export const CUSTOM_TYPE_ALLOWED_ROLES = Object.freeze(['策划', '世界观', '人物', '规划'])
export const DEFAULT_ROLE_POLICIES = Object.freeze({
  总编剧: Object.freeze({
    readOnly: true,
    allowedTargets: Object.freeze([]),
    allowedRecordTypes: Object.freeze([]),
    description: '只读报告，明确目标、视角、禁写项与验收标准',
  }),
  策划: Object.freeze({
    readOnly: false,
    allowedTargets: Object.freeze(['record']),
    allowedRecordTypes: Object.freeze(['brief', 'idea']),
    description: '创意、卖点与核心冲突',
  }),
  世界观: Object.freeze({
    readOnly: false,
    allowedTargets: Object.freeze(['record']),
    allowedRecordTypes: Object.freeze(['rule', 'place', 'faction', 'ability', 'history', 'culture']),
    description: '世界规则、地点、势力、能力边界与代价',
  }),
  人物: Object.freeze({
    readOnly: false,
    allowedTargets: Object.freeze(['record']),
    allowedRecordTypes: Object.freeze(['character', 'relation']),
    description: '人物档案、关系、动机与认知边界',
  }),
  规划: Object.freeze({
    readOnly: false,
    allowedTargets: Object.freeze(['record']),
    allowedRecordTypes: Object.freeze(['volume', 'outline', 'scene', 'plan', 'beat', 'timeline']),
    description: '卷章大纲、场景、伏笔计划与悬念，区分计划和事实',
  }),
  写作: Object.freeze({
    readOnly: false,
    allowedTargets: Object.freeze(['chapter']),
    allowedRecordTypes: Object.freeze([]),
    description: '完整候选正文，保留章节标识与顺序，说明偏离章纲之处',
  }),
  审稿: Object.freeze({
    readOnly: true,
    allowedTargets: Object.freeze([]),
    allowedRecordTypes: Object.freeze([]),
    description: '只读报告，引用章节和段落说明逻辑、连贯性与文风问题',
  }),
  记忆管理: Object.freeze({
    readOnly: false,
    allowedTargets: Object.freeze(['record', 'memoryMd']),
    allowedRecordTypes: Object.freeze(['summary', 'event', 'fact', 'state', 'thread']),
    description: '仅提交实际正文支持的摘要、事件、事实与人物状态，逐条标来源章，排除计划、推测与审稿建议',
  }),
  编辑: Object.freeze({
    readOnly: false,
    allowedTargets: Object.freeze(['chapter']),
    allowedRecordTypes: Object.freeze([]),
    localEditOnly: true,
    description: '单章局部候选润色修改，修改后须重新审稿并核对记忆',
  }),
})

export function isAuthorConfirmed(actor) {
  if (!actor || typeof actor !== 'object') return false
  if (actor.kind === 'agent') return false
  return actor.kind === 'human' && actor.confirm !== false
}

export function assertAuthorConfirm(actor, message = 'Author confirmation required for this operation') {
  if (!isAuthorConfirmed(actor)) {
    throw new DomainError('CONFIRMATION_REQUIRED', message)
  }
}

export function isUnconfirmedSuggestion(record) {
  return Boolean(
    record
    && ['brief', 'idea'].includes(record.type)
    && isPlainObject(record.fields)
    && record.fields.suggestion === true,
  )
}

export function normalizeProtectedSpans(spans, textLength) {
  if (!Array.isArray(spans)) {
    throw new DomainError('INVALID', 'spans must be an array of { start, end, label? }')
  }
  const out = []
  for (let i = 0; i < spans.length; i += 1) {
    const raw = spans[i]
    if (!isPlainObject(raw) || !Number.isInteger(raw.start) || !Number.isInteger(raw.end)) {
      throw new DomainError('INVALID', `spans[${i}] must have integer start and end`)
    }
    if (raw.start < 0 || raw.start >= raw.end) {
      throw new DomainError('INVALID', `spans[${i}] must satisfy 0 <= start < end`)
    }
    if (textLength !== undefined && raw.end > textLength) {
      throw new DomainError('INVALID', `spans[${i}] end (${raw.end}) exceeds chapter length (${textLength})`)
    }
    out.push({
      start: raw.start,
      end: raw.end,
      ...(isNonEmptyString(raw.label) ? { label: raw.label.trim() } : {}),
    })
  }
  out.sort((a, b) => a.start - b.start || a.end - b.end)
  return out
}

export function checkProtectedSpanOverlap(currentText, protectedSpans, { text, mode = 'replace', span } = {}) {
  if (!Array.isArray(protectedSpans) || protectedSpans.length === 0) return null
  if (text === undefined) return null
  const base = typeof currentText === 'string' ? currentText : ''
  if (mode === 'append') {
    // Appending strictly after base.length does not touch protected spans within base
    return null
  }
  if (mode === 'range' && Array.isArray(span) && span.length === 2) {
    const [start, end] = span
    for (const ps of protectedSpans) {
      if (start < ps.end && end > ps.start) {
        return ps
      }
      // Insertion strictly inside a protected span also alters it
      if (start === end && start > ps.start && start < ps.end && String(text).length > 0) {
        return ps
      }
    }
    return null
  }
  if (mode === 'replace') {
    if (text === base) return null
    const oldChars = Array.from(base)
    const newChars = Array.from(String(text))
    let prefix = 0
    while (prefix < oldChars.length && prefix < newChars.length && oldChars[prefix] === newChars[prefix]) {
      prefix += 1
    }
    let suffix = 0
    while (
      suffix < oldChars.length - prefix
      && suffix < newChars.length - prefix
      && oldChars[oldChars.length - 1 - suffix] === newChars[newChars.length - 1 - suffix]
    ) {
      suffix += 1
    }
    const diffStart = prefix
    const diffEnd = oldChars.length - suffix
    for (const ps of protectedSpans) {
      if (diffStart < ps.end && diffEnd > ps.start) {
        return ps
      }
      if (diffStart === diffEnd && diffStart > ps.start && diffStart < ps.end) {
        return ps
      }
    }
  }
  return null
}

export function shiftProtectedSpans(currentText, protectedSpans, { text, mode = 'replace', span } = {}) {
  if (!Array.isArray(protectedSpans) || protectedSpans.length === 0) return protectedSpans
  if (text === undefined) return protectedSpans
  if (mode === 'append') return protectedSpans
  const baseChars = Array.from(String(currentText ?? ''))
  if (mode === 'range' && Array.isArray(span) && span.length === 2) {
    const [start, end] = span
    const delta = Array.from(String(text)).length - (end - start)
    if (delta === 0) return protectedSpans
    return protectedSpans.map((ps) => {
      if (ps.end <= start) return ps
      if (ps.start >= end) return { ...ps, start: ps.start + delta, end: ps.end + delta }
      return ps
    })
  }
  if (mode === 'replace') {
    const newChars = Array.from(String(text))
    if (String(currentText ?? '') === String(text)) return protectedSpans
    let prefix = 0
    while (prefix < baseChars.length && prefix < newChars.length && baseChars[prefix] === newChars[prefix]) prefix += 1
    let suffix = 0
    while (
      suffix < baseChars.length - prefix
      && suffix < newChars.length - prefix
      && baseChars[baseChars.length - 1 - suffix] === newChars[newChars.length - 1 - suffix]
    ) suffix += 1
    const diffStart = prefix
    const diffEnd = baseChars.length - suffix
    const delta = newChars.length - (diffEnd - diffStart)
    if (delta === 0) return protectedSpans
    return protectedSpans.map((ps) => {
      if (ps.end <= diffStart) return ps
      if (ps.start >= diffEnd) return { ...ps, start: ps.start + delta, end: ps.end + delta }
      return ps
    })
  }
  return protectedSpans
}

export function buildTextDiff(beforeText, afterText) {
  const before = String(beforeText ?? '')
  const after = String(afterText ?? '')
  const beforeLines = before === '' ? [] : before.split(/\r?\n/)
  const afterLines = after === '' ? [] : after.split(/\r?\n/)
  let prefix = 0
  while (prefix < beforeLines.length && prefix < afterLines.length && beforeLines[prefix] === afterLines[prefix]) {
    prefix += 1
  }
  let suffix = 0
  while (
    suffix < beforeLines.length - prefix
    && suffix < afterLines.length - prefix
    && beforeLines[beforeLines.length - 1 - suffix] === afterLines[afterLines.length - 1 - suffix]
  ) {
    suffix += 1
  }
  const hunks = []
  for (let i = 0; i < prefix; i += 1) {
    hunks.push({ type: 'equal', text: beforeLines[i] })
  }
  const removed = beforeLines.slice(prefix, beforeLines.length - suffix)
  const added = afterLines.slice(prefix, afterLines.length - suffix)
  for (const line of removed) hunks.push({ type: 'remove', text: line })
  for (const line of added) hunks.push({ type: 'add', text: line })
  for (let i = beforeLines.length - suffix; i < beforeLines.length; i += 1) {
    hunks.push({ type: 'equal', text: beforeLines[i] })
  }
  return {
    changed: before !== after,
    addedLines: added.length,
    removedLines: removed.length,
    beforeWords: countWords(before),
    afterWords: countWords(after),
    hunks,
  }
}

export function computeImpactPreview({ bookId, revision = 0, ids = [], chapters = [], records = [] }) {
  const targetIds = [...new Set((Array.isArray(ids) ? ids : []).filter(isNonEmptyString).map((s) => s.trim()))]
  const targetSet = new Set(targetIds)
  const activeChapters = sortChapters(chapters.filter((ch) => !ch.deletedAt))
  const recordsList = Array.isArray(records) ? records : Object.values(records || {})

  const targetRecords = recordsList.filter((r) => targetSet.has(r.id))
  const targetNames = targetRecords
    .filter((r) => ['character', 'place', 'faction', 'rule', 'ability'].includes(r.type) && isNonEmptyString(r.title))
    .map((r) => r.title.trim())

  const byCategory = {
    chapters: [],
    outlines: [],
    relations: [],
    timelines: [],
    memories: [],
    threads: [],
    other: [],
  }
  const affectedMap = new Map()
  const addAffected = (bucket, entry) => {
    const key = `${entry.kind}:${entry.id}`
    if (!affectedMap.has(key)) {
      affectedMap.set(key, entry)
      byCategory[bucket].push(entry)
    }
  }

  // Check active chapters (target itself or mentioning target character/world name)
  for (const ch of activeChapters) {
    if (targetSet.has(ch.id)) {
      addAffected('chapters', {
        id: ch.id,
        kind: 'chapter',
        type: 'chapter',
        title: ch.title || ch.id,
        volume: ch.volume ?? 1,
        order: ch.order ?? 1,
        locked: Boolean(ch.locked),
        reason: 'target',
      })
      continue
    }
    const hay = `${ch.title || ''}\n${ch.summary || ''}\n${ch.text || ''}`
    const matchedName = targetNames.find((name) => name.length >= 2 && hay.includes(name))
    if (matchedName) {
      addAffected('chapters', {
        id: ch.id,
        kind: 'chapter',
        type: 'chapter',
        title: ch.title || ch.id,
        volume: ch.volume ?? 1,
        order: ch.order ?? 1,
        locked: Boolean(ch.locked),
        reason: `mention:${matchedName}`,
      })
    }
  }

  // Check all records for explicit references to any target ID
  for (const rec of recordsList) {
    if (targetSet.has(rec.id)) continue
    const fields = isPlainObject(rec.fields) ? rec.fields : {}
    const reasons = []
    if (Array.isArray(rec.refs) && rec.refs.some((ref) => targetSet.has(ref))) reasons.push('refs')
    if (rec.source && targetSet.has(rec.source)) reasons.push('source')
    for (const key of ['setup', 'goal', 'actual']) {
      if (rec[key] && targetSet.has(rec[key])) reasons.push(key)
      if (fields[key] && targetSet.has(fields[key])) reasons.push(key)
    }
    for (const key of ['endpoint1', 'endpoint2', 'targetChapter', 'revealChapter']) {
      if (isNonEmptyString(fields[key]) && targetSet.has(fields[key].trim())) reasons.push(key)
    }
    for (const key of ['participants', 'dependsOn']) {
      if (normalizeStringList(fields[key]).some((ref) => targetSet.has(ref))) reasons.push(key)
    }
    if (reasons.length === 0) continue

    const entry = {
      id: rec.id,
      kind: 'record',
      type: rec.type,
      title: rec.title || rec.id,
      reason: reasons.join(','),
    }
    if (['volume', 'outline', 'scene', 'plan', 'beat'].includes(rec.type)) {
      addAffected('outlines', entry)
    } else if (rec.type === 'relation') {
      addAffected('relations', entry)
    } else if (rec.type === 'timeline' || rec.type === 'event') {
      addAffected('timelines', entry)
    } else if (rec.type === 'thread') {
      addAffected('threads', entry)
    } else if (['summary', 'fact', 'state', 'note'].includes(rec.type)) {
      addAffected('memories', entry)
    } else {
      addAffected('other', entry)
    }
  }

  const affected = [...affectedMap.values()].sort((a, b) => (
    String(a.kind).localeCompare(String(b.kind)) || String(a.id).localeCompare(String(b.id))
  ))
  const previewDigest = sha256Hex(canonicalStringify({
    bookId,
    baseline: revision,
    ids: [...targetIds].sort(),
    affected: affected.map((item) => ({ kind: item.kind, id: item.id, reason: item.reason })),
  }))

  return {
    bookId,
    ids: targetIds,
    baseline: revision,
    affected,
    byCategory,
    totalAffected: affected.length,
    previewDigest,
  }
}

export function evaluateStyleRules({ text = '', rules = [], chapterId = null, scene = null } = {}) {
  const activeRules = rules.filter((r) => {
    if (!r || r.enabled === false) return false
    if (r.source && chapterId && r.source !== chapterId) return false
    if (r.source && !chapterId) return false
    const ruleScene = isNonEmptyString(r.fields?.scene) ? r.fields.scene.trim() : (isNonEmptyString(r.scene) ? r.scene.trim() : null)
    if (ruleScene && scene && ruleScene !== scene) return false
    if (ruleScene && !scene) return false
    return true
  })

  const conflicts = []
  const prefByKey = new Map()
  for (const rule of activeRules) {
    const prefs = extractPreferences(rule)
    for (const [key, value] of Object.entries(prefs)) {
      const normalizedVal = typeof value === 'string' ? value.trim() : JSON.stringify(value)
      if (!normalizedVal) continue
      const prev = prefByKey.get(key)
      if (!prev) {
        prefByKey.set(key, { value: normalizedVal, rule })
      } else if (prev.value !== normalizedVal) {
        conflicts.push({
          code: 'STYLE_CONFLICT',
          key,
          values: [prev.value, normalizedVal],
          ruleIds: [prev.rule.id, rule.id],
          message: `文风偏好「${key}」冲突：「${prev.value}」(${prev.rule.id}) 与「${normalizedVal}」(${rule.id})`,
        })
      }
    }
  }
  const activeIds = new Set(activeRules.map((r) => r.id))
  const seenPairs = new Set()
  for (const rule of activeRules) {
    for (const otherId of extractContradictions(rule)) {
      if (!activeIds.has(otherId) || otherId === rule.id) continue
      const pairKey = [rule.id, otherId].sort().join('::')
      if (seenPairs.has(pairKey)) continue
      seenPairs.add(pairKey)
      conflicts.push({
        code: 'STYLE_CONFLICT',
        ruleIds: [rule.id, otherId],
        message: `已启用的文风规则 ${rule.id} 与 ${otherId} 互相冲突`,
      })
    }
  }

  const hits = []
  let revisedText = String(text ?? '')
  for (const rule of activeRules) {
    const words = extractBannedWords(rule)
    const replacements = isPlainObject(rule.fields?.replacements)
      ? rule.fields.replacements
      : (isPlainObject(rule.replacements) ? rule.replacements : {})
    for (const word of words) {
      const paraHits = findParagraphHits(text, word)
      const replacement = typeof replacements[word] === 'string' ? replacements[word] : null
      for (const hit of paraHits) {
        hits.push({
          ruleId: rule.id,
          ruleTitle: rule.title || rule.id,
          scope: rule.scope || (String(rule.id || '').startsWith('global:') ? 'global' : (rule.source ? 'chapter' : 'book')),
          word,
          paragraph: hit.paragraph,
          snippet: hit.snippet,
          replacement,
          suggestion: replacement !== null
            ? `建议将「${word}」替换为「${replacement}」`
            : `建议替换或改写命中表达「${word}」`,
        })
      }
      if (replacement !== null && revisedText.includes(word)) {
        revisedText = revisedText.split(word).join(replacement)
      }
    }
  }

  const ruleVersion = sha256Hex(canonicalStringify(
    activeRules.map((r) => ({ id: r.id, revision: r.revision ?? 1, enabled: r.enabled !== false })),
  )).slice(0, 16)

  return {
    activeRules: activeRules.map((r) => ({
      id: r.id,
      title: r.title || r.id,
      scope: r.scope || (String(r.id || '').startsWith('global:') ? 'global' : (r.source ? 'chapter' : 'book')),
      scene: r.fields?.scene ?? r.scene ?? null,
      revision: r.revision ?? 1,
      ban: extractBannedWords(r),
      preferences: extractPreferences(r),
    })),
    ruleVersion,
    conflicts,
    hits,
    revisedText,
    diff: buildTextDiff(text, revisedText),
  }
}

const SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/
const SECRET_KEY_SUFFIXES = [
  'apikey',
  'password',
  'token',
  'secret',
  'privatekey',
  'authorization',
  'credentials',
  'accesskey',
]
const SECRET_VALUE_RE = /(?:sk-[\w-]{8,}|bearer\s+\S+|private\s+key|(?:token|password|api[ _-]?key|secret|密钥|密码)["']?\s*[:=：])/i

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

export function assertSafeId(value, label = 'id') {
  if (typeof value !== 'string' || !SAFE_ID_RE.test(value) || value.includes('..')) {
    throw new DomainError('INVALID', `${label} must be a valid identifier`)
  }
  return value
}

export function countWords(text) {
  if (typeof text !== 'string' || text.length === 0) return 0
  return Array.from(text.replace(/\s+/g, '')).length
}

export function applyTextMode(currentText, { text, mode = 'replace', span } = {}) {
  if (!['replace', 'append', 'range'].includes(mode)) {
    throw new DomainError('INVALID', `Unsupported edit mode: ${String(mode)}`)
  }
  const base = typeof currentText === 'string' ? currentText : ''
  if (text === undefined) {
    if (mode === 'range' || span !== undefined) {
      throw new DomainError('INVALID', 'range mode requires text and span')
    }
    return base
  }
  if (typeof text !== 'string') {
    throw new DomainError('INVALID', 'text must be a string')
  }
  if (mode === 'replace') {
    return text
  }
  if (mode === 'append') {
    return `${base}${text}`
  }
  if (
    !Array.isArray(span)
    || span.length !== 2
    || !Number.isInteger(span[0])
    || !Number.isInteger(span[1])
  ) {
    throw new DomainError('INVALID', 'range mode requires span: [start, end] integer pair')
  }
  const [start, end] = span
  const chars = Array.from(base)
  if (start < 0 || start > end || end > chars.length) {
    throw new DomainError('INVALID', `span [${start}, ${end}] out of bounds for length ${chars.length}`)
  }
  return `${chars.slice(0, start).join('')}${text}${chars.slice(end).join('')}`
}

export function checkSecrets(value, code = 'SECRET') {
  if (Array.isArray(value)) {
    for (const item of value) {
      checkSecrets(item, code)
    }
    return
  }
  if (isPlainObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '')
      if (SECRET_KEY_SUFFIXES.some((suffix) => normalized.endsWith(suffix))) {
        throw new DomainError(code, `Potential secret key rejected: ${key}`)
      }
      checkSecrets(key, code)
      checkSecrets(item, code)
    }
    return
  }
  if (typeof value === 'string' && SECRET_VALUE_RE.test(value)) {
    throw new DomainError(code, 'Potential secret content rejected')
  }
}

export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item === undefined ? null : item)).join(',')}]`
  }
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`
}

export function sha256Hex(text) {
  return createHash('sha256').update(String(text), 'utf8').digest('hex')
}

export function sortChapters(chapters) {
  return [...chapters].sort((a, b) => {
    const volDiff = (a.volume ?? 1) - (b.volume ?? 1)
    if (volDiff !== 0) return volDiff
    const ordDiff = (a.order ?? 0) - (b.order ?? 0)
    if (ordDiff !== 0) return ordDiff
    return String(a.id).localeCompare(String(b.id))
  })
}

export function chapterSummary(chapter) {
  const out = {
    id: chapter.id,
    title: chapter.title ?? '',
    volume: chapter.volume ?? 1,
    order: chapter.order ?? 1,
    summary: chapter.summary ?? '',
    words: typeof chapter.words === 'number' && chapter.text === undefined
      ? chapter.words
      : countWords(chapter.text ?? ''),
    locked: Boolean(chapter.locked),
    protectedSpans: Array.isArray(chapter.protectedSpans) ? chapter.protectedSpans : [],
    revision: chapter.revision ?? 1,
    updatedAt: chapter.updatedAt ?? null,
    updatedBy: chapter.updatedBy ?? 'human',
  }
  if (chapter.deletedAt) {
    out.deletedAt = chapter.deletedAt
  }
  return out
}

function normalizeStringList(value) {
  if (value === undefined || value === null) return []
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
  }
  if (typeof value === 'string') {
    return value
      .split(/[\n,，、;；]+/)
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return []
}

export function extractBannedWords(record) {
  if (!record || record.enabled === false) return []
  if (!['style', 'rule', 'brief'].includes(record.type)) return []
  const fields = isPlainObject(record.fields) ? record.fields : {}
  const collected = [
    ...normalizeStringList(fields.ban),
    ...normalizeStringList(fields.bannedWords),
    ...normalizeStringList(fields.forbidden),
    ...normalizeStringList(fields.forbiddenWords),
    ...normalizeStringList(record.ban),
    ...normalizeStringList(record.bannedWords),
  ]
  return [...new Set(collected)]
}

export function extractPreferences(record) {
  if (!record || record.enabled === false) return {}
  const out = {}
  if (isPlainObject(record.fields?.preferences)) {
    Object.assign(out, record.fields.preferences)
  }
  if (isPlainObject(record.preferences)) {
    Object.assign(out, record.preferences)
  }
  return out
}

export function extractContradictions(record) {
  if (!record || record.enabled === false) return []
  const fields = isPlainObject(record.fields) ? record.fields : {}
  return [...new Set([
    ...normalizeStringList(fields.contradictions),
    ...normalizeStringList(record.contradictions),
  ])]
}

function findParagraphHits(text, word) {
  const hits = []
  const paragraphs = String(text || '').split(/\r?\n+/)
  for (let i = 0; i < paragraphs.length; i += 1) {
    const para = paragraphs[i]
    const idx = para.indexOf(word)
    if (idx !== -1) {
      const start = Math.max(0, idx - 16)
      const end = Math.min(para.length, idx + word.length + 16)
      hits.push({
        paragraph: i + 1,
        snippet: para.slice(start, end),
      })
    }
  }
  return hits
}

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function compareChapterOrder(a, b) {
  const volDiff = (a.volume ?? 1) - (b.volume ?? 1)
  if (volDiff !== 0) return volDiff
  return (a.order ?? 0) - (b.order ?? 0)
}

export function normalizeThreadStatus(record) {
  const fields = isPlainObject(record?.fields) ? record.fields : {}
  if (record?.resolved === true || fields.status === 'resolved') return 'resolved'
  if (['planted', 'developing', 'hinted'].includes(fields.status)) return fields.status
  return 'planted'
}

export function buildCharacterGraph({ records = [] } = {}) {
  const charRecords = records
    .filter((rec) => rec.type === 'character')
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))
  const relRecords = records
    .filter((rec) => rec.type === 'relation')
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))

  const edges = relRecords.map((rec) => {
    const fields = isPlainObject(rec.fields) ? rec.fields : {}
    const refs = Array.isArray(rec.refs) ? rec.refs : []
    const from = isNonEmptyString(fields.endpoint1)
      ? fields.endpoint1.trim()
      : (isNonEmptyString(refs[0]) ? refs[0].trim() : '')
    const to = isNonEmptyString(fields.endpoint2)
      ? fields.endpoint2.trim()
      : (isNonEmptyString(refs[1]) ? refs[1].trim() : '')
    const label = isNonEmptyString(fields.label)
      ? fields.label.trim()
      : (typeof rec.title === 'string' ? rec.title.trim() : '')
    const category = isNonEmptyString(fields.category) ? fields.category.trim() : ''
    const affinity = isNonEmptyString(fields.affinity) ? fields.affinity.trim() : 'neutral'
    return {
      id: rec.id,
      from,
      to,
      label,
      category,
      affinity,
      text: rec.text || '',
      revision: rec.revision ?? 1,
    }
  })

  const relationCounts = new Map()
  for (const edge of edges) {
    if (edge.from) relationCounts.set(edge.from, (relationCounts.get(edge.from) || 0) + 1)
    if (edge.to && edge.to !== edge.from) {
      relationCounts.set(edge.to, (relationCounts.get(edge.to) || 0) + 1)
    }
  }

  const nodes = charRecords.map((rec) => {
    const fields = isPlainObject(rec.fields) ? rec.fields : {}
    const ageVal = fields.age !== undefined && fields.age !== null && String(fields.age).trim() !== ''
      ? fields.age
      : null
    return {
      id: rec.id,
      name: isNonEmptyString(rec.title) ? rec.title.trim() : rec.id,
      alias: isNonEmptyString(fields.alias) ? fields.alias.trim() : '',
      role: isNonEmptyString(fields.role) ? fields.role.trim() : '',
      age: ageVal,
      birthYear: toFiniteNumber(fields.birthYear),
      appearance: typeof fields.appearance === 'string' ? fields.appearance : '',
      personality: typeof fields.personality === 'string' ? fields.personality : '',
      backstory: typeof fields.backstory === 'string' ? fields.backstory : '',
      motivation: typeof fields.motivation === 'string' ? fields.motivation : '',
      growth: typeof fields.growth === 'string' ? fields.growth : '',
      tags: normalizeStringList(fields.tags),
      text: rec.text || '',
      relationCount: relationCounts.get(rec.id) || 0,
      revision: rec.revision ?? 1,
    }
  })

  return { nodes, edges }
}


const LOGIC_GROUP_BY_TYPE = Object.freeze({
  chapter: 'story', volume: 'story', outline: 'story', scene: 'story', plan: 'story', beat: 'story',
  character: 'character',
  rule: 'world', place: 'world', faction: 'world', ability: 'world', history: 'world', culture: 'world',
  thread: 'thread',
  timeline: 'timeline', event: 'timeline',
})

function logicGroupForType(type) {
  return LOGIC_GROUP_BY_TYPE[type] || 'note'
}

/**
 * Build a cross-record logic/relationship graph.
 * Explicit relation records become typed edges; consistent structural links
 * (refs, source chapters, thread anchors, timeline dependencies, beat anchors)
 * are added as reference edges. Missing endpoints are reported, never dropped
 * silently.
 */
export function buildLogicGraph({ chapters = [], records = [] } = {}) {
  const activeChapters = sortChapters((Array.isArray(chapters) ? chapters : []).filter((ch) => ch && !ch.deletedAt))
  const recordList = Array.isArray(records) ? records : Object.values(records || {})
  const nodes = []
  const nodeById = new Map()

  for (const ch of activeChapters) {
    const node = {
      id: ch.id,
      kind: 'chapter',
      type: 'chapter',
      title: isNonEmptyString(ch.title) ? ch.title.trim() : ch.id,
      subtitle: `第 ${ch.volume ?? 1} 卷 · 第 ${ch.order ?? 1} 章`,
      group: 'story',
      volume: ch.volume ?? 1,
      order: ch.order ?? 1,
      degree: 0,
    }
    nodes.push(node)
    nodeById.set(node.id, node)
  }
  for (const rec of recordList) {
    if (!rec || rec.type === 'relation') continue
    const fields = isPlainObject(rec.fields) ? rec.fields : {}
    const node = {
      id: rec.id,
      kind: 'record',
      type: rec.type || 'note',
      title: isNonEmptyString(rec.title) ? rec.title.trim() : rec.id,
      subtitle: isNonEmptyString(fields.role) ? clipTextForGraph(fields.role, 40) : '',
      group: logicGroupForType(rec.type),
      enabled: rec.enabled !== false,
      degree: 0,
    }
    nodes.push(node)
    nodeById.set(node.id, node)
  }

  const edges = []
  const edgeKeys = new Set()
  const addEdge = (edge) => {
    const from = isNonEmptyString(edge.from) ? edge.from.trim() : ''
    const to = isNonEmptyString(edge.to) ? edge.to.trim() : ''
    if (!from || !to || from === to) return
    const key = `${edge.kind}:${from}->${to}:${edge.label || ''}:${edge.recordId || edge.id || ''}`
    if (edgeKeys.has(key)) return
    edgeKeys.add(key)
    const fromNode = nodeById.get(from)
    const toNode = nodeById.get(to)
    edges.push({
      id: edge.id || `${edge.kind}:${from}:${to}:${edges.length}`,
      kind: edge.kind || 'reference',
      category: edge.category || '',
      label: edge.label || '',
      affinity: edge.affinity || 'neutral',
      from,
      to,
      fromTitle: fromNode?.title || from,
      toTitle: toNode?.title || to,
      fromType: fromNode?.type || 'unknown',
      toType: toNode?.type || 'unknown',
      text: edge.text || '',
      recordId: edge.recordId || null,
      missing: !fromNode || !toNode,
    })
  }

  for (const rec of recordList) {
    if (!rec) continue
    const fields = isPlainObject(rec.fields) ? rec.fields : {}
    if (rec.type === 'relation') {
      const refs = Array.isArray(rec.refs) ? rec.refs : []
      const from = isNonEmptyString(fields.endpoint1)
        ? fields.endpoint1.trim()
        : (isNonEmptyString(refs[0]) ? refs[0].trim() : '')
      const to = isNonEmptyString(fields.endpoint2)
        ? fields.endpoint2.trim()
        : (isNonEmptyString(refs[1]) ? refs[1].trim() : '')
      addEdge({
        id: rec.id,
        recordId: rec.id,
        kind: 'relation',
        category: isNonEmptyString(fields.category) ? fields.category.trim() : 'relation',
        label: isNonEmptyString(fields.label) ? fields.label.trim() : (isNonEmptyString(rec.title) ? rec.title.trim() : ''),
        affinity: isNonEmptyString(fields.affinity) ? fields.affinity.trim() : 'neutral',
        from,
        to,
        text: typeof rec.text === 'string' ? rec.text : '',
      })
      continue
    }
    const refs = Array.isArray(rec.refs) ? rec.refs : []
    for (let i = 0; i < refs.length; i += 1) {
      const target = isNonEmptyString(refs[i]) ? refs[i].trim() : ''
      if (!target || target === rec.id) continue
      addEdge({ id: `ref:${rec.id}:${i}`, recordId: rec.id, kind: 'reference', label: '引用', from: rec.id, to: target })
    }
    if (isNonEmptyString(rec.source)) {
      addEdge({ id: `source:${rec.id}`, recordId: rec.id, kind: 'source', label: '来源章', from: rec.id, to: rec.source.trim() })
    }
    if (rec.type === 'thread') {
      for (const [field, label] of [['targetChapter', '目标章'], ['revealChapter', '揭示章']]) {
        const target = isNonEmptyString(fields[field]) ? fields[field].trim() : ''
        if (target) addEdge({ id: `thread:${rec.id}:${field}`, recordId: rec.id, kind: field === 'targetChapter' ? 'thread_target' : 'thread_reveal', label, from: rec.id, to: target })
      }
    }
    if (rec.type === 'timeline' || rec.type === 'event') {
      for (const dep of normalizeStringList(fields.dependsOn)) {
        addEdge({ id: `dep:${rec.id}:${dep}`, recordId: rec.id, kind: 'depends_on', label: '依赖', from: rec.id, to: dep })
      }
    }
    if (rec.type === 'beat') {
      for (const [field, label, kind] of [['setup', '铺垫章', 'beat_setup'], ['goal', '目标章', 'beat_goal'], ['actual', '实际章', 'beat_actual']]) {
        const target = isNonEmptyString(rec[field]) ? rec[field].trim() : ''
        if (target) addEdge({ id: `beat:${rec.id}:${field}`, recordId: rec.id, kind, label, from: rec.id, to: target })
      }
    }
  }

  for (const edge of edges) {
    const fromNode = nodeById.get(edge.from)
    const toNode = nodeById.get(edge.to)
    if (fromNode) fromNode.degree += 1
    if (toNode) toNode.degree += 1
  }

  const relationRecords = recordList.filter((r) => r && r.type === 'relation')
  return {
    nodes,
    edges,
    stats: {
      nodes: nodes.length,
      edges: edges.length,
      relationCount: relationRecords.length,
      chapterCount: activeChapters.length,
      recordCount: recordList.length - relationRecords.length,
      missingEndpoints: edges.filter((e) => e.missing).length,
    },
  }
}

function clipTextForGraph(value, max) {
  const text = String(value ?? '').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function buildForeshadowBoard({ chapters = [], records = [] } = {}) {
  const activeChapters = sortChapters(chapters.filter((ch) => !ch.deletedAt))
  const chapterById = new Map(activeChapters.map((ch) => [ch.id, ch]))
  const latestChapter = activeChapters.length > 0 ? activeChapters[activeChapters.length - 1] : null

  const threadRecords = records
    .filter((rec) => rec.type === 'thread')
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))

  const items = []
  const warnings = []

  for (const rec of threadRecords) {
    const fields = isPlainObject(rec.fields) ? rec.fields : {}
    const status = normalizeThreadStatus(rec)
    const importance = isNonEmptyString(fields.importance) ? fields.importance.trim() : 'major'
    const source = isNonEmptyString(rec.source) ? rec.source.trim() : null
    const sourceCh = source ? chapterById.get(source) ?? null : null
    const sourceTitle = sourceCh ? (sourceCh.title || sourceCh.id) : null
    const hasTargetField = Object.prototype.hasOwnProperty.call(fields, 'targetChapter')
    const targetChapter = hasTargetField
      ? (isNonEmptyString(fields.targetChapter) ? fields.targetChapter.trim() : null)
      : (isNonEmptyString(rec.goal) ? rec.goal.trim() : null)
    const targetCh = targetChapter ? chapterById.get(targetChapter) ?? null : null
    const targetTitle = targetCh ? (targetCh.title || targetCh.id) : null
    const hasRevealField = Object.prototype.hasOwnProperty.call(fields, 'revealChapter')
    const revealChapter = hasRevealField
      ? (isNonEmptyString(fields.revealChapter) ? fields.revealChapter.trim() : null)
      : (isNonEmptyString(rec.actual) ? rec.actual.trim() : null)
    const revealCh = revealChapter ? chapterById.get(revealChapter) ?? null : null
    const revealTitle = revealCh ? (revealCh.title || revealCh.id) : null

    const overdue = Boolean(
      status !== 'resolved'
      && targetCh
      && latestChapter
      && compareChapterOrder(targetCh, latestChapter) < 0,
    )

    const title = isNonEmptyString(rec.title) ? rec.title.trim() : rec.id
    const quote = typeof rec.quote === 'string' && rec.quote.length > 0 ? rec.quote : null

    if (overdue) {
      warnings.push({
        code: 'OVERDUE_FORESHADOW',
        severity: 'warning',
        recordId: rec.id,
        chapterId: targetChapter,
        source,
        message: `伏笔「${title}」已超过预计揭示章「${targetTitle || targetChapter}」仍未揭示`,
        suggestion: '在后续章节安排揭示或更新该伏笔的预计揭示章',
      })
    }
    if (quote && sourceCh && !String(sourceCh.text || '').includes(quote)) {
      warnings.push({
        code: 'UNVERIFIED_QUOTE',
        severity: 'warning',
        recordId: rec.id,
        chapterId: source,
        source,
        snippet: quote,
        message: `伏笔「${title}」的原文引据未在来源章「${sourceTitle || source}」正文中找到`,
        suggestion: '检查来源章节是否已改写并更新伏笔引据摘录',
      })
    }
    if (status === 'resolved' && !revealChapter) {
      warnings.push({
        code: 'RESOLVED_WITHOUT_REVEAL',
        severity: 'info',
        recordId: rec.id,
        source,
        message: `伏笔「${title}」已标记为已揭示，但未关联实际揭示章节`,
        suggestion: '补充 revealChapter 以便追踪伏笔闭环位置',
      })
    }

    items.push({
      id: rec.id,
      title,
      text: rec.text || '',
      status,
      importance,
      source,
      sourceTitle,
      quote,
      targetChapter,
      targetTitle,
      revealChapter,
      revealTitle,
      refs: Array.isArray(rec.refs) ? [...rec.refs] : [],
      overdue,
      revision: rec.revision ?? 1,
      updatedAt: rec.updatedAt ?? null,
    })
  }

  const columns = {
    planted: items.filter((i) => i.status === 'planted'),
    developing: items.filter((i) => i.status === 'developing'),
    hinted: items.filter((i) => i.status === 'hinted'),
    resolved: items.filter((i) => i.status === 'resolved'),
  }

  return {
    columns,
    items,
    stats: {
      total: items.length,
      planted: columns.planted.length,
      developing: columns.developing.length,
      hinted: columns.hinted.length,
      resolved: columns.resolved.length,
      overdue: items.filter((i) => i.overdue).length,
    },
    warnings,
  }
}

export function buildTimelineBoard({ chapters = [], records = [] } = {}) {
  const activeChapters = sortChapters(chapters.filter((ch) => !ch.deletedAt))
  const chapterById = new Map(activeChapters.map((ch) => [ch.id, ch]))

  const charById = new Map()
  for (const rec of records) {
    if (rec.type !== 'character') continue
    const fields = isPlainObject(rec.fields) ? rec.fields : {}
    charById.set(rec.id, {
      id: rec.id,
      name: isNonEmptyString(rec.title) ? rec.title.trim() : rec.id,
      birthYear: toFiniteNumber(fields.birthYear),
    })
  }

  const rawEvents = records.filter((rec) => rec.type === 'timeline' || rec.type === 'event')
  const events = rawEvents.map((rec) => {
    const fields = isPlainObject(rec.fields) ? rec.fields : {}
    const year = toFiniteNumber(fields.year)
    const order = toFiniteNumber(rec.order ?? fields.order) ?? 0
    const era = isNonEmptyString(fields.era) ? fields.era.trim() : '未分纪元'
    const dateLabel = isNonEmptyString(fields.dateLabel) ? fields.dateLabel.trim() : ''
    const location = isNonEmptyString(fields.location) ? fields.location.trim() : ''
    const flashback = Boolean(fields.flashback)
    const dependsOn = normalizeStringList(fields.dependsOn)
    const source = isNonEmptyString(rec.source) ? rec.source.trim() : null
    const sourceCh = source ? chapterById.get(source) ?? null : null
    const sourceTitle = sourceCh ? (sourceCh.title || sourceCh.id) : null
    const refs = Array.isArray(rec.refs) ? [...rec.refs] : []

    const participantIds = []
    const seenParticipants = new Set()
    for (const pid of normalizeStringList(fields.participants)) {
      if (!seenParticipants.has(pid)) {
        seenParticipants.add(pid)
        participantIds.push(pid)
      }
    }
    for (const ref of refs) {
      if (charById.has(ref) && !seenParticipants.has(ref)) {
        seenParticipants.add(ref)
        participantIds.push(ref)
      }
    }

    const participants = participantIds.map((pid) => {
      const ch = charById.get(pid)
      const birthYear = ch ? ch.birthYear : null
      const age = year !== null && birthYear !== null ? year - birthYear : null
      const paradox = age !== null && age < 0
      return {
        id: pid,
        name: ch ? ch.name : pid,
        birthYear,
        age,
        paradox,
      }
    })

    return {
      id: rec.id,
      type: rec.type,
      title: isNonEmptyString(rec.title) ? rec.title.trim() : rec.id,
      text: rec.text || '',
      era,
      year,
      dateLabel,
      order,
      location,
      flashback,
      source,
      sourceTitle,
      participants,
      dependsOn,
      refs,
      revision: rec.revision ?? 1,
      updatedAt: rec.updatedAt ?? null,
    }
  })

  events.sort((a, b) => {
    const ya = a.year ?? Infinity
    const yb = b.year ?? Infinity
    if (ya !== yb) return ya - yb
    const oa = a.order ?? 0
    const ob = b.order ?? 0
    if (oa !== ob) return oa - ob
    return String(a.id).localeCompare(String(b.id))
  })

  const eraMap = new Map()
  for (const ev of events) {
    if (!eraMap.has(ev.era)) eraMap.set(ev.era, [])
    eraMap.get(ev.era).push(ev)
  }
  const eras = [...eraMap.entries()].map(([era, list]) => ({ era, events: list }))

  const warnings = []
  const eventById = new Map(events.map((ev) => [ev.id, ev]))

  // 1. CHARACTER_PRE_BIRTH
  for (const ev of events) {
    for (const p of ev.participants) {
      if (p.paradox) {
        warnings.push({
          code: 'CHARACTER_PRE_BIRTH',
          severity: 'error',
          recordId: ev.id,
          characterId: p.id,
          characterName: p.name,
          chapterId: ev.source || undefined,
          source: ev.source || null,
          year: ev.year,
          birthYear: p.birthYear,
          age: p.age,
          message: `时间线事件「${ev.title}」（${ev.year}年）中，角色「${p.name}」尚未出生（出生年份 ${p.birthYear}，年龄 ${p.age} 岁）`,
          suggestion: '核对事件年份、角色出生年份，或调整参与角色列表',
        })
      }
    }
  }

  // 2. CAUSAL_INVERSION
  for (const ev of events) {
    for (const depId of ev.dependsOn) {
      const dep = eventById.get(depId)
      if (!dep) continue
      let depIsLater = false
      if (dep.year !== null && ev.year !== null) {
        depIsLater = dep.year > ev.year || (dep.year === ev.year && (dep.order ?? 0) > (ev.order ?? 0))
      } else if (dep.year === null && ev.year === null) {
        depIsLater = (dep.order ?? 0) > (ev.order ?? 0)
      }
      if (depIsLater) {
        warnings.push({
          code: 'CAUSAL_INVERSION',
          severity: 'error',
          recordId: ev.id,
          dependsOnId: dep.id,
          chapterId: ev.source || undefined,
          source: ev.source || null,
          message: `因果倒置：事件「${ev.title}」依赖前置事件「${dep.title}」，但前置事件发生时间更晚`,
          suggestion: '调整事件年份或顺序，或修正 dependsOn 因果依赖',
        })
      }
    }
  }

  // 3. CHAPTER_CHRONOLOGY (non-flashback dated events linked to chapters)
  const datedByChapter = new Map()
  for (const ev of events) {
    if (ev.flashback || ev.year === null || !ev.source) continue
    if (!chapterById.has(ev.source)) continue
    if (!datedByChapter.has(ev.source)) datedByChapter.set(ev.source, [])
    datedByChapter.get(ev.source).push(ev)
  }

  let prevMaxYear = -Infinity
  let prevMaxEvent = null
  for (const ch of activeChapters) {
    const chEvents = datedByChapter.get(ch.id)
    if (!chEvents || chEvents.length === 0) continue
    for (const ev of chEvents) {
      if (prevMaxEvent && ev.year < prevMaxYear) {
        warnings.push({
          code: 'CHAPTER_CHRONOLOGY',
          severity: 'warning',
          recordId: ev.id,
          chapterId: ch.id,
          earlierRecordId: prevMaxEvent.id,
          earlierChapterId: prevMaxEvent.source,
          source: ch.id,
          message: `章节时序倒流：第${ch.volume ?? 1}卷「${ch.title || ch.id}」关联事件「${ev.title}」（${ev.year}年）早于前章事件「${prevMaxEvent.title}」（${prevMaxYear}年）`,
          suggestion: '若为回忆或插叙请标记 flashback=true，否则核对事件年份或章节顺序',
        })
      }
    }
    for (const ev of chEvents) {
      if (ev.year > prevMaxYear) {
        prevMaxYear = ev.year
        prevMaxEvent = ev
      }
    }
  }

  return { eras, events, warnings }
}


export function summarizeCanvasForContext(canvas, { maxPages = 4, maxItems = 16 } = {}) {
  if (!isPlainObject(canvas) || !Array.isArray(canvas.pages) || canvas.pages.length === 0) return ''
  const pages = canvas.pages.filter((p) => isPlainObject(p)).slice(0, maxPages)
  const lines = []
  const active = pages.find((p) => p.id === canvas.activePageId) || pages[0]
  lines.push(`画布页：${pages.map((p) => `「${clipTextForContext(p.title || p.id, 40)}」(${(p.nodes || []).length}卡/${(p.links || []).length}线)`).join('、')}`)
  if (!active) return lines.join('\n')
  const nodes = Array.isArray(active.nodes) ? active.nodes : []
  const links = Array.isArray(active.links) ? active.links : []
  const byId = new Map(nodes.map((n) => [n.id, n]))
  lines.push(`当前画布「${clipTextForContext(active.title || active.id, 40)}」：`)
  for (const node of nodes.slice(0, maxItems)) {
    const text = clipTextForContext(node.text || '', 90)
    lines.push(`- [${node.kind || 'idea'}] ${clipTextForContext(node.title || node.id, 70)}${text ? `：${text}` : ''}`)
  }
  if (nodes.length > maxItems) lines.push(`- （另有 ${nodes.length - maxItems} 个卡片未列出）`)
  for (const link of links.slice(0, maxItems)) {
    const from = byId.get(link.from)?.title || link.from
    const to = byId.get(link.to)?.title || link.to
    lines.push(`- ${clipTextForContext(from, 50)} -[${clipTextForContext(link.label || link.kind || '关联', 40)}]-> ${clipTextForContext(to, 50)}`)
  }
  if (links.length > maxItems) lines.push(`- （另有 ${links.length - maxItems} 条连线未列出）`)
  return lines.join('\n')
}

function clipTextForContext(value, max) {
  const text = String(value ?? '').trim()
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text
}

export function buildContextPack({
  bookMeta,
  chapters = [],
  records = [],
  globalStyles = [],
  memoryMd = '',
  chapterId,
  task = 'continue',
  selection = '',
  budget,
  version = 'official',
  canvas = null,
  variables = '',
} = {}) {
  const normalizedTask = typeof task === 'string' && task.trim() ? task.trim() : 'continue'
  if (!CONTEXT_TASKS.includes(normalizedTask)) {
    throw new DomainError('INVALID', `Unsupported context pack task: ${String(task)}`)
  }
  if (budget !== undefined && budget !== null && (!Number.isInteger(budget) || budget < 1)) {
    throw new DomainError('INVALID', 'budget must be a positive integer')
  }

  const activeChapters = sortChapters(chapters.filter((ch) => !ch.deletedAt))
  let targetChapter = null
  if (chapterId !== undefined && chapterId !== null && chapterId !== '') {
    targetChapter = activeChapters.find((ch) => ch.id === chapterId) || null
    if (!targetChapter) {
      throw new DomainError('NOT_FOUND', `Active chapter not found: ${chapterId}`)
    }
  }

  // F02: Exclude unconfirmed suggestions (fields.suggestion === true) from default active constraints
  const briefs = records.filter((r) => r.type === 'brief' && r.enabled !== false && !isUnconfirmedSuggestion(r))
  const briefText = briefs.length > 0
    ? briefs.map((b) => [b.title ? `【${b.title}】` : '', String(b.text || '').trim()].filter(Boolean).join('')).join('\n')
    : (bookMeta?.summary || '')

  const outlineRecords = records.filter((r) => ['volume', 'outline', 'scene', 'plan', 'beat'].includes(r.type))
  let relevantOutlines = outlineRecords
  if (targetChapter) {
    const matched = outlineRecords.filter((r) => (
      r.source === targetChapter.id
      || (Array.isArray(r.refs) && r.refs.includes(targetChapter.id))
      || r.setup === targetChapter.id
      || r.goal === targetChapter.id
      || r.actual === targetChapter.id
      || (r.volume === (targetChapter.volume ?? 1) && (r.order === undefined || r.order === targetChapter.order))
    ))
    relevantOutlines = matched.length > 0 ? matched : outlineRecords.slice(0, 12)
  }
  const outline = relevantOutlines.map((r) => ({
    id: r.id,
    type: r.type,
    title: r.title || r.id,
    text: r.text || '',
    volume: r.volume ?? null,
    order: r.order ?? null,
    fields: isPlainObject(r.fields) ? { ...r.fields } : {},
    refs: Array.isArray(r.refs) ? [...r.refs] : [],
  }))

  const graph = buildCharacterGraph({ records })
  const chapterTextForMatch = targetChapter ? `${targetChapter.title || ''}\n${targetChapter.summary || ''}\n${targetChapter.text || ''}` : ''
  const characters = [...graph.nodes].sort((a, b) => {
    if (!targetChapter) return 0
    const aHit = (a.name && chapterTextForMatch.includes(a.name)) || (a.alias && chapterTextForMatch.includes(a.alias)) ? 1 : 0
    const bHit = (b.name && chapterTextForMatch.includes(b.name)) || (b.alias && chapterTextForMatch.includes(b.alias)) ? 1 : 0
    return bHit - aHit
  })

  const world = records
    .filter((r) => r.enabled !== false && ['rule', 'place', 'faction', 'ability', 'history', 'culture'].includes(r.type))
    .map((r) => ({
      id: r.id,
      type: r.type,
      title: r.title || r.id,
      text: r.text || '',
      fields: isPlainObject(r.fields) ? { ...r.fields } : {},
    }))

  const fBoard = buildForeshadowBoard({ chapters: activeChapters, records })
  const foreshadowing = fBoard.items
    .filter((i) => i.status !== 'resolved')
    .sort((a, b) => Number(b.overdue) - Number(a.overdue))

  const tBoard = buildTimelineBoard({ chapters: activeChapters, records })
  const timeline = tBoard.events
  const logicRelations = buildLogicGraph({ chapters: activeChapters, records }).edges
  const canvasSummary = summarizeCanvasForContext(canvas)

  const allStyleSources = [
    ...(Array.isArray(globalStyles) ? globalStyles.filter((s) => s && s.enabled !== false) : []),
    ...records.filter((r) => r.type === 'style' && r.enabled !== false && (!targetChapter || !r.source || r.source === targetChapter.id)),
  ]
  const styles = allStyleSources.map((r) => ({
    id: r.id,
    title: r.title || r.id,
    text: r.text || '',
    ban: extractBannedWords(r),
    preferences: extractPreferences(r),
    source: r.source || null,
    scope: r.scope || (String(r.id || '').startsWith('global:') ? 'global' : (r.source ? 'chapter' : 'book')),
  }))

  const bannedWords = new Set()
  for (const gs of (Array.isArray(globalStyles) ? globalStyles : [])) {
    if (!gs || gs.enabled === false) continue
    for (const w of extractBannedWords({ ...gs, type: 'style' })) bannedWords.add(w)
  }
  for (const rec of records) {
    if (rec.enabled === false) continue
    if (isUnconfirmedSuggestion(rec)) continue
    if (rec.type === 'style' && targetChapter && rec.source && rec.source !== targetChapter.id) continue
    for (const w of extractBannedWords(rec)) bannedWords.add(w)
  }

  const chapter = targetChapter
    ? {
        id: targetChapter.id,
        title: targetChapter.title || '',
        volume: targetChapter.volume ?? 1,
        order: targetChapter.order ?? 1,
        summary: targetChapter.summary ?? '',
        notes: targetChapter.notes ?? '',
        words: countWords(targetChapter.text ?? ''),
        revision: targetChapter.revision ?? 1,
        locked: Boolean(targetChapter.locked),
        protectedSpans: Array.isArray(targetChapter.protectedSpans) ? targetChapter.protectedSpans : [],
        text: targetChapter.text ?? '',
      }
    : null

  const taskMeta = {
    continue: {
      label: 'AI 续写',
      goal: '紧接当前章节结尾自然续写下文，保持人物语气、场景连贯与节奏推进，严禁改动已有原文。',
      toolHint: chapter
        ? `先调用 novel_chapters({ action: "get", bookId: "${bookMeta?.id}", args: { chapterId: "${chapter.id}" } }) 核对最新正文，再用 mode: "append" 与 expectedRevision: ${chapter.revision} 追加写入。`
        : `使用 novel_chapters({ action: "save", bookId: "${bookMeta?.id}", ... }) 续写目标章节。`,
    },
    expand: {
      label: 'AI 扩写',
      goal: '在保持主线剧情和人物设定不变的前提下，丰富环境细节、动作神态、心理描写与对话层次。',
      toolHint: chapter
        ? `先读取最新章节正文，使用 novel_chapters({ action: "save", bookId: "${bookMeta?.id}", args: { chapterId: "${chapter.id}", mode: "range" | "replace", expectedRevision: ${chapter.revision}, ... } }) 写入。`
        : `读取目标章节后调用 novel_chapters({ action: "save", bookId: "${bookMeta?.id}", ... }) 更新。`,
    },
    polish: {
      label: 'AI 润色',
      goal: '打磨句式节奏、用词质感与文风一致性；不得虚构新道具、新设定或擅自更改核心剧情与人物动机。',
      toolHint: chapter
        ? `使用 novel_chapters({ action: "save", bookId: "${bookMeta?.id}", args: { chapterId: "${chapter.id}", mode: "range", span: [start, end], expectedRevision: ${chapter.revision}, ... } }) 局部精修，随后调用 novel_review({ action: "review", bookId: "${bookMeta?.id}", args: { chapterId: "${chapter.id}" } }) 复检。`
        : `局部润色后调用 novel_review({ action: "review", bookId: "${bookMeta?.id}" }) 复检。`,
    },
    draft: {
      label: '按纲起草',
      goal: '依据关联卷章大纲、人物档案、世界观规则和未回收伏笔起草完整章节正文，并在完成后说明任何偏离章纲之处。',
      toolHint: chapter
        ? `调用 novel_chapters({ action: "save", bookId: "${bookMeta?.id}", args: { chapterId: "${chapter.id}", mode: "replace", expectedRevision: ${chapter.revision}, text: "..." } }) 写入正文，再运行 novel_review({ action: "review", bookId: "${bookMeta?.id}", args: { chapterId: "${chapter.id}" } })。`
        : `调用 novel_chapters({ action: "save", bookId: "${bookMeta?.id}", args: { title: "...", text: "..." } }) 创建新章，并同步用 novel_memory 记录摘要与伏笔。`,
    },
    check: {
      label: 'AI 深度一致性审查',
      goal: '从世界观规则矛盾、角色性格/年龄/知识边界、时间线因果逻辑、伏笔闭环与文风约束五个维度执行深度审查，每条问题须附证据与修订建议。',
      toolHint: `请先调用 novel_review({ action: "review", bookId: "${bookMeta?.id}"${chapter ? `, args: { chapterId: "${chapter.id}" }` : ''} })、novel_world({ action: "character_graph", bookId: "${bookMeta?.id}" })、novel_world({ action: "logic_graph", bookId: "${bookMeta?.id}" }) 与 novel_outline({ action: "timeline_board", bookId: "${bookMeta?.id}" }) 交叉核查，然后将全部 AI 深度发现通过 novel_review({ action: "save_findings", bookId: "${bookMeta?.id}", args: { replaceOpen: true, findings: [{ category: "world|character|timeline|plot|style", severity: "error|warning|info", code: "...", message: "...", suggestion: "...", chapterId: "...", recordId: "...", quote: "..." }] } }) 持久化！`,
    },
  }[normalizedTask]

  const sources = []
  const omitted = []
  const seenSources = new Set()
  const seenOmitted = new Set()
  const addSource = (id) => {
    if (!id || seenSources.has(id)) return
    seenSources.add(id)
    sources.push(id)
  }
  const addOmitted = (id) => {
    if (!id || seenSources.has(id) || seenOmitted.has(id)) return
    seenOmitted.add(id)
    omitted.push(id)
  }

  if (chapter) addSource(chapter.id)

  const sel = typeof selection === 'string' ? selection.trim() : ''
  const promptLines = [
    `【Novel-Engine 协同任务：${taskMeta.label}】`,
    `- 作品：《${bookMeta?.title || ''}》（bookId: \`${bookMeta?.id || ''}\`，题材：${bookMeta?.genre || '未设定'}）`,
    ...(chapter
      ? [`- 目标章节：第${chapter.volume}卷 第${chapter.order}章「${chapter.title || chapter.id}」（chapterId: \`${chapter.id}\`，revision: ${chapter.revision}，${chapter.words} 字）`]
      : ['- 审查/作用范围：全书']),
    `- 任务目标：${taskMeta.goal}`,
    `- 工具调用要求：${taskMeta.toolHint}`,
  ]
  const maxChars = budget ?? Infinity
  let currentLen = promptLines.join('\n').length

  const tryAppendBlock = (linesToAdd, ids = []) => {
    const blockText = `\n${linesToAdd.join('\n')}`
    if (currentLen + blockText.length > maxChars) {
      for (const id of ids) addOmitted(id)
      return false
    }
    promptLines.push(...linesToAdd)
    currentLen += blockText.length
    for (const id of ids) addSource(id)
    return true
  }

  if (sel) {
    tryAppendBlock(['', '### 作者选中文本', sel.slice(0, 1200)], [])
  }
  if (briefText) {
    tryAppendBlock(['', '### 创作立项与核心约束', briefText.slice(0, 600)], briefs.map((b) => b.id))
  }
  if (bannedWords.size > 0) {
    tryAppendBlock([`- 禁写词（严禁出现）：${[...bannedWords].slice(0, 40).join('、')}`], [])
  }
  if (styles.length > 0) {
    const keptStyles = styles.slice(0, 5)
    const droppedStyles = styles.slice(5)
    tryAppendBlock(
      [`- 生效文风：${keptStyles.map((s) => `${s.title}${s.text ? `(${s.text.slice(0, 80)})` : ''}`).join('；')}`],
      keptStyles.map((s) => s.id),
    )
    for (const s of droppedStyles) addOmitted(s.id)
  }

  const appendListSection = (heading, items, cap, formatItem) => {
    if (items.length === 0) return
    const capped = items.slice(0, cap)
    const overflow = items.slice(cap)
    for (const item of overflow) addOmitted(item.id)

    let headingAdded = false
    for (const item of capped) {
      const line = formatItem(item)
      const linesToAdd = headingAdded ? [line] : ['', heading, line]
      if (tryAppendBlock(linesToAdd, [item.id])) {
        headingAdded = true
      }
    }
  }

  appendListSection('### 关联大纲与场景', outline, 6, (o) => `- [${o.type}] ${o.title}：${String(o.text || '').slice(0, 140)}`)
  appendListSection('### 主要角色档案', characters, 8, (c) => {
    const meta = [c.alias && `别名:${c.alias}`, c.role && `身份:${c.role}`, c.birthYear !== null && `生年:${c.birthYear}`, c.personality && `性格:${c.personality.slice(0, 50)}`].filter(Boolean).join(' | ')
    return `- ${c.name}（${c.id}）${meta ? `：${meta}` : ''}`
  })
  appendListSection('### 生效世界观规则', world, 8, (w) => `- [${w.type}] ${w.title}：${String(w.text || '').slice(0, 120)}`)
  appendListSection('### 未回收伏笔', foreshadowing, 8, (f) => `- [${f.status}${f.overdue ? '/已逾期' : ''}] ${f.title}${f.targetTitle ? `（预计揭示：${f.targetTitle}）` : ''}：${String(f.text || '').slice(0, 100)}`)
  appendListSection('### 关键时间线', timeline, 8, (t) => {
    const pStr = t.participants.map((p) => `${p.name}${p.age !== null ? `(${p.age}岁)` : ''}`).join('、')
    return `- [${t.era}${t.year !== null ? ` ${t.year}年` : ''}] ${t.title}${pStr ? ` · 参与：${pStr}` : ''}`
  })
  appendListSection('### 逻辑关系与因果连线', logicRelations, 12, (e) => {
    const label = e.label || e.category || e.kind
    return `- [${label}] ${e.fromTitle} → ${e.toTitle}${e.missing ? '（端点缺失）' : ''}${e.text ? `：${String(e.text).slice(0, 80)}` : ''}`
  })
  if (canvasSummary) {
    tryAppendBlock(['', '### 故事画布摘要', canvasSummary.slice(0, 1800)], [])
  }
  if (typeof variables === 'string' && variables.trim()) {
    tryAppendBlock(['', '### 剧情变量（本章开始前状态）', variables.slice(0, 1200)], [])
  }

  const trimmedMd = String(memoryMd || '').trim()
  if (trimmedMd) {
    tryAppendBlock(['', '### 创作记忆 (memory.md)', trimmedMd.slice(0, 1200)], ['memory.md'])
  }

  let prompt = promptLines.join('\n')
  if (budget !== undefined && budget !== null && prompt.length > budget) {
    prompt = prompt.slice(0, budget)
  }

  return {
    task: normalizedTask,
    bookTitle: bookMeta?.title || '',
    genre: bookMeta?.genre || '',
    brief: briefText,
    chapter,
    outline,
    characters,
    world,
    foreshadowing,
    timeline,
    logicRelations,
    canvas: canvasSummary,
    variables: typeof variables === 'string' ? variables : '',
    styles,
    memoryMd: trimmedMd,
    sources,
    omitted,
    budget: budget ?? null,
    version: version ?? 'official',
    prompt,
  }
}

function classifyRecordCategory(type) {
  if (['rule', 'place', 'faction', 'ability', 'history', 'culture'].includes(type)) return 'world'
  if (['character', 'relation'].includes(type)) return 'character'
  if (['timeline', 'event'].includes(type)) return 'timeline'
  if (type === 'style') return 'style'
  return 'plot'
}

export function runReview({ chapters, records, chapterId, aiFindings = [], globalStyles = [], candidateMode = false }) {
  const activeChapters = sortChapters(chapters.filter((ch) => !ch.deletedAt))
  const targetChapters = chapterId
    ? activeChapters.filter((ch) => ch.id === chapterId)
    : activeChapters
  const warnings = []
  let warnSeq = 0
  const pushWarning = (item) => {
    warnSeq += 1
    const category = REVIEW_CATEGORIES.includes(item.category) ? item.category : 'plot'
    const severity = ['error', 'warning', 'info'].includes(item.severity) ? item.severity : 'warning'
    const grounded = Boolean(item.recordId || (item.chapterId && (item.snippet || item.quote || item.paragraph)))
    warnings.push({
      id: item.id || `w_${category}_${item.code || 'ISSUE'}_${warnSeq}`,
      category,
      severity,
      verified: item.verified !== undefined ? Boolean(item.verified) : grounded,
      ...(grounded ? {} : { label: '待核实' }),
      ...(candidateMode ? { candidate: true } : {}),
      ...item,
      category,
      severity,
    })
  }

  let bannedHits = 0
  let styleConflicts = 0
  let unresolvedThreads = 0
  let brokenRefs = 0
  let orderGaps = 0

  // 1. Banned words from enabled global styles + book style / rule / confirmed brief records
  const banRecords = [
    ...(Array.isArray(globalStyles) ? globalStyles.filter((s) => s && s.enabled !== false).map((s) => ({ ...s, type: 'style' })) : []),
    ...records.filter((rec) => rec.enabled !== false && !isUnconfirmedSuggestion(rec) && ['style', 'rule', 'brief'].includes(rec.type)),
  ]
  for (const ch of targetChapters) {
    for (const rec of banRecords) {
      if (rec.type === 'style' && rec.source && rec.source !== ch.id) continue
      const words = extractBannedWords(rec)
      const category = rec.type === 'style' ? 'style' : 'world'
      for (const word of words) {
        const hits = findParagraphHits(ch.text, word)
        for (const hit of hits) {
          bannedHits += 1
          pushWarning({
            category,
            code: 'BANNED_WORD',
            severity: 'warning',
            chapterId: ch.id,
            chapterTitle: ch.title,
            recordId: rec.id,
            recordType: rec.type,
            source: rec.source || null,
            word,
            paragraph: hit.paragraph,
            snippet: hit.snippet,
            message: `章节「${ch.title || ch.id}」第 ${hit.paragraph} 段命中禁写词「${word}」（来自 ${rec.title || rec.id}）`,
            suggestion: `替换或改写第 ${hit.paragraph} 段中的禁写词「${word}」`,
          })
        }
      }
    }
  }

  // 2. World contradiction terms (rule / history / place / culture / ability / faction)
  const worldContraRecords = records.filter((rec) => (
    rec.enabled !== false && ['rule', 'history', 'place', 'culture', 'ability', 'faction'].includes(rec.type)
  ))
  for (const ch of targetChapters) {
    for (const rec of worldContraRecords) {
      const terms = extractContradictions(rec)
      for (const term of terms) {
        const hits = findParagraphHits(ch.text, term)
        for (const hit of hits) {
          pushWarning({
            category: 'world',
            code: 'WORLD_CONTRADICTION',
            severity: 'warning',
            chapterId: ch.id,
            chapterTitle: ch.title,
            recordId: rec.id,
            recordType: rec.type,
            source: rec.source || null,
            word: term,
            paragraph: hit.paragraph,
            snippet: hit.snippet,
            message: `章节「${ch.title || ch.id}」第 ${hit.paragraph} 段命中世界观禁忌/矛盾词「${term}」（与设定「${rec.title || rec.id}」冲突）`,
            suggestion: `核对设定「${rec.title || rec.id}」的边界约束，修正正文表述或补充例外解释`,
          })
        }
      }
    }
  }

  // 3. Style preference conflicts among enabled style records
  const enabledStyles = records.filter((rec) => rec.type === 'style' && rec.enabled !== false && (!chapterId || !rec.source || rec.source === chapterId))
  const prefByKey = new Map()
  for (const style of enabledStyles) {
    const prefs = extractPreferences(style)
    for (const [key, value] of Object.entries(prefs)) {
      const normalizedVal = typeof value === 'string' ? value.trim() : JSON.stringify(value)
      if (!normalizedVal) continue
      const prev = prefByKey.get(key)
      if (!prev) {
        prefByKey.set(key, { value: normalizedVal, record: style })
      } else if (prev.value !== normalizedVal) {
        styleConflicts += 1
        pushWarning({
          category: 'style',
          code: 'STYLE_CONFLICT',
          severity: 'warning',
          key,
          values: [prev.value, normalizedVal],
          recordId: style.id,
          recordIds: [prev.record.id, style.id],
          source: style.source || null,
          message: `文风偏好「${key}」冲突：「${prev.value}」(${prev.record.id}) 与「${normalizedVal}」(${style.id})`,
          suggestion: '停用其中一条冲突的文风规则或统一偏好值',
        })
      }
    }
  }
  const enabledStyleIds = new Set(enabledStyles.map((s) => s.id))
  const seenPairs = new Set()
  for (const style of enabledStyles) {
    for (const otherId of extractContradictions(style)) {
      if (!enabledStyleIds.has(otherId) || otherId === style.id) continue
      const pairKey = [style.id, otherId].sort().join('::')
      if (seenPairs.has(pairKey)) continue
      seenPairs.add(pairKey)
      styleConflicts += 1
      pushWarning({
        category: 'style',
        code: 'STYLE_CONFLICT',
        severity: 'warning',
        recordId: style.id,
        recordIds: [style.id, otherId],
        source: style.source || null,
        message: `已启用的文风规则 ${style.id} 与 ${otherId} 互相冲突`,
        suggestion: '在文风规则中仅启用其中一条',
      })
    }
  }

  // 4. Foreshadowing & Plot checks (from buildForeshadowBoard + buildBeatsBoard)
  const fBoard = buildForeshadowBoard({ chapters: activeChapters, records })
  for (const item of fBoard.items) {
    if (item.status !== 'resolved') {
      unresolvedThreads += 1
      if (!chapterId || !item.source || item.source === chapterId || item.targetChapter === chapterId) {
        pushWarning({
          category: 'plot',
          code: 'UNRESOLVED_THREAD',
          severity: 'info',
          recordId: item.id,
          title: item.title,
          chapterId: item.source || undefined,
          source: item.source || null,
          message: `未回收伏笔「${item.title}」${item.source ? `（来源章 ${item.source}）` : ''}`,
          suggestion: '在后续章节安排推进或揭示，并在伏笔看板更新状态',
        })
      }
    }
  }
  for (const fw of fBoard.warnings) {
    if (chapterId && fw.chapterId && fw.chapterId !== chapterId && fw.source !== chapterId) {
      continue
    }
    pushWarning({
      category: 'plot',
      ...fw,
    })
  }

  const bBoard = buildBeatsBoard({ chapters: activeChapters, records })
  for (const bw of bBoard.warnings) {
    const beatObj = bBoard.beats.find((b) => b.id === bw.beatId)
    if (chapterId && beatObj) {
      const involved = [beatObj.setup?.id, beatObj.goal?.id, beatObj.actual?.id].filter(Boolean)
      if (involved.length > 0 && !involved.includes(chapterId)) continue
    }
    pushWarning({
      category: 'plot',
      code: bw.code === 'OVERDUE' ? 'BEAT_OVERDUE' : 'BEAT_LATE',
      severity: bw.code === 'OVERDUE' ? 'warning' : 'info',
      recordId: bw.beatId,
      chapterId: bw.goalId || beatObj?.actual?.id || beatObj?.goal?.id || undefined,
      source: beatObj?.setup?.id || null,
      volume: bw.volume,
      message: bw.message,
      suggestion: bw.code === 'OVERDUE' ? '推进剧情兑现该节奏节点或调整目标章' : '复核前后卷章节奏分布',
    })
  }

  // 5. Timeline checks & character pre-birth participation
  const tBoard = buildTimelineBoard({ chapters: activeChapters, records })
  const preBirthByChar = new Map()
  for (const tw of tBoard.warnings) {
    if (chapterId && tw.chapterId !== chapterId && tw.earlierChapterId !== chapterId) {
      continue
    }
    pushWarning({
      category: 'timeline',
      ...tw,
    })
    if (tw.code === 'CHARACTER_PRE_BIRTH' && tw.characterId) {
      if (!preBirthByChar.has(tw.characterId)) {
        preBirthByChar.set(tw.characterId, tw)
      }
    }
  }
  for (const [charId, tw] of preBirthByChar.entries()) {
    pushWarning({
      category: 'character',
      code: 'CHARACTER_PRE_BIRTH_CONFLICT',
      severity: 'error',
      recordId: charId,
      eventId: tw.recordId,
      chapterId: tw.chapterId,
      source: tw.source || null,
      message: `角色「${tw.characterName || charId}」参与了出生前事件（出生年份 ${tw.birthYear}，事件年份 ${tw.year}）`,
      suggestion: '修正角色的出生年份或从该时间线事件参与者中移除',
    })
  }

  // 6. Character profile completeness & duplicate character names without alias
  const charRecords = records.filter((rec) => rec.type === 'character')
  const chapterText = targetChapters.map((c) => `${c.title || ''}\n${c.text || ''}`).join('\n')
  const charsByName = new Map()
  for (const rec of charRecords) {
    const fields = isPlainObject(rec.fields) ? rec.fields : {}
    const name = isNonEmptyString(rec.title) ? rec.title.trim() : ''
    const alias = isNonEmptyString(fields.alias) ? fields.alias.trim() : ''
    if (name) {
      if (!charsByName.has(name)) charsByName.set(name, [])
      charsByName.get(name).push({ rec, alias })
    }

    const relevant = !chapterId || (name && chapterText.includes(name)) || (alias && chapterText.includes(alias))
    if (relevant) {
      const missing = []
      if (!isNonEmptyString(fields.appearance)) missing.push('外貌')
      if (!isNonEmptyString(fields.personality)) missing.push('性格')
      if (!isNonEmptyString(fields.backstory)) missing.push('背景')
      if (missing.length > 0) {
        pushWarning({
          category: 'character',
          code: 'CHARACTER_PROFILE_INCOMPLETE',
          severity: 'info',
          recordId: rec.id,
          source: rec.source || null,
          missingFields: missing,
          message: `角色「${name || rec.id}」缺少核心档案：${missing.join('、')}`,
          suggestion: '在角色管理中补全外貌、性格与背景故事，提升 AI 写作人设一致性',
        })
      }
    }
  }
  if (!chapterId) {
    for (const [name, list] of charsByName.entries()) {
      if (list.length > 1 && list.some((entry) => !entry.alias)) {
        pushWarning({
          category: 'character',
          code: 'DUPLICATE_CHARACTER_NAME',
          severity: 'warning',
          recordId: list[0].rec.id,
          recordIds: list.map((e) => e.rec.id),
          message: `存在 ${list.length} 位同名角色「${name}」且未设置别名区分`,
          suggestion: '为同名角色补充 alias（别名/称号），避免正文与关系图谱混淆',
        })
      }
    }
  }

  // 7. Broken refs (refs, source, beat setup/goal/actual, relation endpoints, thread chapters, timeline dependsOn/participants)
  const validIds = new Set([
    ...activeChapters.map((c) => c.id),
    ...records.map((r) => r.id),
  ])
  for (const rec of records) {
    if (chapterId && rec.source !== chapterId && !(rec.refs || []).includes(chapterId)) {
      continue
    }
    const category = classifyRecordCategory(rec.type)
    const fields = isPlainObject(rec.fields) ? rec.fields : {}
    const seenBrokenOnRec = new Set()
    const reportBroken = (field, ref, message) => {
      const key = `${field}:${ref}`
      if (seenBrokenOnRec.has(key)) return
      seenBrokenOnRec.add(key)
      brokenRefs += 1
      pushWarning({
        category,
        code: 'BROKEN_REF',
        severity: 'error',
        recordId: rec.id,
        field,
        ref,
        source: rec.source || null,
        message,
        suggestion: `移除失效引用 ${ref} 或重新指向存在的记录/章节`,
      })
    }

    const refSet = new Set()
    if (Array.isArray(rec.refs)) {
      for (const ref of rec.refs) {
        refSet.add(ref)
        if (!validIds.has(ref)) {
          reportBroken('refs', ref, `记录「${rec.title || rec.id}」引用了不存在或已删除的目标 ${ref}`)
        }
      }
    }
    if (rec.source && !validIds.has(rec.source)) {
      reportBroken('source', rec.source, `记录「${rec.title || rec.id}」的来源章节 ${rec.source} 不存在或已删除`)
    }
    if (rec.type === 'beat') {
      for (const field of ['setup', 'goal', 'actual']) {
        const target = rec[field]
        if (target && !validIds.has(target)) {
          reportBroken(field, target, `节奏节点「${rec.title || rec.id}」的 ${field} 章节 ${target} 不存在或已删除`)
        }
      }
    }
    if (rec.type === 'relation') {
      for (const epField of ['endpoint1', 'endpoint2']) {
        const ep = isNonEmptyString(fields[epField]) ? fields[epField].trim() : ''
        if (ep && !validIds.has(ep) && !refSet.has(ep)) {
          reportBroken(epField, ep, `人物关系「${rec.title || rec.id}」的端点 ${epField} (${ep}) 不存在或已删除`)
        }
      }
    }
    if (rec.type === 'thread') {
      for (const chField of ['targetChapter', 'revealChapter']) {
        const target = isNonEmptyString(fields[chField]) ? fields[chField].trim() : ''
        if (target && !validIds.has(target)) {
          reportBroken(chField, target, `伏笔「${rec.title || rec.id}」关联的 ${chField} (${target}) 不存在或已删除`)
        }
      }
    }
    if (rec.type === 'timeline' || rec.type === 'event') {
      for (const dep of normalizeStringList(fields.dependsOn)) {
        if (!validIds.has(dep)) {
          reportBroken('dependsOn', dep, `时间线事件「${rec.title || rec.id}」依赖的前置事件 ${dep} 不存在或已删除`)
        }
      }
      for (const pid of normalizeStringList(fields.participants)) {
        if (!validIds.has(pid) && !refSet.has(pid)) {
          reportBroken('participants', pid, `时间线事件「${rec.title || rec.id}」的参与角色 ${pid} 不存在或已删除`)
        }
      }
    }
  }

  // 8. Chapter order gaps / duplicates
  if (!chapterId) {
    const byVolume = new Map()
    for (const ch of activeChapters) {
      const vol = ch.volume ?? 1
      if (!byVolume.has(vol)) byVolume.set(vol, [])
      byVolume.get(vol).push(ch)
    }
    for (const [vol, list] of [...byVolume.entries()].sort((a, b) => a[0] - b[0])) {
      let expected = 1
      let prevOrder = null
      for (const ch of list) {
        if (prevOrder !== null && ch.order === prevOrder) {
          orderGaps += 1
          pushWarning({
            category: 'timeline',
            code: 'CHAPTER_ORDER_DUPLICATE',
            severity: 'warning',
            volume: vol,
            order: ch.order,
            chapterId: ch.id,
            message: `第 ${vol} 卷存在重复章序 ${ch.order}（${ch.title || ch.id}）`,
            suggestion: '在章节管理中重排该卷章节顺序',
          })
        } else if (ch.order !== expected) {
          orderGaps += 1
          pushWarning({
            category: 'timeline',
            code: 'CHAPTER_ORDER_GAP',
            severity: 'warning',
            volume: vol,
            expectedOrder: expected,
            actualOrder: ch.order,
            chapterId: ch.id,
            message: `第 ${vol} 卷章节顺序存在缺口：期望第 ${expected} 章，实际为第 ${ch.order} 章（${ch.title || ch.id}）`,
            suggestion: '补齐缺失章节或重排章节序号',
          })
        }
        prevOrder = ch.order
        expected = ch.order + 1
      }
    }
  }

  const filteredAiFindings = (Array.isArray(aiFindings) ? aiFindings : [])
    .filter((f) => (!chapterId || !f.chapterId || f.chapterId === chapterId))
    .map((f) => {
      const hasGround = Boolean(isNonEmptyString(f.recordId) || (isNonEmptyString(f.chapterId) && isNonEmptyString(f.quote)))
      const verified = f.verified !== undefined ? Boolean(f.verified) : hasGround
      return {
        ...f,
        verified,
        ...(verified ? {} : { label: f.label || '待核实' }),
      }
    })

  const byCategory = { world: 0, character: 0, timeline: 0, plot: 0, style: 0 }
  const bySeverity = { error: 0, warning: 0, info: 0 }
  for (const w of warnings) {
    if (byCategory[w.category] !== undefined) byCategory[w.category] += 1
    if (bySeverity[w.severity] !== undefined) bySeverity[w.severity] += 1
  }
  const aiOpen = filteredAiFindings.filter((f) => !f.resolved).length

  const totalWords = targetChapters.reduce((sum, ch) => sum + countWords(ch.text), 0)
  return {
    warnings,
    aiFindings: filteredAiFindings,
    summary: {
      total: warnings.length,
      byCategory,
      bySeverity,
      aiOpen,
    },
    stats: {
      chaptersChecked: targetChapters.length,
      totalWords,
      warningsCount: warnings.length,
      errorsCount: bySeverity.error,
      bannedHits,
      styleConflicts,
      unresolvedThreads,
      brokenRefs,
      orderGaps,
      aiOpen,
    },
  }
}

export function buildBeatsBoard({ chapters, records, volume }) {
  const activeChapters = sortChapters(chapters.filter((ch) => !ch.deletedAt))
  const positions = new Map(activeChapters.map((ch, idx) => [ch.id, idx]))
  const latest = activeChapters.length > 0 ? activeChapters[activeChapters.length - 1] : null

  const chapterMeta = (id) => {
    if (!id || !positions.has(id)) return null
    const ch = activeChapters[positions.get(id)]
    return { id: ch.id, title: ch.title, volume: ch.volume ?? 1, order: ch.order }
  }

  const beats = []
  const warnings = []

  const beatRecords = records
    .filter((rec) => rec.type === 'beat')
    .sort((a, b) => String(a.id).localeCompare(String(b.id)))

  for (const rec of beatRecords) {
    const setupId = rec.setup ?? rec.fields?.setup ?? null
    const goalId = rec.goal ?? rec.fields?.goal ?? null
    const actualId = rec.actual ?? rec.fields?.actual ?? null

    const setup = chapterMeta(setupId)
    const goal = chapterMeta(goalId)
    const actual = chapterMeta(actualId)

    const beatVolume = goal?.volume ?? setup?.volume ?? actual?.volume ?? rec.volume ?? 1
    if (volume !== undefined && volume !== null && beatVolume !== volume) {
      continue
    }

    const plannedGap = setup && goal ? positions.get(goal.id) - positions.get(setup.id) : null
    const actualGap = actual && goal ? positions.get(actual.id) - positions.get(goal.id) : null

    let status = 'unscheduled'
    if (actual) {
      if (actualGap !== null && actualGap > 0) {
        status = 'late'
        warnings.push({
          code: 'LATE',
          beatId: rec.id,
          volume: beatVolume,
          delay: actualGap,
          message: `节点「${rec.title || rec.id}」延迟 ${actualGap} 章兑现`,
        })
      } else {
        status = 'fulfilled'
      }
    } else if (goal) {
      if (latest && positions.get(goal.id) < positions.get(latest.id)) {
        status = 'overdue'
        warnings.push({
          code: 'OVERDUE',
          beatId: rec.id,
          volume: beatVolume,
          goalId: goal.id,
          message: `节点「${rec.title || rec.id}」已超过目标章「${goal.title || goal.id}」尚未兑现`,
        })
      } else {
        status = 'planned'
      }
    }

    beats.push({
      id: rec.id,
      title: rec.title || '',
      text: rec.text || '',
      volume: beatVolume,
      status,
      setup,
      goal,
      actual,
      plannedGap,
      actualGap,
      delay: actualGap,
      record: rec,
    })
  }

  const volumeNums = new Set()
  for (const ch of activeChapters) {
    const v = ch.volume ?? 1
    if (volume === undefined || volume === null || v === volume) volumeNums.add(v)
  }
  for (const b of beats) {
    volumeNums.add(b.volume)
  }

  const volumes = [...volumeNums]
    .sort((a, b) => a - b)
    .map((vol) => {
      const selected = beats.filter((b) => b.volume === vol)
      return {
        volume: vol,
        chapters: activeChapters.filter((c) => (c.volume ?? 1) === vol).map((c) => c.id),
        beats: selected.map((b) => b.id),
        planned: selected.filter((b) => b.status === 'planned').map((b) => b.id),
        fulfilled: selected.filter((b) => b.status === 'fulfilled').map((b) => b.id),
        overdue: selected.filter((b) => b.status === 'overdue').map((b) => b.id),
        late: selected.filter((b) => b.status === 'late').map((b) => b.id),
        unscheduled: selected.filter((b) => b.status === 'unscheduled').map((b) => b.id),
      }
    })

  return { beats, volumes, warnings }
}

export function renderBookExport({ bookMeta, chapters, records, volume, start, end, format = 'txt', notes = false }) {
  if (!['txt', 'md'].includes(format)) {
    throw new DomainError('INVALID', `Unsupported export format: ${String(format)}`)
  }
  if (typeof notes !== 'boolean') {
    throw new DomainError('INVALID', 'notes must be a boolean')
  }
  if (volume !== undefined && volume !== null && (!Number.isInteger(volume) || volume < 1)) {
    throw new DomainError('INVALID', 'volume must be a positive integer')
  }
  if (start !== undefined && start !== null && (!Number.isInteger(start) || start < 1)) {
    throw new DomainError('INVALID', 'start must be a positive integer')
  }
  if (end !== undefined && end !== null && (!Number.isInteger(end) || end < 1)) {
    throw new DomainError('INVALID', 'end must be a positive integer')
  }
  if (start != null && end != null && start > end) {
    throw new DomainError('INVALID', 'start cannot be greater than end')
  }

  const active = sortChapters(chapters.filter((ch) => !ch.deletedAt))
  const selected = active.filter((ch) => {
    const chVol = ch.volume ?? 1
    if (volume != null && chVol !== volume) return false
    if (start != null && ch.order < start) return false
    if (end != null && ch.order > end) return false
    return true
  })

  const warnings = []
  if (selected.length === 0) {
    warnings.push({ code: 'EMPTY_EXPORT', message: '指定范围内没有可导出的正式章节' })
  } else {
    const lastOrderByVol = new Map()
    for (const ch of selected) {
      const vol = ch.volume ?? 1
      const prev = lastOrderByVol.get(vol)
      if (prev === undefined) {
        const expectedStart = start ?? 1
        if (ch.order > expectedStart) {
          warnings.push({
            code: 'ORDER_GAP',
            volume: vol,
            expected: expectedStart,
            actual: ch.order,
            chapterId: ch.id,
            message: `第 ${vol} 卷起始章存在缺口：期望 ${expectedStart}，实际 ${ch.order}`,
          })
        }
      } else if (ch.order === prev) {
        warnings.push({
          code: 'ORDER_DUPLICATE',
          volume: vol,
          order: ch.order,
          chapterId: ch.id,
          message: `第 ${vol} 卷存在重复章序 ${ch.order}`,
        })
      } else if (ch.order !== prev + 1) {
        warnings.push({
          code: 'ORDER_GAP',
          volume: vol,
          expected: prev + 1,
          actual: ch.order,
          chapterId: ch.id,
          message: `第 ${vol} 卷章序跳跃：从 ${prev} 跳至 ${ch.order}`,
        })
      }
      lastOrderByVol.set(vol, ch.order)
    }
    if (end != null) {
      for (const [vol, lastOrder] of lastOrderByVol.entries()) {
        if (lastOrder < end) {
          warnings.push({
            code: 'MISSING_END',
            volume: vol,
            expectedEnd: end,
            actualEnd: lastOrder,
            message: `第 ${vol} 卷仅导出至第 ${lastOrder} 章（少于指定结束章 ${end}）`,
          })
        }
      }
    }
  }

  const isMd = format === 'md'
  const parts = []
  if (isMd && bookMeta?.title) {
    parts.push(`# ${bookMeta.title}`)
  }
  const distinctVolumes = new Set(selected.map((c) => c.volume ?? 1))
  let currentVol = null
  for (const ch of selected) {
    const vol = ch.volume ?? 1
    if (distinctVolumes.size > 1 && vol !== currentVol) {
      currentVol = vol
      parts.push(isMd ? `## 第${vol}卷` : `第${vol}卷`)
    }
    const title = ch.title?.trim() || `第${ch.order}章`
    const heading = isMd ? `${distinctVolumes.size > 1 ? '### ' : '## '}${title}` : title
    parts.push(`${heading}\n\n${ch.text ?? ''}`.trimEnd())
  }
  const text = parts.join('\n\n')

  let notesText = ''
  if (notes) {
    const selectedIds = new Set(selected.map((c) => c.id))
    const noteLines = []
    for (const ch of selected) {
      const chNotes = (ch.notes || '').trim()
      const chSummary = (ch.summary || '').trim()
      if (chNotes || chSummary) {
        const header = isMd ? `### ${ch.title || `第${ch.order}章`}` : `[${ch.title || `第${ch.order}章`}]`
        noteLines.push(header)
        if (chSummary) noteLines.push(`摘要：${chSummary}`)
        if (chNotes) noteLines.push(chNotes)
      }
    }
    for (const rec of records) {
      if (rec.type !== 'note') continue
      if (rec.source && !selectedIds.has(rec.source)) continue
      const header = isMd ? `### ${rec.title || rec.id}` : `[笔记：${rec.title || rec.id}]`
      noteLines.push(`${header}\n${rec.text || ''}`.trim())
    }
    notesText = noteLines.join('\n\n')
  }

  return { text, notesText, warnings }
}
