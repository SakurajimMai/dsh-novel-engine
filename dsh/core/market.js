import { createHash, randomBytes } from 'node:crypto'
import {
  DomainError,
  assertAuthorConfirm,
  assertSafeId,
  checkSecrets,
  isNonEmptyString,
  isPlainObject,
} from './domain.js'

export const MARKET_ACTIONS = Object.freeze([
  'market.sources',
  'market.get',
  'market.scan',
  'market.analyze',
  'market.saveTopics',
  'market.deleteTopic',
  'market.createBrief',
])

export const MARKET_SIGNAL_TYPES = Object.freeze([
  'genre', 'protagonist', 'advantage', 'opening', 'relationship', 'title', 'differentiation', 'crowded',
])
const SIGNAL_TYPE_SET = new Set(MARKET_SIGNAL_TYPES)
const SIGNAL_TYPE_LABELS = Object.freeze({
  genre: '热门题材',
  protagonist: '主角身份',
  advantage: '金手指 / 核心优势',
  opening: '开局爆点',
  relationship: '关系卖点',
  title: '标题句式',
  differentiation: '差异化机会',
  crowded: '拥挤套路',
})

export const MARKET_SOURCES = Object.freeze([
  { platform: 'fanqie', platformLabel: '番茄小说', listKey: 'reading', listLabel: '阅读榜', channel: 'general', sourceUrl: 'https://fanqienovel.com/rank' },
  { platform: 'fanqie', platformLabel: '番茄小说', listKey: 'new_book', listLabel: '新书榜', channel: 'general', sourceUrl: 'https://fanqienovel.com/rank/1_1' },
  { platform: 'qidian', platformLabel: '起点中文网', listKey: 'hotsales', listLabel: '畅销榜', channel: 'male', sourceUrl: 'https://m.qidian.com/rank/hotsales/' },
  { platform: 'qidian', platformLabel: '起点中文网', listKey: 'monthly_ticket', listLabel: '月票榜', channel: 'male', sourceUrl: 'https://m.qidian.com/rank/yuepiao/' },
  { platform: 'qidian', platformLabel: '起点中文网', listKey: 'new_book', listLabel: '新书榜', channel: 'male', sourceUrl: 'https://m.qidian.com/rank/' },
  { platform: 'jinjiang', platformLabel: '晋江文学城', listKey: 'monthly', listLabel: '月度榜', channel: 'female', sourceUrl: 'https://m.jjwxc.net/rank/naturalmore/5' },
  { platform: 'jinjiang', platformLabel: '晋江文学城', listKey: 'quarterly', listLabel: '季度榜', channel: 'female', sourceUrl: 'https://m.jjwxc.net/rank/naturalmore/6' },
  { platform: 'jinjiang', platformLabel: '晋江文学城', listKey: 'new_author', listLabel: '新晋作者榜', channel: 'female', sourceUrl: 'https://m.jjwxc.net/rank/naturalmore/29' },
])

const PLATFORM_SET = new Set(['fanqie', 'qidian', 'jinjiang'])
const MAX_ITEMS_PER_LIST = 30
const MAX_SCANS = 12
const MAX_REPORTS = 20
const MAX_SAVED_TOPICS = 200
const SCAN_CACHE_MS = 30 * 60 * 1000
const FETCH_TIMEOUT_MS = 20000
const DETAIL_TIMEOUT_MS = 15000
const LLM_TIMEOUT_MS = 150000
const MAX_SELECTED_WORKS = 80
const MAX_SIGNALS = 40
const MAX_SAVED_BRIEF_SIGNALS = 5

function uid(prefix) {
  return `${prefix}_${randomBytes(6).toString('hex')}`
}

function nowIso() {
  return new Date().toISOString()
}

function clip(value, max) {
  const text = String(value ?? '')
  return text.length > max ? text.slice(0, max) : text
}

const NAMED_ENTITIES = { amp: '&', apos: "'", gt: '>', lt: '<', nbsp: ' ', quot: '"' }

function decodeEntities(value) {
  return String(value ?? '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (_, key) => {
    if (key.startsWith('#')) {
      const hex = key[1]?.toLowerCase() === 'x'
      const code = Number.parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : ''
    }
    return NAMED_ENTITIES[key.toLowerCase()] ?? ''
  })
}

