import { createHash } from 'node:crypto'
import { DomainError, checkSecrets, isNonEmptyString } from './domain.js'

export const SKILLS_ACTIONS = Object.freeze([
  'skills.importGithub',
  'skills.createCustom',
  'skills.libraryList',
  'skills.attach',
  'skills.removeManaged',
])

export const MAX_SKILL_BYTES = 512 * 1024
export const DEFAULT_SKILL_FETCH_TIMEOUT_MS = 15000
const MAX_REDIRECTS = 4
const ALLOWED_FETCH_HOSTS = new Set(['github.com', 'raw.githubusercontent.com', 'api.github.com', 'objects.githubusercontent.com'])
const REDIRECT_ALLOWED_HOSTS = new Set(['github.com', 'raw.githubusercontent.com', 'objects.githubusercontent.com'])
const GITHUB_OWNER_REPO_RE = /^[A-Za-z0-9](?:[A-Za-z0-9_.-]{0,98}[A-Za-z0-9])?$/
const GITHUB_REF_RE = /^[A-Za-z0-9._/-]{1,200}$/
const DSH_SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SAFE_SKILL_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/

export function isKebabSkillName(value) {
  return typeof value === 'string' && DSH_SKILL_NAME_RE.test(value)
}

export function kebabFromText(value, fallback = 'custom-skill') {
  const raw = String(value || '').trim().toLowerCase()
  const slug = raw
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  if (slug && DSH_SKILL_NAME_RE.test(slug)) return slug
  const hash = createHash('sha256').update(String(value || '')).digest('hex').slice(0, 8)
  return `${fallback.replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'skill'}-${hash}`
}

export function sanitizeSkillId(value, fallback = 'skill') {
  const raw = String(value || '').trim()
  if (!raw) return fallback
  const safe = raw.replace(/[^A-Za-z0-9._:-]+/g, '-').replace(/^[-.]+/, '').slice(0, 120)
  if (!safe || !SAFE_SKILL_ID_RE.test(safe)) return fallback
  return safe
}

export function parseSkillFrontmatter(raw) {
  const normalized = String(raw || '').replace(/\r\n/g, '\n')
  if (!normalized.startsWith('---\n')) {
    return { meta: {}, content: normalized.trim(), raw: normalized }
  }
  const endIdx = normalized.indexOf('\n---', 4)
  if (endIdx === -1) {
    return { meta: {}, content: normalized.trim(), raw: normalized }
  }
  const after = normalized.slice(endIdx + 4)
  const contentStart = after.startsWith('\n') ? endIdx + 5 : endIdx + 4
  const header = normalized.slice(4, endIdx)
  const content = normalized.slice(contentStart).trim()
  const meta = {}
  const lines = header.split('\n')
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    const key = line.slice(0, colon).trim()
    if (!/^[A-Za-z0-9_-]+$/.test(key)) continue
    let val = line.slice(colon + 1).trim()
    if (val === '>' || val === '|' || val === '>-' || val === '|-') {
      const parts = []
      while (i + 1 < lines.length && (lines[i + 1].startsWith(' ') || lines[i + 1].startsWith('\t'))) {
        i += 1
        parts.push(lines[i].trim())
      }
      val = parts.join(val.startsWith('|') ? '\n' : ' ')
    } else if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (key) meta[key] = val
  }
  return { meta, content, raw: normalized }
}

function validateOwnerRepo(part, label) {
  if (!isNonEmptyString(part) || !GITHUB_OWNER_REPO_RE.test(part) || part.includes('..')) {
    throw new DomainError('INVALID', `Invalid GitHub ${label}: ${String(part)}`)
  }
  return part
}

function decodeSegments(pathname) {
  return pathname.split('/').filter(Boolean).map((seg) => {
    try { return decodeURIComponent(seg) } catch { return seg }
  })
}

