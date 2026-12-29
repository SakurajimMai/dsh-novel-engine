import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import {
  ASSISTANT_ROLES,
  DEFAULT_ROLE_POLICIES,
  DomainError,
  MEMORY_TYPES,
  RECORD_TYPE_SET,
  applyTextMode,
  assertAuthorConfirm,
  assertSafeId,
  buildTextDiff,
  canonicalStringify,
  chapterSummary,
  checkProtectedSpanOverlap,
  checkSecrets,
  computeImpactPreview,
  countWords,
  evaluateStyleRules,
  isAuthorConfirmed,
  isNonEmptyString,
  isPlainObject,
  normalizeProtectedSpans,
  runReview,
  sha256Hex,
  sortChapters,
  shiftProtectedSpans,
} from './domain.js'
import { validateCustomRecordFields } from './plugins.js'
import { createNovelStore } from './store.js'
import {
  MAX_SKILL_BYTES,
  buildCustomSkillMarkdown,
  fetchGitHubSkill,
  isKebabSkillName,
  kebabFromText,
  parseSkillFrontmatter,
  parseGitHubSkillUrl,
  sanitizeSkillId,
} from './skills.js'

export const WORKFLOW_ACTIONS = Object.freeze([
  'record.confirm',
  'chapter.protect',
  'impact.preview',
  'draft.propose',
  'draft.list',
  'draft.get',
  'draft.compare',
  'draft.approve',
  'draft.reject',
  'draft.rewrite',
  'draft.rebase',
  'book.snapshot',
  'book.snapshots',
  'book.rollbackPreview',
  'book.rollback',
  'memory.history',
  'memory.rollback',
  'backup.create',
  'backup.list',
  'backup.restore',
  'staff.get',
  'staff.save',
  'skills.list',
  'skills.save',
  'skills.assemble',
  'skills.importGithub',
  'skills.createCustom',
  'skills.libraryList',
  'skills.attach',
  'skills.removeManaged',
  'task.start',
  'task.list',
  'task.checkpoint',
  'task.submit',
  'task.pause',
  'task.resume',
  'task.cancel',
  'task.retry',
  'task.fail',
  'models.get',
  'models.save',
  'usage.query',
  'replace.preview',
  'replace.commit',
])

const MAX_SNAPSHOTS = 100
const MEMORY_TYPE_SET = new Set(MEMORY_TYPES)
const ASSISTANT_ROLE_SET = new Set(ASSISTANT_ROLES)
const DEFAULT_FULL_ROUTE = Object.freeze(['总编剧', '策划', '世界观', '人物', '规划', '写作', '审稿', '记忆管理'])
const DEFAULT_EDIT_ROUTE = Object.freeze(['写作', '审稿', '编辑', '审稿', '记忆管理'])

function uid(prefix) {
  return `${prefix}_${randomBytes(6).toString('hex')}`
}

function nowIso() {
  return new Date().toISOString()
}

function actorKind(actor) {
  return actor?.kind === 'agent' ? 'agent' : 'human'
}

function normalizePositiveInt(value, field) {
  if (!Number.isInteger(value) || value < 1) {
    throw new DomainError('INVALID', `${field} must be a positive integer`)
  }
  return value
}

function normalizePositiveNumber(value, field) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new DomainError('INVALID', `${field} must be a positive number`)
  }
  return value
}

function normalizeRefs(refs) {
  if (refs === undefined) return []
  if (!Array.isArray(refs)) throw new DomainError('INVALID', 'refs must be an array')
  const out = []
  const seen = new Set()
  for (const item of refs) {
    if (!isNonEmptyString(item)) throw new DomainError('INVALID', 'refs entries must be non-empty strings')
    const trimmed = item.trim()
    if (!seen.has(trimmed)) {
      seen.add(trimmed)
      out.push(trimmed)
    }
  }
  return out
}

async function inspectSkillFile(filePath) {
  if (!isNonEmptyString(filePath)) {
    throw new DomainError('INVALID', 'Skill path must be a non-empty string')
  }
  const trimmed = filePath.trim()
  if (!path.isAbsolute(trimmed)) {
    throw new DomainError('INVALID', `Skill path must be absolute: ${trimmed}`)
  }
  const normalized = path.normalize(trimmed)
  if (trimmed.includes('..') || normalized !== trimmed.replace(/\/+$/, '')) {
    throw new DomainError('DENIED', `Skill path traversal rejected: ${trimmed}`)
  }
  if (path.basename(normalized).toUpperCase() !== 'SKILL.MD') {
    throw new DomainError('DENIED', `Only SKILL.md files may be allowlisted (got ${path.basename(normalized)})`)
  }

  let stat
  try {
    stat = await fs.lstat(normalized)
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return { status: 'missing', reason: `Skill file not found: ${normalized}`, content: null }
    }
    return { status: 'error', reason: `Unable to read skill file: ${error.message}`, content: null }
  }

  if (stat.isSymbolicLink()) {
    throw new DomainError('DENIED', `Symlink skill files are forbidden: ${normalized}`)
  }
  if (!stat.isFile()) {
    return { status: 'error', reason: `Skill path is not a regular file: ${normalized}`, content: null }
  }

  const content = await fs.readFile(normalized, 'utf8')
  checkSecrets(content, 'SECRET')
  return { status: 'ok', reason: null, content }
}

function normalizeChangeItem(raw, idx, { chaptersById, recordsMap, typePlugins }) {
  if (!isPlainObject(raw)) {
    throw new DomainError('INVALID', `changes[${idx}] must be an object`)
  }

  let targetType = raw.targetType || raw.kind || null
  if (!targetType) {
    if (raw.type === 'chapter' || raw.chapterId !== undefined) targetType = 'chapter'
    else if (raw.type === 'memoryMd') targetType = 'memoryMd'
    else if (raw.recordType !== undefined || raw.type !== undefined || raw.recordId !== undefined) targetType = 'record'
  }
  if (!['chapter', 'record', 'memoryMd'].includes(targetType)) {
    throw new DomainError('INVALID', `changes[${idx}] must specify targetType: chapter | record | memoryMd`)
  }

  const itemId = isNonEmptyString(raw.itemId || raw.id)
    ? assertSafeId((raw.itemId || raw.id).trim(), `changes[${idx}].id`)
    : `chg_${idx + 1}`

  if (targetType === 'memoryMd') {
    if (typeof raw.text !== 'string') {
      throw new DomainError('INVALID', `changes[${idx}] memoryMd requires string text`)
    }
    checkSecrets(raw.text, 'SECRET')
    return {
      itemId,
      targetType: 'memoryMd',
      op: raw.op === 'delete' ? 'delete' : 'update',
      targetId: 'memory.md',
      payload: { text: raw.text },
    }
  }

  if (targetType === 'chapter') {
    const rawChapterId = raw.chapterId || raw.targetId || null
    const chapterId = rawChapterId ? assertSafeId(String(rawChapterId), `changes[${idx}].chapterId`) : null
    const existing = chapterId ? chaptersById.get(chapterId) || null : null
    const op = raw.op || (existing ? 'update' : 'create')
    if (!['create', 'update', 'delete'].includes(op)) {
      throw new DomainError('INVALID', `changes[${idx}].op must be create | update | delete`)
    }
    const mode = raw.mode ?? 'replace'
    if (op !== 'delete') {
      if (raw.text !== undefined && typeof raw.text !== 'string') {
        throw new DomainError('INVALID', `changes[${idx}].text must be a string`)
      }
      if (op === 'create' && !isNonEmptyString(raw.text)) {
        throw new DomainError('EMPTY', `Candidate chapter prose cannot be empty (changes[${idx}])`)
      }
      if (op === 'update' && raw.text !== undefined) {
        if (mode === 'append' && !isNonEmptyString(raw.text)) {
          throw new DomainError('EMPTY', `Candidate chapter prose cannot be empty (changes[${idx}])`)
        }
        const previewText = applyTextMode(existing?.text ?? '', { text: raw.text, mode, span: raw.span })
        if (!isNonEmptyString(previewText)) {
          throw new DomainError('EMPTY', `Candidate chapter prose cannot be empty (changes[${idx}])`)
        }
      }
      checkSecrets({ title: raw.title, text: raw.text, summary: raw.summary, notes: raw.notes }, 'SECRET')
    }

    const resolvedId = chapterId || uid('ch')
    return {
      itemId,
      targetType: 'chapter',
      op,
      targetId: resolvedId,
      payload: {
        chapterId: resolvedId,
        ...(raw.title !== undefined ? { title: String(raw.title).trim() } : {}),
        ...(raw.volume !== undefined ? { volume: normalizePositiveInt(raw.volume, `changes[${idx}].volume`) } : {}),
        ...(raw.order !== undefined ? { order: normalizePositiveInt(raw.order, `changes[${idx}].order`) } : {}),
        ...(raw.text !== undefined ? { text: raw.text } : {}),
        mode,
        ...(raw.span !== undefined ? { span: raw.span } : {}),
        ...(raw.summary !== undefined ? { summary: String(raw.summary) } : {}),
        ...(raw.notes !== undefined ? { notes: String(raw.notes) } : {}),
      },
    }
  }

  // targetType === 'record'
  const rawRecordId = raw.recordId || raw.targetId || null
  const recordId = rawRecordId ? assertSafeId(String(rawRecordId), `changes[${idx}].recordId`) : null
  const existing = recordId ? recordsMap[recordId] || null : null
  const op = raw.op || (existing ? 'update' : 'create')
  if (!['create', 'update', 'delete'].includes(op)) {
    throw new DomainError('INVALID', `changes[${idx}].op must be create | update | delete`)
  }
  const recordType = raw.recordType || (raw.type && raw.type !== 'record' ? raw.type : existing?.type)
  if (op !== 'delete') {
    if (!existing) {
      if (!isNonEmptyString(recordType)) {
        throw new DomainError('INVALID', `changes[${idx}] record create requires recordType`)
      }
      if (!RECORD_TYPE_SET.has(recordType)) {
        const plugin = typePlugins[recordType]
        if (!plugin) {
          throw new DomainError('INVALID', `Unsupported record type: ${recordType}`)
        }
        if (!plugin.enabled) {
          throw new DomainError('PLUGIN_DISABLED', `Custom type plugin is disabled: ${recordType}`)
        }
        validateCustomRecordFields(plugin, raw.fields || {})
      }
    } else if (recordType && recordType !== existing.type) {
      throw new DomainError('TYPE', `Cannot change record type from ${existing.type} to ${recordType}`)
    } else if (!RECORD_TYPE_SET.has(existing.type) && typePlugins[existing.type]?.enabled) {
      validateCustomRecordFields(typePlugins[existing.type], { ...(existing.fields || {}), ...(raw.fields || {}) })
    }
    checkSecrets({ title: raw.title, text: raw.text, fields: raw.fields, quote: raw.quote }, 'SECRET')
  }

  const resolvedId = recordId || uid((recordType || 'rec').slice(0, 3))
  return {
    itemId,
    targetType: 'record',
    op,
    targetId: resolvedId,
    recordType: recordType || existing?.type || null,
    payload: {
      recordId: resolvedId,
      recordType: recordType || existing?.type || null,
      ...(raw.title !== undefined ? { title: String(raw.title).trim() } : {}),
      ...(raw.text !== undefined ? { text: String(raw.text) } : {}),
      ...(raw.fields !== undefined ? { fields: isPlainObject(raw.fields) ? { ...raw.fields } : {} } : {}),
      ...(raw.refs !== undefined ? { refs: normalizeRefs(raw.refs) } : {}),
      ...(raw.source !== undefined ? { source: raw.source === null || raw.source === '' ? null : String(raw.source) } : {}),
      ...(raw.quote !== undefined ? { quote: raw.quote === null ? null : String(raw.quote) } : {}),
      ...(raw.enabled !== undefined ? { enabled: Boolean(raw.enabled) } : {}),
      ...(raw.resolved !== undefined ? { resolved: Boolean(raw.resolved) } : {}),
      ...(raw.volume !== undefined && raw.volume !== null ? { volume: normalizePositiveInt(raw.volume, 'volume') } : {}),
      ...(raw.order !== undefined && raw.order !== null ? { order: Number(raw.order) } : {}),
      ...(raw.setup !== undefined ? { setup: raw.setup ? String(raw.setup) : null } : {}),
      ...(raw.goal !== undefined ? { goal: raw.goal ? String(raw.goal) : null } : {}),
      ...(raw.actual !== undefined ? { actual: raw.actual ? String(raw.actual) : null } : {}),
    },
  }
}

