import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import {
  DomainError,
  RECORD_TYPE_SET,
  REVIEW_CATEGORIES,
  applyTextMode,
  assertSafeId,
  buildBeatsBoard,
  buildCharacterGraph,
  buildLogicGraph,
  buildContextPack,
  buildForeshadowBoard,
  buildTimelineBoard,
  canonicalStringify,
  chapterSummary,
  checkProtectedSpanOverlap,
  checkSecrets,
  computeImpactPreview,
  countWords,
  extractBannedWords,
  extractPreferences,
  isAuthorConfirmed,
  isNonEmptyString,
  isPlainObject,
  isUnconfirmedSuggestion,
  normalizeThreadStatus,
  renderBookExport,
  runReview,
  sha256Hex,
  sortChapters,
  shiftProtectedSpans,
} from './domain.js'
import { PLUGIN_ACTIONS, createPluginHandlers, validateCustomRecordFields } from './plugins.js'
import { createNovelStore } from './store.js'
import { STUDIO_ACTIONS, createStudioHandlers } from './studio.js'
import { WORKFLOW_ACTIONS, createWorkflowHandlers } from './workflow.js'
import { isKebabSkillName, kebabFromText, parseSkillFrontmatter } from './skills.js'
import { DISCUSSION_ACTIONS, createDiscussionHandlers } from './discussion.js'
import { CANVAS_ACTIONS, createCanvasHandlers, normalizeCanvasDocumentForImport } from './canvas.js'
import { ASSIST_ACTIONS, createAssistHandlers } from './assist.js'
import { GUIDE_ACTIONS, createGuideHandlers } from './guide.js'
import { BUILTIN_GENRE_TEMPLATES, LIBRARY_ACTIONS, createLibraryHandlers, resolvePromptTemplate } from './libraries.js'
import { VARIABLE_ACTIONS, createVariableHandlers, normalizeVariablesDocument, summarizeBookVariables } from './variables.js'
import { IMAGE_ACTIONS, createImageHandlers } from './images.js'
import { MARKET_ACTIONS, createMarketHandlers } from './market.js'

export const ACTIONS = Object.freeze([
  'workbench.view',
  'book.create',
  'book.update',
  'book.delete',
  'book.focus',
  'book.export',
  'book.import',
  'chapter.get',
  'chapter.save',
  'chapter.reorder',
  'chapter.lock',
  'chapter.delete',
  'chapter.restore',
  'chapter.history',
  'chapter.rollback',
  'record.save',
  'record.delete',
  'record.history',
  'record.rollback',
  'memory.saveMd',
  'search.query',
  'review.run',
  'review.saveFindings',
  'review.resolveFinding',
  'review.listFindings',
  'beats.board',
  'character.graph',
  'logic.graph',
  'foreshadow.board',
  'timeline.board',
  'context.pack',
  'render.export',
  ...WORKFLOW_ACTIONS,
  ...STUDIO_ACTIONS,
  ...PLUGIN_ACTIONS,
  ...DISCUSSION_ACTIONS,
  ...CANVAS_ACTIONS,
  ...VARIABLE_ACTIONS,
  ...ASSIST_ACTIONS,
  ...GUIDE_ACTIONS,
  ...LIBRARY_ACTIONS,
  ...IMAGE_ACTIONS,
  ...MARKET_ACTIONS,
])

const TOP_LEVEL_FIELD_KEYS = [
  'ban', 'bannedWords', 'preferences', 'contradictions', 'scene', 'replacements', 'suggestion',
  'alias', 'role', 'age', 'birthYear', 'appearance', 'personality', 'backstory', 'motivation', 'growth', 'tags',
  'endpoint1', 'endpoint2', 'label', 'category', 'affinity',
  'era', 'region', 'scope', 'year', 'dateLabel', 'location', 'participants', 'dependsOn', 'flashback',
  'status', 'importance', 'targetChapter', 'revealChapter', 'secret', 'knownBy',
]

const ACTION_SET = new Set(ACTIONS)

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

function normalizeRecordOrder(value, recordType) {
  if (recordType === 'timeline' || recordType === 'event') {
    if (!Number.isInteger(value) || value < 0) {
      throw new DomainError('INVALID', 'order must be a non-negative integer')
    }
    return value
  }
  return normalizePositiveInt(value, 'order')
}

function normalizeRefs(refs) {
  if (refs === undefined) return undefined
  if (!Array.isArray(refs)) {
    throw new DomainError('INVALID', 'refs must be an array of IDs')
  }
  const out = []
  const seen = new Set()
  for (const item of refs) {
    if (!isNonEmptyString(item)) {
      throw new DomainError('INVALID', 'refs entries must be non-empty strings')
    }
    const trimmed = item.trim()
    if (!seen.has(trimmed)) {
      seen.add(trimmed)
      out.push(trimmed)
    }
  }
  return out
}

function resolveFocusedBookId(library, sessionId) {
  const books = library.books || {}
  if (sessionId && library.focus?.sessions?.[sessionId]) {
    const candidate = library.focus.sessions[sessionId]
    if (books[candidate]) return candidate
  }
  const def = library.focus?.default
  if (def && books[def]) return def
  return null
}

function sortBooksList(booksMap) {
  return Object.values(booksMap || {}).sort((a, b) => (
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    || String(a.id || '').localeCompare(String(b.id || ''))
  ))
}

function buildSnippet(text, keyword) {
  const str = String(text || '')
  if (!keyword) return str.slice(0, 140)
  const idx = str.toLowerCase().indexOf(keyword.toLowerCase())
  if (idx === -1) return str.slice(0, 140)
  const start = Math.max(0, idx - 32)
  const end = Math.min(str.length, idx + keyword.length + 80)
  return (start > 0 ? '…' : '') + str.slice(start, end) + (end < str.length ? '…' : '')
}