function validateRef(ref) {
  if (!isNonEmptyString(ref) || !GITHUB_REF_RE.test(ref) || ref.includes('..') || ref.startsWith('/') || ref.endsWith('/')) {
    throw new DomainError('INVALID', `Invalid Git ref: ${String(ref)}`)
  }
  return ref
}

function normalizeSubpath(subpath) {
  if (!isNonEmptyString(subpath)) return 'SKILL.md'
  const cleaned = String(subpath).trim().replace(/^\/+|\/+$/g, '')
  if (!cleaned || cleaned.split('/').some((seg) => !seg || seg === '.' || seg === '..')) {
    throw new DomainError('INVALID', `Invalid skill subpath: ${String(subpath)}`)
  }
  return cleaned.toLowerCase().endsWith('.md') ? cleaned : `${cleaned}/SKILL.md`
}

export function parseGitHubSkillUrl(inputUrl, options = {}) {
  if (!isNonEmptyString(inputUrl)) throw new DomainError('INVALID', 'url must be a non-empty GitHub URL')
  let u
  try { u = new URL(inputUrl.trim()) } catch { throw new DomainError('INVALID', `Invalid URL: ${inputUrl}`) }
  if (u.protocol !== 'https:') throw new DomainError('INVALID', 'Only HTTPS GitHub URLs are supported')
  if (u.username || u.password) throw new DomainError('INVALID', 'Credentials in URL are not allowed')
  if (u.port && u.port !== '443') throw new DomainError('INVALID', 'Non-standard port is not allowed')
  const host = u.hostname.toLowerCase()
  if (!ALLOWED_FETCH_HOSTS.has(host)) {
    throw new DomainError('INVALID', 'Only github.com and raw.githubusercontent.com URLs are supported')
  }
  const segments = decodeSegments(u.pathname)
  if (host === 'raw.githubusercontent.com') {
    if (segments.length < 4) throw new DomainError('INVALID', 'Raw GitHub URL must point to a file (owner/repo/ref/path)')
    const owner = validateOwnerRepo(segments[0], 'owner')
    const repo = validateOwnerRepo(segments[1].replace(/\.git$/i, ''), 'repository')
    let ref = validateRef(segments[2])
    let filePath = segments.slice(3).join('/')
    if (options.subpath) filePath = normalizeSubpath(options.subpath)
    else if (!filePath || filePath.split('/').some((seg) => !seg || seg === '.' || seg === '..')) {
      throw new DomainError('INVALID', 'Invalid file path in raw GitHub URL')
    }
    if (options.ref) ref = validateRef(options.ref)
    return {
      host,
      owner,
      repo,
      ref,
      filePath,
      subpath: null,
      sourceUrl: u.toString(),
      rawMode: true,
    }
  }
  if (host !== 'github.com') {
    throw new DomainError('INVALID', 'Only github.com and raw.githubusercontent.com URLs are supported')
  }
  if (segments.length < 2) throw new DomainError('INVALID', 'GitHub URL must include owner and repository')
  const owner = validateOwnerRepo(segments[0], 'owner')
  const repo = validateOwnerRepo(segments[1].replace(/\.git$/i, ''), 'repository')
  let kind = null
  let ref = null
  let subpath = null
  if (segments[2] === 'tree' || segments[2] === 'blob') {
    kind = segments[2]
    if (segments.length < 4) throw new DomainError('INVALID', `GitHub ${kind} URL must include a ref and path`)
    ref = validateRef(segments[3])
    subpath = segments.slice(4).join('/')
    if (kind === 'blob') {
      if (!subpath) throw new DomainError('INVALID', 'GitHub blob URL must include a file path')
      if (subpath.split('/').some((seg) => !seg || seg === '.' || seg === '..')) throw new DomainError('INVALID', 'Invalid file path')
    } else {
      subpath = normalizeSubpath(subpath)
    }
  } else if (segments.length > 2) {
    throw new DomainError('INVALID', 'Unsupported GitHub URL path; expected repository, /tree/<ref>/<dir>, /blob/<ref>/<file>, or raw.githubusercontent.com')
  }
  if (options.ref) ref = validateRef(options.ref)
  if (options.subpath) subpath = normalizeSubpath(options.subpath)
  const filePath = kind === 'blob' ? subpath : (subpath || 'SKILL.md')
  if (!filePath.toLowerCase().endsWith('.md')) throw new DomainError('INVALID', 'Skill source must be a Markdown file')
  if (filePath.split('/').some((seg) => !seg || seg === '.' || seg === '..')) throw new DomainError('INVALID', 'Invalid file path')
  return {
    host,
    owner,
    repo,
    ref,
    filePath,
    subpath: kind === 'tree' ? (subpath || '') : null,
    sourceUrl: u.toString(),
    rawMode: false,
  }
}

