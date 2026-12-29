import { randomBytes } from 'node:crypto'
import {
  DomainError,
  assertAuthorConfirm,
  assertSafeId,
  buildLogicGraph,
  checkSecrets,
  isNonEmptyString,
  isPlainObject,
  sortChapters,
} from './domain.js'

export const CANVAS_ACTIONS = Object.freeze([
  'canvas.get',
  'canvas.save',
  'canvas.pageCreate',
  'canvas.pageDelete',
  'canvas.autoLayout',
  'canvas.importFromBook',
])

export const CANVAS_NODE_KINDS = Object.freeze([
  'idea', 'plot', 'character', 'world', 'foreshadow', 'note',
  'decision', 'question', 'chapter', 'timeline',
])
const NODE_KIND_SET = new Set(CANVAS_NODE_KINDS)
export const CANVAS_LINK_KINDS = Object.freeze([
  'causal', 'conflict', 'dependency', 'foreshadow', 'reference', 'sequence', 'other',
])
const LINK_KIND_SET = new Set(CANVAS_LINK_KINDS)
const CANVAS_COLORS = new Set(['blue', 'green', 'purple', 'amber', 'rose', 'slate', 'teal', 'pink'])
const MAX_PAGES = 60
const MAX_NODES_PER_PAGE = 200
const MAX_LINKS_PER_PAGE = 400
const MAX_FRAMES_PER_PAGE = 40
const DEFAULT_PAGE_ID = 'page_main'
const DEFAULT_PAGE_TITLE = '主线规划'

const KIND_ORDER = Object.freeze({
  idea: 0, decision: 1, question: 2, plot: 3, chapter: 4, character: 5,
  world: 6, foreshadow: 7, timeline: 8, note: 9,
})

function uid(prefix) {
  return `${prefix}_${randomBytes(6).toString('hex')}`
}

function nowIso() {
  return new Date().toISOString()
}

function clip(value, max) {
  const text = String(value ?? '').trim()
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text
}

function finiteNumber(value, fallback = 0, min = -100000, max = 100000) {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.max(min, Math.min(max, Math.round(num)))
}

function normalizeTags(raw) {
  if (!Array.isArray(raw)) return []
  const out = []
  for (const item of raw) {
    if (!isNonEmptyString(item)) continue
    const tag = clip(item, 32)
    if (tag && !out.includes(tag)) out.push(tag)
    if (out.length >= 12) break
  }
  return out
}

function normalizeNode(raw, index) {
  if (!isPlainObject(raw)) throw new DomainError('INVALID', `nodes[${index}] must be an object`)
  const id = assertSafeId(isNonEmptyString(raw.id) ? raw.id.trim() : uid('node'), `nodes[${index}].id`)
  const kindRaw = isNonEmptyString(raw.kind) ? raw.kind.trim() : 'idea'
  const kind = NODE_KIND_SET.has(kindRaw) ? kindRaw : 'idea'
  const color = isNonEmptyString(raw.color) && CANVAS_COLORS.has(raw.color.trim()) ? raw.color.trim() : 'blue'
  return {
    id,
    kind,
    title: clip(raw.title, 160) || '未命名卡片',
    text: clip(raw.text, 5000),
    x: finiteNumber(raw.x, 80 + (index % 4) * 280),
    y: finiteNumber(raw.y, 80 + Math.floor(index / 4) * 200),
    width: finiteNumber(raw.width, 248, 140, 800),
    height: finiteNumber(raw.height, 156, 90, 800),
    color,
    tags: normalizeTags(raw.tags),
    ...(isNonEmptyString(raw.recordId) ? { recordId: assertSafeId(raw.recordId.trim(), `nodes[${index}].recordId`) } : {}),
    ...(isNonEmptyString(raw.groupId) ? { groupId: assertSafeId(raw.groupId.trim(), `nodes[${index}].groupId`) } : {}),
  }
}

