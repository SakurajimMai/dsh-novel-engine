import { randomBytes } from 'node:crypto'
import {
  DomainError,
  assertAuthorConfirm,
  assertSafeId,
  canonicalStringify,
  checkSecrets,
  isNonEmptyString,
  isPlainObject,
  sha256Hex,
} from './domain.js'

export const VARIABLE_ACTIONS = Object.freeze([
  'variables.get',
  'variables.enable',
  'variables.preview',
  'variables.commit',
  'variables.history',
  'variables.restore',
  'variables.review',
])

const MAX_STATE_BYTES = 200 * 1024
const MAX_DEPTH = 8
const MAX_OPS = 60
const MAX_SNAPSHOTS = 400
const MAX_REQUESTS = 300
const FORBIDDEN_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype'])
const POSITIONS = new Set(['start', 'end'])

function uid(prefix) {
  return `${prefix}_${randomBytes(6).toString('hex')}`
}

function nowIso() {
  return new Date().toISOString()
}

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

export function parsePointer(path) {
  if (typeof path !== 'string' || path.length === 0 || path[0] !== '/') {
    throw new DomainError('INVALID', 'path must be a JSON Pointer starting with "/" (e.g. /人物/主角/等级)')
  }
  const segments = path.slice(1).split('/').map((seg) => seg.replace(/~1/g, '/').replace(/~0/g, '~'))
  if (segments.length === 0 || segments.length > MAX_DEPTH) {
    throw new DomainError('INVALID', `path depth must be 1–${MAX_DEPTH}`)
  }
  for (const seg of segments) {
    if (seg.length === 0 || seg.length > 80) throw new DomainError('INVALID', 'path segments must be 1–80 characters')
    if (FORBIDDEN_SEGMENTS.has(seg)) throw new DomainError('INVALID', `path segment "${seg}" is not allowed`)
  }
  return segments
}

function isIndex(seg) {
  return /^(0|[1-9][0-9]{0,5})$/.test(seg)
}

function assertJsonValue(value, label) {
  let text
  try {
    text = JSON.stringify(value)
  } catch {
    throw new DomainError('INVALID', `${label} must be JSON serializable`)
  }
  if (text === undefined) throw new DomainError('INVALID', `${label} must be a JSON value`)
  if (text.length > 20000) throw new DomainError('INVALID', `${label} is too large`)
  checkSecrets(value, 'SECRET')
}

function walkTo(root, segments, createMissing) {
  let node = root
  for (let i = 0; i < segments.length - 1; i += 1) {
    const seg = segments[i]
    let next
    if (Array.isArray(node)) {
      if (!isIndex(seg) || Number(seg) >= node.length) throw new DomainError('NOT_FOUND', `Path segment not found: ${seg}`)
      next = node[Number(seg)]
    } else if (isPlainObject(node)) {
      next = Object.prototype.hasOwnProperty.call(node, seg) ? node[seg] : undefined
      if (next === undefined) {
        if (!createMissing) throw new DomainError('NOT_FOUND', `Path not found: /${segments.slice(0, i + 1).join('/')}`)
        next = {}
        node[seg] = next
      }
    } else {
      throw new DomainError('TYPE', `Cannot traverse into a non-container at /${segments.slice(0, i).join('/')}`)
    }
    if (next === null || typeof next !== 'object') {
      throw new DomainError('TYPE', `Cannot traverse into a non-container at /${segments.slice(0, i + 1).join('/')}`)
    }
    node = next
  }
  return node
}