function encodePathPreservingSlash(value) {
  return String(value).split('/').map(encodeURIComponent).join('/')
}

export function buildRawGitHubUrl({ owner, repo, ref, filePath }) {
  return `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodePathPreservingSlash(ref)}/${encodePathPreservingSlash(filePath)}`
}

async function readResponseText(response, maxBytes) {
  const lenHeader = response.headers?.get?.('content-length')
  if (lenHeader && Number(lenHeader) > maxBytes) throw new DomainError('TOO_LARGE', `Skill file exceeds ${maxBytes} bytes`)
  const buffer = await response.arrayBuffer()
  if (buffer.byteLength > maxBytes) throw new DomainError('TOO_LARGE', `Skill file exceeds ${maxBytes} bytes`)
  const bytes = new Uint8Array(buffer)
  if (bytes.includes(0)) throw new DomainError('INVALID', 'Skill file appears to be binary')
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  if (/^\s*<(?:!doctype|html)\b/i.test(text)) throw new DomainError('INVALID', 'Received HTML instead of SKILL.md text')
  return text
}

export async function fetchTextFromAllowedUrl(url, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch
  if (typeof fetchImpl !== 'function') throw new DomainError('CONFIG', 'No fetch implementation available')
  const timeoutMs = Number.isInteger(options.timeoutMs) && options.timeoutMs > 0 ? options.timeoutMs : DEFAULT_SKILL_FETCH_TIMEOUT_MS
  const maxBytes = Number.isInteger(options.maxBytes) && options.maxBytes > 0 ? options.maxBytes : MAX_SKILL_BYTES
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs)
  let currentUrl = url
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const u = new URL(currentUrl)
      if (u.protocol !== 'https:' || !ALLOWED_FETCH_HOSTS.has(u.hostname.toLowerCase())) {
        throw new DomainError('DENIED', `Fetching from host ${u.hostname} is not allowed`)
      }
      const response = await fetchImpl(u.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'dsh-novel-engine',
          Accept: 'application/vnd.github+json, text/markdown, text/plain;q=0.9, */*;q=0.1',
        },
      })
      if (response.status >= 300 && response.status < 400) {
        const location = response.headers?.get?.('location')
        if (!location) throw new DomainError('GITHUB_ERROR', `GitHub redirect without location (${response.status})`)
        if (hop === MAX_REDIRECTS) throw new DomainError('GITHUB_ERROR', 'Too many GitHub redirects')
        const next = new URL(location, u)
        if (next.protocol !== 'https:' || !REDIRECT_ALLOWED_HOSTS.has(next.hostname.toLowerCase())) {
          throw new DomainError('DENIED', `Redirect to host ${next.hostname} is not allowed`)
        }
        currentUrl = next.toString()
        continue
      }
      if (!response.ok) {
        throw new DomainError(response.status === 404 ? 'NOT_FOUND' : 'GITHUB_ERROR', `GitHub returned HTTP ${response.status}`)
      }
      const text = await readResponseText(response, maxBytes)
      return { text, finalUrl: u.toString() }
    }
    throw new DomainError('GITHUB_ERROR', 'Too many GitHub redirects')
  } catch (error) {
    if (error instanceof DomainError) throw error
    if (error?.name === 'AbortError' || controller.signal.aborted) {
      throw new DomainError('TIMEOUT', `Timed out fetching GitHub after ${timeoutMs}ms`)
    }
    throw new DomainError('GITHUB_ERROR', `Failed to fetch from GitHub: ${error?.message || String(error)}`)
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchGitHubSkill(inputUrl, options = {}) {
  const parsed = parseGitHubSkillUrl(inputUrl, { ref: options.ref, subpath: options.subpath })
  const fetchImpl = options.fetchImpl || globalThis.fetch
  if (typeof fetchImpl !== 'function') throw new DomainError('CONFIG', 'No fetch implementation available')
  const maxBytes = Number.isInteger(options.maxBytes) && options.maxBytes > 0 ? options.maxBytes : MAX_SKILL_BYTES
  let ref = parsed.ref
  let commit = null
  let repoInfo = null
  if (!parsed.rawMode && !ref) {
    try {
      const repoUrl = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`
      const { text } = await fetchTextFromAllowedUrl(repoUrl, { ...options, maxBytes: 256 * 1024 })
      repoInfo = JSON.parse(text)
      if (isNonEmptyString(repoInfo?.default_branch)) ref = validateRef(repoInfo.default_branch)
    } catch {
      // Fall through to main/master guessing below
    }
  }
  let text
  if (parsed.rawMode) {
    const fetched = await fetchTextFromAllowedUrl(parsed.sourceUrl, { ...options, maxBytes })
    text = fetched.text
    commit = parsed.ref || null
  } else {
    const candidates = ref ? [ref] : ['main', 'master']
    let lastError = null
    for (const candidate of candidates) {
      try {
        const rawUrl = buildRawGitHubUrl({ owner: parsed.owner, repo: parsed.repo, ref: candidate, filePath: parsed.filePath })
        const fetched = await fetchTextFromAllowedUrl(rawUrl, { ...options, maxBytes })
        text = fetched.text
        ref = candidate
        lastError = null
        break
      } catch (error) {
        lastError = error
      }
    }
    if (text === undefined) throw lastError || new DomainError('NOT_FOUND', 'SKILL.md not found in GitHub repository')
    // Best-effort commit pinning via GitHub API (does not fail import)
    try {
      const commitUrl = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/commits/${encodePathPreservingSlash(ref)}`
      const { text: commitText } = await fetchTextFromAllowedUrl(commitUrl, { ...options, maxBytes: 256 * 1024 })
      const info = JSON.parse(commitText)
      if (isNonEmptyString(info?.sha)) commit = info.sha
    } catch {
      commit = null
    }
  }
  checkSecrets(text, 'SECRET')
  if (!isNonEmptyString(text)) throw new DomainError('INVALID', 'Downloaded SKILL.md is empty')
  const parsedDoc = parseSkillFrontmatter(text)
  return {
    owner: parsed.owner,
    repo: parsed.repo,
    ref,
    commit,
    filePath: parsed.filePath,
    sourceUrl: parsed.sourceUrl,
    content: text,
    meta: parsedDoc.meta,
    body: parsedDoc.content,
  }
}

export function buildCustomSkillMarkdown({ dshName, description, inline }) {
  const desc = String(description || '').replace(/\r?\n/g, ' ').trim() || `Custom skill: ${dshName}`
  const body = String(inline || '').trim()
  return `---\nname: ${dshName}\ndescription: ${desc.slice(0, 500)}\n---\n\n${body}\n`
}

export function deriveDisplayNameFromSkill(parsed, fallback) {
  const meta = parsed.meta || {}
  if (isNonEmptyString(meta.name)) return meta.name.trim()
  const heading = String(parsed.content || '').match(/^#\s+(.+)$/m)
  if (heading && isNonEmptyString(heading[1])) return heading[1].trim()
  return fallback
}