function normalizeLink(raw, index, nodeIds) {
  if (!isPlainObject(raw)) throw new DomainError('INVALID', `links[${index}] must be an object`)
  const id = assertSafeId(isNonEmptyString(raw.id) ? raw.id.trim() : uid('link'), `links[${index}].id`)
  const from = assertSafeId(isNonEmptyString(raw.from) ? raw.from.trim() : '', `links[${index}].from`)
  const to = assertSafeId(isNonEmptyString(raw.to) ? raw.to.trim() : '', `links[${index}].to`)
  if (!nodeIds.has(from) || !nodeIds.has(to)) {
    throw new DomainError('INVALID', `links[${index}] references a missing canvas node`)
  }
  if (from === to) throw new DomainError('INVALID', `links[${index}] cannot connect a node to itself`)
  const kindRaw = isNonEmptyString(raw.kind) ? raw.kind.trim() : 'causal'
  const kind = LINK_KIND_SET.has(kindRaw) ? kindRaw : 'other'
  const color = isNonEmptyString(raw.color) && CANVAS_COLORS.has(raw.color.trim()) ? raw.color.trim() : ''
  return {
    id,
    from,
    to,
    kind,
    label: clip(raw.label, 120),
    ...(color ? { color } : {}),
  }
}

export function normalizeCanvasPage(raw, { existing = null, strict = true } = {}) {
  if (!isPlainObject(raw)) throw new DomainError('INVALID', 'page must be an object')
  const pageId = assertSafeId(isNonEmptyString(raw.id) ? raw.id.trim() : (existing?.id || uid('page')), 'pageId')
  const title = clip(raw.title || existing?.title || '未命名画布', 80) || '未命名画布'
  const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : []
  if (rawNodes.length > MAX_NODES_PER_PAGE) {
    throw new DomainError('INVALID', `Each canvas page supports at most ${MAX_NODES_PER_PAGE} nodes`)
  }
  const nodes = []
  const nodeIds = new Set()
  for (let i = 0; i < rawNodes.length; i += 1) {
    try {
      const node = normalizeNode(rawNodes[i], i)
      if (nodeIds.has(node.id)) throw new DomainError('INVALID', `Duplicate canvas node ID: ${node.id}`)
      nodeIds.add(node.id)
      nodes.push(node)
    } catch (error) {
      if (strict) throw error
    }
  }
  const rawLinks = Array.isArray(raw.links) ? raw.links : []
  if (rawLinks.length > MAX_LINKS_PER_PAGE) {
    throw new DomainError('INVALID', `Each canvas page supports at most ${MAX_LINKS_PER_PAGE} links`)
  }
  const links = []
  const linkIds = new Set()
  for (let i = 0; i < rawLinks.length; i += 1) {
    try {
      const link = normalizeLink(rawLinks[i], i, nodeIds)
      if (linkIds.has(link.id)) throw new DomainError('INVALID', `Duplicate canvas link ID: ${link.id}`)
      linkIds.add(link.id)
      links.push(link)
    } catch (error) {
      if (strict) throw error
    }
  }
  const rawFrames = Array.isArray(raw.frames) ? raw.frames : []
  if (rawFrames.length > MAX_FRAMES_PER_PAGE) {
    throw new DomainError('INVALID', `Each canvas page supports at most ${MAX_FRAMES_PER_PAGE} frames`)
  }
  const frames = []
  const frameIds = new Set()
  const frameOwner = new Map()
  for (let i = 0; i < rawFrames.length; i += 1) {
    try {
      if (!isPlainObject(rawFrames[i])) throw new DomainError('INVALID', `frames[${i}] must be an object`)
      const rawFrame = rawFrames[i]
      const id = assertSafeId(isNonEmptyString(rawFrame.id) ? rawFrame.id.trim() : uid('frame'), `frames[${i}].id`)
      if (frameIds.has(id) || nodeIds.has(id)) throw new DomainError('INVALID', `Duplicate canvas frame ID: ${id}`)
      const rawMembers = Array.isArray(rawFrame.memberIds) ? rawFrame.memberIds : []
      const memberIds = []
      for (const rawMember of rawMembers) {
        const memberId = assertSafeId(String(rawMember || '').trim(), `frames[${i}].memberIds[]`)
        if (!nodeIds.has(memberId)) throw new DomainError('INVALID', `frames[${i}] references a missing canvas node: ${memberId}`)
        if (frameOwner.has(memberId)) throw new DomainError('INVALID', `Canvas node ${memberId} belongs to more than one frame`)
        if (!memberIds.includes(memberId)) {
          memberIds.push(memberId)
          frameOwner.set(memberId, id)
        }
      }
      const color = isNonEmptyString(rawFrame.color) && CANVAS_COLORS.has(rawFrame.color.trim()) ? rawFrame.color.trim() : 'slate'
      const frame = {
        id,
        title: clip(rawFrame.title, 120) || '区域',
        x: finiteNumber(rawFrame.x, 40),
        y: finiteNumber(rawFrame.y, 40),
        width: finiteNumber(rawFrame.width, 520, 180, 2600),
        height: finiteNumber(rawFrame.height, 360, 120, 2600),
        color,
        collapsed: rawFrame.collapsed === true,
        memberIds,
      }
      frameIds.add(id)
      frames.push(frame)
    } catch (error) {
      if (strict) throw error
    }
  }
  const rawViewport = isPlainObject(raw.viewport) ? raw.viewport : {}
  const viewport = {
    x: finiteNumber(rawViewport.x, 0, -200000, 200000),
    y: finiteNumber(rawViewport.y, 0, -200000, 200000),
    zoom: Math.max(0.3, Math.min(2.2, Number.isFinite(Number(rawViewport.zoom)) ? Number(rawViewport.zoom) : 1)),
  }
  const now = nowIso()
  return {
    id: pageId,
    title,
    order: Number.isInteger(raw.order) && raw.order >= 1 ? raw.order : (existing?.order ?? 1),
    createdAt: existing?.createdAt || now,
    updatedAt: initTimestamp(raw.updatedAt, now),
    revision: existing?.revision ?? 0,
    nodes,
    links,
    frames,
    viewport,
  }
}