export function applyVariableOps(baseState, ops) {
  if (!Array.isArray(ops) || ops.length === 0) throw new DomainError('INVALID', 'ops must be a non-empty array')
  if (ops.length > MAX_OPS) throw new DomainError('INVALID', `At most ${MAX_OPS} operations per commit`)
  const state = clone(isPlainObject(baseState) ? baseState : {})
  const normalized = []
  for (let i = 0; i < ops.length; i += 1) {
    const raw = ops[i]
    if (!isPlainObject(raw)) throw new DomainError('INVALID', `ops[${i}] must be an object`)
    const op = String(raw.op || '').trim()
    if (!['set', 'add', 'remove'].includes(op)) throw new DomainError('INVALID', `ops[${i}].op must be set | add | remove`)
    const segments = parsePointer(raw.path)
    const last = segments[segments.length - 1]
    const parent = walkTo(state, segments, op !== 'remove')
    if (op === 'remove') {
      if (Array.isArray(parent)) {
        if (!isIndex(last) || Number(last) >= parent.length) throw new DomainError('NOT_FOUND', `Array index not found: ${raw.path}`)
        parent.splice(Number(last), 1)
      } else {
        if (!Object.prototype.hasOwnProperty.call(parent, last)) throw new DomainError('NOT_FOUND', `Path not found: ${raw.path}`)
        delete parent[last]
      }
      normalized.push({ op, path: raw.path })
      continue
    }
    assertJsonValue(raw.value, `ops[${i}].value`)
    const value = clone(raw.value)
    if (op === 'set') {
      if (Array.isArray(parent)) {
        if (last === '-') parent.push(value)
        else if (isIndex(last) && Number(last) <= parent.length) parent[Number(last)] = value
        else throw new DomainError('NOT_FOUND', `Array index not found: ${raw.path}`)
      } else {
        parent[last] = value
      }
      normalized.push({ op, path: raw.path, value })
      continue
    }
    // add: numeric increment or array push
    const current = Array.isArray(parent) ? parent[Number(last)] : parent[last]
    if (current === undefined) {
      if (Array.isArray(parent)) throw new DomainError('NOT_FOUND', `Array index not found: ${raw.path}`)
      parent[last] = typeof value === 'number' ? value : [value]
    } else if (typeof current === 'number' && typeof value === 'number' && Number.isFinite(current + value)) {
      if (Array.isArray(parent)) parent[Number(last)] = current + value
      else parent[last] = current + value
    } else if (Array.isArray(current)) {
      current.push(value)
    } else {
      throw new DomainError('TYPE', `"add" needs a number or an array target: ${raw.path}`)
    }
    normalized.push({ op, path: raw.path, value })
  }
  const size = JSON.stringify(state).length
  if (size > MAX_STATE_BYTES) throw new DomainError('INVALID', 'Variable state exceeds the size limit')
  checkSecrets(state, 'SECRET')
  return { state, ops: normalized }
}

