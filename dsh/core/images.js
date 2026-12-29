import { randomBytes } from 'node:crypto'
import { inflateRawSync } from 'node:zlib'
import {
  DomainError,
  assertAuthorConfirm,
  assertSafeId,
  checkSecrets,
  isNonEmptyString,
  isPlainObject,
} from './domain.js'

export const IMAGE_ACTIONS = Object.freeze([
  'image.profiles',
  'image.profileSave',
  'image.profileDelete',
  'image.defaultSet',
  'image.keySave',
  'image.keyClear',
  'image.generate',
  'image.job',
  'image.list',
  'image.get',
  'image.delete',
])

const MAX_IMAGE_BYTES = 12 * 1024 * 1024
const MAX_PROMPT_CHARS = 8000
const MAX_CHAPTER_EXCERPT = 2600
const MAX_SELECTION_CHARS = 3000
const MAX_PROFILES = 20
const MAX_IMAGES_PER_BOOK = 500
const IMAGE_TIMEOUT_MS = 180000
const DOWNLOAD_TIMEOUT_MS = 60000
const MAX_JOBS = 80

export const IMAGE_STYLES = Object.freeze({
  painted: { label: '彩绘厚涂', prompt: '精美彩色插画，厚涂笔触，色彩饱满，电影级光影与构图，细节丰富，画面有绘画质感' },
  watercolor: { label: '水彩', prompt: '水彩插画，透明水色晕染，纸张纹理，柔和留白，清新通透' },
  chinese: { label: '国风工笔', prompt: '中国风工笔画，细腻线条，典雅设色，东方古典美学，留白意境' },
  anime: { label: '日系动漫', prompt: '高质量日系动漫插画，干净线稿，赛璐璐与柔和渐变，人物精致' },
  realistic: { label: '写实电影', prompt: '写实电影剧照风格，自然光影，真实材质与景深，电影摄影构图' },
  ink: { label: '水墨', prompt: '水墨画风格，墨色浓淡层次，宣纸质感，写意留白' },
  none: { label: '不追加风格', prompt: '' },
})

const OPENAI_SIZES = Object.freeze(['1024x1024', '1024x1536', '1536x1024', 'auto'])
const GEMINI_ASPECT_RATIOS = Object.freeze(['1:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'])
const NOVELAI_SIZES = Object.freeze(['832x1216', '1216x832', '1024x1024', '896x1152', '1152x896', '1024x1536', '1536x1024'])
const imageKinds = Object.freeze(['character', 'scene', 'cover', 'custom'])
const imageKindSet = new Set(imageKinds)
const framingSet = new Set(['portrait', 'bust', 'full'])
const PROVIDER_ID_RE = /^[a-z0-9][a-z0-9_-]{0,48}$/
const API_KEY_ENV_RE = /^[A-Z][A-Z0-9_]{2,63}$/
const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/

export const BUILTIN_IMAGE_PROVIDERS = Object.freeze([
  {
    id: 'openai',
    builtin: true,
    name: 'OpenAI Images',
    kind: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-image-1',
    apiKeyEnv: 'OPENAI_API_KEY',
  },
  {
    id: 'gemini',
    builtin: true,
    name: 'Gemini 大香蕉（Nano Banana）',
    kind: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-2.5-flash-image',
    apiKeyEnv: 'GEMINI_API_KEY',
  },
  {
    id: 'novelai',
    builtin: true,
    name: 'NovelAI（NAI Diffusion）',
    kind: 'novelai',
    baseUrl: 'https://image.novelai.net',
    model: 'nai-diffusion-4-5-full',
    apiKeyEnv: 'NOVELAI_API_KEY',
  },
])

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

function normalizeStyle(value) {
  const key = typeof value === 'string' ? value.trim() : ''
  return key && Object.prototype.hasOwnProperty.call(IMAGE_STYLES, key) ? key : 'painted'
}

function normalizeBaseUrl(raw) {
  const text = String(raw || '').trim()
  if (!text) throw new DomainError('INVALID', 'baseUrl must be a non-empty URL')
  if (text.length > 500) throw new DomainError('INVALID', 'baseUrl is too long')
  let url
  try {
    url = new URL(text)
  } catch {
    throw new DomainError('INVALID', 'baseUrl must be a valid URL')
  }
  if (url.username || url.password) throw new DomainError('INVALID', 'baseUrl must not embed credentials')
  if (url.hash) throw new DomainError('INVALID', 'baseUrl must not contain a hash fragment')
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname)
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw new DomainError('INVALID', 'baseUrl 必须使用 HTTPS（仅本机 localhost/127.0.0.1 允许 HTTP）')
  }
  return url.toString().replace(/\/+$/, '')
}

function normalizeProvider(raw, existing = null) {
  if (!isPlainObject(raw)) throw new DomainError('INVALID', 'provider must be an object')
  const kind = String(raw.kind || existing?.kind || '').trim()
  if (!['openai', 'gemini', 'novelai'].includes(kind)) throw new DomainError('INVALID', 'provider kind must be openai | gemini | novelai')
  const id = existing?.id || (isNonEmptyString(raw.id) ? String(raw.id).trim() : uid('imgprov'))
  if (!PROVIDER_ID_RE.test(id)) throw new DomainError('INVALID', 'provider id must match ^[a-z0-9][a-z0-9_-]{0,48}$')
  const name = clip(raw.name ?? existing?.name ?? '', 80).trim()
  if (!name) throw new DomainError('INVALID', 'provider name must be a non-empty string')
  const baseUrl = normalizeBaseUrl(raw.baseUrl ?? existing?.baseUrl ?? '')
  const model = String(raw.model ?? existing?.model ?? '').trim()
  if (!MODEL_RE.test(model)) throw new DomainError('INVALID', 'model must be a valid model id')
  const apiKeyEnv = String(raw.apiKeyEnv ?? existing?.apiKeyEnv ?? '').trim()
  if (!API_KEY_ENV_RE.test(apiKeyEnv)) throw new DomainError('INVALID', 'apiKeyEnv must be an environment variable name like OPENAI_API_KEY')
  return { id, name, kind, baseUrl, model, apiKeyEnv }
}