function buildDraftEvaluation({ changes, chapters, recordsMap, memoryMd, globalStyles }) {
  const chaptersById = new Map(chapters.map((c) => [c.id, c]))
  const simChapters = new Map(chapters.map((c) => [c.id, structuredClone(c)]))
  const simRecords = structuredClone(recordsMap)
  let simMemoryMd = memoryMd

  const proseDiffs = []
  const memoryDiffs = []
  const recordDiffs = []
  const conflicts = []

  for (const chg of changes) {
    if (chg.targetType === 'chapter') {
      const existing = chaptersById.get(chg.targetId) || null
      const beforeText = existing?.text ?? ''
      let afterText = beforeText
      let lockedConflict = false
      let protectedConflict = null

      if (existing?.locked) {
        lockedConflict = true
        conflicts.push({
          itemId: chg.itemId,
          targetId: chg.targetId,
          code: 'LOCKED',
          message: `Chapter ${chg.targetId} is locked`,
        })
      }

      if (chg.op === 'delete') {
        afterText = ''
        if (existing?.protectedSpans?.length > 0) {
          protectedConflict = existing.protectedSpans[0]
          conflicts.push({
            itemId: chg.itemId,
            targetId: chg.targetId,
            code: 'PROTECTED_SPAN',
            message: `Chapter ${chg.targetId} contains protected handwritten spans`,
          })
        }
        if (simChapters.has(chg.targetId)) {
          simChapters.get(chg.targetId).deletedAt = nowIso()
        }
      } else {
        const mode = chg.payload.mode ?? 'replace'
        if (existing && Array.isArray(existing.protectedSpans) && existing.protectedSpans.length > 0) {
          protectedConflict = checkProtectedSpanOverlap(beforeText, existing.protectedSpans, {
            text: chg.payload.text,
            mode,
            span: chg.payload.span,
          })
          if (protectedConflict) {
            conflicts.push({
              itemId: chg.itemId,
              targetId: chg.targetId,
              code: 'PROTECTED_SPAN',
              span: protectedConflict,
              message: `Edit overlaps protected handwritten span [${protectedConflict.start}, ${protectedConflict.end}] in chapter ${chg.targetId}`,
            })
          }
        }
        afterText = chg.payload.text !== undefined
          ? applyTextMode(beforeText, { text: chg.payload.text, mode, span: chg.payload.span })
          : beforeText

        const baseObj = existing || {
          id: chg.targetId,
          title: chg.payload.title || chg.targetId,
          volume: chg.payload.volume ?? 1,
          order: chg.payload.order ?? (simChapters.size + 1),
          text: '',
          summary: '',
          notes: '',
          locked: false,
          protectedSpans: [],
          revision: 0,
          deletedAt: null,
        }
        simChapters.set(chg.targetId, {
          ...baseObj,
          ...(chg.payload.title !== undefined ? { title: chg.payload.title } : {}),
          ...(chg.payload.volume !== undefined ? { volume: chg.payload.volume } : {}),
          ...(chg.payload.order !== undefined ? { order: chg.payload.order } : {}),
          ...(chg.payload.summary !== undefined ? { summary: chg.payload.summary } : {}),
          ...(chg.payload.notes !== undefined ? { notes: chg.payload.notes } : {}),
          text: afterText,
          deletedAt: null,
        })
      }

      proseDiffs.push({
        itemId: chg.itemId,
        chapterId: chg.targetId,
        op: chg.op,
        title: chg.payload.title ?? existing?.title ?? chg.targetId,
        beforeText,
        afterText,
        diff: buildTextDiff(beforeText, afterText),
        lockedConflict,
        protectedConflict,
      })
    } else if (chg.targetType === 'memoryMd') {
      const before = simMemoryMd
      const after = chg.op === 'delete' ? '' : chg.payload.text
      simMemoryMd = after
      const entry = {
        itemId: chg.itemId,
        targetType: 'memoryMd',
        targetId: 'memory.md',
        op: chg.op,
        title: 'memory.md',
        before,
        after,
        diff: buildTextDiff(before, after),
      }
      memoryDiffs.push(entry)
      recordDiffs.push(entry)
    } else if (chg.targetType === 'record') {
      const existing = simRecords[chg.targetId] || null
      const beforeText = existing ? `${existing.title || ''}\n${existing.text || ''}`.trim() : ''
      let afterRec = null
      if (chg.op === 'delete') {
        delete simRecords[chg.targetId]
      } else {
        afterRec = {
          ...(existing || {
            id: chg.targetId,
            type: chg.payload.recordType,
            title: '',
            text: '',
            fields: {},
            refs: [],
            source: null,
            quote: null,
            enabled: true,
            resolved: false,
            revision: 0,
          }),
          ...(chg.payload.title !== undefined ? { title: chg.payload.title } : {}),
          ...(chg.payload.text !== undefined ? { text: chg.payload.text } : {}),
          fields: {
            ...(isPlainObject(existing?.fields) ? existing.fields : {}),
            ...(isPlainObject(chg.payload.fields) ? chg.payload.fields : {}),
          },
          ...(chg.payload.refs !== undefined ? { refs: chg.payload.refs } : {}),
          ...(chg.payload.source !== undefined ? { source: chg.payload.source } : {}),
          ...(chg.payload.quote !== undefined ? { quote: chg.payload.quote } : {}),
          ...(chg.payload.enabled !== undefined ? { enabled: chg.payload.enabled } : {}),
          ...(chg.payload.resolved !== undefined ? { resolved: chg.payload.resolved } : {}),
          ...(chg.payload.volume !== undefined ? { volume: chg.payload.volume } : {}),
          ...(chg.payload.order !== undefined ? { order: chg.payload.order } : {}),
          ...(chg.payload.setup !== undefined ? { setup: chg.payload.setup } : {}),
          ...(chg.payload.goal !== undefined ? { goal: chg.payload.goal } : {}),
          ...(chg.payload.actual !== undefined ? { actual: chg.payload.actual } : {}),
        }
        simRecords[chg.targetId] = afterRec
      }
      const afterText = afterRec ? `${afterRec.title || ''}\n${afterRec.text || ''}`.trim() : ''
      const recType = afterRec?.type || existing?.type || chg.recordType
      const entry = {
        itemId: chg.itemId,
        targetType: 'record',
        targetId: chg.targetId,
        recordType: recType,
        op: chg.op,
        title: afterRec?.title || existing?.title || chg.targetId,
        before: existing,
        after: afterRec,
        diff: buildTextDiff(beforeText, afterText),
      }
      recordDiffs.push(entry)
      if (MEMORY_TYPE_SET.has(recType)) {
        memoryDiffs.push(entry)
      }
    }
  }

  const review = runReview({
    chapters: [...simChapters.values()],
    records: Object.values(simRecords),
    globalStyles,
    candidateMode: true,
  })

  return { proseDiffs, memoryDiffs, recordDiffs, conflicts, review }
}

