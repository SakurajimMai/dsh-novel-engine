import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import vm from 'node:vm'

const SOURCE = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8')
const HTML = fs.readFileSync(new URL('../web/index.html', import.meta.url), 'utf8')
const plain = (v) => JSON.parse(JSON.stringify(v))

function element() {
  return {
    children: [],
    dataset: {},
    value: '',
    checked: false,
    textContent: '',
    innerHTML: '',
    hidden: false,
    disabled: false,
    readOnly: false,
    title: '',
    selectionStart: 0,
    selectionEnd: 0,
    classList: {
      set: new Set(),
      add(c) { this.set.add(c) },
      remove(c) { this.set.delete(c) },
      toggle(c, force) {
        if (force === undefined) {
          if (this.set.has(c)) this.set.delete(c)
          else this.set.add(c)
        } else if (force) this.set.add(c)
        else this.set.delete(c)
      },
      contains(c) { return this.set.has(c) },
    },
    attributes: new Map(),
    setAttribute(k, v) { this.attributes.set(k, String(v)) },
    addEventListener() {},
    focus() {},
    closest() { return null },
    querySelector() { return element() },
    querySelectorAll() { return [] },
    appendChild(node) {
      node.parent = this
      this.children.push(node)
      return node
    },
    remove() {
      if (this.parent) this.parent.children = this.parent.children.filter((item) => item !== this)
    },
    get firstElementChild() { return this.children[0] },
  }
}

function boot({ fetchImpl = null, initialHash = '' } = {}) {
  const elements = new Map()
  const storage = new Map()
  const windowListeners = new Map()
  let keySeq = 0
  const document = {
    title: '',
    documentElement: { lang: '' },
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element())
      return elements.get(id)
    },
    querySelectorAll() { return [] },
    createElement() { return element() },
    addEventListener() {},
  }
  const win = {
    location: { hash: initialHash },
    addEventListener(type, fn) {
      const list = windowListeners.get(type) || []
      list.push(fn)
      windowListeners.set(type, list)
    },
    dispatchHashChange(newHash) {
      this.location.hash = newHash
      for (const fn of windowListeners.get('hashchange') || []) fn()
    },
    localStorage: {
      getItem(key) { return storage.get(key) ?? null },
      setItem(key, value) { storage.set(key, value) },
      removeItem(key) { storage.delete(key) },
    },
  }
  const context = {
    console,
    document,
    window: win,
    URLSearchParams,
    crypto: { randomUUID: () => `test-key-${++keySeq}` },
    performance: { now: () => 0 },
    setTimeout() { return 1 },
    clearTimeout() {},
    fetch: fetchImpl || (async () => { throw new Error('unexpected fetch') }),
    __NOVEL_TEST__: true,
  }
  context.globalThis = context
  vm.createContext(context)
  vm.runInContext(SOURCE, context)
  return { context, elements, storage, win }
}