function sniffImage(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) throw new DomainError('INVALID_IMAGE', '图像数据为空或过小')
  if (buffer.length > MAX_IMAGE_BYTES) throw new DomainError('IMAGE_TOO_LARGE', `图片超过 ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)} MiB 上限`)
  // PNG
  if (buffer.length >= 24 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { mimeType: 'image/png', ext: 'png', width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
  }
  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    let width = null
    let height = null
    let offset = 2
    while (offset + 9 < buffer.length) {
      if (buffer[offset] !== 0xff) { offset += 1; continue }
      const marker = buffer[offset + 1]
      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) { offset += 2; continue }
      const len = buffer.readUInt16BE(offset + 2)
      if (len < 2) break
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
      if (isSof && offset + 9 <= buffer.length) {
        height = buffer.readUInt16BE(offset + 5)
        width = buffer.readUInt16BE(offset + 7)
        break
      }
      offset += 2 + len
    }
    return { mimeType: 'image/jpeg', ext: 'jpg', width, height }
  }
  // GIF
  if (buffer.length >= 10 && buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) {
    return { mimeType: 'image/gif', ext: 'gif', width: buffer.readUInt16LE(6), height: buffer.readUInt16LE(8) }
  }
  // WebP (RIFF....WEBP)
  if (buffer.length >= 16 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return { mimeType: 'image/webp', ext: 'webp', width: null, height: null }
  }
  throw new DomainError('INVALID_IMAGE', '图像模型返回的内容不是受支持的图片格式（仅支持 PNG/JPEG/WebP/GIF）')
}

function bufferFromBase64(raw) {
  const text = String(raw || '').replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '').trim()
  if (!text) throw new DomainError('IMAGE_EMPTY', '图像模型没有返回图片数据')
  let buffer
  try {
    buffer = Buffer.from(text, 'base64')
  } catch {
    throw new DomainError('INVALID_IMAGE', '图像数据的 base64 编码无效')
  }
  return buffer
}

function sanitizeProviderMessage(message, secret) {
  let text = clip(String(message || '').replace(/\s+/g, ' ').trim(), 400)
  if (secret && secret.length >= 6) {
    text = text.split(secret).join('***')
  }
  text = text.replace(/(sk-[A-Za-z0-9_-]{8,}|AIza[0-9A-Za-z_-]{12,}|Bearer\s+[A-Za-z0-9._-]{8,})/g, '***')
  return text
}

function buildProviderError(prefix, status, bodyText, secret) {
  let detail = ''
  try {
    const parsed = JSON.parse(bodyText)
    detail = parsed?.error?.message || parsed?.message || parsed?.error?.status || parsed?.error || ''
    if (typeof detail !== 'string') detail = JSON.stringify(detail)
  } catch {
    detail = bodyText
  }
  const msg = sanitizeProviderMessage(detail, secret)
  return new DomainError('IMAGE_PROVIDER_ERROR', `${prefix}${status ? `（HTTP ${status}）` : ''}${msg ? `：${msg}` : ''}`)
}

async function fetchWithTimeout(fetchImpl, url, options, timeoutMs) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal })
  } catch (error) {
    if (error?.name === 'AbortError') throw new DomainError('IMAGE_TIMEOUT', `图像模型调用超时（${Math.round(timeoutMs / 1000)} 秒），请稍后重试或换用更快的模型`)
    throw new DomainError('IMAGE_NETWORK', `无法连接图像模型服务：${sanitizeProviderMessage(error?.message || String(error))}`)
  } finally {
    clearTimeout(timer)
  }
}

async function callOpenAI({ profile, key, prompt, size, quality, fetchImpl }) {
  const endpoint = `${profile.baseUrl}/images/generations`
  const body = {
    model: profile.model,
    prompt,
    n: 1,
    size: size || '1024x1024',
  }
  if (quality) body.quality = quality
  if (/^dall-e/i.test(profile.model)) body.response_format = 'b64_json'
  const response = await fetchWithTimeout(fetchImpl, endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify(body),
  }, IMAGE_TIMEOUT_MS)
  const text = await response.text()
  if (!response.ok) throw buildProviderError('OpenAI 图像接口返回错误', response.status, text, key)
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new DomainError('IMAGE_PROVIDER_ERROR', 'OpenAI 图像接口返回了无法解析的响应')
  }
  const item = Array.isArray(parsed?.data) ? parsed.data[0] : null
  if (!item) throw new DomainError('IMAGE_EMPTY', 'OpenAI 图像接口没有返回图片')
  let buffer
  if (isNonEmptyString(item.b64_json)) {
    buffer = bufferFromBase64(item.b64_json)
  } else if (isNonEmptyString(item.url)) {
    let url
    try {
      url = new URL(item.url)
    } catch {
      throw new DomainError('INVALID_IMAGE', '图像接口返回的下载地址无效')
    }
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname))) {
      throw new DomainError('INVALID_IMAGE', '图像接口返回了不安全的图片下载地址（仅允许 HTTPS 或本机地址）')
    }
    const imageResp = await fetchWithTimeout(fetchImpl, url.toString(), { method: 'GET' }, DOWNLOAD_TIMEOUT_MS)
    if (!imageResp.ok) throw buildProviderError('下载生成的图片失败', imageResp.status, await imageResp.text().catch(() => ''), key)
    const length = Number(imageResp.headers?.get?.('content-length') ?? 0)
    if (Number.isFinite(length) && length > MAX_IMAGE_BYTES) throw new DomainError('IMAGE_TOO_LARGE', '生成的图片超过大小上限')
    buffer = Buffer.from(await imageResp.arrayBuffer())
  } else {
    throw new DomainError('IMAGE_EMPTY', 'OpenAI 图像接口返回了空图片')
  }
  return { buffer, usage: parsed?.usage || null }
}