export function createWorkflowHandlers({
  store,
  requireBookExists,
  assembleBookView,
  syncLibraryEntry,
  fetchImpl,
  notifyManagedSkillsChanged,
  skillFetchTimeoutMs,
  skillMaxBytes,
}) {
  const SKILL_META_FIELDS = ['description', 'source', 'sourceUrl', 'sourceRef', 'sourceCommit', 'importedAt', 'dshName']
  const BUNDLED_SKILL_NAMES = new Set(['novel-writing', 'novel-planning', 'novel-world', 'novel-review', 'novel-memory'])

  function normalizeSkillRoles(raw) {
    if (!Array.isArray(raw)) return []
    const out = []
    for (const r of raw) {
      if (!isNonEmptyString(r)) continue
      const trimmed = r.trim()
      if (!ASSISTANT_ROLE_SET.has(trimmed)) {
        throw new DomainError('INVALID', `Unknown role in skills.roles: ${trimmed}`)
      }
      if (!out.includes(trimmed)) out.push(trimmed)
    }
    return out
  }

  function extractSkillMeta(raw) {
    const meta = {}
    for (const field of SKILL_META_FIELDS) {
      if (isNonEmptyString(raw[field])) {
        const v = String(raw[field]).trim()
        if (v.length > 2048) throw new DomainError('INVALID', `skills.${field} is too long`)
        meta[field] = v
      }
    }
    return meta
  }

  function skillBookEntryFromManaged(entry, overrides = {}) {
    const roles = overrides.roles !== undefined ? normalizeSkillRoles(overrides.roles) : (Array.isArray(entry.roles) ? entry.roles : [])
    return {
      id: entry.id,
      name: overrides.name && isNonEmptyString(overrides.name) ? overrides.name.trim() : entry.name,
      path: entry.path,
      enabled: overrides.enabled !== undefined ? Boolean(overrides.enabled) : entry.enabled !== false,
      roles,
      ...(isNonEmptyString(entry.description) ? { description: entry.description } : {}),
      ...(isNonEmptyString(entry.source) ? { source: entry.source } : {}),
      ...(isNonEmptyString(entry.sourceUrl) ? { sourceUrl: entry.sourceUrl } : {}),
      ...(isNonEmptyString(entry.sourceRef) ? { sourceRef: entry.sourceRef } : {}),
      ...(isNonEmptyString(entry.sourceCommit) ? { sourceCommit: entry.sourceCommit } : {}),
      ...(isNonEmptyString(entry.importedAt) ? { importedAt: entry.importedAt } : {}),
      ...(isNonEmptyString(entry.dshName) ? { dshName: entry.dshName } : {}),
    }
  }

  async function enrichManagedSkill(entry) {
    let status = 'ok'
    let reason = null
    if (isNonEmptyString(entry.path)) {
      try {
        const res = await inspectSkillFile(entry.path)
        status = res.status
        reason = res.reason
      } catch (err) {
        status = 'error'
        reason = err.message
      }
    }
    return { ...entry, status, ...(reason ? { reason } : {}) }
  }

  async function uniqueManagedIdLocked(baseId, library, explicit = false, sourceUrl = null) {
    const existingById = library.find((e) => e.id === baseId)
    if (existingById) {
      const sameSource = sourceUrl && existingById.sourceUrl === sourceUrl
      if (explicit && !sameSource) {
        throw new DomainError('DUPLICATE', `Managed skill ID already exists: ${baseId}`)
      }
      if (sameSource || !explicit) {
        if (sameSource) return { id: baseId, existing: existingById, action: 'update' }
      }
    }
    if (!existingById) return { id: baseId, existing: null, action: 'create' }
    // Auto-generated ID collision with a different skill: find a free suffix
    for (let i = 2; i < 1000; i += 1) {
      const candidate = `${baseId}-${i}`
      if (!library.some((e) => e.id === candidate)) return { id: candidate, existing: null, action: 'create' }
    }
    throw new DomainError('DUPLICATE', `Unable to allocate unique skill ID for ${baseId}`)
  }

  function assignDshName(baseName, library, id) {
    let name = isKebabSkillName(baseName) ? baseName : kebabFromText(id, 'novel-skill')
    if (BUNDLED_SKILL_NAMES.has(name)) name = `novel-${id}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    if (!isKebabSkillName(name)) name = kebabFromText(id, 'novel-skill')
    const used = new Set(library.filter((e) => e.id !== id).map((e) => e.dshName).filter(Boolean))
    if (!used.has(name)) return name
    for (let i = 2; i < 1000; i += 1) {
      const candidate = `${name}-${i}`
      if (!used.has(candidate)) return candidate
    }
    return kebabFromText(`${id}-${Date.now()}`, 'novel-skill')
  }

  async function notifySkills() {
    if (typeof notifyManagedSkillsChanged === 'function') {
      try { await notifyManagedSkillsChanged() } catch { /* non-fatal */ }
    }
  }

  async function captureBookSnapshotLocked(bookId, { reason = 'snapshot', actor = 'human' } = {}) {
    const { state } = await requireBookExists(bookId)
    const [allChapters, recordsMap, memoryMd, existingSnapshots] = await Promise.all([
      store.readAllChapters(bookId),
      store.readRecords(bookId),
      store.readMemoryMd(bookId),
      store.readSnapshots(bookId),
    ])
    const nextVersion = existingSnapshots.length > 0
      ? Math.max(...existingSnapshots.map((s) => s.version || 0)) + 1
      : 1
    const activeChapters = sortChapters(allChapters.filter((ch) => !ch.deletedAt))
    const records = Object.values(recordsMap).sort((a, b) => String(a.id).localeCompare(String(b.id)))
    const payload = {
      meta: structuredClone(state.meta),
      revision: state.revision ?? 0,
      memoryRevision: state.memoryRevision ?? 0,
      chapters: structuredClone(activeChapters),
      records: structuredClone(records),
      memoryMd,
    }
    const snapshot = {
      version: nextVersion,
      revision: state.revision ?? 0,
      createdAt: nowIso(),
      actor,
      reason,
      checksum: sha256Hex(canonicalStringify(payload)),
      ...payload,
    }
    const updated = [...existingSnapshots, snapshot].slice(-MAX_SNAPSHOTS)
    await store.writeSnapshots(bookId, updated)
    return snapshot
  }

  function snapshotSummary(s) {
    return {
      version: s.version,
      revision: s.revision,
      createdAt: s.createdAt,
      actor: s.actor,
      reason: s.reason,
      chaptersCount: Array.isArray(s.chapters) ? s.chapters.length : 0,
      recordsCount: Array.isArray(s.records) ? s.records.length : 0,
      memoryWords: countWords(s.memoryMd || ''),
      checksum: s.checksum,
    }
  }

  async function buildEffectiveStaff(bookId) {
    const saved = await store.readStaff(bookId)
    const roles = {}
    for (const role of ASSISTANT_ROLES) {
      const policy = DEFAULT_ROLE_POLICIES[role]
      const custom = isPlainObject(saved[role]) ? saved[role] : {}
      const effectiveReadOnly = policy.readOnly ? true : custom.allowWrite === false
      roles[role] = {
        role,
        name: isNonEmptyString(custom.name) ? custom.name.trim() : role,
        model: isNonEmptyString(custom.model) ? custom.model.trim() : null,
        skills: Array.isArray(custom.skills) ? custom.skills : [],
        allowWrite: !effectiveReadOnly,
        readOnly: effectiveReadOnly,
        allowedTargets: effectiveReadOnly ? [] : [...policy.allowedTargets],
        allowedRecordTypes: effectiveReadOnly ? [] : [...policy.allowedRecordTypes],
        localEditOnly: Boolean(policy.localEditOnly),
        description: policy.description,
      }
    }
    return roles
  }

  async function assembleSkillsForRole(bookId, role) {
    const saved = await store.readSkills(bookId)
    const activeSkills = []
    const missingSkills = []
    const warnings = []

    for (const entry of saved) {
      if (!entry || entry.enabled === false) continue
      if (Array.isArray(entry.roles) && entry.roles.length > 0 && role && !entry.roles.includes(role)) {
        continue
      }
      if (isNonEmptyString(entry.path)) {
        const res = await inspectSkillFile(entry.path)
        if (res.status === 'ok') {
          activeSkills.push({
            id: entry.id,
            name: entry.name,
            source: 'file',
            path: entry.path,
            content: res.content,
          })
        } else {
          missingSkills.push({
            id: entry.id,
            name: entry.name,
            path: entry.path,
            status: res.status,
            reason: res.reason,
          })
          warnings.push({
            code: 'SKILL_MISSING',
            skillId: entry.id,
            path: entry.path,
            message: res.reason,
          })
        }
      } else if (typeof entry.inline === 'string') {
        checkSecrets(entry.inline, 'SECRET')
        activeSkills.push({
          id: entry.id,
          name: entry.name,
          source: 'inline',
          content: entry.inline,
        })
      }
    }

    const prompt = activeSkills
      .map((s) => `### Skill: ${s.name}\n${s.content.trim()}`)
      .join('\n\n')
    return { bookId, role: role || null, activeSkills, missingSkills, warnings, prompt }
  }

  async function appendUsageEntryLocked(bookId, {
    taskId,
    chapterId = null,
    role = null,
    step = null,
    kind = 'step',
    model = null,
    usage = null,
  }) {
    const entries = await store.readUsage(bookId)
    let known = false
    let promptTokens = null
    let completionTokens = null
    let totalTokens = null
    let cost = null

    if (isPlainObject(usage)) {
      const p = Number(usage.promptTokens)
      const c = Number(usage.completionTokens)
      const t = Number(usage.totalTokens ?? usage.tokens)
      const cst = Number(usage.cost)
      if (Number.isFinite(p) && p >= 0) promptTokens = p
      if (Number.isFinite(c) && c >= 0) completionTokens = c
      if (Number.isFinite(t) && t >= 0) {
        totalTokens = t
        known = true
      } else if (promptTokens !== null || completionTokens !== null) {
        totalTokens = (promptTokens || 0) + (completionTokens || 0)
        known = true
      }
      if (Number.isFinite(cst) && cst >= 0) {
        cost = cst
        known = true
      }
    }

    const entry = {
      id: uid('usg'),
      bookId,
      taskId: taskId || null,
      chapterId: chapterId || null,
      role: role || null,
      step: step !== undefined ? step : null,
      kind,
      model: model || null,
      status: known ? 'known' : 'unknown',
      promptTokens,
      completionTokens,
      totalTokens,
      cost,
      recordedAt: nowIso(),
    }
    entries.push(entry)
    await store.writeUsage(bookId, entries)
    return entry
  }

  // --- F02: record.confirm ---
  async function handleRecordConfirm(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to confirm a brief/idea suggestion')
    const bookId = assertSafeId(args.bookId, 'bookId')
    const id = assertSafeId(args.id, 'id')
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const recordsMap = await store.readRecords(bookId)
      const existing = recordsMap[id]
      if (!existing) {
        throw new DomainError('NOT_FOUND', `Record not found: ${id}`)
      }
      const now = nowIso()
      await store.appendRecordHistory(bookId, id, {
        revId: uid('rev'),
        revision: existing.revision,
        savedAt: now,
        actor: existing.updatedBy || 'human',
        title: existing.title,
        text: existing.text,
        snapshot: structuredClone(existing),
      })
      const nextFields = {
        ...(isPlainObject(existing.fields) ? existing.fields : {}),
        suggestion: false,
        confirmedAt: now,
        confirmedBy: 'human',
      }
      const record = {
        ...existing,
        fields: nextFields,
        revision: existing.revision + 1,
        updatedAt: now,
        updatedBy: 'human',
      }
      recordsMap[id] = record
      await store.writeRecords(bookId, recordsMap)
      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      const chapterIndex = await store.readChapterIndex(bookId)
      await syncLibraryEntry(bookId, state, chapterIndex)
      return { record }
    })
  }

  // --- F24: chapter.protect ---
  async function handleChapterProtect(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to modify protected handwritten spans')
    const bookId = assertSafeId(args.bookId, 'bookId')
    const chapterId = assertSafeId(args.chapterId, 'chapterId')
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const existing = await store.readChapter(bookId, chapterId)
      if (!existing || existing.deletedAt) {
        throw new DomainError('NOT_FOUND', `Active chapter not found: ${chapterId}`)
      }
      const textLen = Array.from(existing.text || '').length
      const spans = normalizeProtectedSpans(args.spans ?? [], textLen)
      const now = nowIso()
      const chapter = {
        ...existing,
        protectedSpans: spans,
        revision: existing.revision + 1,
        updatedAt: now,
        updatedBy: 'human',
      }
      await store.writeChapter(bookId, chapter)
      const chapterIndex = await store.readChapterIndex(bookId)
      chapterIndex[chapter.id] = chapterSummary(chapter)
      await store.writeChapterIndex(bookId, chapterIndex)

      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      await syncLibraryEntry(bookId, state, chapterIndex)
      return { chapter }
    })
  }

  // --- F03/F24: impact.preview ---
  async function handleImpactPreview(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const ids = Array.isArray(args.ids) ? args.ids : (args.id ? [args.id] : [])
    if (ids.length === 0) {
      throw new DomainError('INVALID', 'ids must be a non-empty array of record or chapter IDs')
    }
    const { state } = await requireBookExists(bookId)
    const [allChapters, recordsMap] = await Promise.all([
      store.readAllChapters(bookId),
      store.readRecords(bookId),
    ])
    return computeImpactPreview({
      bookId,
      revision: state.revision ?? 0,
      ids,
      chapters: allChapters,
      records: Object.values(recordsMap),
    })
  }

  // --- F05/F06/F07/F08/F15: Drafts ---
  async function createDraftLocked(bookId, args, actor) {
    const { state } = await requireBookExists(bookId)
    if (!Array.isArray(args.changes) || args.changes.length === 0) {
      throw new DomainError('INVALID', 'changes must be a non-empty array')
    }
    const [allChapters, recordsMap, memoryMd, globalStyles, typePlugins, existingDrafts] = await Promise.all([
      store.readAllChapters(bookId),
      store.readRecords(bookId),
      store.readMemoryMd(bookId),
      store.readGlobalStyles(),
      store.readTypePlugins(),
      store.readDrafts(bookId),
    ])
    const chaptersById = new Map(allChapters.map((c) => [c.id, c]))
    const normalizedChanges = args.changes.map((raw, idx) => normalizeChangeItem(raw, idx, {
      chaptersById,
      recordsMap,
      typePlugins,
    }))

    // Ensure unique itemIds within batch
    const seenItemIds = new Set()
    for (const chg of normalizedChanges) {
      if (seenItemIds.has(chg.itemId)) {
        throw new DomainError('INVALID', `Duplicate change itemId in draft: ${chg.itemId}`)
      }
      seenItemIds.add(chg.itemId)
    }

    const evaluation = buildDraftEvaluation({
      changes: normalizedChanges,
      chapters: allChapters,
      recordsMap,
      memoryMd,
      globalStyles,
    })

    const dependencies = Array.isArray(args.dependencies)
      ? [...new Set(args.dependencies.filter(isNonEmptyString).map((d) => assertSafeId(d.trim(), 'dependency')))]
      : []

    const now = nowIso()
    const draft = {
      id: uid('dft'),
      bookId,
      status: 'pending',
      stale: false,
      baseline: state.revision ?? 0,
      title: isNonEmptyString(args.title) ? args.title.trim() : `候选稿 (${normalizedChanges.length} 项变更)`,
      summary: typeof args.summary === 'string' ? args.summary.trim() : '',
      parentDraftId: isNonEmptyString(args.parentDraftId) ? assertSafeId(args.parentDraftId.trim(), 'parentDraftId') : null,
      branchLabel: isNonEmptyString(args.branchLabel) ? args.branchLabel.trim() : null,
      sourceTaskId: isNonEmptyString(args.sourceTaskId) ? args.sourceTaskId.trim() : null,
      dependencies,
      dependenciesReviewed: false,
      changes: normalizedChanges,
      proseDiffs: evaluation.proseDiffs,
      memoryDiffs: evaluation.memoryDiffs,
      recordDiffs: evaluation.recordDiffs,
      conflicts: evaluation.conflicts,
      review: evaluation.review,
      createdAt: now,
      updatedAt: now,
      createdBy: actorKind(actor),
    }

    existingDrafts.push(draft)
    await store.writeDrafts(bookId, existingDrafts)
    return draft
  }

  async function handleDraftPropose(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    return store.withBookLock(bookId, async () => {
      if (actor?.requestId) {
        const cached = await store.getBookIdempotent(bookId, actor.requestId, 'draft.propose')
        if (cached) return cached
      }
      const draft = await createDraftLocked(bookId, args, actor)
      const result = { draft }
      if (actor?.requestId) {
        await store.setBookIdempotent(bookId, actor.requestId, 'draft.propose', result)
      }
      return result
    })
  }

  async function handleDraftList(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    let drafts = await store.readDrafts(bookId)
    if (isNonEmptyString(args.status)) {
      drafts = drafts.filter((d) => d.status === args.status.trim())
    }
    if (isNonEmptyString(args.branchLabel)) {
      drafts = drafts.filter((d) => d.branchLabel === args.branchLabel.trim())
    }
    drafts = [...drafts].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    return { drafts }
  }

  async function handleDraftGet(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const draftId = assertSafeId(args.draftId, 'draftId')
    await requireBookExists(bookId)
    const drafts = await store.readDrafts(bookId)
    const draft = drafts.find((d) => d.id === draftId)
    if (!draft) {
      throw new DomainError('NOT_FOUND', `Draft not found: ${draftId}`)
    }
    return { draft }
  }

  async function handleDraftCompare(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (!Array.isArray(args.draftIds) || args.draftIds.length < 2) {
      throw new DomainError('INVALID', 'draftIds must contain at least 2 draft IDs to compare')
    }
    await requireBookExists(bookId)
    const allDrafts = await store.readDrafts(bookId)
    const selected = args.draftIds.map((id) => {
      const safeId = assertSafeId(id, 'draftId')
      const found = allDrafts.find((d) => d.id === safeId)
      if (!found) throw new DomainError('NOT_FOUND', `Draft not found: ${safeId}`)
      return found
    })

    const baselines = [...new Set(selected.map((d) => d.baseline))]
    const sameBase = baselines.length === 1

    const targetMap = new Map()
    for (const d of selected) {
      for (const chg of d.changes) {
        const key = `${chg.targetType}:${chg.targetId}`
        if (!targetMap.has(key)) targetMap.set(key, [])
        targetMap.get(key).push({
          draftId: d.id,
          branchLabel: d.branchLabel,
          op: chg.op,
          payload: chg.payload,
        })
      }
    }

    const conflicts = []
    const diffs = []
    for (const [key, entries] of targetMap.entries()) {
      const [targetType, targetId] = key.split(':')
      if (entries.length > 1) {
        const serialized = new Set(entries.map((e) => canonicalStringify({ op: e.op, payload: e.payload })))
        if (serialized.size > 1) {
          conflicts.push({
            targetType,
            targetId,
            draftIds: entries.map((e) => e.draftId),
            entries: entries.map((e) => ({ draftId: e.draftId, branchLabel: e.branchLabel, op: e.op })),
          })
        }
      }
      diffs.push({
        targetType,
        targetId,
        branches: entries.map((e) => ({
          draftId: e.draftId,
          branchLabel: e.branchLabel,
          op: e.op,
          text: e.payload.text ?? null,
        })),
      })
    }

    return {
      bookId,
      sameBase,
      baselines,
      drafts: selected.map((d) => ({
        id: d.id,
        title: d.title,
        branchLabel: d.branchLabel,
        status: d.status,
        stale: Boolean(d.stale),
        baseline: d.baseline,
        changesCount: d.changes.length,
        conflictsCount: d.conflicts.length,
        warningsCount: d.review?.stats?.warningsCount ?? 0,
      })),
      conflicts,
      diffs,
    }
  }

  async function applyChangesToOfficialLocked(bookId, changes, actor, state) {
    const now = nowIso()
    const who = actorKind(actor)
    const chapterIndex = await store.readChapterIndex(bookId)
    const recordsMap = await store.readRecords(bookId)
    const applied = { chapters: [], records: [], memoryMd: false }

    for (const chg of changes) {
      if (chg.targetType === 'chapter') {
        const existing = await store.readChapter(bookId, chg.targetId)
        if (existing?.locked) {
          throw new DomainError('LOCKED', `Chapter ${chg.targetId} is locked`)
        }
        if (chg.op === 'delete') {
          if (!existing) throw new DomainError('NOT_FOUND', `Chapter not found: ${chg.targetId}`)
          if (existing.protectedSpans?.length > 0) {
            throw new DomainError('PROTECTED_SPAN', `Chapter ${chg.targetId} has protected handwritten spans`)
          }
          const deleted = { ...existing, deletedAt: now, updatedAt: now, updatedBy: who }
          await store.writeChapter(bookId, deleted)
          chapterIndex[chg.targetId] = chapterSummary(deleted)
          applied.chapters.push(chg.targetId)
        } else {
          const mode = chg.payload.mode ?? 'replace'
          if (existing && Array.isArray(existing.protectedSpans) && existing.protectedSpans.length > 0) {
            const overlap = checkProtectedSpanOverlap(existing.text, existing.protectedSpans, {
              text: chg.payload.text,
              mode,
              span: chg.payload.span,
            })
            if (overlap) {
              throw new DomainError('PROTECTED_SPAN', `Edit overlaps protected handwritten span [${overlap.start}, ${overlap.end}]`, {
                chapterId: existing.id,
                span: overlap,
              })
            }
          }
          if (existing) {
            await store.appendChapterHistory(bookId, existing.id, {
              revId: uid('rev'),
              revision: existing.revision,
              savedAt: now,
              actor: existing.updatedBy || 'human',
              title: existing.title,
              volume: existing.volume,
              order: existing.order,
              text: existing.text,
              summary: existing.summary ?? '',
              notes: existing.notes ?? '',
            })
          }
          const nextText = chg.payload.text !== undefined
            ? applyTextMode(existing?.text ?? '', { text: chg.payload.text, mode, span: chg.payload.span })
            : (existing?.text ?? '')
          const nextProtectedSpans = existing && chg.payload.text !== undefined && Array.isArray(existing.protectedSpans) && existing.protectedSpans.length > 0
            ? shiftProtectedSpans(existing.text, existing.protectedSpans, { text: chg.payload.text, mode, span: chg.payload.span })
            : existing?.protectedSpans
          if (!isNonEmptyString(nextText)) {
            throw new DomainError('EMPTY', `Chapter prose cannot be empty (${chg.targetId})`)
          }
          const activeInVol = Object.values(chapterIndex).filter((c) => !c.deletedAt && (c.volume ?? 1) === (chg.payload.volume ?? existing?.volume ?? 1))
          const maxOrder = activeInVol.reduce((max, c) => Math.max(max, c.order ?? 0), 0)
          const chapter = existing
            ? {
                ...existing,
                title: chg.payload.title ?? existing.title,
                volume: chg.payload.volume ?? existing.volume,
                order: chg.payload.order ?? existing.order,
                text: nextText,
                ...(nextProtectedSpans !== undefined ? { protectedSpans: nextProtectedSpans } : {}),
                summary: chg.payload.summary ?? existing.summary ?? '',
                notes: chg.payload.notes ?? existing.notes ?? '',
                deletedAt: null,
                revision: existing.revision + 1,
                updatedAt: now,
                updatedBy: who,
              }
            : {
                id: chg.targetId,
                title: chg.payload.title || `第${chg.payload.order ?? (maxOrder + 1)}章`,
                volume: chg.payload.volume ?? 1,
                order: chg.payload.order ?? (maxOrder + 1),
                text: nextText,
                summary: chg.payload.summary ?? '',
                notes: chg.payload.notes ?? '',
                locked: false,
                protectedSpans: [],
                revision: 1,
                createdAt: now,
                updatedAt: now,
                updatedBy: who,
                deletedAt: null,
              }
          await store.writeChapter(bookId, chapter)
          chapterIndex[chapter.id] = chapterSummary(chapter)
          applied.chapters.push(chapter.id)
        }
      } else if (chg.targetType === 'record') {
        const existing = recordsMap[chg.targetId] || null
        if (chg.op === 'delete') {
          if (existing) {
            await store.appendRecordHistory(bookId, existing.id, {
              revId: uid('rev'),
              revision: existing.revision,
              savedAt: now,
              actor: existing.updatedBy || 'human',
              title: existing.title,
              text: existing.text,
              snapshot: structuredClone(existing),
            })
            delete recordsMap[chg.targetId]
            applied.records.push(chg.targetId)
          }
        } else {
          if (existing) {
            if (chg.payload.recordType && chg.payload.recordType !== existing.type) {
              throw new DomainError('TYPE', `Cannot change record type from ${existing.type} to ${chg.payload.recordType}`)
            }
            await store.appendRecordHistory(bookId, existing.id, {
              revId: uid('rev'),
              revision: existing.revision,
              savedAt: now,
              actor: existing.updatedBy || 'human',
              title: existing.title,
              text: existing.text,
              snapshot: structuredClone(existing),
            })
            recordsMap[chg.targetId] = {
              ...existing,
              title: chg.payload.title !== undefined ? chg.payload.title : existing.title,
              text: chg.payload.text !== undefined ? chg.payload.text : existing.text,
              fields: {
                ...(isPlainObject(existing.fields) ? existing.fields : {}),
                ...(isPlainObject(chg.payload.fields) ? chg.payload.fields : {}),
              },
              refs: chg.payload.refs !== undefined ? chg.payload.refs : existing.refs,
              source: chg.payload.source !== undefined ? chg.payload.source : existing.source,
              quote: chg.payload.quote !== undefined ? chg.payload.quote : existing.quote,
              enabled: chg.payload.enabled !== undefined ? chg.payload.enabled : existing.enabled,
              resolved: chg.payload.resolved !== undefined ? chg.payload.resolved : existing.resolved,
              ...(chg.payload.volume !== undefined ? { volume: chg.payload.volume } : {}),
              ...(chg.payload.order !== undefined ? { order: chg.payload.order } : {}),
              ...(chg.payload.setup !== undefined ? { setup: chg.payload.setup } : {}),
              ...(chg.payload.goal !== undefined ? { goal: chg.payload.goal } : {}),
              ...(chg.payload.actual !== undefined ? { actual: chg.payload.actual } : {}),
              revision: existing.revision + 1,
              updatedAt: now,
              updatedBy: who,
            }
          } else {
            recordsMap[chg.targetId] = {
              id: chg.targetId,
              type: chg.payload.recordType,
              title: chg.payload.title ?? '',
              text: chg.payload.text ?? '',
              fields: isPlainObject(chg.payload.fields) ? { ...chg.payload.fields } : {},
              refs: chg.payload.refs ?? [],
              source: chg.payload.source ?? null,
              quote: chg.payload.quote ?? null,
              enabled: chg.payload.enabled !== undefined ? chg.payload.enabled : true,
              resolved: Boolean(chg.payload.resolved),
              ...(chg.payload.volume !== undefined ? { volume: chg.payload.volume } : {}),
              ...(chg.payload.order !== undefined ? { order: chg.payload.order } : {}),
              ...(chg.payload.setup !== undefined && chg.payload.setup !== null ? { setup: chg.payload.setup } : {}),
              ...(chg.payload.goal !== undefined && chg.payload.goal !== null ? { goal: chg.payload.goal } : {}),
              ...(chg.payload.actual !== undefined && chg.payload.actual !== null ? { actual: chg.payload.actual } : {}),
              revision: 1,
              createdAt: now,
              updatedAt: now,
              updatedBy: who,
            }
          }
          applied.records.push(chg.targetId)
        }
      } else if (chg.targetType === 'memoryMd') {
        const currentMd = await store.readMemoryMd(bookId)
        const currentRev = state.memoryRevision ?? 0
        if (currentRev > 0 || currentMd.length > 0) {
          await store.appendMemoryHistory(bookId, {
            revId: uid('rev'),
            revision: currentRev,
            savedAt: now,
            actor: state.memoryUpdatedBy || 'human',
            text: currentMd,
          })
        }
        const nextMd = chg.op === 'delete' ? '' : chg.payload.text
        await store.writeMemoryMd(bookId, nextMd)
        state.memoryRevision = currentRev + 1
        state.memoryUpdatedBy = who
        applied.memoryMd = true
      }
    }

    await store.writeChapterIndex(bookId, chapterIndex)
    await store.writeRecords(bookId, recordsMap)

    state.revision = (state.revision ?? 0) + 1
    state.updatedAt = now
    state.meta.updatedAt = now
    await store.writeBookState(bookId, state)
    await syncLibraryEntry(bookId, state, chapterIndex)
    return applied
  }

  async function handleDraftApprove(args, actor) {
    assertAuthorConfirm(actor, 'Only the author may approve candidate drafts')
    const bookId = assertSafeId(args.bookId, 'bookId')
    const draftId = assertSafeId(args.draftId, 'draftId')

    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const drafts = await store.readDrafts(bookId)
      const draftIdx = drafts.findIndex((d) => d.id === draftId)
      if (draftIdx === -1) {
        throw new DomainError('NOT_FOUND', `Draft not found: ${draftId}`)
      }
      const draft = drafts[draftIdx]
      if (draft.status !== 'pending') {
        throw new DomainError('TERMINAL_STATE', `Draft ${draftId} cannot be approved in state "${draft.status}"`)
      }
      const currentRev = state.revision ?? 0
      if (draft.stale === true || draft.baseline !== currentRev) {
        throw new DomainError('CONFLICT', `Book baseline changed (draft baseline ${draft.baseline}, current ${currentRev}); rebase required before approval`, {
          draftBaseline: draft.baseline,
          currentRevision: currentRev,
        })
      }
      if (args.expectedRevision !== undefined && args.expectedRevision !== currentRev) {
        throw new DomainError('CONFLICT', `Expected revision ${args.expectedRevision} does not match current ${currentRev}`)
      }

      // Check upstream dependencies
      if (Array.isArray(draft.dependencies) && draft.dependencies.length > 0) {
        for (const depId of draft.dependencies) {
          const dep = drafts.find((d) => d.id === depId)
          if (!dep) {
            throw new DomainError('DEPENDENCY_REVIEW', `Upstream draft ${depId} is missing; re-review required`, { dependencyId: depId })
          }
          if (dep.status === 'rejected' || dep.status === 'superseded') {
            throw new DomainError('DEPENDENCY_REVIEW', `Upstream draft ${depId} was ${dep.status}; downstream draft requires re-review/rebase`, {
              dependencyId: depId,
              status: dep.status,
            })
          }
          if (dep.status === 'pending') {
            throw new DomainError('DEPENDENCY_REVIEW', `Upstream draft ${depId} is not yet approved`, {
              dependencyId: depId,
              status: dep.status,
            })
          }
          if (dep.status === 'approved' && !draft.dependenciesReviewed && dep.updatedAt > draft.createdAt) {
            throw new DomainError('DEPENDENCY_REVIEW', `Upstream draft ${depId} changed after downstream draft was created; rebase/review required`, {
              dependencyId: depId,
              status: dep.status,
            })
          }
        }
      }

      // Handle partial adoption via selectedIds
      let changesToApply = draft.changes
      let partialChild = null
      if (args.selectedIds !== undefined) {
        if (!Array.isArray(args.selectedIds) || args.selectedIds.length === 0) {
          throw new DomainError('INVALID', 'selectedIds must be a non-empty array when provided')
        }
        const selectedSet = new Set(args.selectedIds.map((s) => String(s).trim()))
        const matched = draft.changes.filter((c) => selectedSet.has(c.itemId) || selectedSet.has(c.targetId))
        if (matched.length === 0 || matched.length < selectedSet.size) {
          throw new DomainError('INVALID', 'All selectedIds must match items in the draft')
        }
        if (matched.length < draft.changes.length) {
          changesToApply = matched
          partialChild = {
            ...structuredClone(draft),
            id: uid('dft'),
            parentDraftId: draft.id,
            partialAdoption: true,
            selectedIds: matched.map((c) => c.itemId),
            changes: matched,
            createdAt: nowIso(),
          }
        }
      }

      // Pre-validate all changes (locks, protected spans, empty prose, types) before mutating anything
      const [allChapters, recordsMap, memoryMd, globalStyles] = await Promise.all([
        store.readAllChapters(bookId),
        store.readRecords(bookId),
        store.readMemoryMd(bookId),
        store.readGlobalStyles(),
      ])
      const preCheck = buildDraftEvaluation({
        changes: changesToApply,
        chapters: allChapters,
        recordsMap,
        memoryMd,
        globalStyles,
      })
      const blocking = preCheck.conflicts.find((c) => c.code === 'LOCKED' || c.code === 'PROTECTED_SPAN')
      if (blocking) {
        throw new DomainError(blocking.code, blocking.message, blocking)
      }

      // Capture pre-commit snapshot if no snapshot exists at current revision yet
      const existingSnaps = await store.readSnapshots(bookId)
      if (!existingSnaps.some((s) => s.revision === currentRev)) {
        await captureBookSnapshotLocked(bookId, { reason: `pre-approve:${draft.id}`, actor: 'human' })
      }

      // Atomic official commit
      const prevRevision = currentRev
      const applied = await applyChangesToOfficialLocked(bookId, changesToApply, actor, state)
      const postSnapshot = await captureBookSnapshotLocked(bookId, {
        reason: `approve:${partialChild ? partialChild.id : draft.id}`,
        actor: 'human',
      })

      const now = nowIso()
      let approvedDraft
      let parentDraft = null
      if (partialChild) {
        partialChild.status = 'approved'
        partialChild.approvedAt = now
        partialChild.approvedBy = 'human'
        partialChild.updatedAt = now
        partialChild.snapshotVersion = postSnapshot.version
        drafts.push(partialChild)

        draft.status = 'superseded'
        draft.supersededBy = partialChild.id
        draft.updatedAt = now
        parentDraft = draft
        approvedDraft = partialChild
      } else {
        draft.status = 'approved'
        draft.approvedAt = now
        draft.approvedBy = 'human'
        draft.updatedAt = now
        draft.snapshotVersion = postSnapshot.version
        approvedDraft = draft
      }

      // Mark sibling pending drafts from same or older baseline as stale (needing rebase)
      const staleSiblingIds = []
      for (const other of drafts) {
        if (other.id === approvedDraft.id || other.id === draft.id) continue
        if (other.status === 'pending' && other.baseline <= prevRevision) {
          other.stale = true
          other.updatedAt = now
          staleSiblingIds.push(other.id)
        }
      }

      await store.writeDrafts(bookId, drafts)
      const book = await assembleBookView(bookId)
      return {
        draft: approvedDraft,
        ...(parentDraft ? { parentDraft } : {}),
        snapshot: snapshotSummary(postSnapshot),
        applied,
        staleSiblingIds,
        book,
      }
    })
  }

  async function handleDraftReject(args, actor) {
    assertAuthorConfirm(actor, 'Only the author may reject candidate drafts')
    const bookId = assertSafeId(args.bookId, 'bookId')
    const draftId = assertSafeId(args.draftId, 'draftId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const drafts = await store.readDrafts(bookId)
      const draft = drafts.find((d) => d.id === draftId)
      if (!draft) throw new DomainError('NOT_FOUND', `Draft not found: ${draftId}`)
      if (draft.status !== 'pending') {
        throw new DomainError('TERMINAL_STATE', `Draft ${draftId} is already in terminal state "${draft.status}"`)
      }
      const now = nowIso()
      draft.status = 'rejected'
      draft.rejectedAt = now
      draft.rejectedBy = 'human'
      draft.rejectReason = typeof args.reason === 'string' ? args.reason.trim() : ''
      draft.updatedAt = now
      await store.writeDrafts(bookId, drafts)
      return { draft }
    })
  }

  async function handleDraftRewrite(args, actor) {
    assertAuthorConfirm(actor, 'Only the author may request/create a draft rewrite superseding an existing draft')
    const bookId = assertSafeId(args.bookId, 'bookId')
    const draftId = assertSafeId(args.draftId, 'draftId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const drafts = await store.readDrafts(bookId)
      const oldDraft = drafts.find((d) => d.id === draftId)
      if (!oldDraft) throw new DomainError('NOT_FOUND', `Draft not found: ${draftId}`)
      if (oldDraft.status !== 'pending') {
        throw new DomainError('TERMINAL_STATE', `Cannot rewrite draft in state "${oldDraft.status}"`)
      }

      const newDraft = await createDraftLocked(bookId, {
        ...args,
        parentDraftId: oldDraft.id,
        branchLabel: args.branchLabel ?? oldDraft.branchLabel,
        sourceTaskId: args.sourceTaskId ?? oldDraft.sourceTaskId,
        dependencies: args.dependencies ?? oldDraft.dependencies,
      }, actor)

      // Reload drafts (createDraftLocked appended newDraft) and mark oldDraft superseded
      const updatedDrafts = await store.readDrafts(bookId)
      const oldRef = updatedDrafts.find((d) => d.id === draftId)
      const now = nowIso()
      oldRef.status = 'superseded'
      oldRef.supersededBy = newDraft.id
      oldRef.rewriteReason = typeof args.reason === 'string' ? args.reason.trim() : ''
      oldRef.updatedAt = now
      await store.writeDrafts(bookId, updatedDrafts)

      return { draft: newDraft, supersededDraft: oldRef }
    })
  }

  async function handleDraftRebase(args, actor) {
    assertAuthorConfirm(actor, 'Only the author may rebase a candidate draft onto the latest baseline')
    const bookId = assertSafeId(args.bookId, 'bookId')
    const draftId = assertSafeId(args.draftId, 'draftId')
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const [drafts, allChapters, recordsMap, memoryMd, globalStyles] = await Promise.all([
        store.readDrafts(bookId),
        store.readAllChapters(bookId),
        store.readRecords(bookId),
        store.readMemoryMd(bookId),
        store.readGlobalStyles(),
      ])
      const draft = drafts.find((d) => d.id === draftId)
      if (!draft) throw new DomainError('NOT_FOUND', `Draft not found: ${draftId}`)
      if (draft.status !== 'pending') {
        throw new DomainError('TERMINAL_STATE', `Cannot rebase draft in state "${draft.status}"`)
      }

      // Check if any upstream dependency was rejected
      const rejectedDeps = (draft.dependencies || []).filter((depId) => {
        const dep = drafts.find((d) => d.id === depId)
        return !dep || dep.status === 'rejected'
      })
      if (rejectedDeps.length > 0 && !args.dropDependencies) {
        throw new DomainError('DEPENDENCY_REVIEW', `Upstream draft(s) rejected: ${rejectedDeps.join(', ')}; rewrite or pass dropDependencies: true`, {
          rejectedDeps,
        })
      }

      const evaluation = buildDraftEvaluation({
        changes: draft.changes,
        chapters: allChapters,
        recordsMap,
        memoryMd,
        globalStyles,
      })

      const now = nowIso()
      draft.baseline = state.revision ?? 0
      draft.stale = false
      if (args.dropDependencies) {
        draft.dependencies = []
      }
      draft.dependenciesReviewed = true
      draft.proseDiffs = evaluation.proseDiffs
      draft.memoryDiffs = evaluation.memoryDiffs
      draft.recordDiffs = evaluation.recordDiffs
      draft.conflicts = evaluation.conflicts
      draft.review = evaluation.review
      draft.rebasedAt = now
      draft.updatedAt = now
      await store.writeDrafts(bookId, drafts)
      return { draft }
    })
  }

  // --- F11: Book Snapshots, Preview-Rollback, Memory History/Rollback, Library Backup/Restore ---
  async function handleBookSnapshot(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    return store.withBookLock(bookId, async () => {
      const snap = await captureBookSnapshotLocked(bookId, {
        reason: isNonEmptyString(args.label) ? args.label.trim() : 'manual',
        actor: actorKind(actor),
      })
      return { snapshot: snapshotSummary(snap) }
    })
  }

  async function handleBookSnapshots(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const snapshots = await store.readSnapshots(bookId)
    return { snapshots: snapshots.map(snapshotSummary) }
  }

  async function computeRollbackPreview(bookId, version) {
    const { state } = await requireBookExists(bookId)
    const snapshots = await store.readSnapshots(bookId)
    const target = snapshots.find((s) => s.version === version)
    if (!target) {
      throw new DomainError('NOT_FOUND', `Book snapshot version not found: ${version}`)
    }
    const [allChapters, recordsMap, memoryMd] = await Promise.all([
      store.readAllChapters(bookId),
      store.readRecords(bookId),
      store.readMemoryMd(bookId),
    ])
    const currentChapters = new Map(allChapters.filter((c) => !c.deletedAt).map((c) => [c.id, c]))
    const targetChapters = new Map((target.chapters || []).map((c) => [c.id, c]))
    const allChapterIds = [...new Set([...currentChapters.keys(), ...targetChapters.keys()])].sort()

    const chaptersDiff = []
    for (const id of allChapterIds) {
      const cur = currentChapters.get(id)
      const tgt = targetChapters.get(id)
      if (!cur && tgt) {
        chaptersDiff.push({ id, op: 'restore', title: tgt.title, diff: buildTextDiff('', tgt.text || '') })
      } else if (cur && !tgt) {
        chaptersDiff.push({ id, op: 'remove', title: cur.title, diff: buildTextDiff(cur.text || '', '') })
      } else if (cur && tgt && (cur.text !== tgt.text || cur.title !== tgt.title || cur.order !== tgt.order || cur.volume !== tgt.volume)) {
        chaptersDiff.push({ id, op: 'update', title: tgt.title, diff: buildTextDiff(cur.text || '', tgt.text || '') })
      }
    }

    const targetRecordsMap = Object.fromEntries((target.records || []).map((r) => [r.id, r]))
    const allRecIds = [...new Set([...Object.keys(recordsMap), ...Object.keys(targetRecordsMap)])].sort()
    const recordsDiff = []
    for (const id of allRecIds) {
      const cur = recordsMap[id]
      const tgt = targetRecordsMap[id]
      if (!cur && tgt) recordsDiff.push({ id, op: 'restore', type: tgt.type, title: tgt.title })
      else if (cur && !tgt) recordsDiff.push({ id, op: 'remove', type: cur.type, title: cur.title })
      else if (cur && tgt && canonicalStringify(cur) !== canonicalStringify(tgt)) {
        recordsDiff.push({ id, op: 'update', type: tgt.type, title: tgt.title })
      }
    }

    const memoryDiff = buildTextDiff(memoryMd, target.memoryMd || '')
    const previewDigest = sha256Hex(canonicalStringify({
      bookId,
      currentRevision: state.revision ?? 0,
      targetVersion: target.version,
      targetChecksum: target.checksum,
    }))

    return {
      bookId,
      currentRevision: state.revision ?? 0,
      targetVersion: target.version,
      targetRevision: target.revision,
      diff: { chaptersDiff, recordsDiff, memoryDiff },
      previewDigest,
      target,
    }
  }

  async function handleBookRollbackPreview(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const version = normalizePositiveInt(args.version, 'version')
    const preview = await computeRollbackPreview(bookId, version)
    const { target: _omit, ...publicPreview } = preview
    return publicPreview
  }

  async function handleBookRollback(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to roll back book snapshot')
    const bookId = assertSafeId(args.bookId, 'bookId')
    const version = normalizePositiveInt(args.version, 'version')
    if (!isNonEmptyString(args.previewDigest)) {
      throw new DomainError('PREVIEW_REQUIRED', 'book.rollback requires previewDigest from book.rollbackPreview')
    }

    return store.withBookLock(bookId, async () => {
      const preview = await computeRollbackPreview(bookId, version)
      if (preview.previewDigest !== args.previewDigest.trim()) {
        throw new DomainError('STALE_PREVIEW', 'Rollback preview digest is stale; call book.rollbackPreview again', {
          expectedDigest: preview.previewDigest,
        })
      }

      const { state } = await requireBookExists(bookId)
      // Preserve current state in snapshot history BEFORE rolling back
      await captureBookSnapshotLocked(bookId, { reason: `pre-rollback-to-v${version}`, actor: 'human' })

      const target = preview.target
      const now = nowIso()

      // Restore chapters atomically: soft-delete chapters absent from snapshot, write all snapshot chapters
      const existingIndex = await store.readChapterIndex(bookId)
      const targetIds = new Set((target.chapters || []).map((c) => c.id))
      const nextIndex = {}

      for (const existingId of Object.keys(existingIndex)) {
        if (!targetIds.has(existingId)) {
          const ch = await store.readChapter(bookId, existingId)
          if (ch && !ch.deletedAt) {
            const softDel = { ...ch, deletedAt: now, updatedAt: now, updatedBy: 'human' }
            await store.writeChapter(bookId, softDel)
            nextIndex[existingId] = chapterSummary(softDel)
          } else if (ch) {
            nextIndex[existingId] = chapterSummary(ch)
          }
        }
      }

      for (const snapCh of (target.chapters || [])) {
        const restored = {
          ...structuredClone(snapCh),
          deletedAt: null,
          updatedAt: now,
          updatedBy: 'human',
        }
        await store.writeChapter(bookId, restored)
        nextIndex[restored.id] = chapterSummary(restored)
      }
      await store.writeChapterIndex(bookId, nextIndex)

      // Restore records
      const nextRecordsMap = {}
      for (const rec of (target.records || [])) {
        nextRecordsMap[rec.id] = structuredClone(rec)
      }
      await store.writeRecords(bookId, nextRecordsMap)

      // Restore memory.md (keeping history!)
      const currentMd = await store.readMemoryMd(bookId)
      await store.appendMemoryHistory(bookId, {
        revId: uid('rev'),
        revision: state.memoryRevision ?? 0,
        savedAt: now,
        actor: 'human',
        text: currentMd,
      })
      await store.writeMemoryMd(bookId, target.memoryMd || '')

      state.meta = {
        ...state.meta,
        title: target.meta?.title ?? state.meta.title,
        genre: target.meta?.genre ?? state.meta.genre,
        summary: target.meta?.summary ?? state.meta.summary,
        updatedAt: now,
      }
      state.memoryRevision = (state.memoryRevision ?? 0) + 1
      state.memoryUpdatedBy = 'human'
      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      await store.writeBookState(bookId, state)
      await syncLibraryEntry(bookId, state, nextIndex)

      const postSnap = await captureBookSnapshotLocked(bookId, { reason: `rollback-from-v${version}`, actor: 'human' })
      const book = await assembleBookView(bookId)
      return {
        book,
        snapshot: snapshotSummary(postSnap),
        restoredFromVersion: version,
      }
    })
  }

  async function handleMemoryHistory(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const revisions = await store.readMemoryHistory(bookId)
    return { revisions }
  }

  async function handleMemoryRollback(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const revId = assertSafeId(args.revId, 'revId')
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const revisions = await store.readMemoryHistory(bookId)
      const target = revisions.find((r) => r.revId === revId)
      if (!target) {
        throw new DomainError('NOT_FOUND', `Memory revision not found: ${revId}`)
      }
      const currentMd = await store.readMemoryMd(bookId)
      const currentRev = state.memoryRevision ?? 0
      const now = nowIso()
      await store.appendMemoryHistory(bookId, {
        revId: uid('rev'),
        revision: currentRev,
        savedAt: now,
        actor: state.memoryUpdatedBy || 'human',
        text: currentMd,
      })
      await store.writeMemoryMd(bookId, target.text ?? '')
      state.memoryRevision = currentRev + 1
      state.memoryUpdatedBy = actorKind(actor)
      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      return { memoryMd: target.text ?? '', revision: state.memoryRevision }
    })
  }

  async function handleBackupCreate(args) {
    return store.withLibraryLock(async () => {
      const lib = await store.readLibrary()
      const bookIds = Object.keys(lib.books || {}).sort()
      const booksPayload = []
      for (const bookId of bookIds) {
        const state = await store.readBookState(bookId)
        if (!state) continue
        const [allChapters, recordsMap, memoryMd] = await Promise.all([
          store.readAllChapters(bookId),
          store.readRecords(bookId),
          store.readMemoryMd(bookId),
        ])
        const activeChapters = sortChapters(allChapters.filter((c) => !c.deletedAt))
        const records = Object.values(recordsMap).sort((a, b) => String(a.id).localeCompare(String(b.id)))
        booksPayload.push({
          meta: state.meta,
          revision: state.revision ?? 0,
          memoryRevision: state.memoryRevision ?? 0,
          memoryMd,
          chapters: activeChapters,
          records,
        })
      }
      const backupId = uid('bak')
      const createdAt = nowIso()
      const label = isNonEmptyString(args.label) ? args.label.trim() : `backup-${createdAt.slice(0, 10)}`
      const payload = {
        format: 'novel-engine-library-backup',
        formatVersion: 1,
        backupId,
        label,
        createdAt,
        books: booksPayload,
      }
      checkSecrets(payload, 'SECRET')
      const checksum = sha256Hex(canonicalStringify(payload))
      const archive = { ...payload, checksum }
      await store.writeBackupFile(backupId, archive)

      const summary = {
        id: backupId,
        label,
        createdAt,
        bookCount: booksPayload.length,
        checksum,
      }
      const index = await store.readBackupIndex()
      index.unshift(summary)
      await store.writeBackupIndex(index)
      return { backup: summary }
    })
  }

  async function handleBackupList() {
    const backups = await store.readBackupIndex()
    return { backups }
  }

  async function handleBackupRestore(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to restore a library backup')
    const backupId = assertSafeId(args.backupId, 'backupId')
    const raw = await store.readBackupRaw(backupId)
    if (raw === null) {
      throw new DomainError('NOT_FOUND', `Backup not found: ${backupId}`)
    }

    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new DomainError('CORRUPT_BACKUP', 'Backup file contains invalid JSON; original library untouched')
    }
    if (!isPlainObject(parsed) || parsed.format !== 'novel-engine-library-backup' || !Array.isArray(parsed.books) || !isNonEmptyString(parsed.checksum)) {
      throw new DomainError('CORRUPT_BACKUP', 'Backup file structure is invalid; original library untouched')
    }
    const { checksum, ...payloadWithoutChecksum } = parsed
    const computed = sha256Hex(canonicalStringify(payloadWithoutChecksum))
    if (computed !== checksum) {
      throw new DomainError('CORRUPT_BACKUP', 'Backup checksum verification failed; original library untouched', {
        expected: checksum,
        actual: computed,
      })
    }
    checkSecrets(payloadWithoutChecksum, 'SECRET')

    if (args.targetDir !== undefined && args.targetDir !== null && args.targetDir !== '') {
      const targetDir = String(args.targetDir).trim()
      if (!path.isAbsolute(targetDir)) {
        throw new DomainError('INVALID', 'targetDir must be an absolute path')
      }
      if (path.resolve(targetDir) === path.resolve(store.getDataDir())) {
        throw new DomainError('INVALID', 'targetDir must be an independent directory separate from the active library')
      }
      const targetStore = createNovelStore({ dataDir: targetDir })
      const restoredBookIds = []
      const lib = { version: 1, books: {}, focus: { default: null, sessions: {} } }
      for (const b of parsed.books) {
        const bId = assertSafeId(b.meta.id, 'bookId')
        const chapterIndex = {}
        await targetStore.writeBookState(bId, {
          meta: b.meta,
          revision: b.revision ?? 0,
          memoryRevision: b.memoryRevision ?? 0,
          updatedAt: b.meta.updatedAt || nowIso(),
        })
        await targetStore.writeMemoryMd(bId, b.memoryMd || '')
        for (const ch of (b.chapters || [])) {
          await targetStore.writeChapter(bId, ch)
          chapterIndex[ch.id] = chapterSummary(ch)
        }
        await targetStore.writeChapterIndex(bId, chapterIndex)
        const recMap = Object.fromEntries((b.records || []).map((r) => [r.id, r]))
        await targetStore.writeRecords(bId, recMap)
        const words = (b.chapters || []).reduce((sum, ch) => sum + countWords(ch.text || ''), 0)
        lib.books[bId] = { ...b.meta, chapters: (b.chapters || []).length, words, revision: b.revision ?? 0 }
        if (!lib.focus.default) lib.focus.default = bId
        restoredBookIds.push(bId)
      }
      await targetStore.writeLibrary(lib)
      return { restored: true, backupId, targetDir, bookIds: restoredBookIds, bookCount: restoredBookIds.length }
    }

    // Restore as independent new books in current library without modifying original books
    return store.withLibraryLock(async () => {
      const lib = await store.readLibrary()
      const restoredBookIds = []
      const now = nowIso()
      for (const b of parsed.books) {
        const newId = uid('bk')
        const meta = {
          ...b.meta,
          id: newId,
          restoredFrom: b.meta.id,
          restoredFromBackup: backupId,
          createdAt: now,
          updatedAt: now,
        }
        const chapterIndex = {}
        await store.writeBookState(newId, {
          meta,
          revision: b.revision ?? 1,
          memoryRevision: b.memoryRevision ?? (b.memoryMd ? 1 : 0),
          updatedAt: now,
        })
        await store.writeMemoryMd(newId, b.memoryMd || '')
        for (const ch of (b.chapters || [])) {
          await store.writeChapter(newId, ch)
          chapterIndex[ch.id] = chapterSummary(ch)
        }
        await store.writeChapterIndex(newId, chapterIndex)
        const recMap = Object.fromEntries((b.records || []).map((r) => [r.id, r]))
        await store.writeRecords(newId, recMap)
        const words = (b.chapters || []).reduce((sum, ch) => sum + countWords(ch.text || ''), 0)
        lib.books[newId] = { ...meta, chapters: (b.chapters || []).length, words, revision: b.revision ?? 1 }
        restoredBookIds.push(newId)
      }
      await store.writeLibrary(lib)
      return { restored: true, backupId, targetDir: store.getDataDir(), bookIds: restoredBookIds, bookCount: restoredBookIds.length }
    })
  }

  // --- F28/F29: Staff & Allowlisted Skills ---
  async function handleStaffGet(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const rolesMap = await buildEffectiveStaff(bookId)
    return {
      bookId,
      roles: ASSISTANT_ROLES.map((r) => rolesMap[r]),
    }
  }

  async function handleStaffSave(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const role = isNonEmptyString(args.role) ? args.role.trim() : ''
    if (!ASSISTANT_ROLE_SET.has(role)) {
      throw new DomainError('INVALID', `Unsupported assistant role: ${String(args.role)}`)
    }
    const basePolicy = DEFAULT_ROLE_POLICIES[role]
    if (basePolicy.readOnly && args.allowWrite === true) {
      throw new DomainError('DENIED', `Cannot widen permissions of read-only role "${role}"`)
    }

    if (args.model !== undefined && args.model !== null && args.model !== '') {
      if (!isNonEmptyString(args.model)) {
        throw new DomainError('INVALID', 'model must be a non-empty string or null')
      }
      const modelsCfg = await store.readModels()
      if (modelsCfg.configured && !modelsCfg.testedModels.includes(args.model.trim())) {
        throw new DomainError('UNTESTED_MODEL', `Model "${args.model.trim()}" is not in testedModels`, {
          testedModels: modelsCfg.testedModels,
        })
      }
    }

    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const saved = await store.readStaff(bookId)
      const current = isPlainObject(saved[role]) ? saved[role] : {}
      const next = {
        ...current,
        ...(args.name !== undefined ? { name: isNonEmptyString(args.name) ? args.name.trim() : role } : {}),
        ...(args.model !== undefined ? { model: isNonEmptyString(args.model) ? args.model.trim() : null } : {}),
        ...(args.skills !== undefined ? { skills: Array.isArray(args.skills) ? args.skills.filter(isNonEmptyString).map((s) => s.trim()) : [] } : {}),
        ...(args.allowWrite !== undefined ? { allowWrite: basePolicy.readOnly ? false : Boolean(args.allowWrite) } : {}),
      }
      saved[role] = next
      await store.writeStaff(bookId, saved)
      const rolesMap = await buildEffectiveStaff(bookId)
      return {
        bookId,
        role,
        config: rolesMap[role],
        roles: ASSISTANT_ROLES.map((r) => rolesMap[r]),
      }
    })
  }

  async function handleSkillsList(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const saved = await store.readSkills(bookId)
    const skills = []
    for (const entry of saved) {
      let status = 'ok'
      let reason = null
      if (isNonEmptyString(entry.path)) {
        try {
          const check = await inspectSkillFile(entry.path)
          status = check.status
          reason = check.reason
        } catch (err) {
          status = 'error'
          reason = err.message
        }
      }
      skills.push({ ...entry, status, ...(reason ? { reason } : {}) })
    }
    return { bookId, skills }
  }

  async function handleSkillsSave(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (!Array.isArray(args.skills)) {
      throw new DomainError('INVALID', 'skills must be an array')
    }
    const normalized = []
    const seenIds = new Set()
    for (let i = 0; i < args.skills.length; i += 1) {
      const raw = args.skills[i]
      if (!isPlainObject(raw)) throw new DomainError('INVALID', `skills[${i}] must be an object`)
      const id = assertSafeId(raw.id || `skill_${i + 1}`, `skills[${i}].id`)
      if (seenIds.has(id)) throw new DomainError('INVALID', `Duplicate skill ID: ${id}`)
      seenIds.add(id)
      if (!isNonEmptyString(raw.name)) throw new DomainError('INVALID', `skills[${i}].name is required`)

      const hasPath = isNonEmptyString(raw.path)
      const hasInline = typeof raw.inline === 'string' && raw.inline.length > 0
      if (!hasPath && !hasInline) {
        throw new DomainError('INVALID', `skills[${i}] must specify either path (SKILL.md) or inline prompt`)
      }

      let status = 'ok'
      let reason = null
      if (hasPath) {
        const res = await inspectSkillFile(raw.path)
        status = res.status
        reason = res.reason
      }
      if (hasInline) {
        checkSecrets(raw.inline, 'SECRET')
      }

      const roles = Array.isArray(raw.roles)
        ? raw.roles.filter(isNonEmptyString).map((r) => {
            const trimmed = r.trim()
            if (!ASSISTANT_ROLE_SET.has(trimmed)) {
              throw new DomainError('INVALID', `Unknown role in skills[${i}].roles: ${trimmed}`)
            }
            return trimmed
          })
        : []

      normalized.push({
        id,
        name: raw.name.trim(),
        ...(hasPath ? { path: raw.path.trim() } : {}),
        ...(hasInline ? { inline: raw.inline } : {}),
        enabled: raw.enabled !== false,
        roles,
        ...extractSkillMeta(raw),
        status,
        ...(reason ? { reason } : {}),
      })
    }

    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      await store.writeSkills(bookId, normalized)
      return { bookId, skills: normalized }
    })
  }

  async function handleSkillsAssemble(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const role = isNonEmptyString(args.role) ? args.role.trim() : null
    if (role && !ASSISTANT_ROLE_SET.has(role)) {
      throw new DomainError('INVALID', `Unknown assistant role: ${role}`)
    }
    return assembleSkillsForRole(bookId, role)
  }

  async function handleSkillsImportGithub(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to import a skill from GitHub')
    const rawUrl = isNonEmptyString(args.url) ? args.url.trim() : ''
    if (!rawUrl) throw new DomainError('INVALID', 'url is required')
    let bookId = null
    if (args.bookId !== undefined && args.bookId !== null && args.bookId !== '') {
      bookId = assertSafeId(args.bookId, 'bookId')
      await requireBookExists(bookId)
    }
    const parsed = parseGitHubSkillUrl(rawUrl, { ref: args.ref, subpath: args.subpath })
    let fetched
    try {
      fetched = await fetchGitHubSkill(rawUrl, {
        fetchImpl,
        ref: args.ref,
        subpath: args.subpath,
        timeoutMs: skillFetchTimeoutMs,
        maxBytes: skillMaxBytes || MAX_SKILL_BYTES,
      })
    } catch (error) {
      if (error instanceof DomainError) throw error
      throw new DomainError('GITHUB_ERROR', error?.message || String(error))
    }
    const doc = parseSkillFrontmatter(fetched.content)
    const metaName = isNonEmptyString(doc.meta.name) ? doc.meta.name.trim() : ''
    const metaDesc = isNonEmptyString(doc.meta.description) ? doc.meta.description.trim() : ''
    const displayName = isNonEmptyString(args.name) ? args.name.trim() : (metaName || fetched.repo)
    const baseId = isNonEmptyString(args.id) ? assertSafeId(args.id.trim(), 'id') : sanitizeSkillId(fetched.repo, 'skill')
    const explicitId = isNonEmptyString(args.id)
    const roles = normalizeSkillRoles(args.roles)
    let savedEntry = null
    let librarySkills = []
    await store.withLibraryLock(async () => {
      const library = await store.readSkillLibrary()
      const chosen = await uniqueManagedIdLocked(baseId, library, explicitId, fetched.sourceUrl)
      const id = chosen.id
      const existing = chosen.existing || library.find((e) => e.id === id) || null
      const dshBase = isNonEmptyString(args.dshName) ? args.dshName.trim() : (metaName || '')
      const dshName = assignDshName(dshBase, library, id)
      await store.writeManagedSkill(id, fetched.content)
      const now = nowIso()
      const entry = {
        id,
        name: displayName,
        description: metaDesc || `Imported from ${fetched.owner}/${fetched.repo}`,
        dshName,
        path: store.managedSkillPath(id),
        source: 'github',
        sourceUrl: fetched.sourceUrl,
        sourceRef: fetched.ref || parsed.ref || null,
        sourceCommit: fetched.commit || null,
        owner: fetched.owner,
        repo: fetched.repo,
        filePath: fetched.filePath,
        importedAt: now,
        createdAt: existing?.createdAt || now,
        enabled: args.enabled !== undefined ? Boolean(args.enabled) : (existing?.enabled !== false),
        roles: args.roles !== undefined ? roles : (Array.isArray(existing?.roles) ? existing.roles : roles),
      }
      const nextLibrary = existing
        ? library.map((e) => (e.id === id ? entry : e))
        : [...library, entry]
      await store.writeSkillLibrary(nextLibrary)
      savedEntry = entry
      librarySkills = nextLibrary
    })
    let bookSkills = null
    if (bookId) {
      const bookEntry = skillBookEntryFromManaged(savedEntry, {
        roles: args.roles !== undefined ? roles : savedEntry.roles,
        ...(args.enabled !== undefined ? { enabled: Boolean(args.enabled) } : {}),
      })
      bookSkills = await store.withBookLock(bookId, async () => {
        await requireBookExists(bookId)
        const list = await store.readSkills(bookId)
        const idx = list.findIndex((s) => s && s.id === savedEntry.id)
        const next = [...list]
        if (idx >= 0) next[idx] = bookEntry
        else next.push(bookEntry)
        await store.writeSkills(bookId, next)
        return next
      })
    }
    await notifySkills()
    const enriched = await enrichManagedSkill(savedEntry)
    return {
      skill: enriched,
      skills: bookSkills || undefined,
      library: librarySkills,
      source: {
        owner: fetched.owner,
        repo: fetched.repo,
        ref: fetched.ref || null,
        commit: fetched.commit || null,
        filePath: fetched.filePath,
        sourceUrl: fetched.sourceUrl,
      },
    }
  }

  async function handleSkillsCreateCustom(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to create a custom skill')
    const name = isNonEmptyString(args.name) ? args.name.trim() : ''
    if (!name) throw new DomainError('INVALID', 'name is required')
    const inline = typeof args.inline === 'string' ? args.inline.trim() : ''
    if (!inline) throw new DomainError('INVALID', 'inline prompt content is required')
    if (inline.length > MAX_SKILL_BYTES) throw new DomainError('TOO_LARGE', `Skill content exceeds ${MAX_SKILL_BYTES} bytes`)
    checkSecrets(inline, 'SECRET')
    let bookId = null
    if (args.bookId !== undefined && args.bookId !== null && args.bookId !== '') {
      bookId = assertSafeId(args.bookId, 'bookId')
      await requireBookExists(bookId)
    }
    const explicitId = isNonEmptyString(args.id)
    const baseId = explicitId ? assertSafeId(args.id.trim(), 'id') : sanitizeSkillId(kebabFromText(name, 'custom-skill'), 'custom-skill')
    const roles = normalizeSkillRoles(args.roles)
    const description = isNonEmptyString(args.description) ? args.description.trim() : ''
    let savedEntry = null
    await store.withLibraryLock(async () => {
      const library = await store.readSkillLibrary()
      const chosen = await uniqueManagedIdLocked(baseId, library, explicitId, null)
      const id = chosen.id
      const existing = chosen.existing || library.find((e) => e.id === id) || null
      const dshBase = isNonEmptyString(args.dshName) ? args.dshName.trim() : kebabFromText(id, 'custom-skill')
      const dshName = assignDshName(dshBase, library, id)
      const markdown = buildCustomSkillMarkdown({ dshName, description: description || `Custom skill: ${name}`, inline })
      checkSecrets(markdown, 'SECRET')
      await store.writeManagedSkill(id, markdown)
      const now = nowIso()
      const entry = {
        id,
        name,
        description: description || `Custom skill: ${name}`,
        dshName,
        path: store.managedSkillPath(id),
        source: 'custom',
        importedAt: now,
        createdAt: existing?.createdAt || now,
        enabled: args.enabled !== undefined ? Boolean(args.enabled) : (existing?.enabled !== false),
        roles: args.roles !== undefined ? roles : (Array.isArray(existing?.roles) ? existing.roles : roles),
      }
      const nextLibrary = existing
        ? library.map((e) => (e.id === id ? entry : e))
        : [...library, entry]
      await store.writeSkillLibrary(nextLibrary)
      savedEntry = entry
    })
    let bookSkills = null
    if (bookId) {
      const bookEntry = skillBookEntryFromManaged(savedEntry, {
        roles: args.roles !== undefined ? roles : savedEntry.roles,
        ...(args.enabled !== undefined ? { enabled: Boolean(args.enabled) } : {}),
      })
      bookSkills = await store.withBookLock(bookId, async () => {
        await requireBookExists(bookId)
        const list = await store.readSkills(bookId)
        const idx = list.findIndex((s) => s && s.id === savedEntry.id)
        const next = [...list]
        if (idx >= 0) next[idx] = bookEntry
        else next.push(bookEntry)
        await store.writeSkills(bookId, next)
        return next
      })
    }
    await notifySkills()
    const enriched = await enrichManagedSkill(savedEntry)
    return { skill: enriched, skills: bookSkills || undefined }
  }

  async function handleSkillsLibraryList(args) {
    const library = await store.readSkillLibrary()
    const enriched = []
    let bookSkillIds = null
    if (args.bookId !== undefined && args.bookId !== null && args.bookId !== '') {
      const bookId = assertSafeId(args.bookId, 'bookId')
      await requireBookExists(bookId)
      const bookSkills = await store.readSkills(bookId)
      bookSkillIds = new Set(bookSkills.map((s) => s?.id).filter(Boolean))
    }
    for (const entry of library) {
      const item = await enrichManagedSkill(entry)
      enriched.push({ ...item, ...(bookSkillIds ? { attached: bookSkillIds.has(item.id) } : {}) })
    }
    return { skills: enriched }
  }

  async function handleSkillsAttach(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to attach a skill to a book')
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const id = assertSafeId(args.id, 'id')
    const library = await store.readSkillLibrary()
    const entry = library.find((e) => e.id === id)
    if (!entry) throw new DomainError('NOT_FOUND', `Managed skill not found: ${id}`)
    const bookEntry = skillBookEntryFromManaged(entry, {
      ...(args.name !== undefined ? { name: args.name } : {}),
      ...(args.roles !== undefined ? { roles: args.roles } : {}),
      ...(args.enabled !== undefined ? { enabled: Boolean(args.enabled) } : {}),
    })
    const skills = await store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const list = await store.readSkills(bookId)
      const idx = list.findIndex((s) => s && s.id === id)
      const next = [...list]
      if (idx >= 0) next[idx] = bookEntry
      else next.push(bookEntry)
      await store.writeSkills(bookId, next)
      return next
    })
    return { bookId, skill: bookEntry, skills }
  }

  async function handleSkillsRemoveManaged(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to remove a managed skill')
    const id = assertSafeId(args.id, 'id')
    let bookId = null
    if (args.bookId !== undefined && args.bookId !== null && args.bookId !== '') {
      bookId = assertSafeId(args.bookId, 'bookId')
      await requireBookExists(bookId)
    }
    let removed = false
    await store.withLibraryLock(async () => {
      const library = await store.readSkillLibrary()
      const exists = library.some((e) => e.id === id)
      if (!exists) return
      removed = true
      await store.writeSkillLibrary(library.filter((e) => e.id !== id))
      await store.deleteManagedSkill(id)
    })
    if (!removed) throw new DomainError('NOT_FOUND', `Managed skill not found: ${id}`)
    let skills = null
    if (bookId) {
      skills = await store.withBookLock(bookId, async () => {
        await requireBookExists(bookId)
        const list = await store.readSkills(bookId)
        const next = list.filter((s) => s && s.id !== id)
        await store.writeSkills(bookId, next)
        return next
      })
    }
    await notifySkills()
    return { removed: true, skills: skills || undefined }
  }

  // --- F10/F21/F22: Tasks, Multi-Chapter Director, Model Routing & Usage/Budget ---

  function normalizeReplaceScope(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const find = typeof args.find === 'string' ? args.find : ''
    if (!find.length) throw new DomainError('INVALID', 'find must be a non-empty string')
    if (find.length > 500) throw new DomainError('INVALID', 'find text is too long (max 500 characters)')
    const replace = typeof args.replace === 'string' ? args.replace : ''
    if (replace.length > 2000) throw new DomainError('INVALID', 'replace text is too long (max 2000 characters)')
    const caseSensitive = args.caseSensitive === true
    if (args.chapterId !== undefined && args.chapterId !== null && args.chapterId !== '') {
      return { bookId, find, replace, caseSensitive, chapterId: assertSafeId(args.chapterId, 'chapterId'), wholeBook: false }
    }
    return { bookId, find, replace, caseSensitive, chapterId: null, wholeBook: true }
  }

  function findUnicodeMatches(text, find, caseSensitive) {
    const chars = Array.from(String(text ?? ''))
    const findChars = Array.from(String(find ?? ''))
    if (findChars.length === 0) return []
    if (caseSensitive) {
      const matches = []
      const m = findChars.length
      let i = 0
      while (i <= chars.length - m) {
        let ok = true
        for (let j = 0; j < m; j += 1) {
          if (chars[i + j] !== findChars[j]) { ok = false; break }
        }
        if (ok) { matches.push({ start: i, end: i + m }); i += m } else i += 1
      }
      return matches
    }
    const needle = findChars.map((c) => c.toLowerCase()).join('')
    if (!needle) return []
    let normalized = ''
    const map = []
    for (let i = 0; i < chars.length; i += 1) {
      const low = chars[i].toLowerCase()
      normalized += low
      for (let k = 0; k < low.length; k += 1) map.push(i)
    }
    const matches = []
    let from = 0
    while (true) {
      const idx = normalized.indexOf(needle, from)
      if (idx === -1) break
      const start = map[idx]
      const end = map[idx + needle.length - 1] + 1
      matches.push({ start, end })
      from = idx + needle.length
    }
    return matches
  }

  function buildReplacePlan(bookId, allChapters, scope) {
    const active = sortChapters(allChapters.filter((ch) => !ch.deletedAt && (!scope.chapterId || ch.id === scope.chapterId)))
    const chapters = []
    const skipped = []
    let totalHits = 0
    for (const ch of active) {
      const original = typeof ch.text === 'string' ? ch.text : ''
      const matches = findUnicodeMatches(original, scope.find, scope.caseSensitive)
      if (matches.length === 0) continue
      if (ch.locked) {
        skipped.push({ chapterId: ch.id, title: ch.title, reason: 'LOCKED', hits: matches.length })
        continue
      }
      const chars = Array.from(original)
      const spans = Array.isArray(ch.protectedSpans) ? ch.protectedSpans : []
      const replaceable = []
      const blocked = []
      for (const match of matches) {
        const inSpan = spans.some((ps) => match.start < ps.end && match.end > ps.start)
        if (inSpan) blocked.push(match)
        else replaceable.push(match)
      }
      const snippets = []
      for (const r of replaceable.slice(0, 8)) {
        snippets.push(clipText(chars.slice(Math.max(0, r.start - 24), Math.min(chars.length, r.end + 24)).join(''), 120))
      }
      let text = original
      let nextProtectedSpans = spans
      if (scope.replace !== '' && replaceable.length > 0) {
        const replacementChars = Array.from(scope.replace)
        const out = []
        let cursor = 0
        for (const r of replaceable) {
          out.push(chars.slice(cursor, r.start).join(''), scope.replace)
          cursor = r.end
        }
        out.push(chars.slice(cursor).join(''))
        text = out.join('')
        const deltas = replaceable.map((r) => ({ start: r.start, delta: replacementChars.length - (r.end - r.start) })).filter((d) => d.delta !== 0)
        if (deltas.length > 0 && spans.length > 0) {
          nextProtectedSpans = spans.map((ps) => {
            let start = ps.start
            let end = ps.end
            for (const d of deltas) {
              if (d.start < ps.start) start += d.delta
              if (d.start < ps.end) end += d.delta
            }
            return { ...ps, start, end }
          })
        }
      }
      if (blocked.length > 0) {
        skipped.push({ chapterId: ch.id, title: ch.title, reason: 'PROTECTED_SPAN', hits: blocked.length })
      }
      totalHits += matches.length
      chapters.push({
        chapterId: ch.id,
        title: ch.title,
        volume: ch.volume ?? 1,
        order: ch.order ?? 0,
        revision: ch.revision ?? 1,
        hits: matches.length,
        replaceableHits: replaceable.length,
        skippedHits: blocked.length,
        snippets,
        changed: scope.replace !== '' && text !== original,
        ...(text !== original ? { text } : {}),
        ...(nextProtectedSpans !== spans ? { protectedSpans: nextProtectedSpans } : {}),
      })
    }
    return { chapters, skipped, totalHits, totalChapters: chapters.length }
  }

  function countOccurrences(text, needle, caseSensitive) {
    return findUnicodeMatches(text, needle, caseSensitive).length
  }

  function clipText(value, max) {
    const text = String(value ?? '').replace(/\s+/g, ' ').trim()
    return text.length > max ? `${text.slice(0, max - 1)}…` : text
  }

  async function handleReplacePreview(args = {}) {
    const scope = normalizeReplaceScope(args)
    await requireBookExists(scope.bookId)
    checkSecrets({ find: scope.find, replace: scope.replace }, 'SECRET')
    const [allChapters, state] = await Promise.all([
      store.readAllChapters(scope.bookId),
      store.readBookState(scope.bookId),
    ])
    const plan = buildReplacePlan(scope.bookId, allChapters, scope)
    if (scope.chapterId) {
      const target = allChapters.find((ch) => ch.id === scope.chapterId && !ch.deletedAt)
      if (!target) throw new DomainError('NOT_FOUND', `Active chapter not found: ${scope.chapterId}`)
    }
    const previewDigest = sha256Hex(canonicalStringify({
      bookId: scope.bookId,
      revision: state.revision ?? 0,
      scope: { chapterId: scope.chapterId, wholeBook: scope.wholeBook, caseSensitive: scope.caseSensitive },
      find: scope.find,
      replace: scope.replace,
      chapters: plan.chapters.map((c) => ({ id: c.chapterId, revision: c.revision, hits: c.hits })),
    }))
    return {
      bookId: scope.bookId,
      wholeBook: scope.wholeBook,
      chapterId: scope.chapterId,
      caseSensitive: scope.caseSensitive,
      find: scope.find,
      replace: scope.replace,
      baseline: state.revision ?? 0,
      totalHits: plan.totalHits,
      totalChapters: plan.totalChapters,
      chapters: plan.chapters.map(({ text: _text, ...rest }) => rest),
      skipped: plan.skipped,
      hasProtectedSkips: plan.skipped.some((s) => s.reason === 'PROTECTED_SPAN'),
      previewDigest,
    }
  }

  async function handleReplaceCommit(args = {}, actor) {
    assertAuthorConfirm(actor, 'Whole-book replace requires author confirmation')
    const scope = normalizeReplaceScope(args)
    if (!isNonEmptyString(args.previewDigest)) {
      throw new DomainError('PREVIEW_REQUIRED', 'replace.commit requires previewDigest from replace.preview')
    }
    checkSecrets({ find: scope.find, replace: scope.replace }, 'SECRET')
    return store.withBookLock(scope.bookId, async () => {
      const { state } = await requireBookExists(scope.bookId)
      const allChapters = await store.readAllChapters(scope.bookId)
      const plan = buildReplacePlan(scope.bookId, allChapters, scope)
      const digest = sha256Hex(canonicalStringify({
        bookId: scope.bookId,
        revision: state.revision ?? 0,
        scope: { chapterId: scope.chapterId, wholeBook: scope.wholeBook, caseSensitive: scope.caseSensitive },
        find: scope.find,
        replace: scope.replace,
        chapters: plan.chapters.map((c) => ({ id: c.chapterId, revision: c.revision, hits: c.hits })),
      }))
      if (digest !== args.previewDigest.trim()) {
        throw new DomainError('STALE_PREVIEW', 'Replace preview is stale; run replace.preview again', { expectedDigest: digest })
      }
      if (scope.replace === '') throw new DomainError('INVALID', 'replace text must be non-empty for commit')
      const toApply = plan.chapters.filter((c) => c.changed)
      if (toApply.length === 0) throw new DomainError('NO_CHANGE', 'No chapter text would change')
      const now = nowIso()
      const who = actorKind(actor)
      const chapterIndex = await store.readChapterIndex(scope.bookId)
      const originalIndex = JSON.parse(JSON.stringify(chapterIndex))
      const originalState = JSON.parse(JSON.stringify(state))
      const updated = []
      const writtenOriginals = []
      try {
        for (const item of toApply) {
          const existing = allChapters.find((ch) => ch.id === item.chapterId)
          if (!existing) continue
          await store.appendChapterHistory(scope.bookId, existing.id, {
            revId: uid('rev'),
            revision: existing.revision,
            savedAt: now,
            actor: existing.updatedBy || 'human',
            title: existing.title,
            volume: existing.volume,
            order: existing.order,
            text: existing.text,
            summary: existing.summary ?? '',
            notes: existing.notes ?? '',
          })
          const chapter = {
            ...existing,
            text: item.text,
            ...(item.protectedSpans !== undefined ? { protectedSpans: item.protectedSpans } : {}),
            revision: existing.revision + 1,
            updatedAt: now,
            updatedBy: who,
          }
          await store.writeChapter(scope.bookId, chapter)
          writtenOriginals.push(existing)
          chapterIndex[chapter.id] = chapterSummary(chapter)
          updated.push({ chapterId: chapter.id, title: chapter.title, revision: chapter.revision, hits: item.replaceableHits })
        }
        await store.writeChapterIndex(scope.bookId, chapterIndex)
        state.revision = (state.revision ?? 0) + 1
        state.updatedAt = now
        state.meta.updatedAt = now
        await store.writeBookState(scope.bookId, state)
        await syncLibraryEntry(scope.bookId, state, chapterIndex)
      } catch (error) {
        for (const original of writtenOriginals.reverse()) {
          try { await store.writeChapter(scope.bookId, original) } catch { /* best-effort compensation */ }
        }
        try { await store.writeChapterIndex(scope.bookId, originalIndex) } catch { /* best-effort compensation */ }
        try { await store.writeBookState(scope.bookId, originalState) } catch { /* best-effort compensation */ }
        try { await syncLibraryEntry(scope.bookId, originalState, originalIndex) } catch { /* best-effort compensation */ }
        throw error
      }
      return {
        bookId: scope.bookId,
        replacedHits: updated.reduce((sum, u) => sum + u.hits, 0),
        updatedChapters: updated,
        skipped: plan.skipped,
        revision: state.revision,
      }
    })
  }

  async function handleTaskStart(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (args.candidateChain === true) {
      assertAuthorConfirm(actor, 'Author confirmation required to enable candidateChain across chapters')
    }

    let budget = null
    if (args.budget !== undefined && args.budget !== null) {
      if (!isPlainObject(args.budget)) {
        throw new DomainError('INVALID', 'budget must be an object with positive chapter/task limits')
      }
      budget = {}
      if (args.budget.chapter !== undefined && args.budget.chapter !== null) {
        budget.chapter = normalizePositiveNumber(args.budget.chapter, 'budget.chapter')
      }
      if (args.budget.task !== undefined && args.budget.task !== null) {
        budget.task = normalizePositiveNumber(args.budget.task, 'budget.task')
      }
    }

    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const [chapterIndex, recordsMap, globalStyles, staffMap] = await Promise.all([
        store.readChapterIndex(bookId),
        store.readRecords(bookId),
        store.readGlobalStyles(),
        buildEffectiveStaff(bookId),
      ])

      const frozenChapters = []
      if (Array.isArray(args.chapters) && args.chapters.length > 0) {
        for (const chId of args.chapters) {
          const safeId = assertSafeId(chId, 'chapters[]')
          const meta = chapterIndex[safeId]
          if (!meta || meta.deletedAt) {
            throw new DomainError('NOT_FOUND', `Active chapter not found: ${safeId}`)
          }
          if (meta.locked && args.mode === 'replace') {
            throw new DomainError('LOCKED', `Chapter ${safeId} is locked and cannot be batch-overwritten`)
          }
          if (!frozenChapters.includes(safeId)) frozenChapters.push(safeId)
        }
      } else if (isNonEmptyString(args.target)) {
        const safeId = assertSafeId(args.target.trim(), 'target')
        const meta = chapterIndex[safeId]
        if (!meta || meta.deletedAt) {
          throw new DomainError('NOT_FOUND', `Active chapter not found: ${safeId}`)
        }
        frozenChapters.push(safeId)
      }

      let route
      if (Array.isArray(args.route) && args.route.length > 0) {
        route = args.route.map((r) => {
          const trimmed = String(r || '').trim()
          if (!ASSISTANT_ROLE_SET.has(trimmed)) {
            throw new DomainError('INVALID', `Unsupported role in route: ${trimmed}`)
          }
          return trimmed
        })
      } else if (args.edit === true) {
        route = [...DEFAULT_EDIT_ROUTE]
      } else if (frozenChapters.length > 0) {
        route = ['写作', '审稿', '记忆管理']
      } else {
        route = [...DEFAULT_FULL_ROUTE]
      }

      // Freeze assembled skills per role in route & active style version
      const skillsSnapshot = {}
      for (const role of [...new Set(route)]) {
        const assembled = await assembleSkillsForRole(bookId, role)
        skillsSnapshot[role] = {
          activeSkillIds: assembled.activeSkills.map((s) => s.id),
          missingSkills: assembled.missingSkills,
          prompt: assembled.prompt,
        }
      }

      const styleEval = evaluateStyleRules({
        text: '',
        rules: [...globalStyles, ...Object.values(recordsMap).filter((r) => r.type === 'style')],
        chapterId: frozenChapters[0] || null,
      })

      const now = nowIso()
      const task = {
        id: uid('tsk'),
        bookId,
        status: 'running',
        mode: isNonEmptyString(args.mode) ? args.mode.trim() : (frozenChapters.length > 1 ? 'director' : 'draft'),
        stage: args.stage === 'staged' ? 'staged' : 'auto',
        edit: Boolean(args.edit),
        candidateChain: Boolean(args.candidateChain),
        goal: typeof args.goal === 'string' ? args.goal.trim() : '',
        span: Array.isArray(args.span) ? args.span : null,
        baseline: state.revision ?? 0,
        chapters: frozenChapters,
        route,
        staffSnapshot: staffMap,
        skillsSnapshot,
        styleVersion: styleEval.ruleVersion,
        activeStyleRuleIds: styleEval.activeRules.map((r) => r.id),
        budget,
        chapterIndex: 0,
        stepIndex: 0,
        currentChapterId: frozenChapters[0] || null,
        currentRole: route[0],
        ticket: uid('tkt'),
        usedTickets: [],
        steps: [],
        pendingChanges: [],
        draftIds: [],
        pendingStageConfirm: false,
        retryCount: 0,
        failure: null,
        failureReason: null,
        usage: {
          taskTotal: 0,
          byChapter: {},
          unknownCount: 0,
        },
        createdAt: now,
        updatedAt: now,
        createdBy: actorKind(actor),
      }

      const tasks = await store.readTasks(bookId)
      tasks.push(task)
      await store.writeTasks(bookId, tasks)
      return { task }
    })
  }

  async function handleTaskList(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    let tasks = await store.readTasks(bookId)
    if (isNonEmptyString(args.status)) {
      tasks = tasks.filter((t) => t.status === args.status.trim())
    }
    tasks = [...tasks].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    return { tasks }
  }

  async function handleTaskCheckpoint(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const taskId = assertSafeId(args.taskId, 'taskId')
    await requireBookExists(bookId)
    const tasks = await store.readTasks(bookId)
    const task = tasks.find((t) => t.id === taskId)
    if (!task) throw new DomainError('NOT_FOUND', `Task not found: ${taskId}`)
    const nextStep = task.status === 'running'
      ? {
          chapterIndex: task.chapterIndex,
          chapterId: task.currentChapterId,
          stepIndex: task.stepIndex,
          role: task.currentRole,
          ticket: task.ticket,
          model: task.staffSnapshot?.[task.currentRole]?.model ?? null,
          skills: task.skillsSnapshot?.[task.currentRole] ?? null,
        }
      : null
    return { task, nextStep }
  }

  async function handleTaskSubmit(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const taskId = assertSafeId(args.taskId, 'taskId')

    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const tasks = await store.readTasks(bookId)
      const task = tasks.find((t) => t.id === taskId)
      if (!task) throw new DomainError('NOT_FOUND', `Task not found: ${taskId}`)
      if (task.status === 'cancelled') {
        throw new DomainError('CANCELLED', `Task ${taskId} was cancelled; late result rejected`)
      }
      if (task.status === 'completed') {
        throw new DomainError('TERMINAL_STATE', `Task ${taskId} is already completed`)
      }
      if (task.status !== 'running') {
        throw new DomainError('PAUSED', `Task ${taskId} is in state "${task.status}"; resume or retry before submitting`)
      }
      if (!Number.isInteger(args.step) || args.step !== task.stepIndex) {
        throw new DomainError('STEP_MISMATCH', `Expected step ${task.stepIndex}, got ${String(args.step)}`)
      }
      if (!isNonEmptyString(args.ticket) || args.ticket.trim() !== task.ticket || task.usedTickets.includes(args.ticket.trim())) {
        throw new DomainError('INVALID_TICKET', 'Submission ticket is invalid, expired, or already used')
      }

      const role = task.currentRole
      const roleCfg = task.staffSnapshot?.[role] || DEFAULT_ROLE_POLICIES[role]
      const chapterId = task.currentChapterId || null

      // Always record usage (F22: planning, review, retries, and failures all counted; missing tagged unknown)
      const usageEntry = await appendUsageEntryLocked(bookId, {
        taskId: task.id,
        chapterId,
        role,
        step: task.stepIndex,
        kind: role === '审稿' ? 'review' : (role === '规划' || role === '总编剧' ? 'planning' : 'step'),
        model: roleCfg?.model ?? null,
        usage: args.usage ?? null,
      })
      const delta = usageEntry.totalTokens ?? usageEntry.cost ?? 0
      if (usageEntry.status === 'unknown') {
        task.usage.unknownCount += 1
      } else {
        task.usage.taskTotal += delta
        if (chapterId) {
          task.usage.byChapter[chapterId] = (task.usage.byChapter[chapterId] || 0) + delta
        }
      }

      // Enforce role permission ceiling
      const changes = Array.isArray(args.changes) ? args.changes : []
      if (changes.length > 0) {
        if (roleCfg.readOnly || roleCfg.allowWrite === false) {
          await store.writeTasks(bookId, tasks)
          throw new DomainError('DENIED', `Read-only role "${role}" cannot submit changes (changeset must be empty)`)
        }
        const typePlugins = await store.readTypePlugins()
        for (let i = 0; i < changes.length; i += 1) {
          const chg = changes[i]
          const targetType = chg.targetType || chg.kind || (chg.chapterId ? 'chapter' : (chg.type === 'memoryMd' ? 'memoryMd' : 'record'))
          if (!roleCfg.allowedTargets.includes(targetType)) {
            await store.writeTasks(bookId, tasks)
            throw new DomainError('DENIED', `Role "${role}" is not permitted to modify targetType "${targetType}"`)
          }
          if (targetType === 'record') {
            const recType = chg.recordType || (chg.type !== 'record' ? chg.type : null)
            const allowedBuiltIn = roleCfg.allowedRecordTypes.includes(recType)
            const customPlugin = recType ? typePlugins[recType] : null
            const allowedCustom = Boolean(customPlugin && customPlugin.enabled && customPlugin.roles.includes(role))
            if (recType && !allowedBuiltIn && !allowedCustom) {
              await store.writeTasks(bookId, tasks)
              throw new DomainError('DENIED', `Role "${role}" is not permitted to submit record type "${recType}"`)
            }
            if (role === '记忆管理' && !isNonEmptyString(chg.source)) {
              await store.writeTasks(bookId, tasks)
              throw new DomainError('INVALID', 'Role "记忆管理" must cite source chapter on every memory record')
            }
          }
          if (roleCfg.localEditOnly && targetType === 'chapter' && !isNonEmptyString(chg.chapterId || chg.targetId)) {
            await store.writeTasks(bookId, tasks)
            throw new DomainError('DENIED', 'Role "编辑" may only submit localized edits to an existing chapter')
          }
        }
      }

      // Consume one-time ticket
      task.usedTickets.push(args.ticket.trim())
      const now = nowIso()
      task.steps.push({
        chapterIndex: task.chapterIndex,
        chapterId,
        stepIndex: task.stepIndex,
        role,
        report: typeof args.report === 'string' ? args.report : '',
        changesCount: changes.length,
        usageId: usageEntry.id,
        usageStatus: usageEntry.status,
        submittedAt: now,
      })
      if (changes.length > 0) {
        task.pendingChanges.push(...changes)
      }

      // Check budget limits after step usage is accounted
      const chapterExceeded = Boolean(
        task.budget?.chapter !== undefined
        && chapterId
        && (task.usage.byChapter[chapterId] || 0) >= task.budget.chapter,
      )
      const taskExceeded = Boolean(
        task.budget?.task !== undefined
        && task.usage.taskTotal >= task.budget.task,
      )

      const hasMoreStepsInChapter = task.stepIndex + 1 < task.route.length
      const hasMoreChapters = task.chapters.length > 0 && task.chapterIndex + 1 < task.chapters.length

      if (chapterExceeded || taskExceeded) {
        // Still advance stepIndex so checkpoint resumes at the next unfinished step!
        let createdDraft = null
        if (!hasMoreStepsInChapter && task.pendingChanges.length > 0) {
          const prevDraftId = task.candidateChain && task.draftIds.length > 0
            ? task.draftIds[task.draftIds.length - 1]
            : null
          createdDraft = await createDraftLocked(bookId, {
            title: `任务 ${task.id}${chapterId ? ` · ${chapterId}` : ''} 候选稿`,
            changes: task.pendingChanges,
            sourceTaskId: task.id,
            ...(prevDraftId ? { dependencies: [prevDraftId] } : {}),
          }, actor)
          task.draftIds.push(createdDraft.id)
          task.pendingChanges = []
        }

        if (hasMoreStepsInChapter) {
          task.stepIndex += 1
          task.currentRole = task.route[task.stepIndex]
        } else if (hasMoreChapters) {
          task.chapterIndex += 1
          task.stepIndex = 0
          task.currentChapterId = task.chapters[task.chapterIndex]
          task.currentRole = task.route[0]
        }

        task.status = 'paused'
        task.failure = 'budget'
        task.failureReason = taskExceeded
          ? `Task budget limit reached (${task.usage.taskTotal}/${task.budget.task})`
          : `Chapter budget limit reached for ${chapterId} (${task.usage.byChapter[chapterId]}/${task.budget.chapter})`
        task.ticket = null
        task.updatedAt = now
        await store.writeTasks(bookId, tasks)
        return { task, ...(createdDraft ? { draft: createdDraft } : {}), pausedForBudget: true }
      }

      let createdDraft = null
      if (hasMoreStepsInChapter) {
        task.stepIndex += 1
        task.currentRole = task.route[task.stepIndex]
        task.ticket = uid('tkt')
      } else {
        // Completed all steps for current chapter (or book-level run) -> materialize candidate draft
        if (task.pendingChanges.length > 0) {
          const prevDraftId = task.candidateChain && task.draftIds.length > 0
            ? task.draftIds[task.draftIds.length - 1]
            : null
          createdDraft = await createDraftLocked(bookId, {
            title: `任务 ${task.id}${chapterId ? ` · ${chapterId}` : ''} 候选稿`,
            changes: task.pendingChanges,
            sourceTaskId: task.id,
            ...(prevDraftId ? { dependencies: [prevDraftId] } : {}),
          }, actor)
          task.draftIds.push(createdDraft.id)
          task.pendingChanges = []
        }

        if (hasMoreChapters) {
          task.chapterIndex += 1
          task.stepIndex = 0
          task.currentChapterId = task.chapters[task.chapterIndex]
          task.currentRole = task.route[0]
          if (task.stage === 'staged') {
            task.status = 'paused'
            task.pendingStageConfirm = true
            task.ticket = null
          } else {
            task.ticket = uid('tkt')
          }
        } else {
          // End of chapter range -> stop immediately!
          task.status = 'completed'
          task.completedAt = now
          task.ticket = null
        }
      }

      task.updatedAt = now
      await store.writeTasks(bookId, tasks)
      return { task, ...(createdDraft ? { draft: createdDraft } : {}) }
    })
  }

  async function handleTaskPause(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const taskId = assertSafeId(args.taskId, 'taskId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const tasks = await store.readTasks(bookId)
      const task = tasks.find((t) => t.id === taskId)
      if (!task) throw new DomainError('NOT_FOUND', `Task not found: ${taskId}`)
      if (task.status === 'cancelled' || task.status === 'completed') {
        throw new DomainError('TERMINAL_STATE', `Task ${taskId} is already ${task.status}`)
      }
      if (task.ticket) task.usedTickets.push(task.ticket)
      task.ticket = null
      task.status = 'paused'
      task.pauseReason = typeof args.reason === 'string' ? args.reason.trim() : ''
      task.updatedAt = nowIso()
      await store.writeTasks(bookId, tasks)
      return { task }
    })
  }

  async function handleTaskResume(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const taskId = assertSafeId(args.taskId, 'taskId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const tasks = await store.readTasks(bookId)
      const task = tasks.find((t) => t.id === taskId)
      if (!task) throw new DomainError('NOT_FOUND', `Task not found: ${taskId}`)
      if (task.status === 'cancelled' || task.status === 'completed') {
        throw new DomainError('TERMINAL_STATE', `Task ${taskId} is already ${task.status}`)
      }

      const raisingBudget = args.budget !== undefined && args.budget !== null
      if (task.failure === 'budget' || raisingBudget) {
        assertAuthorConfirm(actor, 'Author confirmation required to resume a budget-blocked task or raise budget')
        if (raisingBudget) {
          if (!isPlainObject(args.budget)) {
            throw new DomainError('INVALID', 'budget must be an object')
          }
          task.budget = { ...(task.budget || {}) }
          if (args.budget.chapter !== undefined && args.budget.chapter !== null) {
            task.budget.chapter = normalizePositiveNumber(args.budget.chapter, 'budget.chapter')
          }
          if (args.budget.task !== undefined && args.budget.task !== null) {
            task.budget.task = normalizePositiveNumber(args.budget.task, 'budget.task')
          }
        }
        task.failure = null
        task.failureReason = null
      }

      if (task.pendingStageConfirm) {
        // Stage confirm only continues the pipeline to the next chapter — NEVER approves official prose!
        task.pendingStageConfirm = false
      }
      if (task.status === 'failed') {
        task.failure = null
        task.failureReason = null
      }

      task.status = 'running'
      task.ticket = uid('tkt')
      task.updatedAt = nowIso()
      await store.writeTasks(bookId, tasks)
      return { task }
    })
  }

  async function handleTaskCancel(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const taskId = assertSafeId(args.taskId, 'taskId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const tasks = await store.readTasks(bookId)
      const task = tasks.find((t) => t.id === taskId)
      if (!task) throw new DomainError('NOT_FOUND', `Task not found: ${taskId}`)
      if (task.status === 'completed') {
        throw new DomainError('TERMINAL_STATE', `Task ${taskId} is already completed`)
      }
      if (task.ticket) task.usedTickets.push(task.ticket)
      const now = nowIso()
      task.ticket = null
      task.status = 'cancelled'
      task.cancelledAt = now
      task.cancelReason = typeof args.reason === 'string' ? args.reason.trim() : ''
      task.updatedAt = now
      await store.writeTasks(bookId, tasks)
      return { task }
    })
  }

  async function handleTaskRetry(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const taskId = assertSafeId(args.taskId, 'taskId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const tasks = await store.readTasks(bookId)
      const task = tasks.find((t) => t.id === taskId)
      if (!task) throw new DomainError('NOT_FOUND', `Task not found: ${taskId}`)
      if (task.status === 'cancelled' || task.status === 'completed') {
        throw new DomainError('TERMINAL_STATE', `Cannot retry task in state "${task.status}"`)
      }
      if (task.failure === 'budget') {
        throw new DomainError('BUDGET_BLOCKED', 'Task is paused due to budget limit; use task.resume with author confirmation')
      }

      const chapterId = task.currentChapterId || null
      const role = task.currentRole
      const roleCfg = task.staffSnapshot?.[role]
      const usageEntry = await appendUsageEntryLocked(bookId, {
        taskId: task.id,
        chapterId,
        role,
        step: task.stepIndex,
        kind: 'retry',
        model: roleCfg?.model ?? null,
        usage: args.usage ?? null,
      })
      const delta = usageEntry.totalTokens ?? usageEntry.cost ?? 0
      if (usageEntry.status === 'unknown') {
        task.usage.unknownCount += 1
      } else {
        task.usage.taskTotal += delta
        if (chapterId) {
          task.usage.byChapter[chapterId] = (task.usage.byChapter[chapterId] || 0) + delta
        }
      }

      // Invalidate old ticket and issue fresh one-time ticket
      if (task.ticket) task.usedTickets.push(task.ticket)
      task.retryCount = (task.retryCount || 0) + 1
      const now = nowIso()

      const chapterExceeded = Boolean(task.budget?.chapter !== undefined && chapterId && (task.usage.byChapter[chapterId] || 0) >= task.budget.chapter)
      const taskExceeded = Boolean(task.budget?.task !== undefined && task.usage.taskTotal >= task.budget.task)
      if (chapterExceeded || taskExceeded) {
        task.status = 'paused'
        task.failure = 'budget'
        task.failureReason = 'Budget limit reached during retry'
        task.ticket = null
      } else {
        task.status = 'running'
        task.failure = null
        task.failureReason = null
        task.ticket = uid('tkt')
      }
      task.updatedAt = now
      await store.writeTasks(bookId, tasks)
      return { task }
    })
  }

  async function handleTaskFail(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const taskId = assertSafeId(args.taskId, 'taskId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const tasks = await store.readTasks(bookId)
      const task = tasks.find((t) => t.id === taskId)
      if (!task) throw new DomainError('NOT_FOUND', `Task not found: ${taskId}`)
      if (task.status === 'cancelled' || task.status === 'completed') {
        throw new DomainError('TERMINAL_STATE', `Task ${taskId} is already ${task.status}`)
      }

      const chapterId = task.currentChapterId || null
      const role = task.currentRole
      const roleCfg = task.staffSnapshot?.[role]
      const usageEntry = await appendUsageEntryLocked(bookId, {
        taskId: task.id,
        chapterId,
        role,
        step: task.stepIndex,
        kind: 'failure',
        model: roleCfg?.model ?? null,
        usage: args.usage ?? null,
      })
      const delta = usageEntry.totalTokens ?? usageEntry.cost ?? 0
      if (usageEntry.status === 'unknown') {
        task.usage.unknownCount += 1
      } else {
        task.usage.taskTotal += delta
        if (chapterId) {
          task.usage.byChapter[chapterId] = (task.usage.byChapter[chapterId] || 0) + delta
        }
      }

      if (task.ticket) task.usedTickets.push(task.ticket)
      task.ticket = null
      task.status = 'failed'
      task.failure = isNonEmptyString(args.code) ? args.code.trim() : 'ERROR'
      task.failureReason = typeof args.reason === 'string' && args.reason.trim() ? args.reason.trim() : 'Step failed'
      task.updatedAt = nowIso()
      await store.writeTasks(bookId, tasks)
      return { task }
    })
  }

  async function handleModelsGet() {
    return store.readModels()
  }

  async function handleModelsSave(args) {
    if (!Array.isArray(args.testedModels) || !args.testedModels.every(isNonEmptyString)) {
      throw new DomainError('INVALID', 'testedModels must be an array of non-empty model names')
    }
    const testedModels = [...new Set(args.testedModels.map((m) => m.trim()))]
    return store.withLibraryLock(async () => {
      const data = { testedModels, configured: true, updatedAt: nowIso() }
      await store.writeModels(data)
      return data
    })
  }

  async function handleUsageQuery(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    let entries = await store.readUsage(bookId)
    if (isNonEmptyString(args.taskId)) entries = entries.filter((e) => e.taskId === args.taskId.trim())
    if (isNonEmptyString(args.chapterId)) entries = entries.filter((e) => e.chapterId === args.chapterId.trim())
    if (isNonEmptyString(args.role)) entries = entries.filter((e) => e.role === args.role.trim())
    if (args.step !== undefined && args.step !== null) entries = entries.filter((e) => e.step === args.step)

    let known = 0
    let knownCost = 0
    let unknown = 0
    for (const e of entries) {
      if (e.status === 'unknown') {
        unknown += 1
      } else {
        known += e.totalTokens ?? 0
        knownCost += e.cost ?? 0
      }
    }
    return {
      entries,
      totals: {
        known,
        knownCost,
        unknown,
        count: entries.length,
      },
    }
  }

  return {
    captureBookSnapshotLocked,
    assembleSkillsForRole,
    createDraftLocked,
    appendUsageEntryLocked,
    'record.confirm': handleRecordConfirm,
    'chapter.protect': handleChapterProtect,
    'impact.preview': handleImpactPreview,
    'draft.propose': handleDraftPropose,
    'draft.list': handleDraftList,
    'draft.get': handleDraftGet,
    'draft.compare': handleDraftCompare,
    'draft.approve': handleDraftApprove,
    'draft.reject': handleDraftReject,
    'draft.rewrite': handleDraftRewrite,
    'draft.rebase': handleDraftRebase,
    'book.snapshot': handleBookSnapshot,
    'book.snapshots': handleBookSnapshots,
    'book.rollbackPreview': handleBookRollbackPreview,
    'book.rollback': handleBookRollback,
    'memory.history': handleMemoryHistory,
    'memory.rollback': handleMemoryRollback,
    'backup.create': handleBackupCreate,
    'backup.list': handleBackupList,
    'backup.restore': handleBackupRestore,
    'staff.get': handleStaffGet,
    'staff.save': handleStaffSave,
    'skills.list': handleSkillsList,
    'skills.save': handleSkillsSave,
    'skills.assemble': handleSkillsAssemble,
    'skills.importGithub': handleSkillsImportGithub,
    'skills.createCustom': handleSkillsCreateCustom,
    'skills.libraryList': handleSkillsLibraryList,
    'skills.attach': handleSkillsAttach,
    'skills.removeManaged': handleSkillsRemoveManaged,
    'task.start': handleTaskStart,
    'task.list': handleTaskList,
    'task.checkpoint': handleTaskCheckpoint,
    'task.submit': handleTaskSubmit,
    'task.pause': handleTaskPause,
    'task.resume': handleTaskResume,
    'task.cancel': handleTaskCancel,
    'task.retry': handleTaskRetry,
    'task.fail': handleTaskFail,
    'models.get': handleModelsGet,
    'models.save': handleModelsSave,
    'usage.query': handleUsageQuery,
    'replace.preview': handleReplacePreview,
    'replace.commit': handleReplaceCommit,
  }
}
