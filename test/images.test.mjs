import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { deflateRawSync } from 'node:zlib'
import test from 'node:test'

import { createNovelService } from '../dsh/core/service.js'
import { BUILTIN_IMAGE_PROVIDERS } from '../dsh/core/images.js'

const HUMAN = { kind: 'human', confirm: true }
const AGENT = { kind: 'agent', confirm: false, sessionId: 'agent-img' }
const SESSION = 'img-session'
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const PNG_BYTES = Buffer.from(PNG_B64, 'base64')

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'novel-img-'))
}

function makeFetchMock() {
  const calls = []
  const impl = async (url, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null
    calls.push({ url: String(url), method: options.method || 'GET', headers: options.headers || {}, body })
    const u = String(url)
    if (u.endsWith('/images/generations')) {
      if (body?.prompt?.includes('霓虹街道')) return Response.json({ data: [{ url: 'https://images.example.com/out.png' }] })
      return Response.json({ data: [{ b64_json: PNG_B64 }], usage: { input_tokens: 3, output_tokens: 4 } })
    }
    if (u.includes(':generateContent')) {
      const last = calls[calls.length - 1]
      if (last._mode === 'blocked') return Response.json({ promptFeedback: { blockReason: 'SAFETY' } })
      if (last._mode === 'noimage') return Response.json({ candidates: [{ finishReason: 'SAFETY', content: { parts: [{ text: 'blocked' }] } }] })
      return Response.json({ candidates: [{ content: { parts: [{ text: 'ok' }, { inlineData: { mimeType: 'image/png', data: PNG_B64 } }] } }], usageMetadata: { totalTokenCount: 9 } })
    }
    if (u === 'https://images.example.com/out.png') {
      return new Response(PNG_BYTES, { status: 200, headers: { 'content-type': 'image/png', 'content-length': String(PNG_BYTES.length) } })
    }
    return new Response('not found', { status: 404 })
  }
  impl.calls = calls
  return impl
}