function initTimestamp(value, fallback) {
  return isNonEmptyString(value) ? value : fallback
}

export function normalizeCanvasDocumentForImport(raw) {
  if (!isPlainObject(raw) || !Array.isArray(raw.pages)) {
    throw new DomainError('INVALID', 'canvas must be an object with a pages array')
  }
  if (raw.pages.length > MAX_PAGES) {
    throw new DomainError('INVALID', `canvas supports at most ${MAX_PAGES} pages`)
  }
  const pages = []
  const seen = new Set()
  for (const rawPage of raw.pages) {
    const page = normalizeCanvasPage(rawPage, { strict: true })
    if (seen.has(page.id)) throw new DomainError('INVALID', `Duplicate canvas page ID: ${page.id}`)
    seen.add(page.id)
    page.revision = Number.isInteger(rawPage.revision) && rawPage.revision >= 1 ? rawPage.revision : 1
    pages.push(page)
  }
  if (pages.length === 0) {
    const now = nowIso()
    pages.push({
      id: DEFAULT_PAGE_ID, title: DEFAULT_PAGE_TITLE, order: 1, createdAt: now, updatedAt: now, revision: 1,
      nodes: [], links: [], frames: [], viewport: { x: 0, y: 0, zoom: 1 },
    })
  }
  const activePageId = isNonEmptyString(raw.activePageId) && pages.some((p) => p.id === raw.activePageId)
    ? raw.activePageId
    : pages[0].id
  return {
    version: 1,
    activePageId,
    pages: pages.sort((a, b) => (a.order ?? 1) - (b.order ?? 1)),
    updatedAt: initTimestamp(raw.updatedAt, nowIso()),
  }
}

function defaultPage() {
  const now = nowIso()
  return {
    id: DEFAULT_PAGE_ID, title: DEFAULT_PAGE_TITLE, order: 1, createdAt: now, updatedAt: now, revision: 0,
    nodes: [], links: [], frames: [], viewport: { x: 0, y: 0, zoom: 1 },
  }
}

function defaultDocument() {
  return {
    version: 1,
    activePageId: DEFAULT_PAGE_ID,
    pages: [defaultPage()],
    updatedAt: nowIso(),
  }
}

function pageSummary(page) {
  return {
    id: page.id,
    title: page.title,
    order: page.order ?? 1,
    revision: page.revision ?? 0,
    updatedAt: page.updatedAt || null,
    nodeCount: Array.isArray(page.nodes) ? page.nodes.length : 0,
    linkCount: Array.isArray(page.links) ? page.links.length : 0,
    frameCount: Array.isArray(page.frames) ? page.frames.length : 0,
  }
}