function flatten(value, prefix = '', out = {}, depth = 0) {
  if (isPlainObject(value) && depth < MAX_DEPTH) {
    const keys = Object.keys(value)
    if (keys.length === 0 && prefix) out[prefix] = {}
    for (const key of keys) {
      const seg = key.replace(/~/g, '~0').replace(/\//g, '~1')
      flatten(value[key], `${prefix}/${seg}`, out, depth + 1)
    }
  } else if (prefix) {
    out[prefix] = value
  }
  return out
}

export function diffVariableStates(before, after) {
  const a = flatten(before)
  const b = flatten(after)
  const changes = []
  const paths = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
  for (const path of paths) {
    const inA = Object.prototype.hasOwnProperty.call(a, path)
    const inB = Object.prototype.hasOwnProperty.call(b, path)
    if (inA && inB) {
      if (JSON.stringify(a[path]) !== JSON.stringify(b[path])) changes.push({ path, kind: 'changed', before: a[path], after: b[path] })
    } else if (inB) {
      changes.push({ path, kind: 'added', after: b[path] })
    } else {
      changes.push({ path, kind: 'removed', before: a[path] })
    }
  }
  return changes
}

export function summarizeVariablesForContext(state, { maxLines = 30, maxChars = 1200 } = {}) {
  if (!isPlainObject(state)) return ''
  const flat = flatten(state)
  const lines = []
  let total = 0
  for (const [path, value] of Object.entries(flat)) {
    const text = typeof value === 'string' ? value : JSON.stringify(value)
    const line = `- ${path}: ${String(text).slice(0, 120)}`
    if (lines.length >= maxLines || total + line.length > maxChars) break
    lines.push(line)
    total += line.length
  }
  return lines.join('\n')
}

function chapterKey(chapter) {
  return (Number(chapter.volume ?? 1) * 1000000) + Number(chapter.order ?? 1)
}

function emptyDoc() {
  return { version: 1, enabled: false, revision: 0, seq: 0, snapshots: [], requests: {} }
}

export function normalizeVariablesDocument(raw, { forImport = false } = {}) {
  if (!isPlainObject(raw)) return emptyDoc()
  const snapshots = []
  const seen = new Set()
  for (const snap of Array.isArray(raw.snapshots) ? raw.snapshots : []) {
    if (!isPlainObject(snap) || !isNonEmptyString(snap.id) || seen.has(snap.id)) {
      if (forImport) throw new DomainError('INVALID', 'variables snapshots must have unique IDs')
      continue
    }
    assertSafeId(snap.id, 'snapshotId')
    const anchorRaw = isPlainObject(snap.anchor) ? snap.anchor : {}
    const chapterId = isNonEmptyString(anchorRaw.chapterId) ? assertSafeId(anchorRaw.chapterId.trim(), 'anchor.chapterId') : null
    const position = POSITIONS.has(anchorRaw.position) ? anchorRaw.position : 'end'
    if (!isPlainObject(snap.state)) {
      if (forImport) throw new DomainError('INVALID', 'variables snapshot state must be an object')
      continue
    }
    checkSecrets(snap.state, 'SECRET')
    if (JSON.stringify(snap.state).length > MAX_STATE_BYTES) throw new DomainError('INVALID', 'Variable state exceeds the size limit')
    seen.add(snap.id)
    snapshots.push({
      id: snap.id,
      seq: Number.isInteger(snap.seq) ? snap.seq : snapshots.length + 1,
      revision: Number.isInteger(snap.revision) ? snap.revision : snapshots.length + 1,
      anchor: {
        chapterId,
        position,
        chapterRevision: Number.isInteger(anchorRaw.chapterRevision) ? anchorRaw.chapterRevision : null,
        key: Number.isFinite(anchorRaw.key) ? anchorRaw.key : null,
      },
      state: clone(snap.state),
      changes: Array.isArray(snap.changes) ? snap.changes.slice(0, 200) : [],
      reason: typeof snap.reason === 'string' ? snap.reason.slice(0, 300) : '',
      source: snap.source === 'restore' ? 'restore' : 'human',
      createdAt: isNonEmptyString(snap.createdAt) ? snap.createdAt : nowIso(),
      needsReview: snap.needsReview === true,
      ...(isNonEmptyString(snap.restoredFrom) ? { restoredFrom: snap.restoredFrom } : {}),
    })
    if (snapshots.length >= MAX_SNAPSHOTS) break
  }
  return {
    version: 1,
    enabled: forImport ? false : raw.enabled === true,
    revision: Number.isInteger(raw.revision) && raw.revision >= 0 ? raw.revision : snapshots.length,
    seq: Number.isInteger(raw.seq) ? raw.seq : snapshots.length,
    snapshots,
    requests: forImport ? {} : (isPlainObject(raw.requests) ? raw.requests : {}),
  }
}

export function createVariableHandlers(deps) {
  const { store, requireBookExists } = deps

  async function readDoc(bookId) {
    let raw = null
    try {
      raw = await store.readVariables(bookId)
    } catch {
      raw = null
    }
    return raw ? normalizeVariablesDocument(raw) : emptyDoc()
  }

  function keysFor(chapterIndex) {
    const map = new Map()
    for (const ch of Object.values(chapterIndex || {})) {
      if (ch && !ch.deletedAt) map.set(ch.id, { key: chapterKey(ch), revision: ch.revision ?? 1, title: ch.title || ch.id })
    }
    return map
  }

  function snapshotKey(snap, keys) {
    if (snap.anchor.chapterId === null) return -Infinity
    const current = keys.get(snap.anchor.chapterId)
    if (current) return current.key
    return Number.isFinite(snap.anchor.key) ? snap.anchor.key : Infinity
  }

  function positionRank(position) {
    return position === 'start' ? 0 : 1
  }

  function snapshotRank(snap, keys) {
    return { key: snapshotKey(snap, keys), seq: snap.seq }
  }

  function compareRank(a, b) {
    if (a.key !== b.key) return a.key < b.key ? -1 : 1
    return a.seq - b.seq
  }

  function isSnapshotIncluded(snap, keys, chapterId, position) {
    if (chapterId === null || chapterId === undefined) return false
    const info = keys.get(chapterId)
    if (!info) return false
    const key = snapshotKey(snap, keys)
    if (key < info.key) return true
    if (key > info.key) return false
    if (position === 'end') return true
    return snap.anchor.position === 'start'
  }

  function stateAt(doc, keys, chapterId, position) {
    // Explicit null/undefined anchor means the initial state before all chapters.
    if (chapterId === null || chapterId === undefined) return { state: {}, snapshotId: null }
    const info = keys.get(chapterId)
    if (!info) throw new DomainError('NOT_FOUND', `Active chapter not found: ${chapterId}`)
    let best = null
    for (const snap of doc.snapshots) {
      if (!isSnapshotIncluded(snap, keys, chapterId, position)) continue
      const rank = snapshotRank(snap, keys)
      if (!best || compareRank(rank, best.rank) > 0) best = { rank, snap }
    }
    return best ? { state: clone(best.snap.state), snapshotId: best.snap.id } : { state: {}, snapshotId: null }
  }

  function latestState(doc, keys) {
    let best = null
    for (const snap of doc.snapshots) {
      const rank = snapshotRank(snap, keys)
      if (!best || compareRank(rank, best.rank) > 0) best = { rank, snap }
    }
    return best ? { state: clone(best.snap.state), snapshotId: best.snap.id } : { state: {}, snapshotId: null }
  }

  function annotate(doc, keys) {
    const ordered = [...doc.snapshots].sort((a, b) => compareRank(snapshotRank(a, keys), snapshotRank(b, keys)))
    let firstStaleRank = null
    for (const snap of ordered) {
      const info = snap.anchor.chapterId ? keys.get(snap.anchor.chapterId) : null
      const chapterChanged = info && snap.anchor.chapterRevision !== null && info.revision !== snap.anchor.chapterRevision
      const missing = Boolean(snap.anchor.chapterId && !info)
      if (chapterChanged || missing) {
        const rank = snapshotRank(snap, keys)
        if (!firstStaleRank || compareRank(rank, firstStaleRank) < 0) firstStaleRank = rank
      }
    }
    return ordered.map((snap) => {
      const rank = snapshotRank(snap, keys)
      const info = snap.anchor.chapterId ? keys.get(snap.anchor.chapterId) : null
      const chapterChanged = info && snap.anchor.chapterRevision !== null && info.revision !== snap.anchor.chapterRevision
      const missing = Boolean(snap.anchor.chapterId && !info)
      const afterChanged = Boolean(firstStaleRank && compareRank(rank, firstStaleRank) > 0)
      const stale = snap.needsReview || chapterChanged || missing || afterChanged
      return {
        id: snap.id,
        seq: snap.seq,
        revision: snap.revision,
        anchor: { chapterId: snap.anchor.chapterId, position: snap.anchor.position, chapterTitle: info?.title || null },
        reason: snap.reason,
        source: snap.source,
        createdAt: snap.createdAt,
        changes: snap.changes,
        needsReview: Boolean(stale),
        reviewReason: stale ? (missing ? 'chapter_missing' : chapterChanged ? 'chapter_changed' : snap.needsReview ? 'earlier_changed' : 'after_changed') : null,
        ...(snap.restoredFrom ? { restoredFrom: snap.restoredFrom } : {}),
      }
    })
  }

  function readAnchor(raw) {
    const input = isPlainObject(raw) ? raw : {}
    const chapterId = isNonEmptyString(input.chapterId) ? assertSafeId(input.chapterId.trim(), 'anchor.chapterId') : null
    const position = input.position === undefined ? 'end' : input.position
    if (!POSITIONS.has(position)) throw new DomainError('INVALID', 'anchor.position must be start | end')
    return { chapterId, position }
  }

  async function handleGet(args = {}) {
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    await requireBookExists(bookId)
    const [doc, chapterIndex] = await Promise.all([readDoc(bookId), store.readChapterIndex(bookId)])
    const keys = keysFor(chapterIndex)
    const hasChapterArg = Object.prototype.hasOwnProperty.call(args, 'chapterId')
    const anchor = hasChapterArg
      ? readAnchor({ chapterId: args.chapterId, position: args.position })
      : { chapterId: null, position: args.position === 'start' ? 'start' : 'end' }
    const at = doc.enabled || doc.snapshots.length
      ? (hasChapterArg ? stateAt(doc, keys, anchor.chapterId, anchor.position) : latestState(doc, keys))
      : { state: {}, snapshotId: null }
    const annotated = annotate(doc, keys)
    return {
      bookId,
      enabled: doc.enabled,
      revision: doc.revision,
      anchor,
      state: at.state,
      snapshotId: at.snapshotId,
      snapshots: annotated,
      needsReviewCount: annotated.filter((s) => s.needsReview).length,
    }
  }

  async function handleEnable(args = {}, actor) {
    assertAuthorConfirm(actor, 'Enabling or disabling plot variables requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const enabled = args.enabled !== false
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const doc = await readDoc(bookId)
      doc.enabled = enabled
      await store.writeVariables(bookId, doc)
      return { bookId, enabled: doc.enabled, revision: doc.revision }
    })
  }

  async function computePreview(bookId, args) {
    const [doc, chapterIndex] = await Promise.all([readDoc(bookId), store.readChapterIndex(bookId)])
    const keys = keysFor(chapterIndex)
    const anchor = readAnchor(args.anchor)
    const before = stateAt(doc, keys, anchor.chapterId, anchor.position)
    const applied = applyVariableOps(before.state, args.ops)
    const changes = diffVariableStates(before.state, applied.state)
    const chapterInfo = anchor.chapterId ? keys.get(anchor.chapterId) : null
    const previewDigest = sha256Hex(canonicalStringify({
      bookId, revision: doc.revision, anchor, chapterRevision: chapterInfo?.revision ?? null, ops: applied.ops, after: applied.state,
    }))
    return { doc, keys, anchor, before: before.state, after: applied.state, ops: applied.ops, changes, previewDigest, chapterInfo }
  }

  async function handlePreview(args = {}) {
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    await requireBookExists(bookId)
    const preview = await computePreview(bookId, args)
    return {
      bookId,
      enabled: preview.doc.enabled,
      baseRevision: preview.doc.revision,
      anchor: preview.anchor,
      before: preview.before,
      after: preview.after,
      changes: preview.changes,
      previewDigest: preview.previewDigest,
    }
  }

  function pushSnapshot(doc, keys, anchor, state, ops, changes, reason, extra = {}) {
    const info = anchor.chapterId ? keys.get(anchor.chapterId) : null
    const key = anchor.chapterId ? info?.key ?? null : null
    doc.seq += 1
    doc.revision += 1
    const snap = {
      id: uid('vsn'),
      seq: doc.seq,
      revision: doc.revision,
      anchor: { chapterId: anchor.chapterId, position: anchor.position, chapterRevision: info?.revision ?? null, key },
      state,
      changes: changes.slice(0, 200),
      reason: String(reason || '').slice(0, 300),
      source: extra.source || 'human',
      createdAt: nowIso(),
      needsReview: false,
      ...(extra.restoredFrom ? { restoredFrom: extra.restoredFrom } : {}),
      ops,
    }
    const newRank = snapshotRank(snap, keys)
    for (const other of doc.snapshots) {
      const otherKey = snapshotKey(other, keys)
      const afterNew = compareRank(snapshotRank(other, keys), newRank) > 0
      // A newly inserted chapter-start snapshot changes the baseline of any existing chapter-end snapshot.
      const startAffectsEnd = anchor.position === 'start' && otherKey === newRank.key && other.anchor.position === 'end'
      if (afterNew || startAffectsEnd) other.needsReview = true
    }
    doc.snapshots.push(snap)
    if (doc.snapshots.length > MAX_SNAPSHOTS) throw new DomainError('INVALID', `Snapshot limit reached (${MAX_SNAPSHOTS})`)
    return snap
  }

  async function handleCommit(args = {}, actor) {
    assertAuthorConfirm(actor, 'Committing plot variable changes requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    if (!isNonEmptyString(args.previewDigest)) throw new DomainError('PREVIEW_REQUIRED', 'variables.commit requires previewDigest from variables.preview')
    if (!Number.isInteger(args.baseRevision) || args.baseRevision < 0) throw new DomainError('INVALID', 'baseRevision must be a non-negative integer')
    const requestId = isNonEmptyString(args.requestId) ? assertSafeId(args.requestId.trim(), 'requestId') : null
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      if (requestId) {
        const existingDoc = await readDoc(bookId)
        if (existingDoc.requests[requestId]) {
          const existing = existingDoc.snapshots.find((s) => s.id === existingDoc.requests[requestId])
          if (existing) return { snapshot: existing, revision: existingDoc.revision, duplicate: true }
        }
      }
      const preview = await computePreview(bookId, args)
      const doc = preview.doc
      if (!doc.enabled) throw new DomainError('DISABLED', 'Plot variables are disabled for this book; enable them first')
      if (doc.revision !== args.baseRevision) {
        throw new DomainError('CONFLICT', 'Variable state has changed; reload and preview again', { currentRevision: doc.revision })
      }
      if (preview.previewDigest !== args.previewDigest.trim()) {
        throw new DomainError('STALE_PREVIEW', 'Variable preview is stale; preview again before committing', { expectedDigest: preview.previewDigest })
      }
      if (preview.changes.length === 0) throw new DomainError('NO_CHANGE', 'These operations do not change any variable')
      const snap = pushSnapshot(doc, preview.keys, preview.anchor, preview.after, preview.ops, preview.changes, args.reason)
      if (requestId) {
        doc.requests[requestId] = snap.id
        const ids = Object.keys(doc.requests)
        if (ids.length > MAX_REQUESTS) for (const id of ids.slice(0, ids.length - MAX_REQUESTS)) delete doc.requests[id]
      }
      await store.writeVariables(bookId, doc)
      const { ops: _ops, ...publicSnap } = snap
      return { snapshot: publicSnap, revision: doc.revision, duplicate: false }
    })
  }

  async function handleHistory(args = {}) {
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    await requireBookExists(bookId)
    const [doc, chapterIndex] = await Promise.all([readDoc(bookId), store.readChapterIndex(bookId)])
    const annotated = annotate(doc, keysFor(chapterIndex))
    let rows = annotated
    if (isNonEmptyString(args.path)) {
      const path = args.path.trim()
      parsePointer(path)
      rows = annotated
        .map((snap) => ({ ...snap, changes: snap.changes.filter((c) => c.path === path || c.path.startsWith(`${path}/`)) }))
        .filter((snap) => snap.changes.length > 0)
    }
    return { bookId, snapshots: rows, revision: doc.revision }
  }

  async function handleRestore(args = {}, actor) {
    assertAuthorConfirm(actor, 'Restoring a plot variable snapshot requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const snapshotId = assertSafeId(String(args.snapshotId || ''), 'snapshotId')
    if (!Number.isInteger(args.baseRevision)) throw new DomainError('INVALID', 'baseRevision must be an integer')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const [doc, chapterIndex] = await Promise.all([readDoc(bookId), store.readChapterIndex(bookId)])
      if (!doc.enabled) throw new DomainError('DISABLED', 'Plot variables are disabled for this book; enable them first')
      if (doc.revision !== args.baseRevision) throw new DomainError('CONFLICT', 'Variable state has changed; reload before restoring', { currentRevision: doc.revision })
      const target = doc.snapshots.find((s) => s.id === snapshotId)
      if (!target) throw new DomainError('NOT_FOUND', `Snapshot not found: ${snapshotId}`)
      const keys = keysFor(chapterIndex)
      const anchor = readAnchor(args.anchor || { chapterId: target.anchor.chapterId, position: target.anchor.position })
      const before = stateAt(doc, keys, anchor.chapterId, anchor.position)
      const restored = clone(target.state)
      const changes = diffVariableStates(before.state, restored)
      if (changes.length === 0) throw new DomainError('NO_CHANGE', 'The selected snapshot already matches the current state')
      const snap = pushSnapshot(doc, keys, anchor, restored, [{ op: 'restore', from: snapshotId }], changes, args.reason || `恢复自 ${snapshotId}`, { source: 'restore', restoredFrom: snapshotId })
      await store.writeVariables(bookId, doc)
      const { ops: _ops, ...publicSnap } = snap
      return { snapshot: publicSnap, revision: doc.revision }
    })
  }

  async function handleReview(args = {}, actor) {
    assertAuthorConfirm(actor, 'Marking variable snapshots as reviewed requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    if (!Array.isArray(args.snapshotIds) || args.snapshotIds.length === 0) throw new DomainError('INVALID', 'snapshotIds must be a non-empty array')
    const ids = new Set(args.snapshotIds.map((id) => assertSafeId(String(id), 'snapshotId')))
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const [doc, chapterIndex] = await Promise.all([readDoc(bookId), store.readChapterIndex(bookId)])
      const keys = keysFor(chapterIndex)
      let updated = 0
      for (const snap of doc.snapshots) {
        if (!ids.has(snap.id)) continue
        snap.needsReview = false
        const info = snap.anchor.chapterId ? keys.get(snap.anchor.chapterId) : null
        if (info) snap.anchor.chapterRevision = info.revision
        updated += 1
      }
      if (updated === 0) throw new DomainError('NOT_FOUND', 'No matching snapshots found')
      await store.writeVariables(bookId, doc)
      return { bookId, reviewed: updated }
    })
  }

  return {
    'variables.get': handleGet,
    'variables.enable': handleEnable,
    'variables.preview': handlePreview,
    'variables.commit': handleCommit,
    'variables.history': handleHistory,
    'variables.restore': handleRestore,
    'variables.review': handleReview,
  }
}

