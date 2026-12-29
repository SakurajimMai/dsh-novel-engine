import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const SOURCE = fs.readFileSync(new URL('../web/app.js', import.meta.url), 'utf8')

function element() {
  return {
    children: [],
    dataset: {},
    value: '',
    textContent: '',
    innerHTML: '',
    hidden: false,
    disabled: false,
    classList: { add() {}, remove() {}, toggle() {} },
    setAttribute() {},
    addEventListener() {},
    focus() {},
    closest() { return null },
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

function boot({ failStorage = false, fetchImpl = null } = {}) {
  const elements = new Map()
  const storage = new Map()
  const document = {
    title: '',
    documentElement: { lang: '' },
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, element())
      return elements.get(id)
    },
    querySelectorAll() { return [] },
    createElement() { return element() },
  }
  const context = {
    console,
    document,
    window: {
      localStorage: {
        getItem(key) { return storage.get(key) ?? null },
        setItem(key, value) {
          if (failStorage) throw new Error('quota exceeded')
          storage.set(key, value)
        },
        removeItem(key) { storage.delete(key) },
      },
    },
    crypto: { randomUUID: () => 'test-key' },
    performance: { now: () => 0 },
    setTimeout() { return 1 },
    clearTimeout() {},
    fetchCalls: 0,
    __NOVEL_TEST__: true,
  }
  context.fetch = fetchImpl || (async () => {
    context.fetchCalls += 1
    throw new Error('approve must not be called for a partial selection')
  })
  context.globalThis = context
  vm.createContext(context)
  vm.runInContext(SOURCE, context)
  return { context, elements, storage }
}

function preparePartialDraft(context) {
  const state = vm.runInContext('state', context)
  state.activeBookId = 'book-a'
  state.latestVersion = 1
  state.activeDraft = {
    draft: 'draft-a', base: 1, preview: 'preview-a', status: 'pending',
    changes: [
      { id: 'c1', after: { id: 'c1', type: 'chapter', text: '一' } },
      { id: 'c2', after: { id: 'c2', type: 'chapter', text: '二' } },
    ],
  }
  state.changeSelectionDraft = 'draft-a'
  state.selectedChangeIds = new Set(['c1'])
  return state
}

test('partial change selection cannot send an official approval request', async () => {
  const { context } = boot()
  preparePartialDraft(context)
  await vm.runInContext('handleApproveDraft()', context)
  assert.equal(context.fetchCalls, 0)
  const toast = vm.runInContext('els.toastContainer', context)
  assert.match(toast.children.map((item) => item.textContent).join('\n'), /部分变更|部分变更未勾选/)
  const complete = vm.runInContext('hasCompleteDraftSelection(state.activeDraft)', context)
  assert.equal(complete, false)
  vm.runInContext('state.selectedChangeIds.add("c2")', context)
  assert.equal(vm.runInContext('hasCompleteDraftSelection(state.activeDraft)', context), true)
})

test('local storage failure is returned and shown as failure, never saved', () => {
  const { context, elements } = boot({ failStorage: true })
  const state = vm.runInContext('state', context)
  state.activeBookId = 'book-a'
  state.selectedChapterId = 'c1'
  state.isCreatingChapter = false
  elements.get('inputChapterText').value = '不能丢失的正文'
  const saved = vm.runInContext('saveLocalDraft()', context)
  assert.equal(saved, false)
  assert.match(elements.get('localDraftChip').textContent, /失败|failed/)
  assert.doesNotMatch(elements.get('localDraftChip').textContent, /^本地草稿已保存$|^Local draft saved$/)
})

test('successful local save is reported and can be read back', () => {
  const { context, elements, storage } = boot()
  const state = vm.runInContext('state', context)
  state.activeBookId = 'book-a'
  state.selectedChapterId = 'c1'
  state.isCreatingChapter = false
  elements.get('inputChapterText').value = '可以恢复的正文'
  const saved = vm.runInContext('saveLocalDraft()', context)
  assert.equal(saved, true)
  assert.equal(storage.size, 1)
  assert.match(elements.get('localDraftChip').textContent, /已保存|saved/)
})

test('stale recovery ignores an old book open response after switching books', async () => {
  let releaseOpen
  const pending = new Promise((resolve) => { releaseOpen = resolve })
  const { context, elements } = boot({
    fetchImpl: async (_url, options) => {
      const request = JSON.parse(options.body)
      if (request.op === 'open' && request.book === 'book-a') {
        await pending
        return {
          status: 200, ok: true,
          text: async () => JSON.stringify({
            contract: 1, status: 'ok', book: 'book-a', version: 7,
            records: { a1: { id: 'a1', type: 'chapter', order: 1, text: '旧书正文' } },
          }),
        }
      }
      throw new Error('stale response must stop before more requests: ' + request.op)
    },
  })
  const state = vm.runInContext('state', context)
  state.activeBookId = 'book-a'
  state.bookSwitchSeq = 1
  state.selectedChapterId = 'a1'
  elements.get('inputChapterId').value = 'a1'
  elements.get('inputChapterText').value = '旧书候选'
  const recovery = vm.runInContext('recoverFromStale(null)', context)
  state.activeBookId = 'book-b'
  state.bookSwitchSeq = 2
  state.latestVersion = 2
  state.bookData = { book: 'book-b', version: 2, records: {} }
  state.selectedChapterId = 'b1'
  elements.get('inputChapterText').value = '新书正文'
  releaseOpen()
  await recovery
  assert.equal(state.bookData.book, 'book-b')
  assert.equal(state.latestVersion, 2)
  assert.equal(state.selectedChapterId, 'b1')
  assert.equal(elements.get('inputChapterText').value, '新书正文')
})

test('a delayed library list cannot clear a newly selected book', async () => {
  let releaseList
  let markListStarted
  const listPending = new Promise((resolve) => { releaseList = resolve })
  const listStarted = new Promise((resolve) => { markListStarted = resolve })
  const { context, elements } = boot({
    fetchImpl: async (_url, options) => {
      const request = JSON.parse(options.body)
      if (request.op === 'open') {
        return {
          status: 200, ok: true,
          text: async () => JSON.stringify({
            contract: 1, status: 'ok', book: 'book-a', version: 7,
            records: { a1: { id: 'a1', type: 'chapter', order: 1, text: '旧书正文' } },
          }),
        }
      }
      if (request.op === 'list') {
        markListStarted()
        await listPending
        return {
          status: 200, ok: true,
          text: async () => JSON.stringify({
            contract: 1, status: 'ok', books: [{ book: 'book-a', title: '旧书', version: 7 }],
          }),
        }
      }
      throw new Error('stale list must stop before more requests: ' + request.op)
    },
  })
  const state = vm.runInContext('state', context)
  state.activeBookId = 'book-a'
  state.bookSwitchSeq = 1
  state.selectedChapterId = 'a1'
  elements.get('inputChapterId').value = 'a1'
  elements.get('inputChapterText').value = '旧书候选'
  const recovery = vm.runInContext('recoverFromStale(null)', context)
  await listStarted
  state.activeBookId = 'book-b'
  state.bookSwitchSeq = 2
  state.latestVersion = 2
  state.bookData = { book: 'book-b', version: 2, records: {} }
  state.selectedChapterId = 'b1'
  elements.get('inputChapterText').value = '新书正文'
  releaseList()
  await recovery
  assert.equal(state.activeBookId, 'book-b')
  assert.equal(state.bookData.book, 'book-b')
  assert.equal(state.latestVersion, 2)
  assert.equal(state.selectedChapterId, 'b1')
  assert.equal(elements.get('inputChapterText').value, '新书正文')
})