async function readDocument(store, bookId) {
  let raw
  try {
    raw = await store.readCanvas(bookId)
  } catch {
    raw = null
  }
  if (!isPlainObject(raw) || !Array.isArray(raw.pages) || raw.pages.length === 0) return defaultDocument()
  const pages = []
  for (const rawPage of raw.pages) {
    try {
      const page = normalizeCanvasPage(rawPage, { strict: false })
      page.revision = Number.isInteger(rawPage.revision) && rawPage.revision >= 1 ? rawPage.revision : 1
      pages.push(page)
    } catch {
      // Skip corrupt pages without discarding other readable pages.
    }
  }
  if (pages.length === 0) return defaultDocument()
  pages.sort((a, b) => (a.order ?? 1) - (b.order ?? 1))
  const activePageId = isNonEmptyString(raw.activePageId) && pages.some((p) => p.id === raw.activePageId)
    ? raw.activePageId
    : pages[0].id
  return {
    version: 1,
    activePageId,
    pages,
    updatedAt: isNonEmptyString(raw.updatedAt) ? raw.updatedAt : nowIso(),
  }
}

function layoutPage(page) {
  const nodes = Array.isArray(page.nodes) ? page.nodes : []
  const links = Array.isArray(page.links) ? page.links : []
  const nodeIds = new Set(nodes.map((n) => n.id))
  const adj = new Map(nodes.map((n) => [n.id, []]))
  const indeg = new Map(nodes.map((n) => [n.id, 0]))
  for (const link of links) {
    if (!nodeIds.has(link.from) || !nodeIds.has(link.to) || link.from === link.to) continue
    adj.get(link.from).push(link.to)
    indeg.set(link.to, (indeg.get(link.to) || 0) + 1)
  }
  const layer = new Map()
  if (links.some((l) => nodeIds.has(l.from) && nodeIds.has(l.to) && l.from !== l.to)) {
    const queue = nodes.filter((n) => (indeg.get(n.id) || 0) === 0).map((n) => n.id)
    const remaining = new Map(indeg)
    for (const id of queue) layer.set(id, 0)
    let guard = 0
    while (queue.length > 0 && guard < nodes.length * 4) {
      guard += 1
      const id = queue.shift()
      const depth = layer.get(id) || 0
      for (const target of adj.get(id) || []) {
        layer.set(target, Math.max(layer.get(target) || 0, depth + 1))
        remaining.set(target, (remaining.get(target) || 0) - 1)
        if ((remaining.get(target) || 0) === 0) queue.push(target)
      }
    }
    // Cycles and disconnected nodes go to the last column in deterministic order.
    let maxLayer = 0
    for (const value of layer.values()) maxLayer = Math.max(maxLayer, value)
    const leftovers = nodes.filter((n) => !layer.has(n.id)).sort((a, b) => (
      (KIND_ORDER[a.kind] ?? 99) - (KIND_ORDER[b.kind] ?? 99) || String(a.title).localeCompare(String(b.title)) || a.id.localeCompare(b.id)
    ))
    leftovers.forEach((n) => layer.set(n.id, maxLayer + 1))
  } else {
    const sorted = [...nodes].sort((a, b) => (
      (KIND_ORDER[a.kind] ?? 99) - (KIND_ORDER[b.kind] ?? 99) || String(a.title).localeCompare(String(b.title)) || a.id.localeCompare(b.id)
    ))
    sorted.forEach((n, i) => layer.set(n.id, i % 4))
  }
  const columns = new Map()
  for (const node of nodes) {
    const col = layer.get(node.id) || 0
    if (!columns.has(col)) columns.set(col, [])
    columns.get(col).push(node)
  }
  const positioned = []
  for (const col of [...columns.keys()].sort((a, b) => a - b)) {
    const columnNodes = columns.get(col).sort((a, b) => (
      (KIND_ORDER[a.kind] ?? 99) - (KIND_ORDER[b.kind] ?? 99) || String(a.title).localeCompare(String(b.title)) || a.id.localeCompare(b.id)
    ))
    let y = 60
    for (const node of columnNodes) {
      const x = 60 + col * 320
      positioned.push({ ...node, x, y })
      y += Math.max(node.height || 156, 130) + 28
    }
  }
  const byId = new Map(positioned.map((n) => [n.id, n]))
  const frames = (Array.isArray(page.frames) ? page.frames : []).map((frame) => {
    const members = (frame.memberIds || []).map((id) => byId.get(id)).filter(Boolean)
    if (members.length === 0) return frame
    const minX = Math.min(...members.map((n) => n.x))
    const minY = Math.min(...members.map((n) => n.y))
    const maxX = Math.max(...members.map((n) => n.x + (n.width || 248)))
    const maxY = Math.max(...members.map((n) => n.y + (n.height || 156)))
    return {
      ...frame,
      x: minX - 24,
      y: minY - 56,
      width: Math.max(260, maxX - minX + 48),
      height: Math.max(160, maxY - minY + 80),
    }
  })
  return {
    ...page,
    nodes: nodes.map((n) => byId.get(n.id) || n),
    links,
    frames,
  }
}