export async function summarizeBookVariables(store, bookId, chapterId, chapterIndex) {
  let raw = null
  try {
    raw = await store.readVariables(bookId)
  } catch {
    raw = null
  }
  if (!raw) return ''
  const doc = normalizeVariablesDocument(raw)
  if (!doc.enabled || doc.snapshots.length === 0) return ''
  const keys = new Map()
  for (const ch of Object.values(chapterIndex || {})) {
    if (ch && !ch.deletedAt) keys.set(ch.id, { key: chapterKey(ch) })
  }
  const posRank = (pos) => (pos === 'start' ? 0 : 1)
  const snapRank = (snap) => {
    const key = snap.anchor.chapterId === null
      ? -Infinity
      : (keys.get(snap.anchor.chapterId)?.key ?? (Number.isFinite(snap.anchor.key) ? snap.anchor.key : Infinity))
    return { key, seq: snap.seq }
  }
  const compare = (a, b) => (a.key !== b.key ? (a.key < b.key ? -1 : 1) : a.seq - b.seq)
  const target = chapterId && keys.has(chapterId) ? keys.get(chapterId).key : null
  let best = null
  for (const snap of doc.snapshots) {
    const rank = snapRank(snap)
    // Context for writing a chapter is the state at its START: include earlier chapters and
    // snapshots explicitly anchored to this chapter's start, never later positions.
    const include = target === null
      ? true
      : (rank.key < target || (rank.key === target && snap.anchor.position === 'start'))
    if (!include) continue
    if (!best || compare(rank, best.rank) > 0) best = { rank, snap }
  }
  return best ? summarizeVariablesForContext(best.snap.state) : ''
}