test('image profiles and API key management: defaults, custom override, author gates, key save/clear, key never returned', async () => {
  const tmp = tmpDir()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const keys = new Map()
    const runtimeCalls = []
    svc.setImageRuntime({
      resolveCredential: async (ref) => keys.get(ref) || '',
      describeCredential: async (ref) => ({ configured: keys.has(ref), source: keys.has(ref) ? 'store' : null, writable: true }),
      setCredential: async (ref, value) => { runtimeCalls.push(['set', ref]); keys.set(ref, value) },
      unsetCredential: async (ref) => { runtimeCalls.push(['unset', ref]); keys.delete(ref) },
    })
    const profiles = await svc.dispatch({ action: 'image.profiles', args: {} }, HUMAN)
    assert.equal(profiles.ok, true, JSON.stringify(profiles))
    assert.deepEqual(profiles.data.providers.map((p) => p.id), ['openai', 'gemini', 'novelai'])
    assert.equal(profiles.data.providers.find((p) => p.id === 'openai').model, 'gpt-image-1')
    assert.equal(profiles.data.providers.find((p) => p.id === 'gemini').kind, 'gemini')
    assert.ok(profiles.data.styles.some((s) => s.id === 'painted'))
    assert.equal(profiles.data.providers[0].keyConfigured, false)
    assert.equal(profiles.data.defaultProviderId, 'openai')

    // Agent cannot mutate provider or key
    assert.equal((await svc.dispatch({ action: 'image.profileSave', args: { name: 'x', kind: 'openai', baseUrl: 'https://x.test/v1', model: 'gpt-image-1', apiKeyEnv: 'TEST_KEY' } }, AGENT)).code, 'CONFIRMATION_REQUIRED')
    assert.equal((await svc.dispatch({ action: 'image.keySave', args: { providerId: 'openai', apiKey: 'sk-test-key-123456' } }, AGENT)).code, 'CONFIRMATION_REQUIRED')

    // Saving key goes to runtime credential store and is not echoed
    const saveKey = await svc.dispatch({ action: 'image.keySave', args: { providerId: 'openai', apiKey: 'sk-test-key-123456' } }, HUMAN)
    assert.equal(saveKey.ok, true, JSON.stringify(saveKey))
    assert.equal(keys.get('OPENAI_API_KEY'), 'sk-test-key-123456')
    assert.doesNotMatch(JSON.stringify(saveKey), /sk-test-key-123456/)
    const afterKey = await svc.dispatch({ action: 'image.profiles', args: {} }, HUMAN)
    assert.equal(afterKey.data.providers.find((p) => p.id === 'openai').keyConfigured, true)
    assert.equal(afterKey.data.defaultProviderId, 'openai')
    assert.doesNotMatch(JSON.stringify(afterKey), /sk-test-key-123456/)
    assert.equal((await svc.dispatch({ action: 'image.keySave', args: { providerId: 'openai', apiKey: 'bad key with spaces' } }, HUMAN)).code, 'INVALID')

    // Custom provider creation, default selection, override reset
    const custom = await svc.dispatch({
      action: 'image.profileSave',
      args: { name: '我的中转', kind: 'openai', baseUrl: 'https://relay.example.com/v1/', model: 'gpt-image-1', apiKeyEnv: 'MY_IMAGE_KEY', isDefault: true },
    }, HUMAN)
    assert.equal(custom.ok, true, JSON.stringify(custom))
    assert.equal(custom.data.provider.baseUrl, 'https://relay.example.com/v1')
    assert.equal(custom.data.defaultProviderId, custom.data.provider.id)
    const profiles2 = await svc.dispatch({ action: 'image.profiles', args: {} }, HUMAN)
    assert.equal(profiles2.data.defaultProviderId, custom.data.provider.id)
    assert.equal(profiles2.data.providers.length, 4)
    assert.equal((await svc.dispatch({ action: 'image.profileSave', args: { name: 'bad', kind: 'openai', baseUrl: 'http://remote.example.com/v1', model: 'm', apiKeyEnv: 'KEY_X' } }, HUMAN)).code, 'INVALID')
    assert.equal((await svc.dispatch({ action: 'image.profileSave', args: { name: 'bad', kind: 'openai', baseUrl: 'https://user:pass@example.com/v1', model: 'm', apiKeyEnv: 'KEY_X' } }, HUMAN)).code, 'INVALID')
    assert.equal((await svc.dispatch({ action: 'image.profileSave', args: { name: 'bad', kind: 'openai', baseUrl: 'https://ok.example.com/v1', model: 'm', apiKeyEnv: 'KEY_X', apiKey: 'sk-should-not-save' } }, HUMAN)).code, 'INVALID')
    const override = await svc.dispatch({ action: 'image.profileSave', args: { id: 'openai', name: 'OpenAI 自定义', kind: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-image-1', apiKeyEnv: 'OPENAI_API_KEY' } }, HUMAN)
    assert.equal(override.ok, true, JSON.stringify(override))
    assert.equal(override.data.provider.id, 'openai')
    const profiles3 = await svc.dispatch({ action: 'image.profiles', args: {} }, HUMAN)
    assert.equal(profiles3.data.providers.find((p) => p.id === 'openai').name, 'OpenAI 自定义')
    assert.equal(profiles3.data.providers.find((p) => p.id === 'openai').builtin, true)
    assert.equal(profiles3.data.providers.find((p) => p.id === 'openai').overridden, true)
    const reset = await svc.dispatch({ action: 'image.profileDelete', args: { id: 'openai' } }, HUMAN)
    assert.equal(reset.ok, true)
    const profiles4 = await svc.dispatch({ action: 'image.profiles', args: {} }, HUMAN)
    assert.equal(profiles4.data.providers.find((p) => p.id === 'openai').name, 'OpenAI Images')
    assert.equal(profiles4.data.providers.find((p) => p.id === 'openai').overridden, false)
    const delCustom = await svc.dispatch({ action: 'image.profileDelete', args: { id: custom.data.provider.id } }, HUMAN)
    assert.equal(delCustom.ok, true)
    assert.equal((await svc.dispatch({ action: 'image.profiles', args: {} }, HUMAN)).data.providers.length, 3)

    const cleared = await svc.dispatch({ action: 'image.keyClear', args: { providerId: 'openai' } }, HUMAN)
    assert.equal(cleared.ok, true)
    assert.equal(keys.has('OPENAI_API_KEY'), false)
    assert.equal(runtimeCalls.length, 2)
    assert.equal(BUILTIN_IMAGE_PROVIDERS.length, 3)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('image generation: OpenAI character portrait, Gemini scene, URL download, job polling, listing, dataUrl, delete, errors and isolation', async () => {
  const tmp = tmpDir()
  try {
    const fetchMock = makeFetchMock()
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    svc.setImageRuntime({
      resolveCredential: async (ref) => ({ OPENAI_API_KEY: 'sk-test-key-123456', GEMINI_API_KEY: 'AIza-test-gemini-key-123456' }[ref] || ''),
      describeCredential: async (ref) => ({ configured: true, source: 'store', writable: true }),
      fetchImpl: fetchMock,
    })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '雨夜殡仪馆', genre: '悬疑', summary: '殡仪馆化妆师寻找母亲死亡真相。' }, sessionId: SESSION }, HUMAN)).data.book.meta.id
    const otherBook = (await svc.dispatch({ action: 'book.create', args: { title: '另一本书' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'char_1', type: 'character', title: '林青', text: '殡仪馆化妆师，克制而敏锐。', fields: { role: '主角', age: 27, appearance: '黑色短发，苍白皮肤，深灰色风衣', personality: '克制敏锐' } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'char_2', type: 'character', title: '周岚', text: '老刑警。', fields: { role: '配角', appearance: '灰色鬓角' } } }, HUMAN)
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', title: '第一章 雨夜', text: '雨夜，殡仪馆停尸间的冷柜发出低鸣。林青推开铁门，白炽灯忽明忽暗，走廊尽头放着一口未封盖的棺材。' } }, HUMAN)

    // Missing key error
    const svcNoKey = createNovelService({ dataDir: path.join(tmp, 'lib2') })
    const noKeyBook = (await svcNoKey.dispatch({ action: 'book.create', args: { title: '无密钥' } }, HUMAN)).data.book.meta.id
    svcNoKey.setImageRuntime({ resolveCredential: async () => '', describeCredential: async () => ({ configured: false }) })
    const missing = await svcNoKey.dispatch({ action: 'image.generate', args: { bookId: noKeyBook, kind: 'custom', prompt: '一座雨夜中的殡仪馆' } }, HUMAN)
    assert.equal(missing.ok, false)
    assert.equal(missing.code, 'IMAGE_KEY_MISSING')
    assert.match(missing.message, /OPENAI_API_KEY/)

    // Character portrait via OpenAI
    const genChar = await svc.dispatch({
      action: 'image.generate',
      args: { bookId, kind: 'character', targetId: 'char_1', style: 'painted', framing: 'full', prompt: '雨夜，冷色调，人物回头看向画面外', providerId: 'openai', wait: true },
    }, HUMAN)
    assert.equal(genChar.ok, true, JSON.stringify(genChar))
    const charImage = genChar.data.image
    assert.equal(charImage.kind, 'character')
    assert.equal(charImage.targetId, 'char_1')
    assert.equal(charImage.providerId, 'openai')
    assert.equal(charImage.model, 'gpt-image-1')
    assert.equal(charImage.mimeType, 'image/png')
    assert.equal(charImage.width, 1)
    assert.equal(charImage.bytes, PNG_BYTES.length)
    assert.equal(fetchMock.calls[0].url, 'https://api.openai.com/v1/images/generations')
    assert.equal(fetchMock.calls[0].headers.authorization, 'Bearer sk-test-key-123456')
    assert.equal(fetchMock.calls[0].body.model, 'gpt-image-1')
    assert.equal(fetchMock.calls[0].body.size, '1024x1536')
    assert.match(fetchMock.calls[0].body.prompt, /林青/)
    assert.match(fetchMock.calls[0].body.prompt, /黑色短发/)
    assert.match(fetchMock.calls[0].body.prompt, /厚涂/)
    assert.match(fetchMock.calls[0].body.prompt, /雨夜，冷色调/)
    assert.match(fetchMock.calls[0].body.prompt, /全身立绘/)
    assert.doesNotMatch(fetchMock.calls[0].body.prompt, /sk-test-key/)

    // Scene via Gemini Nana Banana with aspect ratio
    const genScene = await svc.dispatch({
      action: 'image.generate',
      args: { bookId, kind: 'scene', chapterId: 'ch_1', prompt: '停尸间走廊，白炽灯忽明忽暗', style: 'watercolor', providerId: 'gemini', aspectRatio: '16:9', wait: true },
    }, HUMAN)
    assert.equal(genScene.ok, true, JSON.stringify(genScene))
    const sceneImage = genScene.data.image
    assert.equal(sceneImage.kind, 'scene')
    assert.equal(sceneImage.chapterId, 'ch_1')
    assert.equal(sceneImage.providerId, 'gemini')
    assert.equal(sceneImage.aspectRatio, '16:9')
    const geminiCall = fetchMock.calls.find((c) => c.url.includes(':generateContent'))
    assert.equal(geminiCall.url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent')
    assert.equal(geminiCall.headers['x-goog-api-key'], 'AIza-test-gemini-key-123456')
    assert.deepEqual(geminiCall.body.generationConfig.responseModalities, ['TEXT', 'IMAGE'])
    assert.equal(geminiCall.body.generationConfig.imageConfig.aspectRatio, '16:9')
    assert.match(geminiCall.body.contents[0].parts[0].text, /雨夜/)
    assert.match(geminiCall.body.contents[0].parts[0].text, /停尸间走廊/)
    assert.match(geminiCall.body.contents[0].parts[0].text, /水彩/)

    // URL response path (download)
    fetchMock.calls.length = 0
    const genUrl = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'custom', prompt: '雨夜的霓虹街道', providerId: 'openai', wait: true } }, HUMAN)
    assert.equal(genUrl.ok, true, JSON.stringify(genUrl))
    assert.ok(fetchMock.calls.some((c) => c.url === 'https://images.example.com/out.png'))
    assert.equal(genUrl.data.image.providerId, 'openai')

    // Async job polling
    fetchMock.calls.length = 0
    const started = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'cover', prompt: '封面构图：孤灯与棺木', providerId: 'openai' } }, HUMAN)
    assert.equal(started.ok, true, JSON.stringify(started))
    assert.equal(started.data.job.status, 'running')
    let job
    for (let i = 0; i < 100; i += 1) {
      const res = await svc.dispatch({ action: 'image.job', args: { bookId, jobId: started.data.job.id } }, HUMAN)
      assert.equal(res.ok, true, JSON.stringify(res))
      job = res.data.job
      if (job.status !== 'running') break
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    assert.equal(job.status, 'done')
    assert.ok(job.image?.id)
    assert.equal((await svc.dispatch({ action: 'image.job', args: { bookId: otherBook, jobId: started.data.job.id } }, HUMAN)).code, 'NOT_FOUND')
    assert.equal((await svc.dispatch({ action: 'image.job', args: { bookId, jobId: 'imgjob_missing' } }, HUMAN)).code, 'NOT_FOUND')

    // List / filter / get dataUrl / cross-book isolation
    const list = await svc.dispatch({ action: 'image.list', args: { bookId } }, HUMAN)
    assert.equal(list.ok, true)
    assert.equal(list.data.images.length, 4)
    assert.equal(list.data.images.find((i) => i.id === charImage.id).targetId, 'char_1')
    const filtered = await svc.dispatch({ action: 'image.list', args: { bookId, kind: 'character' } }, HUMAN)
    assert.equal(filtered.data.images.length, 1)
    const byTarget = await svc.dispatch({ action: 'image.list', args: { bookId, targetId: 'char_1' } }, HUMAN)
    assert.equal(byTarget.data.images.length, 1)
    const got = await svc.dispatch({ action: 'image.get', args: { bookId, imageId: charImage.id } }, HUMAN)
    assert.equal(got.ok, true)
    assert.match(got.data.image.dataUrl, /^data:image\/png;base64,/)
    assert.equal((await svc.dispatch({ action: 'image.get', args: { bookId: otherBook, imageId: charImage.id } }, HUMAN)).code, 'NOT_FOUND')
    assert.equal((await svc.dispatch({ action: 'image.list', args: { bookId: otherBook } }, HUMAN)).data.images.length, 0)

    // Agent cannot generate/delete; delete removes file and metadata
    assert.equal((await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'custom', prompt: 'x' } }, AGENT)).code, 'CONFIRMATION_REQUIRED')
    assert.equal((await svc.dispatch({ action: 'image.delete', args: { bookId, imageId: charImage.id } }, AGENT)).code, 'CONFIRMATION_REQUIRED')
    const del = await svc.dispatch({ action: 'image.delete', args: { bookId, imageId: charImage.id } }, HUMAN)
    assert.equal(del.ok, true, JSON.stringify(del))
    assert.equal((await svc.dispatch({ action: 'image.get', args: { bookId, imageId: charImage.id } }, HUMAN)).code, 'NOT_FOUND')
    assert.equal((await svc.dispatch({ action: 'image.list', args: { bookId } }, HUMAN)).data.images.length, 3)

    // Errors: provider error redacts key; blocked Gemini; no image; bad kind; missing scene target
    // inject mode by wrapping next call
    const originalFetch = fetchMock
    svc.setImageRuntime({
      fetchImpl: async (url, options) => {
        if (String(url).endsWith('/images/generations')) {
          return new Response(JSON.stringify({ error: { message: 'invalid api key sk-test-key-123456' } }), { status: 401, headers: { 'content-type': 'application/json' } })
        }
        return originalFetch(url, options)
      },
    })
    const providerErr = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'custom', prompt: '错误测试', providerId: 'openai', wait: true } }, HUMAN)
    assert.equal(providerErr.ok, false)
    assert.equal(providerErr.code, 'IMAGE_PROVIDER_ERROR')
    assert.doesNotMatch(providerErr.message, /sk-test-key-123456/)
    assert.match(providerErr.message, /401/)

    svc.setImageRuntime({
      fetchImpl: async (url, options) => {
        if (String(url).includes(':generateContent')) return Response.json({ promptFeedback: { blockReason: 'SAFETY' } })
        return originalFetch(url, options)
      },
    })
    const blocked = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'custom', prompt: '测试安全拦截', providerId: 'gemini', wait: true } }, HUMAN)
    assert.equal(blocked.ok, false)
    assert.equal(blocked.code, 'IMAGE_BLOCKED')

    svc.setImageRuntime({
      fetchImpl: async (url, options) => {
        if (String(url).includes(':generateContent')) return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'no image' }] } }] })
        return originalFetch(url, options)
      },
    })
    const empty = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'custom', prompt: '测试空图', providerId: 'gemini', wait: true } }, HUMAN)
    assert.equal(empty.ok, false)
    assert.equal(empty.code, 'IMAGE_EMPTY')

    assert.equal((await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'nope', prompt: 'x' } }, HUMAN)).code, 'INVALID')
    const sceneNoTarget = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'scene' } }, HUMAN)
    assert.equal(sceneNoTarget.ok, false)
    assert.equal(sceneNoTarget.code, 'INVALID')
    const charNotFound = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'character', targetId: 'char_missing' } }, HUMAN)
    assert.equal(charNotFound.code, 'NOT_FOUND')
    const secretPrompt = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'custom', prompt: 'api_key: sk-1234567890abcdef' } }, HUMAN)
    assert.equal(secretPrompt.code, 'SECRET')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('plugin.apply wires image provider keys through DSH credentials and serves image actions over the authenticated route', async () => {
  const tmp = tmpDir()
  try {
    const secrets = new Map()
    let route = null
    const mockCtx = {
      tools: { register() { return () => {} } },
      connection: { fetch: { register(r) { route = r; return () => { route = null } } } },
      credentials: {
        async resolve(ref) { return secrets.has(ref) ? { value: secrets.get(ref), source: 'store' } : undefined },
        async describe(ref) { return { configured: secrets.has(ref), source: secrets.has(ref) ? 'store' : undefined, writable: true } },
        async set(ref, value) { secrets.set(ref, value) },
        async unset(ref) { secrets.delete(ref) },
      },
      on() {},
      effect(fn) { return fn() },
      inject(deps, cb) { cb(mockCtx) },
    }
    const mod = await import('../dsh/index.js')
    mod.apply(mockCtx, { dataDir: path.join(tmp, 'lib') })
    assert.ok(route)
    const post = async (body) => {
      const res = await route.fetch(new Request(`http://127.0.0.1${mod.NOVEL_HTTP_PATH}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      }))
      return res.json()
    }
    const p1 = await post({ action: 'image.profiles', args: {} })
    assert.equal(p1.ok, true, JSON.stringify(p1))
    assert.equal(p1.data.providers.find((p) => p.id === 'openai').keyConfigured, false)
    const saved = await post({ action: 'image.keySave', args: { providerId: 'openai', apiKey: 'sk-dsh-credential-test-123' } })
    assert.equal(saved.ok, true, JSON.stringify(saved))
    assert.equal(secrets.get('OPENAI_API_KEY'), 'sk-dsh-credential-test-123')
    assert.doesNotMatch(JSON.stringify(saved), /sk-dsh-credential-test-123/)
    const p2 = await post({ action: 'image.profiles', args: {} })
    assert.equal(p2.data.providers.find((p) => p.id === 'openai').keyConfigured, true)
    assert.doesNotMatch(JSON.stringify(p2), /sk-dsh-credential-test-123/)
    const cleared = await post({ action: 'image.keyClear', args: { providerId: 'openai' } })
    assert.equal(cleared.ok, true, JSON.stringify(cleared))
    assert.equal(secrets.has('OPENAI_API_KEY'), false)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

function makeZip(entries) {
  const localParts = []
  const centralParts = []
  let offset = 0
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8')
    const data = entry.data
    const method = entry.method === 0 ? 0 : 8
    const comp = method === 0 ? data : deflateRawSync(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt32LE(0, 14)
    local.writeUInt32LE(comp.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    localParts.push(local, name, comp)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(method, 10)
    central.writeUInt32LE(0, 16)
    central.writeUInt32LE(comp.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, name)
    offset += local.length + name.length + comp.length
  }
  const central = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(central.length, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...localParts, central, eocd])
}

test('NovelAI and custom image providers: zip response, negative prompt, V4 payload, custom NAI/OpenAI relays', async () => {
  const tmp = tmpDir()
  try {
    const calls = []
    const zipBody = makeZip([{ name: 'image_0.png', data: PNG_BYTES, method: 8 }])
    let novelaiResponseMode = 'zip'
    const fetchMock = async (url, options = {}) => {
      const body = options.body ? JSON.parse(options.body) : null
      const u = String(url)
      calls.push({ url: u, method: options.method || 'GET', headers: options.headers || {}, body })
      if (u.includes('/ai/generate-image')) {
        if (novelaiResponseMode === 'direct') return new Response(PNG_BYTES, { status: 200, headers: { 'content-type': 'image/png' } })
        return new Response(zipBody, { status: 200, headers: { 'content-type': 'application/zip' } })
      }
      if (u.endsWith('/images/generations')) return Response.json({ data: [{ b64_json: PNG_B64 }] })
      return new Response('not found', { status: 404 })
    }
    const secrets = { NOVELAI_API_KEY: 'pst-testnovelai123456', CUSTOM_NAI_KEY: 'pst-custom-nai-123456', CUSTOM_OPENAI_KEY: 'sk-custom-openai-123456' }
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    svc.setImageRuntime({ resolveCredential: async (ref) => secrets[ref] || '', describeCredential: async (ref) => ({ configured: Boolean(secrets[ref]), source: 'store', writable: true }), fetchImpl: fetchMock })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: 'NovelAI 测试', genre: '奇幻', summary: '一个关于灯塔守护者的故事。' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'char_1', type: 'character', title: '艾琳', text: '红发灯塔守护者。', fields: { role: '主角', appearance: '红色长发，绿色眼睛，深蓝斗篷', personality: '坚定' } } }, HUMAN)
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', title: '第一章 雾港', text: '浓雾笼罩着灯塔，海浪拍打礁石。' } }, HUMAN)

    const profiles = await svc.dispatch({ action: 'image.profiles', args: {} }, HUMAN)
    assert.equal(profiles.ok, true)
    assert.deepEqual(profiles.data.providers.map((p) => p.id), ['openai', 'gemini', 'novelai'])
    assert.equal(profiles.data.providers.find((p) => p.id === 'novelai').model, 'nai-diffusion-4-5-full')
    assert.equal(profiles.data.providers.find((p) => p.id === 'novelai').keyConfigured, true)
    assert.ok(profiles.data.novelaiSizes.includes('832x1216'))

    // NovelAI character portrait with zip response and V4 payload
    const nai = await svc.dispatch({
      action: 'image.generate',
      args: { bookId, kind: 'character', targetId: 'char_1', providerId: 'novelai', size: '832x1216', prompt: '雨夜，灯塔，回眸，冷色光影', negativePrompt: '模糊，水印', wait: true },
    }, HUMAN)
    assert.equal(nai.ok, true, JSON.stringify(nai))
    assert.equal(nai.data.image.providerId, 'novelai')
    assert.equal(nai.data.image.providerKind, 'novelai')
    assert.equal(nai.data.image.model, 'nai-diffusion-4-5-full')
    assert.equal(nai.data.image.negativePrompt, '模糊，水印')
    assert.equal(nai.data.image.mimeType, 'image/png')
    const call = calls[0]
    assert.equal(call.url, 'https://image.novelai.net/ai/generate-image')
    assert.equal(call.headers.authorization, 'Bearer pst-testnovelai123456')
    assert.equal(call.body.model, 'nai-diffusion-4-5-full')
    assert.equal(call.body.action, 'generate')
    assert.match(call.body.input, /艾琳/)
    assert.match(call.body.input, /红色长发/)
    assert.match(call.body.input, /雨夜，灯塔/)
    assert.doesNotMatch(call.body.input, /模糊，水印/)
    assert.equal(call.body.parameters.width, 832)
    assert.equal(call.body.parameters.height, 1216)
    assert.equal(call.body.parameters.negative_prompt, '模糊，水印')
    assert.match(call.body.parameters.v4_prompt.caption.base_caption, /艾琳/)
    assert.equal(call.body.parameters.v4_negative_prompt.caption.base_caption, '模糊，水印')
    assert.equal(call.body.parameters.n_samples, 1)

    // Direct raw image response is also accepted
    novelaiResponseMode = 'direct'
    calls.length = 0
    const naiDirect = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'scene', chapterId: 'ch_1', providerId: 'novelai', prompt: '浓雾中的灯塔', wait: true } }, HUMAN)
    assert.equal(naiDirect.ok, true, JSON.stringify(naiDirect))
    assert.equal(naiDirect.data.image.size, '1216x832')
    assert.equal(calls[0].body.parameters.width, 1216)
    assert.equal(calls[0].body.parameters.height, 832)
    novelaiResponseMode = 'zip'

    // Custom NovelAI relay with V3 model (no v4_prompt) and custom base path
    const customNai = await svc.dispatch({
      action: 'image.profileSave',
      args: { name: '自建 NovelAI 中转', kind: 'novelai', baseUrl: 'https://nai-relay.example.com/custom/ai/generate-image', model: 'nai-diffusion-3', apiKeyEnv: 'CUSTOM_NAI_KEY' },
    }, HUMAN)
    assert.equal(customNai.ok, true, JSON.stringify(customNai))
    const customNaiId = customNai.data.provider.id
    assert.ok(!['openai', 'gemini', 'novelai'].includes(customNaiId))
    calls.length = 0
    const naiCustomRes = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'custom', prompt: '1girl, lighthouse, mist', providerId: customNaiId, wait: true } }, HUMAN)
    assert.equal(naiCustomRes.ok, true, JSON.stringify(naiCustomRes))
    assert.equal(calls[0].url, 'https://nai-relay.example.com/custom/ai/generate-image')
    assert.equal(calls[0].headers.authorization, 'Bearer pst-custom-nai-123456')
    assert.equal(calls[0].body.parameters.v4_prompt, undefined)
    assert.equal(calls[0].body.parameters.negative_prompt.length > 10, true)

    // Custom OpenAI-compatible relay provider
    const customOpenai = await svc.dispatch({
      action: 'image.profileSave',
      args: { name: '自建 OpenAI 中转', kind: 'openai', baseUrl: 'https://images-relay.example.com/v1', model: 'custom-gpt-image-1', apiKeyEnv: 'CUSTOM_OPENAI_KEY', isDefault: true },
    }, HUMAN)
    assert.equal(customOpenai.ok, true, JSON.stringify(customOpenai))
    const customOpenaiId = customOpenai.data.provider.id
    const profiles2 = await svc.dispatch({ action: 'image.profiles', args: {} }, HUMAN)
    assert.equal(profiles2.data.providers.length, 5)
    assert.equal(profiles2.data.defaultProviderId, customOpenaiId)
    assert.equal(profiles2.data.providers.find((p) => p.id === customOpenaiId).keyConfigured, true)
    calls.length = 0
    const openaiCustomRes = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'custom', prompt: '雨夜灯塔', providerId: customOpenaiId, wait: true } }, HUMAN)
    assert.equal(openaiCustomRes.ok, true, JSON.stringify(openaiCustomRes))
    assert.equal(calls[0].url, 'https://images-relay.example.com/v1/images/generations')
    assert.equal(calls[0].headers.authorization, 'Bearer sk-custom-openai-123456')
    assert.equal(calls[0].body.model, 'custom-gpt-image-1')
    assert.match(calls[0].body.prompt, /雨夜灯塔/)

    // Invalid novelai size is rejected
    const badSize = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'custom', prompt: 'x', providerId: 'novelai', size: '100x100' } }, HUMAN)
    assert.equal(badSize.ok, false)
    assert.equal(badSize.code, 'INVALID')
    // Invalid kind rejected
    assert.equal((await svc.dispatch({ action: 'image.profileSave', args: { name: 'bad', kind: 'custom', baseUrl: 'https://x.example.com', model: 'm', apiKeyEnv: 'KEY_X' } }, HUMAN)).code, 'INVALID')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('image jobs persist terminal state and stale jobs are marked interrupted on restart', async () => {
  const tmp = tmpDir()
  try {
    const dataDir = path.join(tmp, 'lib')
    const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
    let resolveFetch
    const fetchMock = async () => {
      await new Promise((resolve) => { resolveFetch = resolve })
      return Response.json({ data: [{ b64_json: PNG_B64 }] })
    }
    const svc = createNovelService({ dataDir })
    svc.setImageRuntime({ resolveCredential: async () => 'sk-test-key-123456', fetchImpl: fetchMock })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '中断恢复' } }, HUMAN)).data.book.meta.id
    const start = await svc.dispatch({ action: 'image.generate', args: { bookId, kind: 'custom', prompt: '灯塔', providerId: 'openai' } }, HUMAN)
    assert.equal(start.ok, true, JSON.stringify(start))
    const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'image_jobs.json'), 'utf8'))
    assert.equal(saved.jobs.length, 1)
    assert.equal(saved.jobs[0].status, 'running')
    assert.doesNotMatch(JSON.stringify(saved), /sk-test-key-123456/)

    // Recreate service without resolving the request: the running job has no live promise and is interrupted.
    const svc2 = createNovelService({ dataDir })
    const recovered = await svc2.dispatch({ action: 'image.job', args: { bookId, jobId: start.data.job.id } }, HUMAN)
    assert.equal(recovered.ok, true, JSON.stringify(recovered))
    assert.equal(recovered.data.job.status, 'interrupted')
    assert.equal(recovered.data.job.error.code, 'IMAGE_INTERRUPTED')
    resolveFetch()
    await new Promise((resolve) => setTimeout(resolve, 0)) // flush the old service's independent completion
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