function extractImageFromZip(buffer) {
  const isDirectImage = (buffer[0] === 0x89 && buffer[1] === 0x50)
    || (buffer[0] === 0xff && buffer[1] === 0xd8)
    || (buffer[0] === 0x47 && buffer[1] === 0x49)
    || (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP')
  if (isDirectImage) return buffer
  let eocd = -1
  const minPos = Math.max(0, buffer.length - 65557)
  for (let i = buffer.length - 22; i >= minPos; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new DomainError('INVALID_IMAGE', 'NovelAI 返回的内容不是可识别的图片或 ZIP 压缩包')
  const total = buffer.readUInt16LE(eocd + 10)
  let offset = buffer.readUInt32LE(eocd + 16)
  for (let n = 0; n < total && offset + 46 <= buffer.length; n += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) break
    const method = buffer.readUInt16LE(offset + 10)
    const compSize = buffer.readUInt32LE(offset + 20)
    const nameLen = buffer.readUInt16LE(offset + 28)
    const extraLen = buffer.readUInt16LE(offset + 30)
    const commentLen = buffer.readUInt16LE(offset + 32)
    const localOffset = buffer.readUInt32LE(offset + 42)
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLen)
    offset += 46 + nameLen + extraLen + commentLen
    if (name.endsWith('/') || !/\.(png|jpe?g|webp|gif)$/i.test(name)) continue
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) continue
    const lNameLen = buffer.readUInt16LE(localOffset + 26)
    const lExtraLen = buffer.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + lNameLen + lExtraLen
    if (dataStart + compSize > buffer.length) continue
    const compressed = buffer.subarray(dataStart, dataStart + compSize)
    let data
    if (method === 0) data = Buffer.from(compressed)
    else if (method === 8) {
      try { data = inflateRawSync(compressed, { maxOutputLength: MAX_IMAGE_BYTES + 1 }) } catch { continue }
    } else continue
    if (data.length > MAX_IMAGE_BYTES) throw new DomainError('IMAGE_TOO_LARGE', 'NovelAI 返回的图片超过大小上限')
    try {
      sniffImage(data)
      return data
    } catch {
      continue
    }
  }
  throw new DomainError('INVALID_IMAGE', 'NovelAI 返回的压缩包中没有可识别的图片')
}

async function callNovelAI({ profile, key, prompt, negativePrompt, size, fetchImpl }) {
  const base = profile.baseUrl.replace(/\/+$/, '')
  const endpoint = /\/ai\/generate-image$/i.test(base) ? base : `${base}/ai/generate-image`
  const [width, height] = String(size || '832x1216').split('x').map((n) => Number(n))
  const model = profile.model
  const negative = negativePrompt || 'lowres, bad anatomy, bad hands, text, error, extra digit, fewer digits, cropped, worst quality, low quality, normal quality, jpeg artifacts, signature, watermark, username, blurry'
  const parameters = {
    width,
    height,
    scale: 5,
    sampler: 'k_euler_ancestral',
    steps: 28,
    n_samples: 1,
    ucPreset: 0,
    qualityToggle: true,
    sm: false,
    sm_dyn: false,
    dynamic_thresholding: false,
    controlnet_strength: 1,
    legacy: false,
    add_original_image: false,
    cfg_rescale: 0,
    noise_schedule: 'karras',
    seed: Math.floor(Math.random() * 4294967295),
    negative_prompt: negative,
  }
  if (/^nai-diffusion-4/i.test(model)) {
    parameters.v4_prompt = { caption: { base_caption: prompt, char_captions: [] }, use_coords: false, use_order: false }
    parameters.v4_negative_prompt = { caption: { base_caption: negative, char_captions: [] }, use_coords: false, use_order: false }
  }
  const response = await fetchWithTimeout(fetchImpl, endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({ input: prompt, model, action: 'generate', parameters }),
  }, IMAGE_TIMEOUT_MS)
  const raw = Buffer.from(await response.arrayBuffer())
  if (!response.ok) {
    throw buildProviderError('NovelAI 图像接口返回错误', response.status, raw.toString('utf8'), key)
  }
  const contentType = String(response.headers?.get?.('content-type') || '').toLowerCase()
  if (contentType.includes('application/json')) {
    let msg = ''
    try { msg = JSON.parse(raw.toString('utf8'))?.message || '' } catch { msg = '' }
    throw new DomainError('IMAGE_EMPTY', `NovelAI 没有返回图片${msg ? `：${sanitizeProviderMessage(msg, key)}` : ''}`)
  }
  const buffer = extractImageFromZip(raw)
  return { buffer, usage: null }
}