export function createNovelService(options = {}) {
  const store = options.store ?? createNovelStore(options)
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  let discussionLlmRunner = typeof options.llmRunner === 'function' ? options.llmRunner : null
  const managedSkillListeners = new Set()
  function onManagedSkillsChanged(listener) {
    if (typeof listener !== 'function') return () => {}
    managedSkillListeners.add(listener)
    return () => managedSkillListeners.delete(listener)
  }
  async function notifyManagedSkillsChanged() {
    for (const listener of managedSkillListeners) {
      try {
        const result = listener()
        if (result && typeof result.catch === 'function') result.catch(() => {})
      } catch { /* listener failure must not break skill updates */ }
    }
  }
  async function getManagedSkillsForDsh() {
    const library = await store.readSkillLibrary()
    const out = []
    const used = new Set()
    for (const entry of library) {
      if (!entry || entry.enabled === false || !isNonEmptyString(entry.path)) continue
      let content
      try { content = await fs.readFile(entry.path, 'utf8') } catch { continue }
      const parsed = parseSkillFrontmatter(content)
      let name = isKebabSkillName(entry.dshName) ? entry.dshName : (isKebabSkillName(parsed.meta.name) ? parsed.meta.name : kebabFromText(entry.id, 'novel-skill'))
      if (!isKebabSkillName(name) || used.has(name)) continue
      const description = (isNonEmptyString(parsed.meta.description) ? parsed.meta.description.trim() : '') || (isNonEmptyString(entry.description) ? entry.description : `Managed skill: ${entry.name || entry.id}`)
      used.add(name)
      out.push({
        id: entry.id,
        name,
        displayName: entry.name || name,
        description,
        content: parsed.content,
        path: entry.path,
        resourceBase: { kind: 'directory', path: path.dirname(entry.path) },
        source: entry.source === 'github' ? 'custom' : (entry.source || 'custom'),
        provider: 'novel-engine',
        invocation: { modelInvocable: true, userInvocable: true },
      })
    }
    return out
  }

  async function requireBookExists(bookId) {
    const safeBookId = assertSafeId(bookId, 'bookId')
    const state = await store.readBookState(safeBookId)
    if (!state) {
      throw new DomainError('NOT_FOUND', `Book not found: ${safeBookId}`)
    }
    return { bookId: safeBookId, state }
  }

  async function assembleBookView(bookId) {
    const { state } = await requireBookExists(bookId)
    const [chapterIndex, recordsMap, memoryMd] = await Promise.all([
      store.readChapterIndex(bookId),
      store.readRecords(bookId),
      store.readMemoryMd(bookId),
    ])

    const allSummaries = Object.values(chapterIndex)
    const activeChapters = sortChapters(allSummaries.filter((ch) => !ch.deletedAt))
    const deletedChapters = allSummaries
      .filter((ch) => Boolean(ch.deletedAt))
      .sort((a, b) => String(b.deletedAt).localeCompare(String(a.deletedAt)))
    const records = Object.values(recordsMap).sort((a, b) => (
      String(a.type).localeCompare(String(b.type))
      || (a.volume ?? 0) - (b.volume ?? 0)
      || (a.order ?? 0) - (b.order ?? 0)
      || String(a.id).localeCompare(String(b.id))
    ))
    const totalWords = activeChapters.reduce((sum, ch) => sum + (ch.words ?? 0), 0)
    const unresolvedThreads = records.filter((r) => r.type === 'thread' && normalizeThreadStatus(r) !== 'resolved').length

    return {
      id: state.meta.id,
      meta: state.meta,
      revision: state.revision ?? 0,
      memoryRevision: state.memoryRevision ?? 0,
      stats: {
        chapters: activeChapters.length,
        words: totalWords,
        records: records.length,
        unresolvedThreads,
      },
      chapters: activeChapters,
      deletedChapters,
      records,
      memoryMd,
    }
  }

  async function syncLibraryEntry(bookId, state, chapterIndex) {
    await store.withLibraryLock(async () => {
      const lib = await store.readLibrary()
      const active = Object.values(chapterIndex || {}).filter((ch) => !ch.deletedAt)
      const words = active.reduce((sum, ch) => sum + (ch.words ?? 0), 0)
      lib.books[bookId] = {
        ...state.meta,
        chapters: active.length,
        words,
        revision: state.revision ?? 0,
      }
      await store.writeLibrary(lib)
    })
  }

  async function handleWorkbenchView(args, sessionId) {
    const lib = await store.readLibrary()
    const effectiveSessionId = args.sessionId ?? sessionId
    const focusedBookId = resolveFocusedBookId(lib, effectiveSessionId)
    const books = sortBooksList(lib.books)

    let targetBookId = null
    if (args.bookId === null) {
      targetBookId = null
    } else if (args.bookId !== undefined) {
      targetBookId = assertSafeId(args.bookId, 'bookId')
    } else {
      targetBookId = focusedBookId
    }

    let book = null
    if (targetBookId) {
      book = await assembleBookView(targetBookId)
    }

    return { books, focusedBookId, book }
  }

  async function handleBookCreate(args, actor, sessionId) {
    if (!isNonEmptyString(args.title)) {
      throw new DomainError('INVALID', 'title must be a non-empty string')
    }
    const genre = args.genre !== undefined ? String(args.genre).trim() : ''
    const summary = args.summary !== undefined ? String(args.summary).trim() : ''
    const effectiveSessionId = args.sessionId ?? sessionId

    const bookId = await store.withLibraryLock(async () => {
      if (actor?.requestId) {
        const cached = await store.getLibraryIdempotent(actor.requestId, 'book.create')
        if (cached) return cached.bookId
      }

      const id = uid('bk')
      const now = nowIso()
      const meta = {
        id,
        title: args.title.trim(),
        genre,
        summary,
        createdAt: now,
        updatedAt: now,
      }
      const state = { meta, revision: 0, memoryRevision: 0, updatedAt: now }
      await store.writeBookState(id, state)
      await store.writeMemoryMd(id, '')
      await store.writeChapterIndex(id, {})
      await store.writeRecords(id, {})
      await workflowHandlers.captureBookSnapshotLocked(id, { reason: 'init', actor: actorKind(actor) })

      const lib = await store.readLibrary()
      lib.books[id] = { ...meta, chapters: 0, words: 0, revision: 0 }
      const shouldFocus = args.focus === true || (args.focus !== false && !lib.focus.default)
      if (shouldFocus) {
        lib.focus.default = id
        if (effectiveSessionId) {
          lib.focus.sessions[effectiveSessionId] = id
        }
      }
      await store.writeLibrary(lib)
      if (actor?.requestId) {
        await store.setLibraryIdempotent(actor.requestId, 'book.create', { bookId: id })
      }
      return id
    })

    const book = await assembleBookView(bookId)
    return { book }
  }

  async function handleBookUpdate(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      if (args.title !== undefined) {
        if (!isNonEmptyString(args.title)) {
          throw new DomainError('INVALID', 'title must be a non-empty string')
        }
        state.meta.title = args.title.trim()
      }
      if (args.genre !== undefined) {
        if (typeof args.genre !== 'string') throw new DomainError('INVALID', 'genre must be a string')
        state.meta.genre = args.genre.trim()
      }
      if (args.summary !== undefined) {
        if (typeof args.summary !== 'string') throw new DomainError('INVALID', 'summary must be a string')
        state.meta.summary = args.summary.trim()
      }
      const now = nowIso()
      state.meta.updatedAt = now
      state.updatedAt = now
      state.revision = (state.revision ?? 0) + 1
      await store.writeBookState(bookId, state)
      const chapterIndex = await store.readChapterIndex(bookId)
      await syncLibraryEntry(bookId, state, chapterIndex)
    })
    const book = await assembleBookView(bookId)
    return { book }
  }

  async function handleBookDelete(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await store.withLibraryLock(async () => {
      const lib = await store.readLibrary()
      if (!lib.books[bookId]) {
        throw new DomainError('NOT_FOUND', `Book not found: ${bookId}`)
      }
      delete lib.books[bookId]
      if (lib.focus.default === bookId) {
        const remaining = sortBooksList(lib.books)
        lib.focus.default = remaining[0]?.id ?? null
      }
      for (const [sid, focused] of Object.entries(lib.focus.sessions)) {
        if (focused === bookId) {
          delete lib.focus.sessions[sid]
        }
      }
      await store.writeLibrary(lib)
    })
    await store.withBookLock(bookId, async () => {
      await store.deleteBookFiles(bookId)
    })
    return { deleted: true }
  }

  async function handleBookFocus(args, sessionId) {
    const effectiveSessionId = args.sessionId ?? sessionId
    const target = args.bookId === null || args.bookId === '' ? null : assertSafeId(args.bookId, 'bookId')
    const focusedBookId = await store.withLibraryLock(async () => {
      const lib = await store.readLibrary()
      if (target !== null && !lib.books[target]) {
        throw new DomainError('NOT_FOUND', `Book not found: ${target}`)
      }
      if (effectiveSessionId) {
        if (target === null) delete lib.focus.sessions[effectiveSessionId]
        else lib.focus.sessions[effectiveSessionId] = target
      }
      lib.focus.default = target
      await store.writeLibrary(lib)
      return target
    })
    return { focusedBookId }
  }

  async function handleBookExport(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const [allChapters, recordsMap, memoryMd, canvas, variablesRaw] = await Promise.all([
        store.readAllChapters(bookId),
        store.readRecords(bookId),
        store.readMemoryMd(bookId),
        store.readCanvas(bookId),
        store.readVariables(bookId),
      ])
      const variables = variablesRaw ? normalizeVariablesDocument(variablesRaw) : null
      const activeChapters = sortChapters(allChapters.filter((ch) => !ch.deletedAt)).map((ch) => ({
        id: ch.id,
        title: ch.title,
        volume: ch.volume,
        order: ch.order,
        text: ch.text,
        summary: ch.summary ?? '',
        notes: ch.notes ?? '',
        locked: Boolean(ch.locked),
        revision: ch.revision ?? 1,
        updatedAt: ch.updatedAt ?? null,
        updatedBy: ch.updatedBy ?? 'human',
      }))
      const records = Object.values(recordsMap).sort((a, b) => String(a.id).localeCompare(String(b.id)))
      const pkg = {
        format: 'novel-engine-book',
        formatVersion: 1,
        exportedAt: nowIso(),
        meta: {
          id: state.meta.id,
          title: state.meta.title,
          genre: state.meta.genre ?? '',
          summary: state.meta.summary ?? '',
        },
        revision: state.revision ?? 0,
        memoryMd,
        chapters: activeChapters,
        records,
        ...(canvas ? { canvas } : {}),
        ...(variables && variables.snapshots.length ? { variables: { ...variables, requests: {} } } : {}),
      }
      checkSecrets(pkg, 'SECRET')
      const checksum = sha256Hex(canonicalStringify(pkg))
      return { package: pkg, checksum }
    })
  }

  async function handleBookImport(args, actor) {
    const pkg = args.package
    if (!isPlainObject(pkg) || !isPlainObject(pkg.meta) || !isNonEmptyString(pkg.meta.title)) {
      throw new DomainError('INVALID', 'package must be a valid exported book object with meta.title')
    }
    if (!Array.isArray(pkg.chapters) || !Array.isArray(pkg.records)) {
      throw new DomainError('INVALID', 'package must include chapters and records arrays')
    }
    if (args.checksum !== undefined) {
      if (typeof args.checksum !== 'string' || !args.checksum.trim()) {
        throw new DomainError('INVALID', 'checksum must be a non-empty string when provided')
      }
      const expected = sha256Hex(canonicalStringify(pkg))
      if (expected !== args.checksum.trim()) {
        throw new DomainError('CHECKSUM', 'Package checksum mismatch')
      }
    }
    checkSecrets(pkg, 'SECRET')
    const importedCanvas = pkg.canvas !== undefined && pkg.canvas !== null
      ? normalizeCanvasDocumentForImport(pkg.canvas)
      : null
    const importedVariables = pkg.variables !== undefined && pkg.variables !== null
      ? normalizeVariablesDocument(pkg.variables, { forImport: true })
      : null

    // Validate all chapter and record IDs before writing anything
    const seenChapterIds = new Set()
    const normalizedChapters = pkg.chapters.map((raw, idx) => {
      if (!isPlainObject(raw)) throw new DomainError('INVALID', `chapters[${idx}] must be an object`)
      const id = assertSafeId(raw.id || `ch_${idx + 1}`, `chapters[${idx}].id`)
      if (seenChapterIds.has(id)) throw new DomainError('INVALID', `Duplicate chapter ID in package: ${id}`)
      seenChapterIds.add(id)
      const volume = raw.volume !== undefined ? normalizePositiveInt(raw.volume, 'volume') : 1
      const order = raw.order !== undefined ? normalizePositiveInt(raw.order, 'order') : idx + 1
      const now = nowIso()
      return {
        id,
        title: typeof raw.title === 'string' ? raw.title : `第${order}章`,
        volume,
        order,
        text: typeof raw.text === 'string' ? raw.text : '',
        summary: typeof raw.summary === 'string' ? raw.summary : '',
        notes: typeof raw.notes === 'string' ? raw.notes : '',
        locked: Boolean(raw.locked),
        revision: Number.isInteger(raw.revision) && raw.revision >= 1 ? raw.revision : 1,
        createdAt: raw.createdAt || now,
        updatedAt: raw.updatedAt || now,
        updatedBy: raw.updatedBy === 'agent' ? 'agent' : 'human',
        deletedAt: null,
      }
    })

    const seenRecordIds = new Set()
    const typePlugins = await store.readTypePlugins()
    const recordsMap = {}
    for (let i = 0; i < pkg.records.length; i += 1) {
      const raw = pkg.records[i]
      if (!isPlainObject(raw)) throw new DomainError('INVALID', `records[${i}] must be an object`)
      const id = assertSafeId(raw.id || `rec_${i + 1}`, `records[${i}].id`)
      if (seenRecordIds.has(id)) throw new DomainError('INVALID', `Duplicate record ID in package: ${id}`)
      seenRecordIds.add(id)
      if (!RECORD_TYPE_SET.has(raw.type) && !typePlugins[raw.type]) {
        throw new DomainError('INVALID', `Unsupported record type in package: ${String(raw.type)}`)
      }
      const now = nowIso()
      recordsMap[id] = {
        id,
        type: raw.type,
        title: typeof raw.title === 'string' ? raw.title : '',
        text: typeof raw.text === 'string' ? raw.text : '',
        fields: isPlainObject(raw.fields) ? { ...raw.fields } : {},
        refs: Array.isArray(raw.refs) ? normalizeRefs(raw.refs) : [],
        source: typeof raw.source === 'string' ? raw.source : null,
        quote: typeof raw.quote === 'string' ? raw.quote : null,
        enabled: raw.enabled === undefined ? true : Boolean(raw.enabled),
        resolved: Boolean(raw.resolved),
        ...(raw.volume !== undefined && raw.volume !== null ? { volume: normalizePositiveInt(raw.volume, 'volume') } : {}),
        ...(raw.order !== undefined && raw.order !== null ? { order: normalizeRecordOrder(raw.order, raw.type) } : {}),
        ...(raw.setup !== undefined && raw.setup !== null ? { setup: String(raw.setup) } : {}),
        ...(raw.goal !== undefined && raw.goal !== null ? { goal: String(raw.goal) } : {}),
        ...(raw.actual !== undefined && raw.actual !== null ? { actual: String(raw.actual) } : {}),
        revision: Number.isInteger(raw.revision) && raw.revision >= 1 ? raw.revision : 1,
        createdAt: raw.createdAt || now,
        updatedAt: raw.updatedAt || now,
        updatedBy: raw.updatedBy === 'agent' ? 'agent' : 'human',
      }
    }

    const bookId = await store.withLibraryLock(async () => {
      if (actor?.requestId) {
        const cached = await store.getLibraryIdempotent(actor.requestId, 'book.import')
        if (cached) return cached.bookId
      }

      const id = uid('bk')
      const now = nowIso()
      const meta = {
        id,
        title: pkg.meta.title.trim(),
        genre: typeof pkg.meta.genre === 'string' ? pkg.meta.genre.trim() : '',
        summary: typeof pkg.meta.summary === 'string' ? pkg.meta.summary.trim() : '',
        createdAt: now,
        updatedAt: now,
      }
      const state = {
        meta,
        revision: Number.isInteger(pkg.revision) && pkg.revision >= 0 ? pkg.revision : 1,
        memoryRevision: pkg.memoryMd ? 1 : 0,
        updatedAt: now,
      }
      const chapterIndex = {}
      await store.writeBookState(id, state)
      await store.writeMemoryMd(id, typeof pkg.memoryMd === 'string' ? pkg.memoryMd : '')
      for (const ch of normalizedChapters) {
        await store.writeChapter(id, ch)
        chapterIndex[ch.id] = chapterSummary(ch)
      }
      await store.writeChapterIndex(id, chapterIndex)
      await store.writeRecords(id, recordsMap)
      if (importedCanvas) await store.writeCanvas(id, importedCanvas)
      if (importedVariables) await store.writeVariables(id, importedVariables)

      const totalWords = normalizedChapters.reduce((sum, ch) => sum + countWords(ch.text), 0)
      const lib = await store.readLibrary()
      lib.books[id] = {
        ...meta,
        chapters: normalizedChapters.length,
        words: totalWords,
        revision: state.revision,
      }
      if (!lib.focus.default) {
        lib.focus.default = id
      }
      await store.writeLibrary(lib)
      if (actor?.requestId) {
        await store.setLibraryIdempotent(actor.requestId, 'book.import', { bookId: id })
      }
      return id
    })

    const book = await assembleBookView(bookId)
    return { book }
  }

  async function handleChapterGet(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const chapterId = assertSafeId(args.chapterId, 'chapterId')
    await requireBookExists(bookId)
    const chapter = await store.readChapter(bookId, chapterId)
    if (!chapter) {
      throw new DomainError('NOT_FOUND', `Chapter not found: ${chapterId}`)
    }
    return { chapter }
  }

  async function handleChapterSave(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      if (actor?.requestId) {
        const cached = await store.getBookIdempotent(bookId, actor.requestId, 'chapter.save')
        if (cached) return cached
      }

      const chapterIndex = await store.readChapterIndex(bookId)
      const requestedId = args.chapterId !== undefined && args.chapterId !== null && args.chapterId !== ''
        ? assertSafeId(args.chapterId, 'chapterId')
        : null
      const existing = requestedId ? await store.readChapter(bookId, requestedId) : null
      const now = nowIso()
      const who = actorKind(actor)
      let chapter

      if (!existing) {
        if (args.expectedRevision !== undefined && args.expectedRevision !== 0 && !args.force) {
          throw new DomainError('CONFLICT', 'Chapter does not exist for expectedRevision', { current: null })
        }
        const id = requestedId || uid('ch')
        const volume = args.volume !== undefined ? normalizePositiveInt(args.volume, 'volume') : 1
        const activeInVol = Object.values(chapterIndex).filter((c) => !c.deletedAt && (c.volume ?? 1) === volume)
        const maxOrder = activeInVol.reduce((max, c) => Math.max(max, c.order ?? 0), 0)
        const order = args.order !== undefined ? normalizePositiveInt(args.order, 'order') : maxOrder + 1
        const text = applyTextMode('', { text: args.text ?? '', mode: args.mode ?? 'replace', span: args.span })
        const title = args.title !== undefined ? String(args.title).trim() : `第${order}章`
        const summary = args.summary !== undefined ? String(args.summary) : ''
        const notes = args.notes !== undefined ? String(args.notes) : ''

        chapter = {
          id,
          title,
          volume,
          order,
          text,
          summary,
          notes,
          locked: false,
          revision: 1,
          createdAt: now,
          updatedAt: now,
          updatedBy: who,
          deletedAt: null,
        }
      } else {
        if (existing.deletedAt) {
          throw new DomainError('DELETED', `Chapter ${existing.id} is in recycle bin; restore it before editing`)
        }
        if (existing.locked && !args.force) {
          throw new DomainError('LOCKED', `Chapter ${existing.id} is locked`, { chapterId: existing.id, locked: true })
        }
        if (Array.isArray(existing.protectedSpans) && existing.protectedSpans.length > 0 && !(args.overrideProtected === true && isAuthorConfirmed(actor))) {
          const overlap = checkProtectedSpanOverlap(existing.text, existing.protectedSpans, {
            text: args.text,
            mode: args.mode ?? 'replace',
            span: args.span,
          })
          if (overlap) {
            throw new DomainError('PROTECTED_SPAN', `Edit overlaps protected handwritten span [${overlap.start}, ${overlap.end}] in chapter ${existing.id}`, {
              chapterId: existing.id,
              span: overlap,
            })
          }
        }
        if (args.expectedRevision !== undefined && args.expectedRevision !== existing.revision && !args.force) {
          throw new DomainError('CONFLICT', `Chapter revision mismatch (expected ${args.expectedRevision}, actual ${existing.revision})`, {
            current: existing,
          })
        }

        // Snapshot previous version BEFORE updating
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

        const nextText = applyTextMode(existing.text, {
          text: args.text,
          mode: args.mode ?? 'replace',
          span: args.span,
        })
        const nextProtectedSpans = args.text !== undefined && Array.isArray(existing.protectedSpans) && existing.protectedSpans.length > 0
          ? shiftProtectedSpans(existing.text, existing.protectedSpans, {
            text: args.text,
            mode: args.mode ?? 'replace',
            span: args.span,
          })
          : existing.protectedSpans
        const nextVolume = args.volume !== undefined ? normalizePositiveInt(args.volume, 'volume') : existing.volume
        const nextOrder = args.order !== undefined ? normalizePositiveInt(args.order, 'order') : existing.order
        const nextTitle = args.title !== undefined ? String(args.title).trim() : existing.title
        const nextSummary = args.summary !== undefined ? String(args.summary) : (existing.summary ?? '')
        const nextNotes = args.notes !== undefined ? String(args.notes) : (existing.notes ?? '')

        chapter = {
          ...existing,
          title: nextTitle,
          volume: nextVolume,
          order: nextOrder,
          text: nextText,
          ...(nextProtectedSpans !== undefined ? { protectedSpans: nextProtectedSpans } : {}),
          summary: nextSummary,
          notes: nextNotes,
          revision: existing.revision + 1,
          updatedAt: now,
          updatedBy: who,
        }
      }

      await store.writeChapter(bookId, chapter)
      chapterIndex[chapter.id] = chapterSummary(chapter)
      await store.writeChapterIndex(bookId, chapterIndex)

      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      await syncLibraryEntry(bookId, state, chapterIndex)

      const result = { chapter }
      if (actor?.requestId) {
        await store.setBookIdempotent(bookId, actor.requestId, 'chapter.save', result)
      }
      return result
    })
  }

  async function handleChapterReorder(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (!Array.isArray(args.order) || args.order.length === 0) {
      throw new DomainError('INVALID', 'order must be a non-empty array of { id, volume, order }')
    }
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const chapterIndex = await store.readChapterIndex(bookId)
      const updates = new Map()
      for (let i = 0; i < args.order.length; i += 1) {
        const entry = args.order[i]
        if (!isPlainObject(entry)) {
          throw new DomainError('INVALID', `order[${i}] must be an object`)
        }
        const id = assertSafeId(entry.id, `order[${i}].id`)
        if (updates.has(id)) {
          throw new DomainError('INVALID', `Duplicate chapter ID in reorder: ${id}`)
        }
        const idxItem = chapterIndex[id]
        if (!idxItem || idxItem.deletedAt) {
          throw new DomainError('NOT_FOUND', `Active chapter not found: ${id}`)
        }
        const volume = entry.volume !== undefined
          ? normalizePositiveInt(entry.volume, `order[${i}].volume`)
          : (idxItem.volume ?? 1)
        const order = normalizePositiveInt(entry.order, `order[${i}].order`)
        updates.set(id, { volume, order })
      }

      // Check for duplicate (volume, order) across all active chapters after applying updates
      const slots = new Set()
      for (const item of Object.values(chapterIndex)) {
        if (item.deletedAt) continue
        const target = updates.get(item.id)
        const vol = target ? target.volume : (item.volume ?? 1)
        const ord = target ? target.order : item.order
        const slotKey = `${vol}:${ord}`
        if (slots.has(slotKey)) {
          throw new DomainError('ORDER', `Duplicate chapter slot (volume ${vol}, order ${ord})`)
        }
        slots.add(slotKey)
      }

      const now = nowIso()
      const who = actorKind(actor)
      for (const [id, { volume, order }] of updates.entries()) {
        const ch = await store.readChapter(bookId, id)
        if (!ch) continue
        const moved = (ch.volume ?? 1) !== volume || (ch.order ?? 1) !== order
        const updated = {
          ...ch,
          volume,
          order,
          ...(moved ? { revision: (ch.revision ?? 1) + 1 } : {}),
          updatedAt: now,
          updatedBy: who,
        }
        await store.writeChapter(bookId, updated)
        chapterIndex[id] = chapterSummary(updated)
      }

      await store.writeChapterIndex(bookId, chapterIndex)
      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      await syncLibraryEntry(bookId, state, chapterIndex)

      const chapters = sortChapters(Object.values(chapterIndex).filter((c) => !c.deletedAt))
      return { chapters }
    })
  }

  async function handleChapterLock(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const chapterId = assertSafeId(args.chapterId, 'chapterId')
    if (typeof args.locked !== 'boolean') {
      throw new DomainError('INVALID', 'locked must be a boolean')
    }
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const existing = await store.readChapter(bookId, chapterId)
      if (!existing) {
        throw new DomainError('NOT_FOUND', `Chapter not found: ${chapterId}`)
      }
      const now = nowIso()
      const chapter = {
        ...existing,
        locked: args.locked,
        revision: existing.revision + 1,
        updatedAt: now,
        updatedBy: actorKind(actor),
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

  async function handleChapterDelete(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const chapterId = assertSafeId(args.chapterId, 'chapterId')
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const existing = await store.readChapter(bookId, chapterId)
      if (!existing) {
        throw new DomainError('NOT_FOUND', `Chapter not found: ${chapterId}`)
      }
      if (existing.locked && !(args.force && isAuthorConfirmed(actor))) {
        throw new DomainError('LOCKED', `Chapter ${existing.id} is locked`, { chapterId: existing.id, locked: true })
      }
      const [allChapters, recordsMap] = await Promise.all([
        store.readAllChapters(bookId),
        store.readRecords(bookId),
      ])
      const impact = computeImpactPreview({
        bookId,
        revision: state.revision ?? 0,
        ids: [chapterId],
        chapters: allChapters,
        records: Object.values(recordsMap),
      })
      if (args.previewDigest !== undefined && args.previewDigest !== null) {
        if (String(args.previewDigest).trim() !== impact.previewDigest) {
          throw new DomainError('STALE_PREVIEW', 'Impact preview digest is stale; recompute impact.preview before deleting chapter', {
            expectedDigest: impact.previewDigest,
            baseline: state.revision ?? 0,
          })
        }
      }
      const now = nowIso()
      const deleted = {
        ...existing,
        deletedAt: existing.deletedAt || now,
        updatedAt: now,
        updatedBy: actorKind(actor),
      }
      await store.writeChapter(bookId, deleted)
      const chapterIndex = await store.readChapterIndex(bookId)
      chapterIndex[chapterId] = chapterSummary(deleted)
      await store.writeChapterIndex(bookId, chapterIndex)

      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      await syncLibraryEntry(bookId, state, chapterIndex)
      return { deleted: true, affected: impact.affected.filter((a) => a.id !== chapterId) }
    })
  }

  async function handleChapterRestore(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const chapterId = assertSafeId(args.chapterId, 'chapterId')
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const existing = await store.readChapter(bookId, chapterId)
      if (!existing) {
        throw new DomainError('NOT_FOUND', `Chapter not found: ${chapterId}`)
      }
      const now = nowIso()
      const chapter = {
        ...existing,
        deletedAt: null,
        updatedAt: now,
        updatedBy: actorKind(actor),
      }
      await store.writeChapter(bookId, chapter)
      const chapterIndex = await store.readChapterIndex(bookId)
      chapterIndex[chapterId] = chapterSummary(chapter)
      await store.writeChapterIndex(bookId, chapterIndex)

      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      await syncLibraryEntry(bookId, state, chapterIndex)
      return { chapter }
    })
  }

  async function handleChapterHistory(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const chapterId = assertSafeId(args.chapterId, 'chapterId')
    await requireBookExists(bookId)
    const chapter = await store.readChapter(bookId, chapterId)
    if (!chapter) {
      throw new DomainError('NOT_FOUND', `Chapter not found: ${chapterId}`)
    }
    const revisions = await store.readChapterHistory(bookId, chapterId)
    return { revisions }
  }

  async function handleChapterRollback(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const chapterId = assertSafeId(args.chapterId, 'chapterId')
    const revId = assertSafeId(args.revId, 'revId')
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const existing = await store.readChapter(bookId, chapterId)
      if (!existing) {
        throw new DomainError('NOT_FOUND', `Chapter not found: ${chapterId}`)
      }
      const revisions = await store.readChapterHistory(bookId, chapterId)
      const target = revisions.find((r) => r.revId === revId)
      if (!target) {
        throw new DomainError('NOT_FOUND', `Revision not found: ${revId}`)
      }

      const now = nowIso()
      // Snapshot current before restoring target rev
      await store.appendChapterHistory(bookId, chapterId, {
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
        title: target.title ?? existing.title,
        text: target.text ?? '',
        summary: target.summary ?? existing.summary ?? '',
        notes: target.notes !== undefined ? target.notes : (existing.notes ?? ''),
        deletedAt: null,
        revision: existing.revision + 1,
        updatedAt: now,
        updatedBy: actorKind(actor),
      }
      await store.writeChapter(bookId, chapter)
      const chapterIndex = await store.readChapterIndex(bookId)
      chapterIndex[chapterId] = chapterSummary(chapter)
      await store.writeChapterIndex(bookId, chapterIndex)

      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      await syncLibraryEntry(bookId, state, chapterIndex)
      return { chapter }
    })
  }

  async function handleRecordSave(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const run = async () => {
      const { state } = await requireBookExists(bookId)
      if (actor?.requestId) {
        const cached = await store.getBookIdempotent(bookId, actor.requestId, 'record.save')
        if (cached) return cached
      }

      const recordsMap = await store.readRecords(bookId)
      const requestedId = args.id !== undefined && args.id !== null && args.id !== ''
        ? assertSafeId(args.id, 'id')
        : null
      const existing = requestedId ? recordsMap[requestedId] : null
      const now = nowIso()
      const who = actorKind(actor)

      // Collect any extra structured fields passed at top level cleanly into fields
      const extraFields = {}
      for (const k of TOP_LEVEL_FIELD_KEYS) {
        if (args[k] !== undefined) extraFields[k] = args[k]
      }
      if (args.fields !== undefined && !isPlainObject(args.fields)) {
        throw new DomainError('INVALID', 'fields must be a plain object')
      }

      const syncThreadStatus = (rec, hasExplicitStatus, hasExplicitResolved) => {
        if (rec.type !== 'thread') return
        if (!isPlainObject(rec.fields)) rec.fields = {}
        if (hasExplicitStatus && !hasExplicitResolved) {
          rec.resolved = rec.fields.status === 'resolved'
        } else if (hasExplicitResolved && !hasExplicitStatus) {
          if (rec.resolved === true) {
            rec.fields.status = 'resolved'
          } else if (rec.fields.status === 'resolved') {
            rec.fields.status = 'planted'
          }
        } else if (hasExplicitStatus && hasExplicitResolved) {
          if (rec.fields.status === 'resolved') {
            rec.resolved = true
          } else if (rec.resolved === true) {
            rec.fields.status = 'resolved'
          } else {
            rec.resolved = false
          }
        } else if (rec.resolved === true || rec.fields.status === 'resolved') {
          rec.resolved = true
          rec.fields.status = 'resolved'
        }
      }

      const statusExplicit = (args.fields !== undefined && Object.prototype.hasOwnProperty.call(args.fields, 'status'))
        || args.status !== undefined
      const resolvedExplicit = args.resolved !== undefined
      const typePlugins = await store.readTypePlugins()

      if (existing && args.previewDigest !== undefined && args.previewDigest !== null) {
        const allChapters = await store.readAllChapters(bookId)
        const impact = computeImpactPreview({
          bookId,
          revision: state.revision ?? 0,
          ids: [existing.id],
          chapters: allChapters,
          records: Object.values(recordsMap),
        })
        if (String(args.previewDigest).trim() !== impact.previewDigest) {
          throw new DomainError('STALE_PREVIEW', 'Impact preview digest is stale; recompute impact.preview before editing record', {
            expectedDigest: impact.previewDigest,
            baseline: state.revision ?? 0,
          })
        }
      }

      let record
      if (!existing) {
        let customPlugin = null
        if (!RECORD_TYPE_SET.has(args.type)) {
          customPlugin = typePlugins[args.type] || null
          if (!customPlugin) {
            throw new DomainError('INVALID', `Unsupported record type: ${String(args.type)}`)
          }
          if (!customPlugin.enabled) {
            throw new DomainError('PLUGIN_DISABLED', `Custom type plugin is disabled: ${String(args.type)}`)
          }
        }
        if (args.expectedRevision !== undefined && args.expectedRevision !== 0 && !args.force) {
          throw new DomainError('CONFLICT', 'Record does not exist for expectedRevision', { current: null })
        }
        const mergedCreateFields = { ...extraFields, ...(args.fields || {}) }
        if (customPlugin) {
          validateCustomRecordFields(customPlugin, mergedCreateFields)
        }
        const id = requestedId || uid(args.type.slice(0, 3))
        const refs = normalizeRefs(args.refs) ?? []
        record = {
          id,
          type: args.type,
          title: args.title !== undefined ? String(args.title).trim() : '',
          text: args.text !== undefined ? String(args.text) : '',
          fields: mergedCreateFields,
          refs,
          source: args.source !== undefined && args.source !== null && args.source !== '' ? String(args.source) : null,
          quote: args.quote !== undefined && args.quote !== null ? String(args.quote) : null,
          enabled: args.enabled !== undefined ? Boolean(args.enabled) : true,
          resolved: args.resolved !== undefined ? Boolean(args.resolved) : false,
          ...(args.volume !== undefined && args.volume !== null ? { volume: normalizePositiveInt(args.volume, 'volume') } : {}),
          ...(args.order !== undefined && args.order !== null ? { order: normalizeRecordOrder(args.order, args.type) } : {}),
          ...(args.setup !== undefined && args.setup !== null && args.setup !== '' ? { setup: String(args.setup) } : {}),
          ...(args.goal !== undefined && args.goal !== null && args.goal !== '' ? { goal: String(args.goal) } : {}),
          ...(args.actual !== undefined && args.actual !== null && args.actual !== '' ? { actual: String(args.actual) } : {}),
          revision: 1,
          createdAt: now,
          updatedAt: now,
          updatedBy: who,
        }
        syncThreadStatus(record, statusExplicit, resolvedExplicit)
      } else {
        if (args.type !== undefined && args.type !== existing.type) {
          throw new DomainError('TYPE', `Cannot change record type from ${existing.type} to ${args.type}`)
        }
        if (args.expectedRevision !== undefined && args.expectedRevision !== existing.revision && !args.force) {
          throw new DomainError('CONFLICT', `Record revision mismatch (expected ${args.expectedRevision}, actual ${existing.revision})`, {
            current: existing,
          })
        }

        const mergedFields = {
          ...(isPlainObject(existing.fields) ? existing.fields : {}),
          ...extraFields,
          ...(args.fields || {}),
        }
        if (!RECORD_TYPE_SET.has(existing.type)) {
          const customPlugin = typePlugins[existing.type]
          if (customPlugin && !customPlugin.enabled) {
            throw new DomainError('PLUGIN_DISABLED', `Custom type plugin is disabled: ${existing.type}`)
          }
          if (customPlugin) {
            validateCustomRecordFields(customPlugin, mergedFields)
          }
        }

        // Snapshot previous version before updating
        await store.appendRecordHistory(bookId, existing.id, {
          revId: uid('rev'),
          revision: existing.revision,
          savedAt: now,
          actor: existing.updatedBy || 'human',
          title: existing.title,
          text: existing.text,
          snapshot: structuredClone(existing),
        })

        record = {
          ...existing,
          title: args.title !== undefined ? String(args.title).trim() : existing.title,
          text: args.text !== undefined ? String(args.text) : existing.text,
          fields: mergedFields,
          refs: args.refs !== undefined ? normalizeRefs(args.refs) : existing.refs,
          source: args.source !== undefined
            ? (args.source === null || args.source === '' ? null : String(args.source))
            : existing.source,
          quote: args.quote !== undefined ? (args.quote === null ? null : String(args.quote)) : existing.quote,
          enabled: args.enabled !== undefined ? Boolean(args.enabled) : existing.enabled,
          resolved: args.resolved !== undefined ? Boolean(args.resolved) : existing.resolved,
          revision: existing.revision + 1,
          updatedAt: now,
          updatedBy: who,
        }
        syncThreadStatus(record, statusExplicit, resolvedExplicit)

        if (args.volume !== undefined) {
          if (args.volume === null) delete record.volume
          else record.volume = normalizePositiveInt(args.volume, 'volume')
        }
        if (args.order !== undefined) {
          if (args.order === null) delete record.order
          else record.order = normalizeRecordOrder(args.order, record.type)
        }
        for (const field of ['setup', 'goal', 'actual']) {
          if (args[field] !== undefined) {
            if (args[field] === null || args[field] === '') {
              delete record[field]
              if (isPlainObject(record.fields)) delete record.fields[field]
            } else {
              record[field] = String(args[field])
            }
          }
        }
      }

      recordsMap[record.id] = record
      await store.writeRecords(bookId, recordsMap)

      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      const chapterIndex = await store.readChapterIndex(bookId)
      await syncLibraryEntry(bookId, state, chapterIndex)

      const result = { record }
      if (actor?.requestId) {
        await store.setBookIdempotent(bookId, actor.requestId, 'record.save', result)
      }
      return result
    }
    if (actor?.__internalBookLock === bookId) return run()
    return store.withBookLock(bookId, run)
  }

  async function handleRecordDelete(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const id = assertSafeId(args.id, 'id')
    const run = async () => {
      const { state } = await requireBookExists(bookId)
      const [allChapters, recordsMap] = await Promise.all([
        store.readAllChapters(bookId),
        store.readRecords(bookId),
      ])
      const existing = recordsMap[id]
      if (!existing) {
        throw new DomainError('NOT_FOUND', `Record not found: ${id}`)
      }
      const impact = computeImpactPreview({
        bookId,
        revision: state.revision ?? 0,
        ids: [id],
        chapters: allChapters,
        records: Object.values(recordsMap),
      })
      if (args.previewDigest !== undefined && args.previewDigest !== null) {
        if (String(args.previewDigest).trim() !== impact.previewDigest) {
          throw new DomainError('STALE_PREVIEW', 'Impact preview digest is stale; recompute impact.preview before deleting record', {
            expectedDigest: impact.previewDigest,
            baseline: state.revision ?? 0,
          })
        }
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
      delete recordsMap[id]
      await store.writeRecords(bookId, recordsMap)

      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      const chapterIndex = await store.readChapterIndex(bookId)
      await syncLibraryEntry(bookId, state, chapterIndex)
      return { deleted: true, affected: impact.affected }
    }
    if (actor?.__internalBookLock === bookId) return run()
    return store.withBookLock(bookId, run)
  }

  async function handleRecordHistory(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const id = assertSafeId(args.id, 'id')
    await requireBookExists(bookId)
    const revisions = await store.readRecordHistory(bookId, id)
    return { revisions }
  }

  async function handleRecordRollback(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const id = assertSafeId(args.id, 'id')
    const revId = assertSafeId(args.revId, 'revId')
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const revisions = await store.readRecordHistory(bookId, id)
      const target = revisions.find((r) => r.revId === revId)
      if (!target || !target.snapshot) {
        throw new DomainError('NOT_FOUND', `Record revision not found: ${revId}`)
      }
      const recordsMap = await store.readRecords(bookId)
      const existing = recordsMap[id]
      const now = nowIso()
      if (existing) {
        await store.appendRecordHistory(bookId, id, {
          revId: uid('rev'),
          revision: existing.revision,
          savedAt: now,
          actor: existing.updatedBy || 'human',
          title: existing.title,
          text: existing.text,
          snapshot: structuredClone(existing),
        })
      }

      const restored = {
        ...structuredClone(target.snapshot),
        id,
        revision: (existing?.revision ?? target.revision ?? 1) + 1,
        updatedAt: now,
        updatedBy: actorKind(actor),
      }
      recordsMap[id] = restored
      await store.writeRecords(bookId, recordsMap)

      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      const chapterIndex = await store.readChapterIndex(bookId)
      await syncLibraryEntry(bookId, state, chapterIndex)
      return { record: restored }
    })
  }

  async function handleMemorySaveMd(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (typeof args.text !== 'string') {
      throw new DomainError('INVALID', 'text must be a string')
    }
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      if (actor?.requestId) {
        const cached = await store.getBookIdempotent(bookId, actor.requestId, 'memory.saveMd')
        if (cached) return cached
      }
      const currentMd = await store.readMemoryMd(bookId)
      const currentRev = state.memoryRevision ?? 0
      if (args.expectedRevision !== undefined && args.expectedRevision !== currentRev && !args.force) {
        throw new DomainError('CONFLICT', `memory.md revision mismatch (expected ${args.expectedRevision}, actual ${currentRev})`, {
          current: { memoryMd: currentMd, revision: currentRev },
        })
      }

      const now = nowIso()
      if (currentRev > 0 || currentMd.length > 0) {
        await store.appendMemoryHistory(bookId, {
          revId: uid('rev'),
          revision: currentRev,
          savedAt: now,
          actor: state.memoryUpdatedBy || 'human',
          text: currentMd,
        })
      }

      await store.writeMemoryMd(bookId, args.text)
      state.memoryRevision = currentRev + 1
      state.memoryUpdatedBy = actorKind(actor)
      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)

      const result = { memoryMd: args.text, revision: state.memoryRevision }
      if (actor?.requestId) {
        await store.setBookIdempotent(bookId, actor.requestId, 'memory.saveMd', result)
      }
      return result
    })
  }

  async function loadBookContentAtVersion(bookId, version) {
    if (version === undefined || version === null || version === '' || version === 'official') {
      const { state } = await requireBookExists(bookId)
      const [allChapters, recordsMap, memoryMd] = await Promise.all([
        store.readAllChapters(bookId),
        store.readRecords(bookId),
        store.readMemoryMd(bookId),
      ])
      return {
        version: 'official',
        meta: state.meta,
        chapters: allChapters,
        records: Object.values(recordsMap),
        memoryMd,
      }
    }
    const verNum = normalizePositiveInt(Number(version), 'version')
    await requireBookExists(bookId)
    const snapshots = await store.readSnapshots(bookId)
    const snap = snapshots.find((s) => s.version === verNum)
    if (!snap) {
      throw new DomainError('NOT_FOUND', `Book snapshot version not found: ${verNum}`)
    }
    return {
      version: verNum,
      meta: snap.meta,
      chapters: Array.isArray(snap.chapters) ? snap.chapters : [],
      records: Array.isArray(snap.records) ? snap.records : [],
      memoryMd: typeof snap.memoryMd === 'string' ? snap.memoryMd : '',
    }
  }

  async function handleSearchQuery(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const budget = args.budget !== undefined && args.budget !== null
      ? normalizePositiveInt(args.budget, 'budget')
      : null
    const loaded = await loadBookContentAtVersion(bookId, args.version)
    const keyword = typeof args.keyword === 'string' ? args.keyword.trim() : ''
    const kwLower = keyword.toLowerCase()
    const targetId = typeof args.id === 'string' && args.id.trim() ? args.id.trim() : null
    const targetType = typeof args.type === 'string' && args.type.trim() ? args.type.trim() : null

    const matched = []
    if (!targetType || targetType === 'chapter') {
      const activeChapters = sortChapters(loaded.chapters.filter((ch) => !ch.deletedAt))
      for (const ch of activeChapters) {
        if (targetId && ch.id !== targetId) continue
        if (kwLower) {
          const hay = `${ch.id}\n${ch.title}\n${ch.summary || ''}\n${ch.notes || ''}\n${ch.text || ''}`.toLowerCase()
          if (!hay.includes(kwLower)) continue
        }
        matched.push({
          id: ch.id,
          kind: 'chapter',
          type: 'chapter',
          title: ch.title,
          volume: ch.volume,
          order: ch.order,
          snippet: buildSnippet(ch.text || ch.summary || ch.title, keyword),
          revision: ch.revision,
        })
      }
    }

    if (!targetType || targetType !== 'chapter') {
      for (const rec of loaded.records) {
        if (targetId && rec.id !== targetId) continue
        if (targetType && rec.type !== targetType) continue
        if (kwLower) {
          const hay = `${rec.id}\n${rec.type}\n${rec.title || ''}\n${rec.text || ''}\n${rec.quote || ''}\n${JSON.stringify(rec.fields || {})}`.toLowerCase()
          if (!hay.includes(kwLower)) continue
        }
        matched.push({
          id: rec.id,
          kind: 'record',
          type: rec.type,
          title: rec.title || rec.id,
          snippet: buildSnippet(rec.text || rec.quote || rec.title, keyword),
          source: rec.source || null,
          revision: rec.revision,
        })
      }
    }

    const results = []
    const sources = []
    const omitted = []
    let usedChars = 0
    for (const item of matched) {
      const itemCost = (item.title?.length || 0) + (item.snippet?.length || 0) + 16
      if (budget !== null && usedChars + itemCost > budget) {
        omitted.push(item.id)
        continue
      }
      usedChars += itemCost
      results.push(item)
      sources.push(item.id)
    }

    return {
      results,
      sources,
      omitted,
      budget,
      version: loaded.version,
    }
  }

  async function handleReviewRun(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const chapterId = args.chapterId !== undefined && args.chapterId !== null && args.chapterId !== ''
      ? assertSafeId(args.chapterId, 'chapterId')
      : undefined
    const [allChapters, recordsMap, aiFindings, globalStyles] = await Promise.all([
      store.readAllChapters(bookId),
      store.readRecords(bookId),
      store.readAiFindings(bookId),
      store.readGlobalStyles(),
    ])
    if (isNonEmptyString(args.draftId)) {
      const draftId = assertSafeId(args.draftId.trim(), 'draftId')
      const drafts = await store.readDrafts(bookId)
      const draft = drafts.find((d) => d.id === draftId)
      if (!draft) throw new DomainError('NOT_FOUND', `Draft not found: ${draftId}`)
      const chaptersMap = new Map(allChapters.map((c) => [c.id, structuredClone(c)]))
      const simRecords = structuredClone(recordsMap)
      for (const chg of draft.changes) {
        if (chg.targetType === 'chapter') {
          const cur = chaptersMap.get(chg.targetId)
          if (chg.op === 'delete') {
            if (cur) cur.deletedAt = nowIso()
          } else {
            const nextText = chg.payload.text !== undefined
              ? applyTextMode(cur?.text ?? '', { text: chg.payload.text, mode: chg.payload.mode ?? 'replace', span: chg.payload.span })
              : (cur?.text ?? '')
            chaptersMap.set(chg.targetId, {
              ...(cur || { id: chg.targetId, title: chg.payload.title || chg.targetId, volume: chg.payload.volume ?? 1, order: chg.payload.order ?? 1, deletedAt: null }),
              ...(chg.payload.title !== undefined ? { title: chg.payload.title } : {}),
              text: nextText,
              deletedAt: null,
            })
          }
        } else if (chg.targetType === 'record') {
          if (chg.op === 'delete') {
            delete simRecords[chg.targetId]
          } else {
            const cur = simRecords[chg.targetId] || { id: chg.targetId, type: chg.payload.recordType, title: '', text: '', fields: {}, refs: [], enabled: true, resolved: false }
            simRecords[chg.targetId] = {
              ...cur,
              ...(chg.payload.title !== undefined ? { title: chg.payload.title } : {}),
              ...(chg.payload.text !== undefined ? { text: chg.payload.text } : {}),
              fields: { ...(cur.fields || {}), ...(chg.payload.fields || {}) },
              ...(chg.payload.refs !== undefined ? { refs: chg.payload.refs } : {}),
              ...(chg.payload.source !== undefined ? { source: chg.payload.source } : {}),
              ...(chg.payload.quote !== undefined ? { quote: chg.payload.quote } : {}),
            }
          }
        }
      }
      return {
        draftId,
        ...runReview({
          chapters: [...chaptersMap.values()],
          records: Object.values(simRecords),
          chapterId,
          aiFindings,
          globalStyles,
          candidateMode: true,
        }),
      }
    }
    if (chapterId && !allChapters.some((ch) => ch.id === chapterId && !ch.deletedAt)) {
      throw new DomainError('NOT_FOUND', `Active chapter not found: ${chapterId}`)
    }
    return runReview({
      chapters: allChapters,
      records: Object.values(recordsMap),
      chapterId,
      aiFindings,
      globalStyles,
    })
  }

  async function handleReviewSaveFindings(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (!Array.isArray(args.findings)) {
      throw new DomainError('INVALID', 'findings must be an array')
    }
    const replaceOpen = Boolean(args.replaceOpen)
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      if (actor?.requestId) {
        const cached = await store.getBookIdempotent(bookId, actor.requestId, 'review.saveFindings')
        if (cached) return cached
      }

      const now = nowIso()
      const who = actorKind(actor)
      const normalized = args.findings.map((raw, idx) => {
        if (!isPlainObject(raw)) {
          throw new DomainError('INVALID', `findings[${idx}] must be an object`)
        }
        if (!isNonEmptyString(raw.message)) {
          throw new DomainError('INVALID', `findings[${idx}].message must be a non-empty string`)
        }
        const category = raw.category === undefined || raw.category === null || raw.category === ''
          ? 'plot'
          : String(raw.category).trim()
        if (!REVIEW_CATEGORIES.includes(category)) {
          throw new DomainError('INVALID', `findings[${idx}].category must be one of ${REVIEW_CATEGORIES.join(', ')}`)
        }
        const severity = raw.severity === undefined || raw.severity === null || raw.severity === ''
          ? 'warning'
          : String(raw.severity).trim()
        if (!['error', 'warning', 'info'].includes(severity)) {
          throw new DomainError('INVALID', `findings[${idx}].severity must be error, warning, or info`)
        }
        const id = isNonEmptyString(raw.id) ? assertSafeId(raw.id.trim(), `findings[${idx}].id`) : uid('fnd')
        const chapterIdVal = isNonEmptyString(raw.chapterId) ? raw.chapterId.trim() : null
        const recordIdVal = isNonEmptyString(raw.recordId) ? raw.recordId.trim() : null
        const quoteVal = typeof raw.quote === 'string' && raw.quote.trim() ? raw.quote.trim() : null
        const grounded = Boolean(recordIdVal || (chapterIdVal && quoteVal))
        const verified = raw.verified !== undefined ? Boolean(raw.verified) : grounded
        return {
          id,
          category,
          severity,
          code: isNonEmptyString(raw.code) ? raw.code.trim() : 'AI_FINDING',
          message: raw.message.trim(),
          suggestion: typeof raw.suggestion === 'string' ? raw.suggestion.trim() : '',
          chapterId: chapterIdVal,
          recordId: recordIdVal,
          quote: quoteVal,
          verified,
          ...(verified ? {} : { label: '待核实' }),
          actor: isNonEmptyString(raw.actor) ? raw.actor.trim() : who,
          createdAt: isNonEmptyString(raw.createdAt) ? raw.createdAt.trim() : now,
          resolved: Boolean(raw.resolved),
        }
      })

      const existing = await store.readAiFindings(bookId)
      const base = replaceOpen ? existing.filter((f) => Boolean(f.resolved)) : [...existing]
      const byId = new Map()
      for (const item of normalized) {
        byId.set(item.id, item)
      }
      for (const item of base) {
        if (!byId.has(item.id)) {
          byId.set(item.id, item)
        }
      }
      const nextList = [...byId.values()]
      await store.writeAiFindings(bookId, nextList)

      const result = {
        findings: nextList,
        savedCount: normalized.length,
        openCount: nextList.filter((f) => !f.resolved).length,
      }
      if (actor?.requestId) {
        await store.setBookIdempotent(bookId, actor.requestId, 'review.saveFindings', result)
      }
      return result
    })
  }

  async function handleReviewResolveFinding(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const findingId = assertSafeId(args.findingId, 'findingId')
    const resolved = args.resolved !== undefined ? Boolean(args.resolved) : true
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const list = await store.readAiFindings(bookId)
      const idx = list.findIndex((f) => f.id === findingId)
      if (idx === -1) {
        throw new DomainError('NOT_FOUND', `AI finding not found: ${findingId}`)
      }
      const now = nowIso()
      const updated = {
        ...list[idx],
        resolved,
        resolvedAt: resolved ? now : null,
        resolvedBy: actorKind(actor),
      }
      list[idx] = updated
      await store.writeAiFindings(bookId, list)
      return {
        finding: updated,
        findings: list,
        openCount: list.filter((f) => !f.resolved).length,
      }
    })
  }

  async function handleReviewListFindings(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const list = await store.readAiFindings(bookId)
    const chapterId = isNonEmptyString(args.chapterId) ? args.chapterId.trim() : null
    const category = isNonEmptyString(args.category) ? args.category.trim() : null
    const openOnly = Boolean(args.openOnly)
    const findings = list.filter((f) => {
      if (openOnly && f.resolved) return false
      if (chapterId && f.chapterId !== chapterId) return false
      if (category && f.category !== category) return false
      return true
    })
    return {
      findings,
      total: list.length,
      openCount: list.filter((f) => !f.resolved).length,
    }
  }

  async function handleCharacterGraph(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const recordsMap = await store.readRecords(bookId)
    return buildCharacterGraph({ records: Object.values(recordsMap) })
  }

  async function handleLogicGraph(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const [chapterIndex, recordsMap] = await Promise.all([
      store.readChapterIndex(bookId),
      store.readRecords(bookId),
    ])
    const graph = buildLogicGraph({
      chapters: Object.values(chapterIndex),
      records: Object.values(recordsMap),
    })
    return { bookId, ...graph }
  }

  async function handleForeshadowBoard(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const [allChapters, recordsMap] = await Promise.all([
      store.readAllChapters(bookId),
      store.readRecords(bookId),
    ])
    return buildForeshadowBoard({
      chapters: allChapters,
      records: Object.values(recordsMap),
    })
  }

  async function handleTimelineBoard(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const [allChapters, recordsMap] = await Promise.all([
      store.readAllChapters(bookId),
      store.readRecords(bookId),
    ])
    return buildTimelineBoard({
      chapters: allChapters,
      records: Object.values(recordsMap),
    })
  }

  async function handleContextPack(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const chapterId = args.chapterId !== undefined && args.chapterId !== null && args.chapterId !== ''
      ? assertSafeId(args.chapterId, 'chapterId')
      : undefined
    const budget = args.budget !== undefined && args.budget !== null
      ? normalizePositiveInt(args.budget, 'budget')
      : undefined
    const [loaded, globalStyles, canvas, chapterIndexForVars] = await Promise.all([
      loadBookContentAtVersion(bookId, args.version),
      store.readGlobalStyles(),
      store.readCanvas(bookId),
      store.readChapterIndex(bookId),
    ])
    const variablesSummary = await summarizeBookVariables(store, bookId, chapterId, chapterIndexForVars)
    return buildContextPack({
      bookMeta: loaded.meta,
      chapters: loaded.chapters,
      records: loaded.records,
      globalStyles,
      memoryMd: loaded.memoryMd,
      chapterId,
      task: args.task ?? 'continue',
      selection: args.selection ?? '',
      budget,
      version: loaded.version,
      canvas,
      variables: variablesSummary,
    })
  }

  async function handleBeatsBoard(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const volume = args.volume !== undefined && args.volume !== null
      ? normalizePositiveInt(args.volume, 'volume')
      : undefined
    const [allChapters, recordsMap] = await Promise.all([
      store.readAllChapters(bookId),
      store.readRecords(bookId),
    ])
    return buildBeatsBoard({
      chapters: allChapters,
      records: Object.values(recordsMap),
      volume,
    })
  }

  async function handleRenderExport(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const { state } = await requireBookExists(bookId)
    const [allChapters, recordsMap] = await Promise.all([
      store.readAllChapters(bookId),
      store.readRecords(bookId),
    ])
    return renderBookExport({
      bookMeta: state.meta,
      chapters: allChapters,
      records: Object.values(recordsMap),
      volume: args.volume,
      start: args.start,
      end: args.end,
      format: args.format ?? 'txt',
      notes: args.notes ?? false,
    })
  }

  const workflowHandlers = createWorkflowHandlers({
    store,
    requireBookExists,
    assembleBookView,
    syncLibraryEntry,
    fetchImpl,
    notifyManagedSkillsChanged,
    skillFetchTimeoutMs: options.skillFetchTimeoutMs,
    skillMaxBytes: options.skillMaxBytes,
  })
  const studioHandlers = createStudioHandlers({
    store,
    requireBookExists,
    assembleBookView,
    syncLibraryEntry,
  })
  const pluginHandlers = createPluginHandlers({
    store,
    requireBookExists,
  })
  const discussionHandlers = createDiscussionHandlers({
    store,
    requireBookExists,
    createBook: handleBookCreate,
    saveRecord: handleRecordSave,
    deleteRecord: handleRecordDelete,
    getLlmRunner: () => discussionLlmRunner,
    assembleSkillsForRole: workflowHandlers.assembleSkillsForRole,
    resolveTemplate: (opts) => resolvePromptTemplate(store, opts),
  })
  const canvasHandlers = createCanvasHandlers({
    store,
    requireBookExists,
  })
  const assistHandlers = createAssistHandlers({
    store,
    requireBookExists,
    getLlmRunner: () => discussionLlmRunner,
    buildContext: handleContextPack,
    createDraftLocked: workflowHandlers.createDraftLocked,
    appendUsageEntryLocked: workflowHandlers.appendUsageEntryLocked,
    resolveTemplate: (opts) => resolvePromptTemplate(store, opts),
  })
  const guideHandlers = createGuideHandlers({
    store,
    requireBookExists,
    getChapter: async (bookId, chapterId) => {
      const chapter = await store.readChapter(bookId, chapterId)
      if (!chapter || chapter.deletedAt) throw new DomainError('NOT_FOUND', `Active chapter not found: ${chapterId}`)
      return chapter
    },
    buildContext: handleContextPack,
    runAssist: async (args, actor) => {
      const res = await assistHandlers['assist.run'](args, actor)
      return res
    },
    listDrafts: async (bookId, chapterId) => {
      const drafts = await store.readDrafts(bookId)
      return (Array.isArray(drafts) ? drafts : []).filter((d) => Array.isArray(d.changes) && d.changes.some((c) => c.targetId === chapterId || c.payload?.chapterId === chapterId))
    },
    listFindings: async (bookId, chapterId) => {
      const raw = await store.readAiFindings(bookId).catch(() => [])
      return (Array.isArray(raw) ? raw : []).filter((f) => f && (!f.chapterId || f.chapterId === chapterId) && !f.resolved)
    },
  })
  const libraryHandlers = createLibraryHandlers({
    store,
    requireBookExists,
    saveRecord: handleRecordSave,
    findGenreTemplate: async (id) => {
      if (id.startsWith('builtin:')) return BUILTIN_GENRE_TEMPLATES.find((tpl) => tpl.id === id) || null
      const custom = await store.readGenreTemplates()
      return custom.find((tpl) => tpl.id === id) || null
    },
  })
  const variableHandlers = createVariableHandlers({
    store,
    requireBookExists,
  })
  const imageHandlers = createImageHandlers({
    store,
    requireBookExists,
  })
  const setImageRuntime = imageHandlers.setImageRuntime

  const marketHandlers = createMarketHandlers({
    store,
    fetchImpl,
    getLlmRunner: () => discussionLlmRunner,
    saveRecord: handleRecordSave,
  })

  const extendedHandlers = {
    ...workflowHandlers,
    ...studioHandlers,
    ...pluginHandlers,
    ...discussionHandlers,
    ...canvasHandlers,
    ...variableHandlers,
    ...assistHandlers,
    ...guideHandlers,
    ...libraryHandlers,
    ...imageHandlers,
    ...marketHandlers,
  }

  async function dispatch(request, actor = { kind: 'human', confirm: true }) {
    try {
      if (!isPlainObject(request) || !isNonEmptyString(request.action)) {
        throw new DomainError('INVALID', 'Request must be an object with a non-empty action string')
      }
      const action = request.action.trim()
      if (!ACTION_SET.has(action)) {
        throw new DomainError('UNKNOWN_ACTION', `Unknown action: ${action}`)
      }
      const args = request.args === undefined ? {} : request.args
      if (!isPlainObject(args)) {
        throw new DomainError('INVALID', 'args must be a plain object')
      }
      const sessionId = request.sessionId ?? actor?.sessionId

      let data
      if (Object.prototype.hasOwnProperty.call(extendedHandlers, action)) {
        data = await extendedHandlers[action](args, actor, sessionId)
      } else {
        switch (action) {
          case 'workbench.view': data = await handleWorkbenchView(args, sessionId); break
          case 'book.create': data = await handleBookCreate(args, actor, sessionId); break
          case 'book.update': data = await handleBookUpdate(args); break
          case 'book.delete': data = await handleBookDelete(args); break
          case 'book.focus': data = await handleBookFocus(args, sessionId); break
          case 'book.export': data = await handleBookExport(args); break
          case 'book.import': data = await handleBookImport(args, actor); break
          case 'chapter.get': data = await handleChapterGet(args); break
          case 'chapter.save': data = await handleChapterSave(args, actor); break
          case 'chapter.reorder': data = await handleChapterReorder(args, actor); break
          case 'chapter.lock': data = await handleChapterLock(args, actor); break
          case 'chapter.delete': data = await handleChapterDelete(args, actor); break
          case 'chapter.restore': data = await handleChapterRestore(args, actor); break
          case 'chapter.history': data = await handleChapterHistory(args); break
          case 'chapter.rollback': data = await handleChapterRollback(args, actor); break
          case 'record.save': data = await handleRecordSave(args, actor); break
          case 'record.delete': data = await handleRecordDelete(args, actor); break
          case 'record.history': data = await handleRecordHistory(args); break
          case 'record.rollback': data = await handleRecordRollback(args, actor); break
          case 'memory.saveMd': data = await handleMemorySaveMd(args, actor); break
          case 'search.query': data = await handleSearchQuery(args); break
          case 'review.run': data = await handleReviewRun(args); break
          case 'review.saveFindings': data = await handleReviewSaveFindings(args, actor); break
          case 'review.resolveFinding': data = await handleReviewResolveFinding(args, actor); break
          case 'review.listFindings': data = await handleReviewListFindings(args); break
          case 'beats.board': data = await handleBeatsBoard(args); break
          case 'character.graph': data = await handleCharacterGraph(args); break
          case 'logic.graph': data = await handleLogicGraph(args); break
          case 'foreshadow.board': data = await handleForeshadowBoard(args); break
          case 'timeline.board': data = await handleTimelineBoard(args); break
          case 'context.pack': data = await handleContextPack(args); break
          case 'render.export': data = await handleRenderExport(args); break
          default:
            throw new DomainError('UNKNOWN_ACTION', `Unknown action: ${action}`)
        }
      }

      return { ok: true, data }
    } catch (error) {
      if (error instanceof DomainError) {
        return {
          ok: false,
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        }
      }
      return {
        ok: false,
        code: 'INTERNAL',
        message: error instanceof Error ? error.message : String(error),
      }
    }
  }

  async function resolveSessionBookId(sessionId) {
    const lib = await store.readLibrary()
    return resolveFocusedBookId(lib, sessionId)
  }

  async function buildPromptSection(sessionId) {
    const lib = await store.readLibrary()
    const focusedBookId = resolveFocusedBookId(lib, sessionId)
    const lines = [
      '## Novel-Engine 创作助手指南',
      '- 使用原生工具 `novel_books`、`novel_chapters`、`novel_outline`、`novel_world`、`novel_memory`、`novel_review`、`novel_drafts`、`novel_workflow`、`novel_studio` 协同创作；涉及候选稿审批、整书回滚、备份恢复、预算扩容或插件授权等作者专属决策时，由作者在侧栏工作台确认执行。',
      '- 严禁凭空猜测正文内容；阅读或修改章节前，先按需调用 `novel_chapters({ action: "get", args: { chapterId } })` 获取原文，修改时携带 `expectedRevision` 防止并发覆盖。',
      '- 用户可以直接在对话输入框键入 `/` 调出本插件的斜杠命令（`/novel` 总览、`/novel-discuss` 剧情讨论、`/novel-outline` 小说大纲、`/novel-propose` 方案、`/novel-characters`、`/novel-world`、`/novel-timeline`、`/novel-foreshadow`、`/novel-logic`、`/novel-canvas`、`/novel-variables`、`/novel-write`、`/novel-review`、`/novel-context`、`/novel-search`、`/novel-templates`、`/novel-samples` 等）；这些命令只读或生成讨论/候选方案，正式写入仍由作者在侧栏确认。',
    ]

    if (!focusedBookId) {
      lines.push('- 当前对话尚未聚焦任何作品。如需创作，请先调用 `novel_books({ action: "list" })` 查看书架，或使用 `novel_books({ action: "focus", args: { bookId } })` / `create` 设定目标作品。')
      return lines.join('\n')
    }

    const [view, globalStyles] = await Promise.all([
      assembleBookView(focusedBookId),
      store.readGlobalStyles(),
    ])
    const characterCount = view.records.filter((r) => r.type === 'character').length
    const timelineEvents = view.records.filter((r) => r.type === 'timeline' || r.type === 'event')
    const timelineYears = timelineEvents
      .map((r) => (r.fields?.year !== undefined && r.fields?.year !== null && r.fields?.year !== '' ? Number(r.fields.year) : NaN))
      .filter((y) => Number.isFinite(y))
    let timelineSummary = ''
    if (timelineYears.length > 0) {
      const minYear = Math.min(...timelineYears)
      const maxYear = Math.max(...timelineYears)
      timelineSummary = ` | 时间线：${timelineEvents.length} 条（${minYear === maxYear ? `${minYear}年` : `${minYear}年 ~ ${maxYear}年`}）`
    } else if (timelineEvents.length > 0) {
      timelineSummary = ` | 时间线：${timelineEvents.length} 条`
    }

    const statsLine = `统计：${view.stats.chapters} 章 / ${view.stats.words} 字 / 角色 ${characterCount} 人 / 未回收伏笔 ${view.stats.unresolvedThreads} 条${timelineSummary}`
    lines.push('')
    lines.push(`### 当前聚焦作品：《${view.meta.title}》（ID: \`${view.meta.id}\`）`)
    if (view.meta.genre || view.meta.summary) {
      lines.push(`- 题材：${view.meta.genre || '未设定'} | ${statsLine}`)
      if (view.meta.summary) lines.push(`- 简介：${view.meta.summary.slice(0, 300)}`)
    } else {
      lines.push(`- ${statsLine}`)
    }

    // F02: Exclude unconfirmed suggestions (fields.suggestion === true) from active prompt constraints
    const briefs = view.records.filter((r) => r.type === 'brief' && r.enabled !== false && !isUnconfirmedSuggestion(r))
    if (briefs.length > 0) {
      lines.push('- 创作立项：')
      for (const b of briefs.slice(0, 3)) {
        const label = b.title ? `【${b.title}】` : ''
        lines.push(`  - ${label}${String(b.text || '').trim().slice(0, 240)}`)
      }
    }

    const bannedSet = new Set()
    const styleSummaries = []
    for (const gs of globalStyles) {
      if (!gs || gs.enabled === false) continue
      for (const word of extractBannedWords({ ...gs, type: 'style' })) bannedSet.add(word)
      const prefs = extractPreferences(gs)
      const prefStr = Object.entries(prefs).map(([k, v]) => `${k}=${v}`).join(', ')
      const piece = [`[全局] ${gs.title}`, String(gs.text || '').trim().slice(0, 120), prefStr].filter(Boolean).join(' — ')
      if (piece) styleSummaries.push(piece)
    }
    for (const r of view.records) {
      if (r.enabled === false || isUnconfirmedSuggestion(r)) continue
      for (const word of extractBannedWords(r)) bannedSet.add(word)
      if (r.type === 'style') {
        const prefs = extractPreferences(r)
        const prefStr = Object.entries(prefs).map(([k, v]) => `${k}=${v}`).join(', ')
        const textStr = String(r.text || '').trim().slice(0, 160)
        const piece = [r.title, textStr, prefStr].filter(Boolean).join(' — ')
        if (piece) styleSummaries.push(piece)
      }
    }
    if (bannedSet.size > 0) {
      lines.push(`- 禁写词：${[...bannedSet].slice(0, 40).join('、')}`)
    }
    if (styleSummaries.length > 0) {
      lines.push('- 生效文风规则：')
      for (const s of styleSummaries.slice(0, 6)) {
        lines.push(`  - ${s}`)
      }
    }

    const trimmedMd = String(view.memoryMd || '').trim()
    if (trimmedMd) {
      const capped = trimmedMd.length > 1600 ? `${trimmedMd.slice(0, 1600)}\n…（已截断，完整内容请调用 novel_memory get_md）` : trimmedMd
      lines.push('')
      lines.push('### 创作记忆摘要 (memory.md)')
      lines.push(capped)
    }

    return lines.join('\n')
  }

  function setLlmRunner(runner) {
    discussionLlmRunner = typeof runner === 'function' ? runner : null
  }

  return {
    store,
    ACTIONS,
    dispatch,
    resolveSessionBookId,
    buildPromptSection,
    onManagedSkillsChanged,
    getManagedSkillsForDsh,
    setLlmRunner,
    setImageRuntime,
  }
}