const IMPORT_KIND_BY_TYPE = Object.freeze({
  brief: 'idea', idea: 'idea',
  volume: 'plot', outline: 'plot', scene: 'plot', plan: 'plot', beat: 'plot',
  character: 'character',
  rule: 'world', place: 'world', faction: 'world', ability: 'world', history: 'world', culture: 'world',
  thread: 'foreshadow',
  timeline: 'timeline', event: 'timeline',
  summary: 'note', fact: 'note', state: 'note', note: 'note', style: 'note',
})

function importColor(kind) {
  const map = { idea: 'amber', plot: 'blue', character: 'purple', world: 'green', foreshadow: 'rose', timeline: 'teal', chapter: 'blue', note: 'slate' }
  return map[kind] || 'blue'
}

function linkKindFromLogic(edge) {
  if (edge.kind === 'relation') {
    const cat = String(edge.category || '').trim()
    if (LINK_KIND_SET.has(cat)) return cat
    if (cat === 'alignment') return 'reference'
    return 'causal'
  }
  if (edge.kind === 'reference' || edge.kind === 'source') return 'reference'
  if (edge.kind === 'thread_target' || edge.kind === 'thread_reveal') return 'foreshadow'
  if (edge.kind === 'depends_on') return 'dependency'
  if (edge.kind.startsWith('beat_')) return 'sequence'
  return 'other'
}