function plainText(value) {
  return decodeEntities(String(value ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
}

function absoluteUrl(base, value) {
  return new URL(value.startsWith('//') ? `https:${value}` : value, base).toString()
}

function extractTags(synopsis) {
  const bracketed = String(synopsis ?? '').match(/^[【〖\[]([^】〗\]]+)[】〗\]]/g) ?? []
  return bracketed.flatMap((part) => plainText(part).replace(/^[【〖\[]|[】〗\]]$/g, '').split(/[+＋、|]/))
    .map((tag) => tag.trim()).filter(Boolean).slice(0, 12)
}

export function hasPrivateUseCharacters(value) {
  return /[\uE000-\uF8FF]/u.test(String(value ?? ''))
}

function extractWorkId(platform, sourceUrl) {
  const match = String(sourceUrl).match(/\/(?:page|book2?|novel|book)\/(\d+)/i)
  if (match) return `${platform}:${match[1]}`
  return `${platform}:${createHash('sha1').update(String(sourceUrl)).digest('hex').slice(0, 12)}`
}

export function parseFanqieRanking(html, source) {
  const blocks = String(html).match(/<div class="rank-book-item">[\s\S]*?(?=<div class="rank-book-item">|<\/main>|<footer|<\/body>)/g) ?? []
  return blocks.slice(0, MAX_ITEMS_PER_LIST).flatMap((block, index) => {
    const titleMatch = block.match(/<div class="title">\s*<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/)
    if (!titleMatch) return []
    const synopsis = plainText(block.match(/<div class="desc abstract[^>]*>([\s\S]*?)<\/div>/)?.[1])
    const footer = plainText(block.match(/<div class="book-item-footer">([\s\S]*?)<\/div>/)?.[1])
    const sourceUrl = absoluteUrl(source.sourceUrl, titleMatch[1])
    return [{
      id: extractWorkId('fanqie', sourceUrl),
      platform: 'fanqie',
      platformLabel: source.platformLabel,
      listKey: source.listKey,
      listLabel: source.listLabel,
      rank: Number(block.match(/book-item-index"><h1>(\d+)<\/h1>/)?.[1] ?? index + 1),
      title: plainText(titleMatch[2]),
      author: plainText(block.match(/<div class="author">[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/)?.[1]),
      tags: extractTags(synopsis),
      synopsis: synopsis.slice(0, 800),
      heatLabel: footer.match(/在读[^\s，。]*/)?.[0],
      serialStatus: footer.match(/连载中|已完结/)?.[0],
      sourceUrl,
    }]
  })
}

export function parseFanqieDetail(html, item) {
  const title = plainText(String(html).match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1])
  const author = plainText(String(html).match(/author-name-text[^>]*>([\s\S]*?)<\/a>/)?.[1])
  const synopsis = plainText(String(html).match(/<div class="page-abstract-content"[^>]*>\s*<p[^>]*>([\s\S]*?)<\/p>/)?.[1])
  if (!title || hasPrivateUseCharacters(title)) throw new Error('作品详情页未提供可读书名')
  return {
    ...item,
    title,
    author: author && !hasPrivateUseCharacters(author) ? author : undefined,
    synopsis: synopsis && !hasPrivateUseCharacters(synopsis) ? synopsis.slice(0, 800) : undefined,
    tags: synopsis && !hasPrivateUseCharacters(synopsis) ? extractTags(synopsis) : [],
  }
}

export function parseQidianRanking(html, source) {
  const escapedLabel = source.listLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(`<a[^>]+href="([^"]*\\/book\\/[^"?]+)[^"]*"[^>]*>[\\s\\S]*?<h2[^>]+title="${escapedLabel}第(\\d+)位"[^>]*>([\\s\\S]*?)<\\/h2>[\\s\\S]*?<p[^>]*class="[^"]*subTitle[^"]*"[^>]*>([\\s\\S]*?)<\\/p>[\\s\\S]*?<\\/a>`, 'g')
  return Array.from(String(html).matchAll(pattern)).slice(0, MAX_ITEMS_PER_LIST).map((match) => {
    const subTitle = plainText(match[4])
    const parts = subTitle.split('·').map((part) => part.trim()).filter(Boolean)
    const sourceUrl = absoluteUrl(source.sourceUrl, match[1])
    return {
      id: extractWorkId('qidian', sourceUrl),
      platform: 'qidian',
      platformLabel: source.platformLabel,
      listKey: source.listKey,
      listLabel: source.listLabel,
      rank: Number(match[2]),
      title: plainText(match[3]),
      author: parts[0],
      category: parts[1],
      tags: parts[1] ? [parts[1]] : [],
      heatLabel: parts[2],
      sourceUrl,
    }
  })
}

export function parseJinjiangRanking(html, source) {
  const items = Array.from(String(html).matchAll(/<li[^>]*>\s*<a href="(\/book2\/\d+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<\/li>/g))
  return items.slice(0, MAX_ITEMS_PER_LIST).map((match, index) => {
    const sourceUrl = absoluteUrl(source.sourceUrl, match[1])
    return {
      id: extractWorkId('jinjiang', sourceUrl),
      platform: 'jinjiang',
      platformLabel: source.platformLabel,
      listKey: source.listKey,
      listLabel: source.listLabel,
      rank: index + 1,
      title: plainText(match[2]),
      tags: [],
      sourceUrl,
    }
  })
}

function decodeHtml(bytes, response) {
  const header = response.headers?.get?.('content-type')?.match(/charset=([^;]+)/i)?.[1]?.trim()
  const probe = new TextDecoder('latin1').decode(bytes.slice(0, 4096))
  const meta = probe.match(/charset\s*=\s*["']?([\w-]+)/i)?.[1]
  const charset = header || meta || 'utf-8'
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder('utf-8').decode(bytes)
  }
}

async function fetchHtml(fetchImpl, url, timeoutMs = FETCH_TIMEOUT_MS) {
  if (typeof fetchImpl !== 'function') throw new Error('当前运行环境没有可用的 fetch 实现')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetchImpl(url, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; Novel-Engine-Market-Radar/1.0; public-ranking-metadata-only)' },
      signal: controller.signal,
    })
    if (!response.ok) throw new Error(`榜单页面返回 HTTP ${response.status}`)
    const bytes = new Uint8Array(await response.arrayBuffer())
    return decodeHtml(bytes, response)
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('读取公开榜单超时')
    throw error
  } finally {
    clearTimeout(timer)
  }
}

async function hydrateFanqieItems(fetchImpl, items) {
  const hydrated = []
  for (let offset = 0; offset < items.length; offset += 4) {
    const batch = await Promise.all(items.slice(offset, offset + 4).map(async (item) => {
      const containsObfuscated = [item.title, item.author, item.synopsis].some(hasPrivateUseCharacters)
      if (!containsObfuscated) return item
      let detailUrl
      try {
        const parsed = new URL(item.sourceUrl)
        if (parsed.protocol !== 'https:' || (parsed.hostname !== 'fanqienovel.com' && !parsed.hostname.endsWith('.fanqienovel.com'))) return null
        detailUrl = parsed.toString()
      } catch {
        return null
      }
      try {
        return parseFanqieDetail(await fetchHtml(fetchImpl, detailUrl, DETAIL_TIMEOUT_MS), item)
      } catch {
        return null
      }
    }))
    hydrated.push(...batch.filter(Boolean))
  }
  return hydrated.map((item) => ({ ...item, title: item.title, author: item.author, synopsis: item.synopsis, tags: item.tags }))
    .filter((item) => item.title && !hasPrivateUseCharacters(item.title))
}

async function collectSource(fetchImpl, source) {
  const html = await fetchHtml(fetchImpl, source.sourceUrl)
  let items
  if (source.platform === 'fanqie') items = parseFanqieRanking(html, source)
  else if (source.platform === 'qidian') items = parseQidianRanking(html, source)
  else if (source.platform === 'jinjiang') items = parseJinjiangRanking(html, source)
  else throw new Error(`不支持的榜单平台：${source.platform}`)
  if (items.length === 0) throw new Error('榜单页面结构可能已变化，未识别到公开作品元数据')
  const cleaned = source.platform === 'fanqie' ? await hydrateFanqieItems(fetchImpl, items) : items
  if (cleaned.length === 0) throw new Error('公开榜单中没有可读取的作品条目')
  return cleaned.slice(0, MAX_ITEMS_PER_LIST)
}

function uniqueWorks(items) {
  const map = new Map()
  for (const item of items) {
    if (!item || !item.id) continue
    const existing = map.get(item.id)
    if (!existing) {
      map.set(item.id, { ...item, lists: [{ platform: item.platform, platformLabel: item.platformLabel, listKey: item.listKey, listLabel: item.listLabel, rank: item.rank }] })
    } else {
      existing.lists.push({ platform: item.platform, platformLabel: item.platformLabel, listKey: item.listKey, listLabel: item.listLabel, rank: item.rank })
      if (!existing.author && item.author) existing.author = item.author
      if (!existing.category && item.category) existing.category = item.category
      if (!existing.synopsis && item.synopsis) existing.synopsis = item.synopsis
      if (!existing.heatLabel && item.heatLabel) existing.heatLabel = item.heatLabel
      if ((!existing.tags || existing.tags.length === 0) && item.tags?.length) existing.tags = item.tags
    }
  }
  return [...map.values()]
}

function flatScanItems(scan) {
  return uniqueWorks((scan?.sources || []).flatMap((source) => source.items || []))
}

function sourceSignature(scan) {
  return (scan?.sources || [])
    .filter((source) => source.status !== 'failed')
    .map((source) => `${source.platform}:${source.listKey}`)
    .sort()
    .join('|')
}

function scanHasData(scan) {
  return Boolean(scan && Array.isArray(scan.sources) && scan.sources.some((source) => (source.items || []).length > 0))
}

function findComparablePrevious(doc, scan) {
  if (!scan || !scanHasData(scan)) return null
  const signature = sourceSignature(scan)
  if (!signature) return null
  return [...(doc.scans || [])]
    .filter((other) => other.id !== scan.id && scanHasData(other) && sourceSignature(other) === signature && String(other.createdAt || '') < String(scan.createdAt || ''))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0] || null
}

function countTermsFromItems(items) {
  const counts = new Map()
  for (const item of items) {
    const terms = []
    if (item.category) terms.push({ kind: '分类', name: item.category })
    for (const tag of item.tags || []) terms.push({ kind: '标签', name: tag })
    for (const term of terms) {
      const key = `${term.kind}:${term.name}`
      counts.set(key, { ...term, count: (counts.get(key)?.count || 0) + 1 })
    }
  }
  return counts
}

function countTerms(scan) {
  return countTermsFromItems(flatScanItems(scan))
}

export function computeMarketTrends(latestScan, previousScan, options = {}) {
  if (!latestScan) return { hasHistory: false, items: [], reason: 'no_scan' }
  const latestSig = sourceSignature(latestScan)
  const comparable = previousScan && latestSig && sourceSignature(previousScan) === latestSig
    ? previousScan
    : null
  const selectedIds = Array.isArray(options.selectedIds) ? options.selectedIds : null
  let currentItems = flatScanItems(latestScan)
  let previousItems = comparable ? flatScanItems(comparable) : []
  if (selectedIds) {
    const selectedSet = new Set(selectedIds)
    currentItems = currentItems.filter((item) => selectedSet.has(item.id))
    previousItems = previousItems.filter((item) => selectedSet.has(item.id))
  }
  const current = countTermsFromItems(currentItems)
  const previous = countTermsFromItems(previousItems)
  const hasHistory = Boolean(comparable && currentItems.length > 0 && previousItems.length > 0)
  const items = [...current.values()].map((entry) => {
    const prev = previous.get(`${entry.kind}:${entry.name}`)?.count
    let trend
    if (!hasHistory) trend = '当前高频'
    else if (prev === undefined) trend = '新出现'
    else if (entry.count > prev * 1.15) trend = '升温'
    else if (entry.count < prev * 0.85) trend = '降温'
    else trend = '稳定'
    return { kind: entry.kind, name: entry.name, count: entry.count, previousCount: prev ?? 0, trend }
  }).sort((a, b) => b.count - a.count).slice(0, 16)
  return {
    hasHistory,
    items,
    ...(hasHistory ? {} : { reason: !comparable ? (previousScan ? 'incomparable' : 'no_history') : 'no_overlap' }),
  }
}

function defaultSelection(scan) {
  if (!scan) return []
  const flat = (scan.sources || []).flatMap((source) => (source.items || []).map((item) => ({ ...item, listKey: source.listKey })))
  const preferred = flat.filter((item) => item.listKey === 'new_book' || item.listKey === 'new_author')
  const pool = preferred.length > 0 ? preferred : flat
  return [...new Set(pool.map((item) => item.id))].slice(0, 40)
}

function extractJsonObject(text) {
  const raw = String(text || '').trim()
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1] : raw
  try { return JSON.parse(candidate) } catch { /* continue */ }
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start >= 0 && end > start) return JSON.parse(candidate.slice(start, end + 1))
  throw new Error('无法解析为 JSON')
}

function normalizeSignal(raw, selectedTitles) {
  if (!isPlainObject(raw)) return null
  const type = String(raw.type || '').trim()
  if (!SIGNAL_TYPE_SET.has(type)) return null
  const name = clip(raw.name || raw.title, 80).trim()
  const summary = clip(raw.summary || raw.description || raw.text, 600).trim()
  if (!name || !summary) return null
  const heat = ['high', 'medium', 'low'].includes(String(raw.heat || '').toLowerCase()) ? String(raw.heat).toLowerCase() : 'medium'
  const crowding = ['high', 'medium', 'low'].includes(String(raw.crowding || '').toLowerCase()) ? String(raw.crowding).toLowerCase() : 'medium'
  const titleSet = new Set(selectedTitles.map((t) => t.toLowerCase()))
  const rawEvidence = Array.isArray(raw.evidence) ? raw.evidence : (isNonEmptyString(raw.evidence) ? [raw.evidence] : [])
  const evidence = []
  for (const item of rawEvidence) {
    let title = ''
    if (typeof item === 'string') title = item.trim()
    else if (isPlainObject(item) && isNonEmptyString(item.title)) title = item.title.trim()
    if (!title) continue
    if (titleSet.has(title.toLowerCase()) && !evidence.includes(title)) evidence.push(title)
  }
  const trend = ['当前高频', '升温', '稳定', '降温', '新出现'].includes(raw.trend) ? raw.trend : undefined
  return {
    type,
    typeLabel: SIGNAL_TYPE_LABELS[type],
    name,
    summary,
    heat,
    crowding,
    evidence,
    ...(evidence.length === 0 ? { unverified: true } : {}),
    ...(trend ? { trend } : {}),
  }
}

async function callMarketLlm(runner, { system, prompt, maxTokens = 3200 }) {
  if (typeof runner !== 'function') throw new DomainError('MODEL_UNAVAILABLE', '未检测到可用的 DSH 默认模型，无法进行市场分析；请先在 DSH 中配置默认模型。')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS)
  try {
    const result = await runner({
      system,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
      maxTokens,
      signal: controller.signal,
    })
    if (!result || !isNonEmptyString(result.text)) throw new DomainError('MODEL_EMPTY', '模型没有返回有效的市场分析内容')
    return { text: result.text, provider: result.provider || '', model: result.model || '', usage: isPlainObject(result.usage) ? result.usage : null }
  } catch (error) {
    if (error instanceof DomainError) throw error
    if (error?.name === 'AbortError') throw new DomainError('MODEL_TIMEOUT', '市场分析模型调用超时，请稍后重试')
    throw new DomainError('MODEL_ERROR', `市场分析模型调用失败：${error?.message || String(error)}`)
  } finally {
    clearTimeout(timer)
  }
}

export function createMarketHandlers(deps) {
  const { store, fetchImpl, getLlmRunner, saveRecord } = deps

  async function readDoc() {
    return store.readMarketRadar()
  }

  async function handleSources() {
    return { sources: MARKET_SOURCES.map((s) => ({ ...s })) }
  }

  async function handleGet() {
    const doc = await readDoc()
    const scans = [...doc.scans].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    const latestScan = scans[0] || null
    const previousScan = latestScan ? findComparablePrevious(doc, latestScan) : null
    const reports = [...doc.reports].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    return {
      sources: MARKET_SOURCES.map((s) => ({ ...s })),
      latestScan,
      previousScanAt: previousScan?.createdAt || null,
      latestReport: reports[0] || null,
      reports: reports.slice(0, 8),
      savedTopics: doc.savedTopics || [],
      trends: computeMarketTrends(latestScan, previousScan),
      defaultSelectedIds: defaultSelection(latestScan),
      signalTypes: MARKET_SIGNAL_TYPES.map((id) => ({ id, label: SIGNAL_TYPE_LABELS[id] })),
    }
  }

  async function handleScan(args = {}) {
    const requestedPlatforms = Array.isArray(args.platforms) && args.platforms.length > 0
      ? [...new Set(args.platforms.map((p) => String(p).trim()))]
      : ['fanqie', 'qidian', 'jinjiang']
    for (const platform of requestedPlatforms) {
      if (!PLATFORM_SET.has(platform)) throw new DomainError('INVALID', `platform must be one of ${[...PLATFORM_SET].join(' | ')}`)
    }
    const selectedSources = MARKET_SOURCES.filter((s) => requestedPlatforms.includes(s.platform))
    const doc = await readDoc()
    const latest = [...doc.scans].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0] || null
    const latestPlatforms = latest ? [...new Set((latest.sources || []).map((s) => s.platform))].sort() : []
    const wantPlatforms = [...new Set(requestedPlatforms)].sort()
    if (args.force !== true && latest && latestPlatforms.join(',') === wantPlatforms.join(',') && (Date.now() - Date.parse(latest.createdAt || 0)) < SCAN_CACHE_MS) {
      return { scan: latest, cached: true }
    }
    const results = await Promise.allSettled(selectedSources.map(async (source) => {
      const items = await collectSource(fetchImpl, source)
      return { ...source, status: 'ok', itemsCount: items.length, items }
    }))
    const sources = results.map((result, idx) => {
      const source = selectedSources[idx]
      if (result.status === 'fulfilled') return result.value
      return {
        ...source,
        status: 'failed',
        error: clip(result.reason?.message || String(result.reason || '读取失败'), 200),
        itemsCount: 0,
        items: [],
      }
    })
    const totalItems = sources.reduce((sum, s) => sum + (s.items?.length || 0), 0)
    if (totalItems === 0) {
      const failed = sources.map((s) => `${s.platformLabel}·${s.listLabel}：${s.error || '失败'}`).join('；')
      throw new DomainError('MARKET_SCAN_EMPTY', `本次扫榜未获取到任何公开榜单数据，请稍后重试或检查网络。${failed ? `（${failed}）` : ''}`)
    }
    const scan = {
      id: uid('mscan'),
      createdAt: nowIso(),
      platforms: wantPlatforms,
      sources,
      totalItems,
      partial: sources.some((s) => s.status === 'failed'),
    }
    await store.withLock('__market_radar__', async () => {
      const fresh = await readDoc()
      fresh.scans.unshift(scan)
      fresh.scans = fresh.scans.slice(0, MAX_SCANS)
      await store.writeMarketRadar(fresh)
    })
    return { scan, cached: false }
  }

  async function resolveScan(id) {
    const doc = await readDoc()
    const targetId = isNonEmptyString(id) ? String(id).trim() : null
    const scan = targetId ? doc.scans.find((s) => s.id === targetId) : [...doc.scans].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0]
    if (!scan) throw new DomainError('NOT_FOUND', targetId ? `Market scan not found: ${targetId}` : '还没有扫榜数据，请先扫榜')
    return scan
  }

  async function handleAnalyze(args = {}) {
    const scan = await resolveScan(args.scanId)
    if (!Array.isArray(args.selectedIds) || args.selectedIds.length === 0) {
      throw new DomainError('INVALID', '请至少选择一部榜单作品再开始 AI 分析')
    }
    const allItems = new Map()
    for (const source of scan.sources || []) {
      for (const item of source.items || []) {
        if (!allItems.has(item.id)) allItems.set(item.id, { ...item, lists: [] })
        allItems.get(item.id).lists.push({ platformLabel: item.platformLabel, listLabel: item.listLabel, rank: item.rank })
      }
    }
    const selectedIds = []
    for (const rawId of args.selectedIds) {
      const id = String(rawId || '').trim()
      if (!id) continue
      if (!allItems.has(id)) throw new DomainError('INVALID', `选中的作品不在本次扫榜快照中：${id}`)
      if (!selectedIds.includes(id)) selectedIds.push(id)
    }
    if (selectedIds.length === 0) throw new DomainError('INVALID', '请至少选择一部榜单作品再开始 AI 分析')
    if (selectedIds.length > MAX_SELECTED_WORKS) throw new DomainError('INVALID', `最多选择 ${MAX_SELECTED_WORKS} 部作品用于 AI 分析`)
    const selected = selectedIds.map((id) => allItems.get(id))
    const selectedTitles = selected.map((item) => item.title).filter(isNonEmptyString)
    const doc = await readDoc()
    const previousScan = findComparablePrevious(doc, scan)
    const trends = computeMarketTrends(scan, previousScan, { selectedIds })
    const worksText = selected.map((item, idx) => {
      const lists = [...new Set((item.lists || []).map((l) => `${l.platformLabel}·${l.listLabel}第${l.rank}位`))].join('；')
      const tags = (item.tags || []).length ? ` | 标签：${item.tags.join('、')}` : ''
      return `${idx + 1}. 书名《${item.title}》` +
        `${item.author ? ` | 作者：${item.author}` : ''}` +
        `${item.category ? ` | 分类：${item.category}` : ''}${tags}` +
        `${item.heatLabel ? ` | 热度标注：${item.heatLabel}` : ''}` +
        `${item.serialStatus ? ` | 状态：${item.serialStatus}` : ''}` +
        ` | 上榜：${lists || `${item.platformLabel}·${item.listLabel}`}` +
        `${item.synopsis ? `\n   简介：${clip(item.synopsis.replace(/\s+/g, ' '), 280)}` : ''}`
    }).join('\n')
    const platformNames = [...new Set(selected.flatMap((item) => (item.lists || []).map((l) => l.platformLabel)).filter(Boolean))]
    const trendText = trends.items.slice(0, 12).map((t) => `${t.kind}:${t.name}（${t.count}本${trends.hasHistory ? `，${t.trend}` : ''}）`).join('；') || '暂无'
    const system = '你是网络文学市场题材分析编辑。你只输出严格合法的 JSON，不输出解释、Markdown 或额外文字。你只能依据作者选中的公开榜单作品元数据做归纳，不得编造未出现的书名、题材、热度数字或平台榜单。不得复制、复述或拼凑榜单作品的专有设定、人物姓名或完整书名；需要描述人物时只使用身份/职能称谓（如"女经纪人""落魄画师"）。没有可比较历史快照时，不得判断"升温/降温"。'
    const prompt = [
      `本次榜单扫描时间：${scan.createdAt}`,
      `涉及平台：${platformNames.join('、') || '未知'}`,
      `已选作品范围（共 ${selected.length} 部，仅分析这些作品）：`,
      worksText,
      '',
      `当前公开榜单中的分类/标签频次（来自本次快照）：${trendText}`,
      `是否具备可比较历史快照：${trends.hasHistory ? '是（仅限相同成功榜单组合）' : '否（只能称为"当前高频"，不要声称升温或降温）'}`,
      '',
      '请输出 JSON 对象，结构：',
      '{"summary":"对当前选中范围的整体市场观察（200字内）","signals":[{"type":"genre|protagonist|advantage|opening|relationship|title|differentiation|crowded","name":"信号名称（不要使用具体书名作为名称）","summary":"具体可执行的市场判断","heat":"high|medium|low","crowding":"high|medium|low","evidence":["必须来自上述选中作品书名的精确列表"],"trend":"当前高频|升温|稳定|降温|新出现"}],"productionFoundation":{"genre":"题材基底建议","progression":"推进模式建议","notes":"说明"}}',
      '要求：',
      '1. 只从已选作品提炼信号；每个信号尽量给出 1–3 条 evidence，evidence 必须精确使用已选作品书名；没有 evidence 的信号会被标记为待核实。',
      '2. 覆盖至少有：热门题材(genre)、主角身份(protagonist)、金手指/核心优势(advantage)、开局爆点(opening)、关系卖点(relationship)、标题句式(title)、差异化机会(differentiation)、拥挤套路(crowded) 中有依据的部分，总共不超过 30 条。',
      '3. heat 表示热度/供给关注程度，crowding 表示同质化程度；高热度不一定适合直接跟随，请给出差异化机会。',
      '4. 不得把具体榜单作品的人名、专有设定写入建议；不得编造数据。',
    ].join('\n')
    const llm = await callMarketLlm(typeof getLlmRunner === 'function' ? getLlmRunner() : null, { system, prompt, maxTokens: 3200 })
    let parsed
    try {
      parsed = extractJsonObject(llm.text)
    } catch {
      const repair = await callMarketLlm(typeof getLlmRunner === 'function' ? getLlmRunner() : null, {
        system, prompt: `${prompt}\n\n你上一次的输出无法解析为合法 JSON。请只输出一个合法 JSON 对象，不要输出 Markdown 代码围栏或解释。`, maxTokens: 3200,
      })
      try { parsed = extractJsonObject(repair.text) } catch { throw new DomainError('INVALID_REPORT', 'AI 没有返回可解析的市场分析 JSON，请重试。') }
    }
    if (!isPlainObject(parsed)) throw new DomainError('INVALID_REPORT', 'AI 市场分析结果格式无效')
    const signals = []
    const rawSignals = Array.isArray(parsed.signals) ? parsed.signals : []
    for (const raw of rawSignals) {
      const signal = normalizeSignal(raw, selectedTitles)
      if (!signal) continue
      if (!trends.hasHistory) signal.trend = '当前高频'
      else if (!['升温', '稳定', '降温', '新出现', '当前高频'].includes(signal.trend)) delete signal.trend
      if (signals.length >= MAX_SIGNALS) break
      signals.push(signal)
    }
    if (signals.length === 0) throw new DomainError('INVALID_REPORT', 'AI 没有给出可用的市场信号，请补充选择范围后重试。')
    const report = {
      id: uid('mrep'),
      scanId: scan.id,
      createdAt: nowIso(),
      provider: llm.provider,
      model: llm.model,
      usage: llm.usage,
      summary: clip(parsed.summary || '', 2000),
      signals,
      selectedIds,
      selectedTitles,
      selectedCount: selected.length,
      productionFoundation: isPlainObject(parsed.productionFoundation) ? {
        genre: clip(parsed.productionFoundation.genre || '', 120),
        progression: clip(parsed.productionFoundation.progression || '', 120),
        notes: clip(parsed.productionFoundation.notes || '', 600),
      } : null,
      trends: trends.items.slice(0, 12),
    }
    checkSecrets(report, 'SECRET')
    await store.withLock('__market_radar__', async () => {
      const fresh = await readDoc()
      fresh.reports.unshift(report)
      fresh.reports = fresh.reports.slice(0, MAX_REPORTS)
      await store.writeMarketRadar(fresh)
    })
    return { report, trends }
  }

  async function resolveReportSignals(reportId, signalIndexes) {
    if (!isNonEmptyString(reportId)) throw new DomainError('INVALID', 'reportId is required')
    if (!Array.isArray(signalIndexes) || signalIndexes.length === 0) throw new DomainError('INVALID', '请至少选择一条市场信号')
    const doc = await readDoc()
    const report = doc.reports.find((r) => r.id === String(reportId).trim())
    if (!report) throw new DomainError('NOT_FOUND', `Market report not found: ${reportId}`)
    const selected = []
    for (const rawIdx of signalIndexes) {
      if (!Number.isInteger(rawIdx) || rawIdx < 0 || rawIdx >= (report.signals || []).length) throw new DomainError('INVALID', `signal index out of range: ${rawIdx}`)
      if (!selected.some((s) => s.index === rawIdx)) selected.push({ index: rawIdx, ...report.signals[rawIdx] })
    }
    if (selected.length === 0) throw new DomainError('INVALID', '请至少选择一条市场信号')
    if (selected.length > MAX_SAVED_BRIEF_SIGNALS) throw new DomainError('INVALID', `最多选择 ${MAX_SAVED_BRIEF_SIGNALS} 条市场信号`)
    return { report, selected }
  }

  async function handleSaveTopics(args = {}, actor) {
    assertAuthorConfirm(actor, 'Saving market signals to favorites requires author confirmation')
    const { report, selected } = await resolveReportSignals(args.reportId, args.signalIndexes)
    return store.withLock('__market_radar__', async () => {
      const doc = await readDoc()
      const now = nowIso()
      for (const signal of selected) {
        doc.savedTopics.unshift({
          id: uid('mtopic'),
          type: signal.type,
          typeLabel: signal.typeLabel || SIGNAL_TYPE_LABELS[signal.type],
          name: signal.name,
          summary: signal.summary,
          heat: signal.heat,
          crowding: signal.crowding,
          evidence: signal.evidence || [],
          unverified: Boolean(signal.unverified),
          trend: signal.trend || null,
          scanId: report.scanId,
          reportId: report.id,
          savedAt: now,
        })
      }
      doc.savedTopics = doc.savedTopics.slice(0, MAX_SAVED_TOPICS)
      await store.writeMarketRadar(doc)
      return { savedTopics: doc.savedTopics, savedCount: selected.length }
    })
  }

  async function handleDeleteTopic(args = {}, actor) {
    assertAuthorConfirm(actor, 'Deleting a saved market topic requires author confirmation')
    const id = assertSafeId(String(args.id || ''), 'id')
    return store.withLock('__market_radar__', async () => {
      const doc = await readDoc()
      const next = doc.savedTopics.filter((t) => t.id !== id)
      if (next.length === doc.savedTopics.length) throw new DomainError('NOT_FOUND', `Saved topic not found: ${id}`)
      await store.writeMarketRadar({ ...doc, savedTopics: next })
      return { deleted: true, id }
    })
  }

  async function handleCreateBrief(args = {}, actor) {
    assertAuthorConfirm(actor, 'Creating a market creative brief requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    await store.readBookState(bookId).then((state) => {
      if (!state) throw new DomainError('NOT_FOUND', `Book not found: ${bookId}`)
    })
    const { report, selected } = await resolveReportSignals(args.reportId, args.signalIndexes)
    const bookState = await store.readBookState(bookId)
    const meta = bookState.meta || {}
    const signalText = selected.map((s, i) => `${i + 1}. [${s.typeLabel || s.type}] ${s.name}：${s.summary}（热度:${s.heat}，拥挤度:${s.crowding}，证据：${(s.evidence || []).join('、') || '待核实'}）`).join('\n')
    const system = '你是网络文学开书策划编辑。你只输出严格合法的 JSON，不输出解释、Markdown 或额外文字。你只能基于用户选中的市场信号和作品信息生成开书建议；不得复用任何榜单作品的人名、专有设定、完整书名或简介表达；人物只使用身份/职能称谓。'
    const prompt = [
      `目标作品：《${meta.title || bookId}》${meta.genre ? `（当前题材：${meta.genre}）` : ''}`,
      meta.summary ? `当前简介：${clip(meta.summary, 400)}` : '',
      '作者选中的市场信号：',
      signalText,
      '',
      '请输出 JSON 对象：',
      '{"premise":"可直接修改的起始想法，写清主角身份、核心优势、开局事件和近期目标","goldenFinger":"金手指或核心优势","coreSellingPoints":["核心卖点1","核心卖点2"],"first30Promise":"前30章承诺","genre":"建议题材","targetAudience":"目标读者","progression":"主要推进方式","titleCandidates":["候选书名1","候选书名2"]}',
      '要求：只补空白或给建议，不复制榜单作品的专有名称；书名候选需体现题材与核心卖点；总计不超过 650 字。',
    ].filter(Boolean).join('\n')
    const llm = await callMarketLlm(typeof getLlmRunner === 'function' ? getLlmRunner() : null, { system, prompt, maxTokens: 1800 })
    let parsed
    try {
      parsed = extractJsonObject(llm.text)
    } catch {
      throw new DomainError('INVALID_REPORT', 'AI 没有返回可解析的开书建议 JSON，请重试。')
    }
    if (!isPlainObject(parsed)) throw new DomainError('INVALID_REPORT', 'AI 开书建议格式无效')
    checkSecrets(parsed, 'SECRET')
    const recordId = uid('brief_mkt').replace(/[^a-zA-Z0-9_]/g, '_')
    const recordFields = {
      source: 'market_radar',
      suggestion: true,
      scanId: report.scanId,
      reportId: report.id,
      signals: selected.map((s) => ({ type: s.type, name: s.name, summary: s.summary, heat: s.heat, crowding: s.crowding, evidence: s.evidence || [] })),
      premise: clip(parsed.premise || '', 1500),
      goldenFinger: clip(parsed.goldenFinger || '', 800),
      coreSellingPoints: Array.isArray(parsed.coreSellingPoints) ? parsed.coreSellingPoints.map((v) => clip(v, 200)).filter(Boolean).slice(0, 8) : [],
      first30Promise: clip(parsed.first30Promise || '', 800),
      genre: clip(parsed.genre || '', 100),
      targetAudience: clip(parsed.targetAudience || '', 200),
      progression: clip(parsed.progression || '', 200),
      titleCandidates: Array.isArray(parsed.titleCandidates) ? parsed.titleCandidates.map((v) => clip(v, 100)).filter(Boolean).slice(0, 8) : [],
    }
    const saved = await saveRecord({
      bookId,
      id: recordId,
      type: 'brief',
      title: `市场选题建议：${selected[0].name}`,
      text: [recordFields.premise, recordFields.goldenFinger ? `核心优势：${recordFields.goldenFinger}` : '', recordFields.first30Promise ? `前30章承诺：${recordFields.first30Promise}` : ''].filter(Boolean).join('\n'),
      fields: recordFields,
    }, actor)
    return { record: saved.record, suggestion: true, reportId: report.id, selectedSignals: recordFields.signals }
  }

  return {
    'market.sources': handleSources,
    'market.get': handleGet,
    'market.scan': handleScan,
    'market.analyze': handleAnalyze,
    'market.saveTopics': handleSaveTopics,
    'market.deleteTopic': handleDeleteTopic,
    'market.createBrief': handleCreateBrief,
  }
}