test('DOM ID parity and ZH/EN I18N key parity', () => {
  const htmlIds = new Set([...HTML.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))
  const jsIds = [...SOURCE.matchAll(/\$\("([^"]+)"\)/g)].map((m) => m[1])
  const missing = jsIds.filter((id) => !htmlIds.has(id) && id !== 'btnEditFromReadback')
  assert.deepEqual(missing, [])

  const { context } = boot()
  const i18n = vm.runInContext('I18N', context)
  assert.deepEqual(Object.keys(i18n.zh).sort(), Object.keys(i18n.en).sort())

  const builtIn = vm.runInContext('BUILTIN_RECORD_TYPES', context)
  const labels = vm.runInContext('RECORD_TYPE_LABELS', context)
  assert.equal(builtIn.length, 21)
  for (const kind of builtIn) {
    assert.ok(labels[kind], `Missing label for built-in type ${kind}`)
  }
})

test('F07 hash deep-linking selects book and draft without ever auto-approving', async () => {
  const ops = []
  const { context, win } = boot({
    initialHash: '#book=book-2&draft=draft-99',
    fetchImpl: async (_url, options) => {
      const req = JSON.parse(options.body)
      ops.push(req)
      if (req.op === 'open') {
        return {
          status: 200, ok: true,
          text: async () => JSON.stringify({
            contract: 1, status: 'ok', book: req.book, version: 1,
            title: '第二本书', genre: '悬疑', records: {},
          }),
        }
      }
      if (req.op === 'drafts') {
        return {
          status: 200, ok: true,
          text: async () => JSON.stringify({
            contract: 1, status: 'ok', drafts: [{ draft: 'draft-99', base: 1, status: 'pending' }], total: 1,
          }),
        }
      }
      if (req.op === 'draft') {
        return {
          status: 200, ok: true,
          text: async () => JSON.stringify({
            contract: 1, status: 'pending', book: req.book, draft: req.params.draft,
            base: 1, preview: 'prev-99', changes: [{ id: 'ch-1', before: null, after: { id: 'ch-1', type: 'chapter', order: 1, text: '正文' }, memory: false }],
            affected: ['ch-1'], warnings: [],
          }),
        }
      }
      if (req.op === 'tasks') {
        return { status: 200, ok: true, text: async () => JSON.stringify({ contract: 1, status: 'ok', tasks: [], total: 0 }) }
      }
      throw new Error('Unexpected op: ' + req.op)
    },
  })

  const parsed = vm.runInContext('parseLocationHash("#book=book-2&draft=draft-99")', context)
  assert.deepEqual(plain(parsed), { bookId: 'book-2', draftId: 'draft-99' })

  const handled = await vm.runInContext('applyHashDeepLink()', context)
  assert.equal(handled, true)
  const state = vm.runInContext('state', context)
  assert.equal(state.activeBookId, 'book-2')
  assert.equal(state.activeDraft?.draft, 'draft-99')
  assert.equal(state.activeDraft?.status, 'pending')
  assert.equal(ops.some((r) => r.op === 'approve'), false)

  // hashchange switches draft on same book cleanly
  vm.runInContext('bindEvents()', context)
  win.dispatchHashChange('#book=book-2&draft=draft-100')
  await new Promise((r) => setTimeout(r, 15))
  assert.equal(state.activeDraft?.draft, 'draft-100')
  assert.equal(ops.some((r) => r.op === 'approve'), false)
})

test('Story Bible filters built-in + F12 custom plugin types, unresolved threads, and builds valid patches preserving unknown fields', () => {
  const { context, elements } = boot()
  const state = vm.runInContext('state', context)
  state.activeBookId = 'book-1'
  state.latestVersion = 2
  state.bookData = {
    book: 'book-1', version: 2, title: '测试', genre: '幻想',
    records: {
      'ch-1': { id: 'ch-1', type: 'chapter', volume: 1, order: 1, title: '第一章', text: '林清推开青铜门，看见古钟。' },
      'ch-2': { id: 'ch-2', type: 'chapter', volume: 1, order: 2, title: '第二章', text: '古钟鸣响。' },
      'char-a': { id: 'char-a', type: 'character', title: '林清', text: '主角' },
      'char-b': { id: 'char-b', type: 'character', title: '沈砚', text: '师兄' },
      'th-open': { id: 'th-open', type: 'thread', source: 'ch-1', quote: '青铜门', text: '青铜门来历', resolved: false },
      'th-done': { id: 'th-done', type: 'thread', source: 'ch-1', quote: '古钟', text: '古钟已解', resolved: true },
      'art-1': { id: 'art-1', type: 'artifact', title: '玄铁令', text: '信物', rarity: 'epic', secretCode: 42 },
    },
  }
  state.latestBookData = state.bookData

  // Custom F12 type detection & filter
  const customTypes = vm.runInContext('getBookCustomTypes(state.bookData)', context)
  assert.deepEqual(plain(customTypes), ['artifact'])
  state.bible.group = 'custom'
  const onlyCustom = vm.runInContext('getFilteredBibleRecords()', context)
  assert.deepEqual(plain(onlyCustom.map((r) => r.id)), ['art-1'])

  // Unresolved thread filter
  state.bible.group = 'all'
  state.bible.unresolvedOnly = true
  const unresolved = vm.runInContext('getFilteredBibleRecords()', context)
  assert.deepEqual(plain(unresolved.map((r) => r.id)), ['th-open'])

  // Editing existing F12 custom record preserves unknown fields
  state.bible.unresolvedOnly = false
  vm.runInContext('selectBibleRecord("art-1")', context)
  elements.get('inputBibleText').value = '更新后的信物说明'
  const artPatch = vm.runInContext('buildBiblePatchFromForm()', context)
  assert.equal(artPatch.type, 'artifact')
  assert.equal(artPatch.rarity, 'epic')
  assert.equal(artPatch.secretCode, 42)
  assert.equal(artPatch.text, '更新后的信物说明')

  // Creating a beat auto-populates refs with setup/goal/actual
  vm.runInContext('startNewBibleRecord()', context)
  elements.get('inputBibleId').value = 'beat-1'
  elements.get('selectBibleType').value = 'beat'
  elements.get('selectBeatSetup').value = 'ch-1'
  elements.get('selectBeatGoal').value = 'ch-2'
  elements.get('inputBibleText').value = '古钟揭密'
  const beatPatch = vm.runInContext('buildBiblePatchFromForm()', context)
  assert.equal(beatPatch.setup, 'ch-1')
  assert.equal(beatPatch.goal, 'ch-2')
  assert.deepEqual(plain(beatPatch.refs).sort(), ['ch-1', 'ch-2'])

  // Creating a relation validates 2 distinct characters
  elements.get('inputBibleId').value = 'rel-1'
  elements.get('selectBibleType').value = 'relation'
  elements.get('selectRelCharA').value = 'char-a'
  elements.get('selectRelCharB').value = 'char-b'
  elements.get('inputBibleText').value = '同门师兄妹'
  const relPatch = vm.runInContext('buildBiblePatchFromForm()', context)
  assert.deepEqual(plain(relPatch.refs), ['char-a', 'char-b'])
})

test('Async book-switch guard drops stale render and analysis responses', async () => {
  let releaseRender
  const renderPending = new Promise((r) => { releaseRender = r })
  const { context, elements } = boot({
    fetchImpl: async (_url, options) => {
      const req = JSON.parse(options.body)
      if (req.op === 'render' && req.book === 'book-a') {
        await renderPending
        return {
          status: 200, ok: true,
          text: async () => JSON.stringify({
            contract: 1, status: 'ok', book: 'book-a', version: 1,
            text: '旧书正文', notes: [], notes_text: '', warnings: ['MISSING'],
          }),
        }
      }
      throw new Error('Unexpected op: ' + req.op)
    },
  })
  const state = vm.runInContext('state', context)
  state.activeBookId = 'book-a'
  state.bookSwitchSeq = 1
  state.viewedVersion = 1
  state.bookData = { book: 'book-a', version: 1, records: {} }

  const p = vm.runInContext('runBackendRender()', context)
  // Switch to book-b before book-a render returns
  state.activeBookId = 'book-b'
  state.bookSwitchSeq = 2
  state.renderResult = null
  releaseRender()
  await p

  assert.equal(state.renderResult, null)
  assert.notEqual(elements.get('renderOutput').textContent, '旧书正文')
})

test('XSS escaping in draft compare and style test conflict renderers', () => {
  const { context, elements } = boot()
  const state = vm.runInContext('state', context)
  state.analysis.draftCompare = {
    same_base: true,
    base: 1,
    drafts: [{ draft: 'd1', base: 1, status: 'pending', changes: 1, warnings: [] }],
    conflicts: ['<img src=x onerror=alert(1)>'],
    records: {},
  }
  vm.runInContext('renderDraftCompareResult()', context)
  const cmpHtml = elements.get('draftCompareResult').innerHTML
  assert.doesNotMatch(cmpHtml, /<img\s+src=x/i)
  assert.match(cmpHtml, /&lt;img src=x onerror=alert\(1\)&gt;/)

  state.analysis.styleTest = {
    rules: [],
    hits: [
      { conflict: '<script>alert(1)</script>', rule: 'r1', previous: 'r0', verified: true, assessment: '有正式依据' },
    ],
  }
  vm.runInContext('renderStyleTestResult()', context)
  const styleHtml = elements.get('styleTestResult').innerHTML
  assert.doesNotMatch(styleHtml, /<script>/i)
  assert.match(styleHtml, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)
})

test('Failed book open or deep-link clears prior book state and does not toast success', async () => {
  const { context, elements } = boot({
    fetchImpl: async (_url, options) => {
      const req = JSON.parse(options.body)
      if (req.op === 'open' && req.book === 'book-denied') {
        return {
          status: 200, ok: true,
          text: async () => JSON.stringify({
            contract: 1, status: 'error', code: 'DENIED', reason: 'DENIED', retryable: false,
          }),
        }
      }
      throw new Error('Unexpected op: ' + req.op)
    },
  })
  const state = vm.runInContext('state', context)
  state.activeBookId = 'book-a'
  state.latestVersion = 5
  state.viewedVersion = 5
  state.bookData = {
    book: 'book-a', version: 5, title: '旧书标题', genre: '幻想',
    records: { 'ch-1': { id: 'ch-1', type: 'chapter', order: 1, text: '旧书内容' } },
  }
  state.latestBookData = state.bookData

  await vm.runInContext('applyHashDeepLink("#book=book-denied&draft=d-x")', context)

  assert.equal(state.activeBookId, 'book-denied')
  assert.equal(state.bookData, null)
  assert.equal(state.latestBookData, null)
  assert.equal(state.latestVersion, 0)
  assert.equal(state.viewedVersion, 0)
  assert.doesNotMatch(elements.get('activeBookBar').innerHTML, /旧书标题/)
  assert.doesNotMatch(elements.get('chapterList').innerHTML, /ch-1/)
  assert.equal(elements.get('toastContainer').children.length, 0)
})

test('DSH-Web interop: brief.ban array is displayed and preserved on edit', () => {
  const { context, elements } = boot()
  const state = vm.runInContext('state', context)
  state.activeBookId = 'book-1'
  state.latestVersion = 1
  state.bookData = {
    book: 'book-1', version: 1, title: '互通测试', genre: '悬疑',
    records: {
      'brief-1': {
        id: 'brief-1', type: 'brief', title: '总立项',
        genre: '悬疑', audience: '推理读者', ban: ['后宫', '系统'],
        text: '硬核推理',
      },
    },
  }
  state.latestBookData = state.bookData

  vm.runInContext('selectBibleRecord("brief-1")', context)
  assert.equal(elements.get('inputBriefBan').value, '后宫, 系统')
  elements.get('inputBriefBan').value = '后宫, 系统, 穿越'
  const patch = vm.runInContext('buildBiblePatchFromForm()', context)
  assert.deepEqual(plain(patch.ban), ['后宫', '系统', '穿越'])
})

test('End-to-end live web_server.py integration for Story Bible, F16 render, F13 export/import, Analysis, and F14/F18/F19 Toolbox', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'novel-web-studio-'))
  const dbPath = path.join(tmpDir, 'test.sqlite')
  const serverScript = `
import json, sys
from web_server import make_server
server = make_server(sys.argv[1], 0)
print(json.dumps({"port": server.server_port}), flush=True)
server.serve_forever()
`
  const proc = spawn('python3', ['-B', '-c', serverScript, dbPath], {
    cwd: path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'),
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  try {
    const port = await new Promise((resolve, reject) => {
      let buf = ''
      const timer = setTimeout(() => reject(new Error('web_server startup timeout')), 5000)
      proc.stdout.on('data', (chunk) => {
        buf += chunk.toString()
        const line = buf.split('\n')[0]
        if (line && line.trim().startsWith('{')) {
          clearTimeout(timer)
          resolve(JSON.parse(line).port)
        }
      })
      proc.stderr.on('data', (chunk) => { buf += chunk.toString() })
      proc.on('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`web_server exited early (${code}): ${buf}`))
      })
    })

    const baseUrl = `http://127.0.0.1:${port}`
    const liveFetch = (url, options) => fetch(baseUrl + url, {
      ...options,
      headers: {
        ...(options?.headers || {}),
        Origin: baseUrl,
      },
    })

    const { context, elements } = boot({ fetchImpl: liveFetch })
    const state = vm.runInContext('state', context)

    // 1. Handshake & Create Book
    assert.equal(await vm.runInContext('handshake()', context), true)
    assert.equal(state.harness.capabilities.confirm, true)

    const created = await vm.runInContext(`apiCall({ op: "create", base: 0, key: genKey(), params: { title: "江南夜雨", genre: "悬疑" } })`, context)
    assert.equal(created.status, 'ok')
    await vm.runInContext('loadBooks(false)', context)
    await vm.runInContext(`selectBook(${JSON.stringify(created.book)})`, context)

    // 2. Propose chapter + note + character + style rule + beat via real backend, approve explicitly
    const seedDraft = await vm.runInContext(`apiCall({
      op: "propose", book: state.activeBookId, base: 0, key: genKey(),
      params: { changes: [
        { id: "ch-1", type: "chapter", volume: 1, order: 1, title: "第一章 夜雨", text: "林清突然推开青铜门，雨水落满石阶。" },
        { id: "note-1", type: "note", refs: ["ch-1"], text: "作者注：青铜门伏笔在此首次出现。" },
        { id: "char-1", type: "character", title: "林清", text: "调查员" },
        { id: "rule-1", type: "style", enabled: true, ban: ["突然"], preferences: { pov: "第三人称" }, text: "避免滥用突然" },
        { id: "beat-1", type: "beat", setup: "ch-1", goal: "ch-1", refs: ["ch-1"], text: "开篇悬念" }
      ] }
    })`, context)
    assert.equal(seedDraft.status, 'pending')

    // Load draft via F07 hash deep-link & explicitly approve
    await vm.runInContext(`applyHashDeepLink("#book=" + state.activeBookId + "&draft=" + ${JSON.stringify(seedDraft.draft)})`, context)
    assert.equal(state.activeDraft.draft, seedDraft.draft)
    await vm.runInContext('handleApproveDraft()', context)
    assert.equal(state.latestVersion, 1)

    // 3. F16 Real Backend Render Export (with notes + markdown)
    elements.get('chkRenderMarkdown').checked = true
    elements.get('chkRenderNotes').checked = true
    const rendered = await vm.runInContext('runBackendRender()', context)
    assert.equal(rendered.status, 'ok')
    assert.match(rendered.text, /^## 第一章 夜雨/m)
    assert.match(rendered.notes_text, /作者注：青铜门伏笔/)

    // 4. F13 Export + Import (creates new book with pending draft, never auto-approves)
    const exported = await vm.runInContext('handleExportPackage()', context)
    assert.equal(exported.status, 'ok')
    assert.ok(exported.checksum)
    elements.get('inputImportPackageJson').value = JSON.stringify({ package: exported.package, checksum: exported.checksum })
    const imported = await vm.runInContext('handleImportBookSubmit()', context)
    assert.equal(imported.status, 'pending')
    assert.notEqual(imported.book, created.book)

    // Switch back to original book for analysis & toolbox checks
    await vm.runInContext(`selectBook(${JSON.stringify(created.book)})`, context)

    // 5. F06 Review + F11 Version Compare + F20 Beats + F24 Impact + F23 Style Sandbox + F11 Audit + F22 Usage
    const rev = await vm.runInContext('runReview()', context)
    assert.equal(rev.status, 'ok')
    assert.ok(rev.warnings.some((w) => w.fragment === '突然' && w.verified === true))

    elements.get('selectCompareFrom').value = '0'
    const vcmp = await vm.runInContext('runVersionCompare()', context)
    assert.equal(vcmp.status, 'ok')
    assert.ok(vcmp.changes.length >= 5)

    const beats = await vm.runInContext('runBeats()', context)
    assert.equal(beats.status, 'ok')
    assert.equal(beats.beats.length, 1)

    elements.get('inputImpactIds').value = 'ch-1'
    const imp = await vm.runInContext('runImpact()', context)
    assert.equal(imp.status, 'ok')
    assert.ok(imp.affected.some((a) => a.id === 'beat-1'))

    elements.get('inputStyleText').value = '他突然转身离开。'
    elements.get('inputStyleRevision').value = '他猛地转身离开。'
    const st = await vm.runInContext('runStyleTest()', context)
    assert.equal(st.status, 'ok')
    assert.equal(st.hits.length, 1)
    assert.equal(st.comparison.resolved.length, 1)
    assert.equal(st.comparison.introduced.length, 0)

    const aud = await vm.runInContext('runAudit()', context)
    assert.equal(aud.status, 'ok')
    assert.ok(aud.events.length >= 2)

    const usg = await vm.runInContext('runUsage()', context)
    assert.equal(usg.status, 'ok')
    assert.equal(usg.totals.count, 0)

    // 6. F15 Multi-Draft Branch Compare (two competing pending drafts on v1)
    const d1 = await vm.runInContext(`apiCall({ op: "propose", book: state.activeBookId, base: 1, key: genKey(), params: { changes: [{ id: "ch-1", mode: "append", text: "分支甲结局。" }] } })`, context)
    const d2 = await vm.runInContext(`apiCall({ op: "propose", book: state.activeBookId, base: 1, key: genKey(), params: { changes: [{ id: "ch-1", mode: "append", text: "分支乙结局。" }] } })`, context)
    const dcmp = await vm.runInContext(`runDraftCompare([${JSON.stringify(d1.draft)}, ${JSON.stringify(d2.draft)}])`, context)
    assert.equal(dcmp.status, 'ok')
    assert.equal(dcmp.same_base, true)
    assert.deepEqual(plain(dcmp.conflicts), ['ch-1'])

    // 7. F14 Reference Import & Research
    elements.get('inputRefTitle').value = '参考样本甲'
    elements.get('inputRefChars').value = '沈砚'
    elements.get('inputRefText').value = '沈砚站在雨中说：“天快亮了。”\n\n街道空无一人。'
    const refRes = await vm.runInContext('handleReferenceImport()', context)
    assert.equal(refRes.status, 'ok')
    const researchRes = await vm.runInContext(`handleRunResearch([${JSON.stringify(refRes.reference)}])`, context)
    assert.equal(researchRes.status, 'ok')
    assert.ok(researchRes.notes.length >= 2)
    assert.ok(researchRes.sources.length >= 1)

    // 8. F18 Wizard Save + Propose Brief/Idea
    state.wizardState = {
      mode: 'guided',
      inspiration: '古钟秘闻',
      references: [refRes.reference],
      candidates: [
        { id: 'plan-1', title: '青铜钟声', conflict: '古钟预言命案', audience: '悬疑读者' },
        { id: 'plan-2', title: '雨夜归人', conflict: '失踪案重启', audience: '推理读者' },
      ],
      selected: 'plan-1',
      draft: { genre: '悬疑', pov: '第三人称' },
    }
    vm.runInContext('renderWizard()', context)
    const wizSave = await vm.runInContext('handleSaveWizard()', context)
    assert.equal(wizSave.status, 'ok')
    assert.equal(wizSave.wizard.selected, 'plan-1')
    const wizProp = await vm.runInContext('handleProposeFromWizard()', context)
    assert.equal(wizProp.status, 'pending')
    assert.ok(wizProp.changes.some((c) => c.id === 'brief-main'))

    // 9. F19 Legacy Preview → Import → Extract → Commit
    elements.get('inputLegacyText').value = '第2章 旧巷深处\n石阶上留着一枚青铜钥匙。\n林清拾起钥匙放入袖中。'
    const lPrev = await vm.runInContext('handleLegacyPreview()', context)
    assert.equal(lPrev.status, 'ok')
    assert.equal(state.legacy.chapters.length, 1)
    state.legacy.chapters[0].id = 'legacy-ch-2'
    state.legacy.chapters[0].order = 2
    const lImp = await vm.runInContext('handleLegacyImport()', context)
    assert.equal(lImp.status, 'ok')
    elements.get('inputLegacyBatch').value = 'b1'
    elements.get('inputLegacyCandId').value = 'ev-key'
    elements.get('selectLegacyCandType').value = 'event'
    elements.get('selectLegacyCandSource').value = 'legacy-ch-2'
    elements.get('inputLegacyCandPara').value = '1'
    elements.get('inputLegacyCandText').value = '发现青铜钥匙'
    elements.get('inputLegacyCandQuote').value = '青铜钥匙'
    const lExt = await vm.runInContext('handleLegacyExtract()', context)
    assert.equal(lExt.status, 'ok')
    assert.equal(lExt.candidate_count, 1)
    const lCommit = await vm.runInContext('handleLegacyCommit()', context)
    assert.equal(lCommit.status, 'pending')
    assert.ok(lCommit.changes.some((c) => c.id === 'legacy-ch-2'))
    assert.ok(lCommit.changes.some((c) => c.id === 'ev-key'))
  } finally {
    proc.kill('SIGTERM')
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})