async function callGemini({ profile, key, prompt, aspectRatio, fetchImpl }) {
  const model = profile.model.replace(/^models\//, '')
  const endpoint = `${profile.baseUrl}/models/${encodeURIComponent(model)}:generateContent`
  const body = {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
      ...(aspectRatio ? { imageConfig: { aspectRatio } } : {}),
    },
  }
  const response = await fetchWithTimeout(fetchImpl, endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-goog-api-key': key,
    },
    body: JSON.stringify(body),
  }, IMAGE_TIMEOUT_MS)
  const text = await response.text()
  if (!response.ok) throw buildProviderError('Gemini 图像接口返回错误', response.status, text, key)
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new DomainError('IMAGE_PROVIDER_ERROR', 'Gemini 图像接口返回了无法解析的响应')
  }
  if (parsed?.promptFeedback?.blockReason) {
    throw new DomainError('IMAGE_BLOCKED', `Gemini 拒绝了该提示词：${parsed.promptFeedback.blockReason}`)
  }
  const candidate = Array.isArray(parsed?.candidates) ? parsed.candidates[0] : null
  const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : []
  for (const part of parts) {
    const inline = part?.inlineData || part?.inline_data
    const data = inline?.data
    if (isNonEmptyString(data)) {
      return { buffer: bufferFromBase64(data), usage: parsed?.usageMetadata || null }
    }
  }
  const reason = candidate?.finishReason || parsed?.finishReason || ''
  const textParts = parts.map((p) => p?.text).filter(isNonEmptyString).join(' ').trim()
  if (reason && /SAFETY|BLOCK|PROHIBITED/i.test(reason)) {
    throw new DomainError('IMAGE_BLOCKED', `Gemini 安全策略阻止了本次生成（${reason}）`)
  }
  throw new DomainError('IMAGE_EMPTY', `Gemini 没有返回图片${textParts ? `：${sanitizeProviderMessage(textParts, key)}` : ''}`)
}