export function createCanvasHandlers(deps) {
  const { store, requireBookExists } = deps

  async function handleCanvasGet(args = {}) {
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    await requireBookExists(bookId)
    const doc = await readDocument(store, bookId)
    let page
    if (args.pageId !== undefined && args.pageId !== null && args.pageId !== '') {
      const pageId = assertSafeId(String(args.pageId), 'pageId')
      page = doc.pages.find((p) => p.id === pageId)
      if (!page) throw new DomainError('NOT_FOUND', `Canvas page not found: ${pageId}`)
    } else {
      page = doc.pages.find((p) => p.id === doc.activePageId) || doc.pages[0]
    }
    const pages = doc.pages.map(pageSummary)
    return {
      bookId,
      pages,
      activePageId: page.id,
      page,
      persisted: typeof store.readCanvas === 'function' ? (await store.readCanvas(bookId)) !== null : false,
    }
  }

  async function handleCanvasSave(args = {}, actor) {
    assertAuthorConfirm(actor, 'Saving a canvas page requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const pageId = assertSafeId(String(args.pageId || args.page?.id || DEFAULT_PAGE_ID), 'pageId')
    const rawPage = isPlainObject(args.page) ? { ...args.page, id: pageId } : null
    if (!rawPage) throw new DomainError('INVALID', 'page must be an object')
    checkSecrets(rawPage, 'SECRET')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const doc = await readDocument(store, bookId)
      const idx = doc.pages.findIndex((p) => p.id === pageId)
      const existing = idx >= 0 ? doc.pages[idx] : null
      if (args.expectedRevision !== undefined && args.expectedRevision !== null) {
        if (!Number.isInteger(args.expectedRevision) || args.expectedRevision < 0) {
          throw new DomainError('INVALID', 'expectedRevision must be a non-negative integer')
        }
        if ((existing?.revision ?? 0) !== args.expectedRevision) {
          throw new DomainError('CONFLICT', 'Canvas page has changed; reload before saving', {
            currentRevision: existing?.revision ?? 0,
          })
        }
      }
      const page = normalizeCanvasPage(rawPage, { existing, strict: true })
      const now = nowIso()
      page.createdAt = existing?.createdAt || now
      page.updatedAt = now
      page.revision = (existing?.revision ?? 0) + 1
      page.order = existing?.order ?? (doc.pages.length + 1)
      if (idx >= 0) doc.pages[idx] = page
      else doc.pages.push(page)
      doc.pages.sort((a, b) => (a.order ?? 1) - (b.order ?? 1))
      doc.activePageId = page.id
      doc.updatedAt = now
      await store.writeCanvas(bookId, doc)
      return {
        page,
        pages: doc.pages.map(pageSummary),
        activePageId: doc.activePageId,
      }
    })
  }

  async function handleCanvasPageCreate(args = {}, actor) {
    assertAuthorConfirm(actor, 'Creating a canvas page requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const doc = await readDocument(store, bookId)
      if (doc.pages.length >= MAX_PAGES) {
        throw new DomainError('INVALID', `canvas supports at most ${MAX_PAGES} pages`)
      }
      const id = uid('page')
      const now = nowIso()
      const page = {
        id,
        title: clip(args.title, 80) || `画布 ${doc.pages.length + 1}`,
        order: Math.max(0, ...doc.pages.map((p) => p.order ?? 1)) + 1,
        createdAt: now,
        updatedAt: now,
        revision: 1,
        nodes: [],
        links: [],
        frames: [],
        viewport: { x: 0, y: 0, zoom: 1 },
      }
      doc.pages.push(page)
      doc.activePageId = id
      doc.updatedAt = now
      await store.writeCanvas(bookId, doc)
      return { page, pages: doc.pages.map(pageSummary), activePageId: id }
    })
  }

  async function handleCanvasPageDelete(args = {}, actor) {
    assertAuthorConfirm(actor, 'Deleting a canvas page requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const pageId = assertSafeId(String(args.pageId || ''), 'pageId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const doc = await readDocument(store, bookId)
      if (doc.pages.length <= 1) throw new DomainError('INVALID', '至少保留一张画布页面')
      const next = doc.pages.filter((p) => p.id !== pageId)
      if (next.length === doc.pages.length) throw new DomainError('NOT_FOUND', `Canvas page not found: ${pageId}`)
      doc.pages = next
      if (!next.some((p) => p.id === doc.activePageId)) doc.activePageId = next[0].id
      doc.updatedAt = nowIso()
      await store.writeCanvas(bookId, doc)
      const page = doc.pages.find((p) => p.id === doc.activePageId) || doc.pages[0]
      return { page, pages: doc.pages.map(pageSummary), activePageId: doc.activePageId }
    })
  }

  async function handleCanvasAutoLayout(args = {}, actor) {
    assertAuthorConfirm(actor, 'Auto-layout requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const pageIdArg = args.pageId !== undefined && args.pageId !== null && args.pageId !== ''
      ? assertSafeId(String(args.pageId), 'pageId')
      : null
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const doc = await readDocument(store, bookId)
      const idx = pageIdArg
        ? doc.pages.findIndex((p) => p.id === pageIdArg)
        : doc.pages.findIndex((p) => p.id === doc.activePageId)
      if (idx < 0) throw new DomainError('NOT_FOUND', 'Canvas page not found; save the page before auto-layout')
      const laidOut = layoutPage(doc.pages[idx])
      const page = normalizeCanvasPage(laidOut, { existing: doc.pages[idx], strict: true })
      const now = nowIso()
      page.createdAt = doc.pages[idx].createdAt
      page.updatedAt = now
      page.revision = (doc.pages[idx].revision ?? 0) + 1
      page.order = doc.pages[idx].order
      doc.pages[idx] = page
      doc.activePageId = page.id
      doc.updatedAt = now
      await store.writeCanvas(bookId, doc)
      return { page, pages: doc.pages.map(pageSummary), activePageId: page.id }
    })
  }

  async function handleCanvasImportFromBook(args = {}, actor) {
    assertAuthorConfirm(actor, 'Importing book structure onto canvas requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const [chapterIndex, recordsMap] = await Promise.all([
        store.readChapterIndex(bookId),
        store.readRecords(bookId),
      ])
      const chapters = sortChapters(Object.values(chapterIndex || {}).filter((c) => c && !c.deletedAt))
      const records = Object.values(recordsMap || {})
      const logic = buildLogicGraph({ chapters, records })
      const nodes = []
      const usedIds = new Set()
      const addNode = (id, kind, title, text, extra = {}) => {
        if (nodes.length >= MAX_NODES_PER_PAGE || usedIds.has(id)) return
        try {
          const safeId = assertSafeId(id, 'canvasNodeId')
          usedIds.add(safeId)
          nodes.push({
            id: safeId,
            kind: NODE_KIND_SET.has(kind) ? kind : 'note',
            title: clip(title || id, 160),
            text: clip(text || '', 1200),
            x: 80,
            y: 80,
            width: 248,
            height: 156,
            color: importColor(kind),
            tags: [],
            recordId: safeId,
            ...extra,
          })
        } catch {
          // Ignore IDs that cannot be represented on the canvas.
        }
      }
      const priority = ['brief', 'idea', 'volume', 'outline', 'scene', 'plan', 'beat', 'character', 'thread', 'timeline', 'event', 'rule', 'place', 'faction', 'ability', 'history', 'culture', 'summary', 'fact', 'state', 'note', 'style']
      const ordered = [...records].sort((a, b) => {
        const ai = priority.indexOf(a.type)
        const bi = priority.indexOf(b.type)
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi) || String(a.title || '').localeCompare(String(b.title || ''))
      })
      for (const rec of ordered) {
        if (!rec || rec.type === 'relation') continue
        const kind = IMPORT_KIND_BY_TYPE[rec.type] || 'note'
        addNode(rec.id, kind, rec.title || rec.id, rec.text || '', { tags: rec.type ? [rec.type] : [] })
      }
      for (const ch of chapters) {
        if (!usedIds.has(ch.id)) {
          addNode(ch.id, 'chapter', ch.title || ch.id, ch.summary || '', { tags: ['chapter'] })
        }
      }
      const links = []
      for (const edge of logic.edges) {
        if (links.length >= MAX_LINKS_PER_PAGE) break
        if (!usedIds.has(edge.from) || !usedIds.has(edge.to)) continue
        const kind = linkKindFromLogic(edge)
        links.push({
          id: uid('link'),
          from: edge.from,
          to: edge.to,
          kind,
          label: clip(edge.label || edge.category || '', 120),
          color: kind === 'conflict' ? 'rose' : kind === 'causal' ? 'amber' : kind === 'foreshadow' ? 'purple' : 'grey',
        })
      }
      const doc = await readDocument(store, bookId)
      const now = nowIso()
      const page = layoutPage({
        id: uid('page'),
        title: clip(args.title, 80) || '作品导入画布',
        order: Math.max(0, ...doc.pages.map((p) => p.order ?? 1)) + 1,
        createdAt: now,
        updatedAt: now,
        revision: 1,
        nodes,
        links,
        frames: [],
        viewport: { x: 0, y: 0, zoom: 1 },
      })
      const normalized = normalizeCanvasPage(page, { strict: true })
      normalized.createdAt = now
      normalized.updatedAt = now
      normalized.revision = 1
      if (doc.pages.length >= MAX_PAGES) doc.pages.shift()
      doc.pages.push(normalized)
      doc.activePageId = normalized.id
      doc.updatedAt = now
      await store.writeCanvas(bookId, doc)
      return { page: normalized, pages: doc.pages.map(pageSummary), activePageId: normalized.id, imported: { nodes: normalized.nodes.length, links: normalized.links.length } }
    })
  }

  return {
    'canvas.get': handleCanvasGet,
    'canvas.save': handleCanvasSave,
    'canvas.pageCreate': handleCanvasPageCreate,
    'canvas.pageDelete': handleCanvasPageDelete,
    'canvas.autoLayout': handleCanvasAutoLayout,
    'canvas.importFromBook': handleCanvasImportFromBook,
  }
}