export function createImageHandlers(deps) {
  const { store, requireBookExists } = deps
  const jobs = new Map()
  let restoredJobs = false
  let runtime = {
    resolveCredential: async (ref) => (typeof process !== 'undefined' ? String(process.env?.[ref] || '').trim() : ''),
    describeCredential: async (ref) => ({ configured: Boolean(typeof process !== 'undefined' && process.env?.[ref]), source: 'env', writable: false }),
    setCredential: async () => { throw new DomainError('CREDENTIAL_STORE_UNAVAILABLE', 'DSH 凭据服务不可用，无法保存 API Key；请在 DSH 设置或环境变量中配置') },
    unsetCredential: async () => { throw new DomainError('CREDENTIAL_STORE_UNAVAILABLE', 'DSH 凭据服务不可用，无法清除 API Key') },
    fetchImpl: null,
  }

  function setImageRuntime(next = {}) {
    runtime = { ...runtime, ...next }
  }

  async function readProfileState() {
    const doc = await store.readImageProfiles()
    const overrides = new Map()
    for (const p of (doc.providers || [])) {
      if (isPlainObject(p) && isNonEmptyString(p.id)) overrides.set(p.id, p)
    }
    const merged = BUILTIN_IMAGE_PROVIDERS.map((builtin) => {
      const custom = overrides.get(builtin.id)
      return {
        ...builtin,
        ...(custom || {}),
        id: builtin.id,
        builtin: true,
        overridden: Boolean(custom),
      }
    })
    const builtinIds = new Set(BUILTIN_IMAGE_PROVIDERS.map((p) => p.id))
    for (const [id, p] of overrides) {
      if (!builtinIds.has(id)) merged.push({ ...p, builtin: false, overridden: false })
    }
    return { doc, merged }
  }

  async function describeProviderKey(provider) {
    try {
      const info = await runtime.describeCredential(provider.apiKeyEnv)
      return { keyConfigured: Boolean(info?.configured), keySource: info?.source || null, keyWritable: info?.writable === true }
    } catch {
      return { keyConfigured: false, keySource: null, keyWritable: false }
    }
  }

  async function handleProfiles() {
    const { doc, merged } = await readProfileState()
    const providers = []
    for (const p of merged) {
      const keyInfo = await describeProviderKey(p)
      providers.push({ ...p, ...keyInfo })
    }
    const configured = providers.find((p) => p.keyConfigured)
    const savedDefault = doc.defaultProviderId && providers.some((p) => p.id === doc.defaultProviderId)
    return {
      providers,
      defaultProviderId: savedDefault ? doc.defaultProviderId : (configured?.id || 'openai'),
      kinds: imageKinds,
      styles: Object.entries(IMAGE_STYLES).map(([id, v]) => ({ id, ...v })),
      sizes: OPENAI_SIZES,
      novelaiSizes: NOVELAI_SIZES,
      aspectRatios: GEMINI_ASPECT_RATIOS,
      framings: ['portrait', 'bust', 'full'],
    }
  }

  async function handleProfileSave(args = {}, actor) {
    assertAuthorConfirm(actor, 'Saving an image provider profile requires author confirmation')
    if (args.apiKey !== undefined) throw new DomainError('INVALID', 'API Key 不能随 provider 配置保存；请使用 image.keySave 单独保存到 DSH 凭据库')
    return store.withLibraryLock(async () => {
      const { doc, merged } = await readProfileState()
      let existing = null
      if (isNonEmptyString(args.id)) {
        existing = merged.find((p) => p.id === String(args.id).trim()) || null
        if (!existing) throw new DomainError('NOT_FOUND', `Image provider not found: ${args.id}`)
      }
      const provider = normalizeProvider(args, existing ? { id: existing.id, ...existing } : null)
      const rest = (doc.providers || []).filter((p) => p.id !== provider.id)
      if (rest.filter((p) => !BUILTIN_IMAGE_PROVIDERS.some((b) => b.id === p.id)).length >= MAX_PROFILES) {
        throw new DomainError('INVALID', `At most ${MAX_PROFILES} custom image providers`)
      }
      rest.push(provider)
      const defaultProviderId = args.isDefault === true ? provider.id : (doc.defaultProviderId || null)
      await store.writeImageProfiles({ providers: rest, defaultProviderId })
      return { provider: { ...provider, ...(await describeProviderKey(provider)) }, defaultProviderId }
    })
  }

  async function handleProfileDelete(args = {}, actor) {
    assertAuthorConfirm(actor, 'Removing an image provider override requires author confirmation')
    const id = String(args.id || '').trim()
    if (!PROVIDER_ID_RE.test(id)) throw new DomainError('INVALID', 'Invalid provider id')
    return store.withLibraryLock(async () => {
      const { doc } = await readProfileState()
      const next = (doc.providers || []).filter((p) => p.id !== id)
      if (next.length === (doc.providers || []).length) throw new DomainError('NOT_FOUND', `No custom image provider override: ${id}`)
      const defaultProviderId = doc.defaultProviderId === id ? null : (doc.defaultProviderId || null)
      await store.writeImageProfiles({ providers: next, defaultProviderId })
      return { deleted: true, id }
    })
  }

  async function handleDefaultSet(args = {}, actor) {
    assertAuthorConfirm(actor, 'Setting the default image provider requires author confirmation')
    const id = String(args.providerId || '').trim()
    return store.withLibraryLock(async () => {
      const { doc, merged } = await readProfileState()
      if (!merged.some((p) => p.id === id)) throw new DomainError('NOT_FOUND', `Image provider not found: ${id}`)
      await store.writeImageProfiles({ providers: doc.providers || [], defaultProviderId: id })
      return { defaultProviderId: id }
    })
  }

  async function resolveProvider(providerId) {
    const { doc, merged } = await readProfileState()
    const targetId = isNonEmptyString(providerId) ? providerId.trim() : (doc.defaultProviderId || '')
    const provider = targetId
      ? merged.find((p) => p.id === targetId)
      : merged.find((p) => p.id === 'openai') || merged[0]
    if (!provider) throw new DomainError('NOT_FOUND', `Image provider not found: ${targetId}`)
    return provider
  }

  async function resolveKey(provider) {
    let value = ''
    try {
      value = String((await runtime.resolveCredential(provider.apiKeyEnv)) || '').trim()
    } catch {
      value = ''
    }
    if (!value) {
      throw new DomainError('IMAGE_KEY_MISSING', `未配置图像模型 API Key（${provider.apiKeyEnv}）。请在侧栏「插画工坊」保存 Key，或在 DSH 设置/环境变量中配置 ${provider.apiKeyEnv}。`)
    }
    return value
  }

  async function handleKeySave(args = {}, actor) {
    assertAuthorConfirm(actor, 'Saving an image API key requires author confirmation')
    const provider = await resolveProvider(args.providerId)
    const apiKey = typeof args.apiKey === 'string' ? args.apiKey.trim() : ''
    if (apiKey.length < 8 || apiKey.length > 512 || /[\s\x00-\x1f\x7f]/.test(apiKey)) {
      throw new DomainError('INVALID', 'API Key 格式无效（应为 8–512 位且不含空白或控制字符）')
    }
    try {
      await runtime.setCredential(provider.apiKeyEnv, apiKey)
    } catch (error) {
      if (error instanceof DomainError) throw error
      throw new DomainError('CREDENTIAL_STORE_UNAVAILABLE', `保存 API Key 失败：${sanitizeProviderMessage(error?.message || String(error), apiKey)}`)
    }
    return { providerId: provider.id, apiKeyEnv: provider.apiKeyEnv, saved: true }
  }

  async function handleKeyClear(args = {}, actor) {
    assertAuthorConfirm(actor, 'Clearing an image API key requires author confirmation')
    const provider = await resolveProvider(args.providerId)
    try {
      await runtime.unsetCredential(provider.apiKeyEnv)
    } catch (error) {
      if (error instanceof DomainError) throw error
      throw new DomainError('CREDENTIAL_STORE_UNAVAILABLE', '清除 API Key 失败：' + sanitizeProviderMessage(error?.message || String(error)))
    }
    return { providerId: provider.id, apiKeyEnv: provider.apiKeyEnv, cleared: true }
  }

  async function buildIllustrationPrompt(bookId, args) {
    const { state } = await requireBookExists(bookId)
    const meta = state.meta || {}
    const kind = String(args.kind || '').trim()
    const userPrompt = typeof args.prompt === 'string' ? args.prompt.trim().slice(0, 4000) : ''
    const stylePrompt = typeof args.stylePrompt === 'string' ? args.stylePrompt.trim().slice(0, 300) : ''
    const negative = typeof args.negativePrompt === 'string' ? args.negativePrompt.trim().slice(0, 600) : ''
    checkSecrets({ prompt: userPrompt, stylePrompt, negativePrompt: negative }, 'SECRET')
    const styleKey = normalizeStyle(args.style)
    const style = IMAGE_STYLES[styleKey]
    const pieces = []
    if (kind === 'character') {
      const targetId = isNonEmptyString(args.targetId) ? assertSafeId(args.targetId.trim(), 'targetId') : null
      let record = null
      if (targetId) {
        const records = await store.readRecords(bookId)
        record = records[targetId] || null
        if (!record) throw new DomainError('NOT_FOUND', `Character record not found: ${targetId}`)
        if (record.type !== 'character') throw new DomainError('INVALID', '人物插画必须选择 character 类型的记录')
      }
      if (!record && !userPrompt) throw new DomainError('INVALID', '人物插画需要选择人物记录，或填写补充描述')
      if (record) {
        const fields = record.fields || {}
        const framing = framingSet.has(args.framing) ? args.framing : 'portrait'
        const framingText = framing === 'full' ? '全身立绘，完整服装与姿态，站姿自然' : framing === 'bust' ? '胸像特写，面部清晰，神态生动' : '半身肖像，面部与服装细节清晰'
        pieces.push(`人物设定插画：${record.title || record.id}。作品题材：${meta.genre || '未设定'}。`)
        if (fields.alias) pieces.push(`别名：${fields.alias}`)
        if (fields.role) pieces.push(`身份：${fields.role}`)
        if (fields.age !== undefined && fields.age !== null && fields.age !== '') pieces.push(`年龄：${fields.age}`)
        if (fields.appearance) pieces.push(`外貌：${clip(fields.appearance, 800)}`)
        if (fields.personality) pieces.push(`性格气质：${clip(fields.personality, 500)}`)
        if (fields.motivation) pieces.push(`动机：${clip(fields.motivation, 300)}`)
        if (fields.background || fields.backstory) pieces.push(`背景：${clip(fields.background || fields.backstory, 700)}`)
        if (record.text) pieces.push(`人物档案：${clip(record.text, 800)}`)
        pieces.push(`构图：${framingText}。`)
      }
    } else if (kind === 'scene') {
      const chapterIdArg = isNonEmptyString(args.chapterId) ? assertSafeId(args.chapterId.trim(), 'chapterId') : null
      let excerpt = ''
      if (chapterIdArg) {
        const chapter = await store.readChapter(bookId, chapterIdArg)
        if (!chapter || chapter.deletedAt) throw new DomainError('NOT_FOUND', `Active chapter not found: ${chapterIdArg}`)
        excerpt = isNonEmptyString(args.selection)
          ? clip(String(args.selection), MAX_SELECTION_CHARS)
          : clip(String(chapter.text || ''), MAX_CHAPTER_EXCERPT)
        pieces.push(`场景插画。作品题材：${meta.genre || '未设定'}。参考章节《${chapter.title || chapter.id}》。`)
        if (excerpt) pieces.push(`参考正文片段：${excerpt}`)
      } else if (!userPrompt) {
        throw new DomainError('INVALID', '场景插画需要选择章节，或填写场景描述')
      }
      if (userPrompt) pieces.push(`场景描述与要求：${userPrompt}`)
    } else if (kind === 'cover') {
      pieces.push(`小说封面插画：书名《${meta.title || bookId}》。题材：${meta.genre || '未设定'}。`)
      if (meta.summary) pieces.push(`故事简介：${clip(meta.summary, 600)}`)
      const records = await store.readRecords(bookId)
      const mainChars = Object.values(records).filter((r) => r.type === 'character').slice(0, 4)
      if (mainChars.length) pieces.push(`主要人物：${mainChars.map((c) => `${c.title}${c.fields?.appearance ? `（${clip(c.fields.appearance, 80)}）` : ''}`).join('；')}`)
      if (!userPrompt && !meta.summary) throw new DomainError('INVALID', '封面插画需要作品简介或补充描述')
    } else if (kind === 'custom') {
      if (!userPrompt) throw new DomainError('INVALID', '自由创作需要填写画面描述')
      pieces.push(`画面描述：${userPrompt}。`)
    } else {
      throw new DomainError('INVALID', `kind must be one of ${imageKinds.join(' | ')}`)
    }
    if (userPrompt && kind !== 'custom') pieces.push(`补充要求：${userPrompt}`)
    if (style.prompt) pieces.push(`风格：${style.prompt}。`)
    if (stylePrompt) pieces.push(`附加风格要求：${stylePrompt}。`)
    pieces.push('画面主体清晰，构图完整，光影与氛围统一；不要出现文字、字母、水印、签名、边框、拼贴或多格分镜。')
    const promptText = clip(pieces.filter(Boolean).join('\n'), MAX_PROMPT_CHARS)
    checkSecrets(promptText, 'SECRET')
    return { prompt: promptText, promptChars: promptText.length, negativePrompt: negative, meta }
  }

  function publicJob(job) {
    return {
      id: job.id,
      bookId: job.bookId,
      status: job.status,
      kind: job.kind,
      title: job.title,
      providerId: job.providerId,
      model: job.model,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      ...(job.image ? { image: job.image } : {}),
      ...(job.error ? { error: job.error } : {}),
    }
  }

  async function persistJob(job) {
    const snapshot = publicJob(job)
    await store.withLock('__image_jobs__', async () => {
      const list = await store.readImageJobs()
      const next = list.filter((entry) => entry.id !== snapshot.id)
      next.unshift(snapshot)
      await store.writeImageJobs(next.slice(0, MAX_JOBS))
    })
  }

  async function restoreImageJobs() {
    if (restoredJobs) return
    restoredJobs = true
    const saved = await store.readImageJobs()
    // This service may not have generated any image jobs yet. Loading a running job
    // written by this instance would otherwise look exactly like a plugin restart.
    const hasRunningJob = saved.some((entry) => entry && entry.status === 'running')
    if (!hasRunningJob && jobs.size === 0) return
    for (const entry of saved) {
      if (!isPlainObject(entry) || !isNonEmptyString(entry.id) || !isNonEmptyString(entry.bookId)) continue
      if (entry.status === 'running') {
        const local = jobs.get(entry.id)
        if (local && local.promise) {
          // A running in-memory job is still alive in this service instance; keep it.
          continue
        }
        entry.status = 'interrupted'
        entry.error = { code: 'IMAGE_INTERRUPTED', message: '插件重载后图片任务已中断，请重新发起生成。' }
        entry.updatedAt = nowIso()
      }
      jobs.set(entry.id, entry)
    }
    await store.writeImageJobs(saved)
  }

  async function markJobDone(job, image) {
    job.status = 'done'
    job.image = image
    job.updatedAt = nowIso()
    await persistJob(job)
  }

  async function markJobFailed(job, error, key) {
    const code = error instanceof DomainError ? error.code : 'IMAGE_ERROR'
    job.status = 'failed'
    job.error = { code, message: sanitizeProviderMessage(error?.message || String(error), key) }
    job.updatedAt = nowIso()
    await persistJob(job)
  }

  function pruneJobs() {
    if (jobs.size <= MAX_JOBS) return
    const finished = [...jobs.values()].filter((j) => j.status !== 'running').sort((a, b) => String(a.updatedAt).localeCompare(String(b.updatedAt)))
    while (jobs.size > MAX_JOBS && finished.length > 0) {
      const oldest = finished.shift()
      jobs.delete(oldest.id)
    }
  }

  async function persistImage(bookId, imageMeta, buffer, ext) {
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const raw = await store.readIllustrations(bookId)
      const doc = isPlainObject(raw) && Array.isArray(raw.images) ? { version: 1, images: [...raw.images] } : { version: 1, images: [] }
      if (doc.images.length >= MAX_IMAGES_PER_BOOK) throw new DomainError('INVALID', `At most ${MAX_IMAGES_PER_BOOK} illustrations per book`)
      await store.writeIllustrationFile(bookId, imageMeta.id, ext, buffer)
      doc.images.unshift(imageMeta)
      try {
        await store.writeIllustrations(bookId, doc)
      } catch (error) {
        await store.deleteIllustrationFile(bookId, imageMeta.id, ext).catch(() => {})
        throw error
      }
      return imageMeta
    })
  }

  function startImageJob({ bookId, kind, title, prompt, negativePrompt, provider, key, size, aspectRatio, quality, style, targetId, chapterId, framing }) {
    const jobId = uid('imgjob')
    const job = {
      id: jobId,
      bookId,
      status: 'running',
      kind,
      title,
      providerId: provider.id,
      model: provider.model,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    }
    job.promise = (async () => {
      const fetchImpl = runtime.fetchImpl || globalThis.fetch
      if (typeof fetchImpl !== 'function') throw new DomainError('IMAGE_NETWORK', '当前运行环境没有可用的 fetch 实现')
      const result = provider.kind === 'gemini'
        ? await callGemini({ profile: provider, key, prompt, aspectRatio, fetchImpl })
        : provider.kind === 'novelai'
          ? await callNovelAI({ profile: provider, key, prompt, negativePrompt, size, fetchImpl })
          : await callOpenAI({ profile: provider, key, prompt, size, quality, fetchImpl })
      const buffer = result.buffer
      const info = sniffImage(buffer)
      const imageId = uid('img')
      const imageMeta = {
        id: imageId,
        bookId,
        kind,
        title: title || (kind === 'character' ? '人物插画' : kind === 'scene' ? '场景插画' : kind === 'cover' ? '封面插画' : '自由创作'),
        prompt,
        providerId: provider.id,
        providerKind: provider.kind,
        model: provider.model,
        style,
        ...(negativePrompt ? { negativePrompt } : {}),
        ...(targetId ? { targetId } : {}),
        ...(chapterId ? { chapterId } : {}),
        ...(framing ? { framing } : {}),
        ...(size ? { size } : {}),
        ...(aspectRatio ? { aspectRatio } : {}),
        mimeType: info.mimeType,
        ext: info.ext,
        bytes: buffer.length,
        width: info.width,
        height: info.height,
        createdAt: nowIso(),
        ...(isPlainObject(result.usage) ? { usage: result.usage } : {}),
      }
      const saved = await persistImage(bookId, imageMeta, buffer, info.ext)
      await markJobDone(job, saved)
      return saved
    })().catch(async (error) => {
      await markJobFailed(job, error, key)
      return null
    })
    jobs.set(jobId, job)
    job.ready = persistJob(job)
    void job.ready
    pruneJobs()
    return job
  }

  async function handleGenerate(args = {}, actor) {
    assertAuthorConfirm(actor, 'Generating an illustration requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const kind = String(args.kind || '').trim()
    if (!imageKindSet.has(kind)) throw new DomainError('INVALID', `kind must be one of ${imageKinds.join(' | ')}`)
    if (args.title !== undefined && args.title !== null) {
      if (typeof args.title !== 'string') throw new DomainError('INVALID', 'title must be a string')
      checkSecrets(args.title, 'SECRET')
    }
    const provider = await resolveProvider(args.providerId)
    const key = await resolveKey(provider)
    const built = await buildIllustrationPrompt(bookId, args)
    let size = null
    let aspectRatio = null
    let quality = null
    if (provider.kind === 'openai') {
      size = isNonEmptyString(args.size) ? args.size.trim() : (kind === 'scene' ? '1536x1024' : kind === 'custom' ? '1024x1024' : '1024x1536')
      if (!/^(\d{3,4}x\d{3,4}|auto)$/.test(size) && !OPENAI_SIZES.includes(size)) throw new DomainError('INVALID', 'size must be like 1024x1024 / 1024x1536 / 1536x1024 or auto')
      const [w, h] = size === 'auto' ? [1024, 1024] : size.split('x').map((n) => Number(n))
      if (size !== 'auto' && (w < 256 || h < 256 || w > 4096 || h > 4096)) throw new DomainError('INVALID', 'size dimensions must be between 256 and 4096')
      if (isNonEmptyString(args.quality)) {
        quality = args.quality.trim()
        if (!['auto', 'low', 'medium', 'high', 'standard', 'hd'].includes(quality)) throw new DomainError('INVALID', 'quality must be auto | low | medium | high | standard | hd')
      }
    } else if (provider.kind === 'novelai') {
      size = isNonEmptyString(args.size) ? args.size.trim() : (kind === 'scene' ? '1216x832' : kind === 'custom' ? '1024x1024' : '832x1216')
      if (!/^(\d{3,4})x(\d{3,4})$/.test(size)) throw new DomainError('INVALID', 'NovelAI size must be like 832x1216 or 1216x832')
      const [w, h] = size.split('x').map((n) => Number(n))
      if (w < 512 || h < 512 || w > 2048 || h > 2048 || w % 64 !== 0 || h % 64 !== 0) {
        throw new DomainError('INVALID', 'NovelAI 尺寸需为 512–2048 且宽高为 64 的倍数（如 832x1216）')
      }
    } else {
      aspectRatio = isNonEmptyString(args.aspectRatio) ? args.aspectRatio.trim() : (kind === 'scene' ? '16:9' : kind === 'custom' ? '1:1' : '2:3')
      if (!GEMINI_ASPECT_RATIOS.includes(aspectRatio)) throw new DomainError('INVALID', `aspectRatio must be one of ${GEMINI_ASPECT_RATIOS.join(' | ')}`)
    }
    const outboundPrompt = provider.kind === 'novelai'
      ? built.prompt
      : clip(built.negativePrompt ? `${built.prompt}\n避免出现：${built.negativePrompt}。` : built.prompt, MAX_PROMPT_CHARS)
    const title = typeof args.title === 'string' && args.title.trim()
      ? clip(args.title.trim(), 120)
      : (kind === 'character' ? '人物插画' : kind === 'scene' ? '场景插画' : kind === 'cover' ? '封面插画' : '自由创作')
    const targetId = kind === 'character' && isNonEmptyString(args.targetId) ? args.targetId.trim() : null
    const chapterId = kind === 'scene' && isNonEmptyString(args.chapterId) ? args.chapterId.trim() : null
    const style = normalizeStyle(args.style)
    const framing = kind === 'character' && framingSet.has(args.framing) ? args.framing : (kind === 'character' ? 'portrait' : null)
    const job = startImageJob({
      bookId, kind, title, prompt: outboundPrompt, negativePrompt: built.negativePrompt, provider, key, size, aspectRatio, quality, style, targetId, chapterId, framing,
    })
    await job.ready
    if (args.wait === true) {
      const image = await job.promise
      if (!image) throw new DomainError(job.error?.code || 'IMAGE_ERROR', job.error?.message || '图片生成失败')
      return { job: publicJob(job), image }
    }
    return { job: publicJob(job), providerId: provider.id, providerKind: provider.kind, model: provider.model }
  }

  async function handleJob(args = {}) {
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const jobId = assertSafeId(String(args.jobId || ''), 'jobId')
    await requireBookExists(bookId)
    await restoreImageJobs()
    const job = jobs.get(jobId)
    if (!job || job.bookId !== bookId) throw new DomainError('NOT_FOUND', `Image job not found: ${jobId}`)
    if (job.status === 'running') {
      const elapsed = Date.parse(job.updatedAt || job.createdAt || 0)
      if (Number.isFinite(elapsed) && Date.now() - elapsed > 240000) {
        job.status = 'interrupted'
        job.error = { code: 'IMAGE_INTERRUPTED', message: '图片任务已超时中断，请重新发起生成。' }
        job.updatedAt = nowIso()
        await persistJob(job)
      }
    }
    return { job: publicJob(job) }
  }

  async function handleList(args = {}) {
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    await requireBookExists(bookId)
    await restoreImageJobs()
    const raw = await store.readIllustrations(bookId)
    let images = isPlainObject(raw) && Array.isArray(raw.images) ? [...raw.images] : []
    if (isNonEmptyString(args.kind)) {
      if (!imageKindSet.has(args.kind.trim())) throw new DomainError('INVALID', `kind must be one of ${imageKinds.join(' | ')}`)
      images = images.filter((img) => img.kind === args.kind.trim())
    }
    if (isNonEmptyString(args.targetId)) {
      const targetId = assertSafeId(args.targetId.trim(), 'targetId')
      images = images.filter((img) => img.targetId === targetId)
    }
    images.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    return { images, total: images.length }
  }

  async function handleGet(args = {}) {
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const imageId = assertSafeId(String(args.imageId || ''), 'imageId')
    await requireBookExists(bookId)
    const raw = await store.readIllustrations(bookId)
    const images = isPlainObject(raw) && Array.isArray(raw.images) ? raw.images : []
    const image = images.find((img) => img.id === imageId)
    if (!image) throw new DomainError('NOT_FOUND', `Illustration not found: ${imageId}`)
    let buffer
    try {
      buffer = await store.readIllustrationFile(bookId, imageId, image.ext || 'png')
    } catch {
      throw new DomainError('NOT_FOUND', `Illustration file missing: ${imageId}`)
    }
    if (buffer.length > MAX_IMAGE_BYTES) throw new DomainError('IMAGE_TOO_LARGE', 'Illustration file exceeds size limit')
    return { image: { ...image, dataUrl: `data:${image.mimeType || 'image/png'};base64,${buffer.toString('base64')}` } }
  }

  async function handleDelete(args = {}, actor) {
    assertAuthorConfirm(actor, 'Deleting an illustration requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const imageId = assertSafeId(String(args.imageId || ''), 'imageId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const raw = await store.readIllustrations(bookId)
      const images = isPlainObject(raw) && Array.isArray(raw.images) ? raw.images : []
      const image = images.find((img) => img.id === imageId)
      if (!image) throw new DomainError('NOT_FOUND', `Illustration not found: ${imageId}`)
      const next = images.filter((img) => img.id !== imageId)
      await store.writeIllustrations(bookId, { version: 1, images: next })
      await store.deleteIllustrationFile(bookId, imageId, image.ext || 'png').catch(() => {})
      return { deleted: true, id: imageId }
    })
  }

  return {
    setImageRuntime,
    'image.profiles': handleProfiles,
    'image.profileSave': handleProfileSave,
    'image.profileDelete': handleProfileDelete,
    'image.defaultSet': handleDefaultSet,
    'image.keySave': handleKeySave,
    'image.keyClear': handleKeyClear,
    'image.generate': handleGenerate,
    'image.job': handleJob,
    'image.list': handleList,
    'image.get': handleGet,
    'image.delete': handleDelete,
  }
}
