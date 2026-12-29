import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const source = fs.readFileSync(new URL('../dsh/client.js', import.meta.url), 'utf8')

function loadHelpers(localStorageMock, fetchMock) {
  const start = source.indexOf('const zh = {')
  const end = source.indexOf('const WORKBENCH_CSS =')
  assert.ok(start > 0 && end > start, 'Expected helper section boundaries in dsh/client.js')
  const block = source.slice(start, end)
  const context = {
    PATH: '/api/novel-engine',
    fetch: fetchMock || (async () => ({ ok: true, status: 200, json: async () => ({ ok: true, data: {} }) })),
    localStorage: localStorageMock,
    URL,
    Blob,
  }
  context.globalThis = context
  vm.createContext(context)
  vm.runInContext(`${block}
globalThis.__EXPORTS__ = {
  zh, en, countCodepoints, codepointOffset, countParagraphs, formatProseParagraphs, normalizePastedHtmlToText,
  recordExtractSelection, groupChaptersByVolume, computeChapterReorder, computeLineDiff, reconstructTextsFromDiff,
  draftStorageKey, readLocalDraft, writeLocalDraft, clearLocalDraft,
  recField, formatActor, apiCall,
  FORESHADOW_STAGES, getNextForeshadowStage, computeGraphLayout,
  deriveFallbackCharacterGraph, deriveFallbackForeshadowBoard, deriveFallbackTimelineBoard,
}`, context)
  return context.__EXPORTS__
}

function createRenderHarness({ fetchMock, sidebarRight, layout } = {}) {
  const Fragment = Symbol('Fragment')
  let activeOverrides = []
  let stateIndex = 0
  const React = {
    Fragment,
    createElement(type, props, ...children) {
      return {
        type,
        props: props || {},
        children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false && c !== true),
      }
    },
    useState(initial) {
      const idx = stateIndex++
      const value = idx < activeOverrides.length && activeOverrides[idx] !== undefined
        ? activeOverrides[idx]
        : (typeof initial === 'function' ? initial() : initial)
      return [value, () => {}]
    },
    useEffect() {},
    useRef(initial) { return { current: initial } },
  }

  let loaded
  const context = {
    window: { __ModuleLoader__: { load(value) { loaded = value } } },
    fetch: fetchMock || (async () => ({ ok: true, status: 200, json: async () => ({ ok: true, data: {} }) })),
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
  }
  vm.createContext(context)
  vm.runInContext(source, context)

  const plugin = loaded.factory((name) => {
    assert.equal(name, 'react')
    return React
  })

  const definitions = []
  const registrations = []
  const dictionaries = {}
  const services = { sidebarRight, layout }

  const ctx = {
    get(key) { return services[key] },
    sidebarRight,
    layout,
    locale: {
      register(namespace, values) { dictionaries[namespace] = values; return () => {} },
      bind(namespace) { return (key) => dictionaries[namespace]?.zh[key] || key },
    },
    effect(setup) { setup(); return () => {} },
    sidebarRightTabs: {
      register(definition) { definitions.push(definition); return () => {} },
    },
    slots: {
      inject(_name, callback) { return callback() },
      register(options, component) { registrations.push({ options, component }); return () => {} },
    },
  }
  plugin.apply(ctx)

  function renderTree(element, overridesByComponent = {}) {
    if (element == null || typeof element !== 'object') return element
    if (Array.isArray(element)) return element.map((item) => renderTree(item, overridesByComponent))
    if (typeof element.type === 'function') {
      const prevOverrides = activeOverrides
      const prevIdx = stateIndex
      activeOverrides = overridesByComponent[element.type.name] || []
      stateIndex = 0
      let next
      try {
        const nextProps = element.children?.length
          ? { ...element.props, children: element.children.length === 1 ? element.children[0] : element.children }
          : element.props
        next = element.type(nextProps)
      } finally {
        activeOverrides = prevOverrides
        stateIndex = prevIdx
      }
      return renderTree(next, overridesByComponent)
    }
    return {
      type: element.type,
      props: element.props,
      children: (element.children || []).map((child) => renderTree(child, overridesByComponent)),
    }
  }

  function findNodes(tree, predicate, out = []) {
    if (!tree || typeof tree !== 'object') return out
    if (Array.isArray(tree)) {
      for (const item of tree) findNodes(item, predicate, out)
      return out
    }
    if (predicate(tree)) out.push(tree)
    for (const child of tree.children || []) findNodes(child, predicate, out)
    return out
  }

  function collectText(tree) {
    if (tree == null) return ''
    if (typeof tree === 'string' || typeof tree === 'number') return String(tree)
    if (Array.isArray(tree)) return tree.map(collectText).join(' ')
    return (tree.children || []).map(collectText).join(' ')
  }

  return {
    loaded,
    plugin,
    definitions,
    registrations,
    dictionaries,
    React,
    renderTree,
    findNodes,
    collectText,
  }
}

test('DSH slot registration, 0.6.0 Studio CSS shell markers, ZH/EN parity, and zero forbidden APIs', () => {
  const harness = createRenderHarness()

  assert.equal(harness.loaded.id, 'dsh-novel-engine')
  assert.deepEqual(Array.from(harness.plugin.inject), ['slots', 'locale', 'sidebarRightTabs'])

  // 1. sidebarRightTabs registration
  assert.equal(harness.definitions.length, 1)
  const tabDef = harness.definitions[0]
  assert.equal(tabDef.id, 'dsh-novel-engine')
  assert.equal(tabDef.kind, 'novel-engine')
  assert.equal(tabDef.priority, 'extension')
  assert.equal(tabDef.keepMounted, true)
  assert.equal(tabDef.title(), '小说工作台')
  assert.ok(tabDef.guide && tabDef.guide.length === 1)
  assert.equal(typeof tabDef.guide[0].description, 'function')
  assert.match(tabDef.guide[0].description(), /书架|直写正文/)

  // 2. sidebar.panellist + main + sidebar.right.pane.tab
  const panelEntry = harness.registrations.find(r => r.options.name === 'sidebar.panellist')
  assert.ok(panelEntry)
  assert.equal(panelEntry.options.id, 'dsh-novel-engine')
  assert.equal(panelEntry.options.label(), '小说工作台')
  assert.equal(typeof panelEntry.component, 'function')

  const main = harness.registrations.find(r => r.options.name === 'main' && r.options.key === 'dsh-novel-engine')
  const right = harness.registrations.find(r => r.options.name === 'sidebar.right.pane.tab' && r.options.key === 'dsh-novel-engine')
  assert.ok(main && right)
  assert.equal(typeof main.component, 'function')
  assert.equal(main.component, right.component)
  assert.equal(main.options.locale, 'novelEngine')
  assert.equal(right.options.locale, 'novelEngine')

  // 3. sidebar.footer.action must NOT be registered
  const footerRegistrations = harness.registrations.filter(r => r.options.name === 'sidebar.footer.action')
  assert.equal(footerRegistrations.length, 0)

  // 4. 100% ZH / EN dictionary parity
  const zhKeys = Object.keys(harness.dictionaries.novelEngine.zh).sort()
  const enKeys = Object.keys(harness.dictionaries.novelEngine.en).sort()
  assert.deepEqual(zhKeys, enKeys)
  assert.ok(zhKeys.length >= 430, `Expected >=430 localized keys, got ${zhKeys.length}`)

  // 5. Restored 0.6.0 Studio Shell CSS & Design Token Markers + v2 Modules
  assert.match(source, /fetch\(PATH/)
  assert.match(source, /container:\s*novel-studio\s*\/\s*inline-size/)
  assert.match(source, /@container\s+novel-studio\s*\(min-width:\s*760px\)/)
  assert.match(source, /@container\s+novel-studio\s*\(max-width:\s*759px\)/)
  assert.match(source, /--dsw-specific-sidebar-fill/)
  assert.match(source, /--dsw-specific-sidebar-nav-item-active/)
  assert.match(source, /--dsw-alias-file-diff-added-bg/)
  assert.match(source, /--dsw-alias-file-diff-deleted-bg/)
  assert.match(source, /--dsh-frame-top-clearance/)
  assert.match(source, /data-window-drag/)
  assert.match(source, /\.novel-sidebar\b/)
  assert.match(source, /\.is-sidebar-collapsed\b/)
  assert.match(source, /\.novel-stage-head\b/)
  assert.match(source, /\.novel-kpi-pill\b/)
  assert.match(source, /\.novel-sidebar-chapters\b/)
  assert.match(source, /\.novel-progress-bar\b/)
  assert.match(source, /\.novel-beat-track\b/)
  assert.match(source, /\.novel-kanban-grid\b/)
  assert.match(source, /\.novel-timeline-spine\b/)
  assert.match(source, /\.novel-rel-svg\b/)
  assert.match(source, /function WelcomeStudio\(/)
  assert.match(source, /panelLeftClose/)
  assert.match(source, /panelLeftOpen/)

  // 6. Zero forbidden legacy patterns
  assert.doesNotMatch(source, /:8765|approval|handoff|@deepseek-ai\/dsh-client-ui-|<iframe|document\.body|dsh_bridge|python/i)
})

test('pure helpers: Unicode counters, prose formatting, quote extraction, chapter reorder, 4-column diff, graph layout, foreshadow stages, timeline age calc, and API transport', async () => {
  const store = new Map()
  const okStorage = {
    getItem(k) { return store.has(k) ? store.get(k) : null },
    setItem(k, v) { store.set(k, String(v)) },
    removeItem(k) { store.delete(k) },
  }
  const calls = []
  const mockFetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) })
    return {
      ok: true,
      status: 200,
      json: async () => ({ ok: true, data: { focusedBookId: 'b-1' } }),
    }
  }
  const helpers = loadHelpers(okStorage, mockFetch)

  // Surrogate-pair safe Unicode counting & offsets
  assert.equal(helpers.countCodepoints('你好😀世界'), 5)
  assert.equal(helpers.codepointOffset('你好😀世界', 0), 0)
  assert.equal(helpers.codepointOffset('你好😀世界', 2), 2)
  assert.equal(helpers.codepointOffset('你好😀世界', 4), 3)
  assert.equal(helpers.codepointOffset('你好😀世界', 6), 5)

  // Paragraph counter, lossless prose formatting, rich-text paste normalization (F26), and verbatim quote selection
  assert.equal(helpers.countParagraphs('第一段\n\n第二段  \n\n\n第三段'), 3)
  assert.equal(helpers.countParagraphs('   \n\n '), 0)
  assert.equal(helpers.formatProseParagraphs('\r\n  第一段   \r\n\r\n\r\n\t第二段  \n\n'), '第一段\n\n第二段')
  assert.equal(
    helpers.normalizePastedHtmlToText('<p>第一段&nbsp;星港</p><div>第二段<br/>续行 &amp; 信号</div>', ''),
    '第一段 星港\n\n第二段\n续行 & 信号',
  )
  assert.equal(helpers.recordExtractSelection('引擎轰鸣，星港灯火渐远。', 5, 11), '星港灯火渐远')
  assert.equal(helpers.recordExtractSelection('引擎轰鸣', 2, 2), '')

  // Volume grouping & reorder (blocks locked chapters)
  const chapters = [
    { id: 'ch-2', volume: 1, order: 2, title: '第二章' },
    { id: 'ch-3', volume: 2, order: 1, title: '第三章' },
    { id: 'ch-1', volume: 1, order: 1, title: '第一章' },
  ]
  const grouped = JSON.parse(JSON.stringify(helpers.groupChaptersByVolume(chapters)))
  assert.deepEqual(grouped.map(g => g.volume), [1, 2])
  assert.deepEqual(grouped[0].chapters.map(c => c.id), ['ch-1', 'ch-2'])

  const reordered = JSON.parse(JSON.stringify(helpers.computeChapterReorder(chapters, grouped[0].chapters, 0, 1)))
  const byId = Object.fromEntries(reordered.map(x => [x.id, x]))
  assert.equal(byId['ch-1'].order, 2)
  assert.equal(byId['ch-2'].order, 1)
  assert.equal(byId['ch-3'].volume, 2)
  assert.equal(helpers.computeChapterReorder(chapters, [{ id: 'a', locked: true }, { id: 'b' }], 0, 1), null)

  // 4-column line diff
  const diff = helpers.computeLineDiff('第一行\n旧第二行\n第三行', '第一行\n新第二行\n第三行\n新增第四行')
  assert.equal(diff[0].kind, 'same')
  assert.equal(diff[1].kind, 'mod')
  assert.equal(diff[1].oldText, '旧第二行')
  assert.equal(diff[1].newText, '新第二行')
  assert.equal(diff[2].kind, 'same')
  assert.equal(diff[3].kind, 'add')
  assert.equal(diff[3].newText, '新增第四行')

  // Reconstruct before/after texts from backend buildTextDiff() hunks shape
  const recon = helpers.reconstructTextsFromDiff({
    changed: true,
    hunks: [
      { type: 'equal', text: '共同第一行' },
      { type: 'remove', text: '被替换的旧行' },
      { type: 'add', text: '回滚目标行' },
    ],
  })
  assert.equal(recon.beforeText, '共同第一行\n被替换的旧行')
  assert.equal(recon.afterText, '共同第一行\n回滚目标行')

  // v2 pure helpers: foreshadow stage transitions, graph circular layout, fallback timeline age & paradox
  assert.equal(helpers.getNextForeshadowStage('planted', 1), 'developing')
  assert.equal(helpers.getNextForeshadowStage('planted', -1), null)
  assert.equal(helpers.getNextForeshadowStage('resolved', -1), 'hinted')
  assert.equal(helpers.getNextForeshadowStage('resolved', 1), null)

  const layout = helpers.computeGraphLayout([{ id: 'c1', name: 'A' }, { id: 'c2', name: 'B' }, { id: 'c3', name: 'C' }])
  assert.equal(layout.positioned.length, 3)
  assert.ok(layout.posById.get('c1').x > 0 && layout.posById.get('c1').y > 0)

  const fallbackTimeline = helpers.deriveFallbackTimelineBoard([
    { id: 'c1', type: 'character', title: '林青', fields: { birthYear: 1005 } },
    { id: 'tl-1', type: 'timeline', title: '星港启程', fields: { era: '星历', year: 1024, participants: ['c1'] } },
    { id: 'tl-0', type: 'timeline', title: '旧日灾变', fields: { era: '星历', year: 1000, participants: ['c1'] } },
  ], chapters)
  assert.equal(fallbackTimeline.events[0].id, 'tl-0')
  assert.equal(fallbackTimeline.events[0].participants[0].age, -5)
  assert.equal(fallbackTimeline.events[0].participants[0].paradox, true)
  assert.equal(fallbackTimeline.events[1].participants[0].age, 19)
  assert.equal(fallbackTimeline.events[1].participants[0].paradox, false)

  // Local draft per-book+chapter isolation & failure safety
  assert.equal(helpers.writeLocalDraft('b1', 'ch1', { text: '草稿1', baseRevision: 2 }).ok, true)
  assert.equal(helpers.readLocalDraft('b1', 'ch1').value.text, '草稿1')
  assert.equal(helpers.readLocalDraft('b2', 'ch1').value, null)
  helpers.clearLocalDraft('b1', 'ch1')
  assert.equal(helpers.readLocalDraft('b1', 'ch1').value, null)

  const broken = loadHelpers({
    getItem() { throw new Error('blocked') },
    setItem() { throw new Error('quota') },
    removeItem() { throw new Error('blocked') },
  })
  assert.equal(broken.writeLocalDraft('b1', 'ch1', { text: 'x' }).ok, false)
  assert.equal(broken.readLocalDraft('b1', 'ch1').ok, false)

  // API transport
  const res = await helpers.apiCall('book.focus', { bookId: 'b-1' }, 'sess-42')
  assert.equal(res.ok, true)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, '/api/novel-engine')
  assert.deepEqual(calls[0].body, { action: 'book.focus', args: { bookId: 'b-1' }, sessionId: 'sess-42' })

  const transportCalls = []
  const transportCtxSrc = source.slice(source.indexOf('async function apiCall('), source.indexOf('const WORKBENCH_CSS ='))
  const tCtx = {
    PATH: '/api/novel-engine',
    fetch: mockFetch,
    __DSH_TRANSPORT__: {
      async fetch(url, init) {
        transportCalls.push({ url, body: JSON.parse(init.body) })
        return { ok: true, status: 200, json: async () => ({ ok: true, data: { via: 'transport' } }) }
      },
    },
  }
  tCtx.globalThis = tCtx
  vm.createContext(tCtx)
  vm.runInContext(`${transportCtxSrc}\nglobalThis.__API__ = apiCall`, tCtx)
  const tRes = await tCtx.__API__('workbench.view', { bookId: 'b-1' })
  assert.equal(tRes.ok, true)
  assert.equal(tRes.data.via, 'transport')
  assert.equal(transportCalls.length, 1)
})

test('React render smoke tests: 0.6.0 Studio Shell + ALL 7 Deep Studio Views (AI Writing, Character Graph, 4-Pillar World, Foreshadow Kanban, Visual Timeline, Memory & Style, AI Consistency Center)', () => {
  const apiPayloads = []
  const harness = createRenderHarness({
    fetchMock: async (_url, init) => {
      apiPayloads.push(JSON.parse(init.body))
      return { ok: true, status: 200, json: async () => ({ ok: true, data: {} }) }
    },
  })
  const Workbench = harness.registrations.find(r => r.options.name === 'sidebar.right.pane.tab').component
  const t = (k) => harness.dictionaries.novelEngine.zh[k] || k

  const sampleBooks = [
    { id: 'book-1', title: '星海残卷', genre: '科幻', summary: '星舰遗孤寻找故乡', chapters: 2, words: 4200 },
    { id: 'book-2', title: '青冥剑录', genre: '仙侠', summary: '断剑重铸', chapters: 1, words: 1800 },
  ]
  const sampleBookData = {
    meta: { id: 'book-1', title: '星海残卷', genre: '科幻', summary: '星舰遗孤寻找故乡' },
    revision: 8,
    stats: { chapters: 2, words: 4200, records: 14, unresolvedThreads: 2 },
    chapters: [
      { id: 'ch-1', title: '星港启程', volume: 1, order: 1, words: 2100, revision: 3, locked: false },
      { id: 'ch-2', title: '跃迁风暴', volume: 1, order: 2, words: 2100, revision: 2, locked: true },
    ],
    deletedChapters: [
      { id: 'ch-old', title: '废弃序章', volume: 1, order: 0 },
    ],
    records: [
      { id: 'vol-1', type: 'volume', title: '第一卷：暗星带', volume: 1, order: 1, text: '初入深空' },
      { id: 'out-1', type: 'outline', title: '第一章章纲', volume: 1, order: 1, fields: { goal: '逃离封锁', conflict: '巡逻舰拦截', hook: '神秘信号' } },
      { id: 'beat-1', type: 'beat', title: '首次跃迁逆转', setup: 'ch-1', goal: 'ch-2', actual: 'ch-2' },
      {
        id: 'char-1',
        type: 'character',
        title: '林青',
        text: '年轻领航员',
        fields: {
          alias: '星尘之子',
          role: '深空领航员',
          age: '19岁',
          birthYear: 1005,
          appearance: '银灰短发，左颊有星标疤痕',
          personality: '冷静克制，重情重义',
          backstory: '旧星舰失事的唯一幸存者',
          motivation: '寻找失踪星舰',
          growth: '学会信任同伴',
          tags: ['主角', '领航员'],
        },
      },
      {
        id: 'char-2',
        type: 'character',
        title: '沈澜',
        text: '旧舰机械师',
        fields: { alias: '铁臂', role: '首席轮机长', age: '32岁', birthYear: 992, tags: ['导师'] },
      },
      {
        id: 'rel-1',
        type: 'relation',
        title: '生死搭档',
        refs: ['char-1', 'char-2'],
        fields: { endpoint1: 'char-1', endpoint2: 'char-2', category: '同舰船员', affinity: 'ally' },
        text: '互相托付后背',
      },
      {
        id: 'rule-1',
        type: 'rule',
        title: '跃迁代价',
        text: '每次跃迁消耗核心记忆晶体',
        fields: { era: '星历纪元', scope: '全星域', contradictions: ['无代价跃迁'] },
      },
      { id: 'hist-1', type: 'history', title: '大崩塌年代', text: '旧帝国航道断裂', fields: { era: '旧历 980 年' } },
      { id: 'place-1', type: 'place', title: '灰港星站', text: '外环走私与补给枢纽', fields: { region: '暗星带边缘' } },
      { id: 'cult-1', type: 'culture', title: '星航守则', text: '绝不抛弃同船生还者', fields: { scope: '自由航商' } },
      { id: 'style-1', type: 'style', title: '冷峻科幻文风', enabled: true, fields: { ban: ['突然之间', '不由得'], preferences: { pov: '第三人称限知' } } },
      { id: 'style-2', type: 'style', title: 'AI同步规则', enabled: true, fields: { bannedWords: ['总而言之'] } },
      {
        id: 'thread-1',
        type: 'thread',
        title: '断链星标来源',
        source: 'ch-1',
        quote: '终端闪烁着未知坐标',
        resolved: false,
        text: '谁发出了求救信号',
        fields: { status: 'planted', importance: 'core', targetChapter: 'ch-1' },
      },
      {
        id: 'tl-1',
        type: 'timeline',
        title: '星港启程夜',
        source: 'ch-1',
        text: '林青驾舰冲出封锁线',
        fields: { era: '新星历', year: 1024, dateLabel: '霜月三日', location: '灰港星站', participants: ['char-1', 'char-2'] },
      },
    ],
    memoryMd: '# 创作记忆\n- 保持第三人称限知\n- 禁用套话',
  }

  const sampleCharacterGraph = {
    nodes: [
      {
        id: 'char-1', name: '林青', alias: '星尘之子', role: '深空领航员', age: '19岁', birthYear: 1005,
        appearance: '银灰短发，左颊有星标疤痕', personality: '冷静克制，重情重义', backstory: '旧星舰失事的唯一幸存者',
        motivation: '寻找失踪星舰', growth: '学会信任同伴', tags: ['主角', '领航员'], text: '年轻领航员', relationCount: 1, revision: 2,
      },
      {
        id: 'char-2', name: '沈澜', alias: '铁臂', role: '首席轮机长', age: '32岁', birthYear: 992,
        appearance: '', personality: '', backstory: '', motivation: '', growth: '', tags: ['导师'], text: '旧舰机械师', relationCount: 1, revision: 1,
      },
    ],
    edges: [
      { id: 'rel-1', from: 'char-1', to: 'char-2', label: '生死搭档', category: '同舰船员', affinity: 'ally', text: '互相托付后背', revision: 1 },
    ],
  }

  const sampleForeshadowBoard = {
    columns: {
      planted: [
        {
          id: 'thread-1', title: '断链星标来源', text: '谁发出了求救信号', status: 'planted', importance: 'core',
          source: 'ch-1', sourceTitle: '星港启程', quote: '终端闪烁着未知坐标', targetChapter: 'ch-1', targetTitle: '星港启程',
          revealChapter: null, revealTitle: null, refs: [], overdue: true, revision: 2,
        },
      ],
      developing: [],
      hinted: [
        {
          id: 'thread-2', title: '舰长黑匣子', text: '黑匣子密码指向沈澜', status: 'hinted', importance: 'major',
          source: 'ch-1', sourceTitle: '星港启程', quote: null, targetChapter: 'ch-2', targetTitle: '跃迁风暴',
          revealChapter: null, revealTitle: null, refs: [], overdue: false, revision: 1,
        },
      ],
      resolved: [],
    },
    items: [],
    stats: { total: 2, planted: 1, developing: 0, hinted: 1, resolved: 0, overdue: 1 },
    warnings: [{ code: 'OVERDUE_FORESHADOW', message: '伏笔「断链星标来源」已超过预计揭示章' }],
  }

  const sampleTimelineBoard = {
    eras: [
      {
        era: '新星历',
        events: [
          {
            id: 'tl-0', type: 'timeline', title: '旧舰失事', era: '新星历', year: 1002, dateLabel: '冬至', order: 1,
            location: '暗星带', flashback: true, source: 'ch-1', sourceTitle: '星港启程',
            participants: [{ id: 'char-1', name: '林青', birthYear: 1005, age: -3, paradox: true }],
            dependsOn: [], text: '闪回片段中的事故',
          },
          {
            id: 'tl-1', type: 'timeline', title: '星港启程夜', era: '新星历', year: 1024, dateLabel: '霜月三日', order: 2,
            location: '灰港星站', flashback: false, source: 'ch-1', sourceTitle: '星港启程',
            participants: [{ id: 'char-1', name: '林青', birthYear: 1005, age: 19, paradox: false }],
            dependsOn: ['tl-0'], text: '林青驾舰冲出封锁线',
          },
        ],
      },
    ],
    events: [
      { id: 'tl-0', title: '旧舰失事', era: '新星历', year: 1002 },
      { id: 'tl-1', title: '星港启程夜', era: '新星历', year: 1024 },
    ],
    warnings: [
      { code: 'CHARACTER_PRE_BIRTH', severity: 'error', recordId: 'tl-0', suggestion: '核对角色出生年份或事件年份', message: '角色「林青」出生于 1005 年，无法参与 1002 年的事件「旧舰失事」' },
    ],
  }

  const sampleContextPack = {
    open: true,
    loading: false,
    task: 'continue',
    copied: false,
    copyFallback: false,
    data: {
      task: 'continue',
      bookTitle: '星海残卷',
      genre: '科幻',
      chapter: { id: 'ch-1', title: '星港启程' },
      outline: { id: 'out-1', title: '第一章章纲' },
      characters: [{ id: 'char-1', name: '林青' }],
      world: [{ id: 'rule-1', title: '跃迁代价' }],
      foreshadowing: [{ id: 'thread-1', title: '断链星标来源' }],
      timeline: [{ id: 'tl-1', title: '星港启程夜' }],
      styles: [{ id: 'style-1', title: '冷峻科幻文风' }],
      memoryMd: sampleBookData.memoryMd,
      prompt: '请基于《星海残卷》第1章「星港启程」续写下一段剧情，并调用 novel_chapter 写回。',
    },
  }

  // Workbench useState slots 0..33:
  // 0:view, 1:books, 2:focusedBookId, 3:bookId, 4:bookData, 5:activeChapterId, 6:chapterDraft,
  // 7:saveStatus, 8:conflict, 9:chapterHistory, 10:recordHistory, 11:memoryMd, 12:memoryStatus,
  // 13:beatsBoard, 14:searchState, 15:reviewState, 16:exportState, 17:toast, 18:busy,
  // 19:sidebarCollapsed, 20:drawerOpen, 21:creatingBook, 22:createForm, 23:chapterFilter,
  // 24:bookIdCopied, 25:localStorageErr, 26:staleLocalDraft, 27:chapterTexts,
  // 28:characterGraph, 29:foreshadowBoard, 30:timelineBoard, 31:contextPack, 32:viewFocus, 33:createTrigger
  const baseState = [
    'home',
    sampleBooks,
    'book-1',
    'book-1',
    sampleBookData,
    'ch-1',
    { id: 'ch-1', title: '星港启程', volume: 1, order: 1, text: '引擎轰鸣。\n\n终端闪烁着未知坐标，星港灯火渐远。', summary: '离港', notes: '注意节奏', locked: false, revision: 3 },
    'saved',
    null,
    { open: false, loading: false, rolling: false, revisions: [] },
    { open: false, loading: false, rolling: false, record: null, revisions: [] },
    sampleBookData.memoryMd,
    'saved',
    {
      volumes: [
        { volume: 1, chapters: ['ch-1', 'ch-2'], beats: ['beat-1', 'beat-2'], fulfilled: ['beat-1'], planned: [], late: [], overdue: [], unscheduled: ['beat-2'] },
      ],
      beats: [
        {
          id: 'beat-1',
          title: '首次跃迁逆转',
          volume: 1,
          setup: { id: 'ch-1', title: '星港启程', volume: 1, order: 1 },
          goal: { id: 'ch-2', title: '跃迁风暴', volume: 1, order: 2 },
          actual: { id: 'ch-2', title: '跃迁风暴', volume: 1, order: 2 },
          plannedGap: 1,
          delay: 0,
          status: 'fulfilled',
        },
        {
          id: 'beat-2',
          title: '远古遗迹揭秘',
          volume: 1,
          setup: null,
          goal: null,
          actual: null,
          plannedGap: null,
          delay: null,
          status: 'unscheduled',
        },
      ],
      warnings: [{ code: 'LATE', beatId: 'beat-x', message: '第1卷存在延迟节点' }],
    },
    { loading: false, results: [{ id: 'ch-1', type: 'chapter', title: '星港启程', snippet: '引擎轰鸣' }] },
    {
      loading: false,
      chapterId: '',
      data: {
        stats: { chaptersChecked: 2, warningsCount: 3, errorsCount: 1 },
        summary: {
          total: 3,
          byCategory: { world: 1, character: 0, timeline: 1, plot: 0, style: 1 },
          bySeverity: { error: 1, warning: 2, info: 0 },
          aiOpen: 1,
        },
        warnings: [
          { id: 'w-1', category: 'style', code: 'BANNED_WORD', severity: 'warning', chapterId: 'ch-1', paragraph: 1, message: '命中禁用词：不由得', snippet: '他不由得回头' },
          { id: 'w-2', category: 'world', code: 'WORLD_CONTRADICTION', severity: 'error', chapterId: 'ch-1', message: '正文出现与「跃迁代价」互斥词：无代价跃迁', suggestion: '补充记忆晶体消耗细节' },
          { id: 'w-3', category: 'timeline', code: 'CHARACTER_PRE_BIRTH', severity: 'error', recordId: 'tl-0', message: '林青在出生前参与旧舰失事' },
        ],
        aiFindings: [
          {
            id: 'ai-f-1', category: 'character', severity: 'warning', code: 'OOC_TONE',
            message: '林青在逃离星港时情绪失控，与「冷静克制」性格设定略有偏差',
            suggestion: '改为压低声音快速校准跃迁参数，用动作体现紧张感',
            chapterId: 'ch-1', quote: '终端闪烁着未知坐标', resolved: false,
          },
        ],
      },
    },
    {
      loading: false,
      data: {
        text: '第一章 星港启程\n\n引擎轰鸣。',
        notesText: '注意节奏',
        warnings: [{ code: 'ORDER_GAP', message: '第1卷存在缺章' }],
      },
    },
    null,
    false,
    false,
    false,
    false,
    { title: '', genre: '玄幻', summary: '', focus: true },
    '',
    false,
    false,
    null,
    { 'ch-1': '引擎轰鸣。\n\n终端闪烁着未知坐标，星港灯火渐远。' },
    sampleCharacterGraph,
    sampleForeshadowBoard,
    sampleTimelineBoard,
    { open: false, loading: false, task: '', data: null, copied: false, copyFallback: false },
    null,
    0,
  ]

  // 0. WelcomeStudio Hero + Bookshelf + 9 Grouped Sidebar Modules
  const homeTree = harness.renderTree(
    harness.React.createElement(Workbench, { t, sessionId: 'sess-1' }),
    { Workbench: baseState, WelcomeStudio: [true] },
  )
  const homeText = harness.collectText(homeTree)
  assert.ok(harness.findNodes(homeTree, n => n.type === 'section' && /\bnovel-panel\b/.test(n.props?.className || '')).length === 1)
  assert.ok(harness.findNodes(homeTree, n => n.type === 'aside' && n.props?.className === 'novel-sidebar').length === 1)
  const navTabs = harness.findNodes(homeTree, n => n.type === 'button' && n.props?.role === 'tab')
  assert.equal(navTabs.length, 16, 'Left studio sidebar must expose all 16 grouped top-level modules including Story Canvas, Illustrations, Market Radar and Plot Variables')
  const groupHeaders = harness.findNodes(homeTree, n => n.props?.className === 'novel-nav-group-label')
  assert.equal(groupHeaders.length, 3, 'Left sidebar must group modules into 3 sections (创作 / 设定 / 协作与工具)')
  assert.ok(harness.findNodes(homeTree, n => n.type === 'details' && n.props?.className === 'novel-sidebar-chapters').length === 1)
  assert.ok(harness.findNodes(homeTree, n => n.type === 'header' && n.props?.className === 'novel-stage-head').length === 1)
  assert.ok(harness.findNodes(homeTree, n => /\bnovel-kpi-pill\b/.test(n.props?.className || '')).length >= 3)
  assert.ok(harness.findNodes(homeTree, n => n.props?.['data-testid'] === 'welcome-studio').length === 1)
  assert.ok(harness.findNodes(homeTree, n => n.props?.['data-testid'] === 'welcome-discussion-cta').length === 1)
  assert.match(homeText, /开启你的下一部长篇创作/)
  assert.match(homeText, /从一句想法开始/)
  assert.match(homeText, /独立书库备份与恢复/)
  assert.match(homeText, /写作与候选稿/)
  assert.match(homeText, /角色与访谈/)
  assert.match(homeText, /世界观构建/)
  assert.match(homeText, /伏笔与大纲/)
  assert.match(homeText, /时间线管理/)
  assert.match(homeText, /八助手与 Skill/)
  assert.match(homeText, /开书与工坊/)
  assert.match(homeText, /一致性与版本/)

  // 0b. Collapsed 56px sidebar rail state
  const collapsedState = [...baseState]
  collapsedState[19] = true
  const collapsedTree = harness.renderTree(
    harness.React.createElement(Workbench, { t, sessionId: 'sess-1' }),
    { Workbench: collapsedState },
  )
  assert.ok(harness.findNodes(collapsedTree, n => n.type === 'section' && /\bis-sidebar-collapsed\b/.test(n.props?.className || '')).length === 1)
  assert.ok(harness.findNodes(collapsedTree, n => /\bnovel-expand-btn\b/.test(n.props?.className || '')).length === 1)

  // 1. View 1: chapters — AI Assisted Writing Toolbar + Context Pack Drawer + Conflict/Diff + History + Context Card
  const chapterState = [...baseState]
  chapterState[0] = 'chapters'
  chapterState[7] = 'conflict'
  chapterState[8] = { remote: { id: 'ch-1', revision: 4, text: 'AI 改写的开头。\n\n星港灯火渐远。' } }
  chapterState[9] = {
    open: true,
    loading: false,
    rolling: false,
    revisions: [
      { revId: 'rev-2', revision: 2, savedAt: '2026-12-20T05:00:00Z', actor: { kind: 'agent' }, title: '星港启程', text: '旧版开头。\n\n星港灯火渐远。' },
    ],
  }
  chapterState[31] = sampleContextPack
  const chaptersTree = harness.renderTree(
    harness.React.createElement(Workbench, { t, sessionId: 'sess-1' }),
    {
      Workbench: chapterState,
      ChaptersView: [true, '星港', '空港', true, true, false, '星港灯火渐远'],
    },
  )
  const chaptersText = harness.collectText(chaptersTree)
  assert.ok(harness.findNodes(chaptersTree, n => n.props?.['data-testid'] === 'ai-writing-toolbar').length === 1)
  assert.ok(harness.findNodes(chaptersTree, n => n.props?.['data-testid'] === 'ai-context-pack').length === 1)
  assert.match(chaptersText, /AI 续写/)
  assert.match(chaptersText, /AI 扩写/)
  assert.match(chaptersText, /AI 润色/)
  assert.match(chaptersText, /按纲起草/)
  assert.match(chaptersText, /AI 审章/)
  assert.match(chaptersText, /一键复制给对话 AI/)
  assert.match(chaptersText, /5 秒内自动同步/)
  assert.match(chaptersText, /你与 AI 修改了同一章节/)
  assert.match(chaptersText, /废弃序章/)
  assert.match(chaptersText, /关联上下文侧卡/)
  assert.equal(harness.findNodes(chaptersTree, n => n.props?.['data-testid'] === 'diff-table').length, 2)

  // 2. View 2: characters — Deep Character Dossiers + Interactive SVG Relationship Graph
  const charState = [...baseState]
  charState[0] = 'characters'
  const charProfilesTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: charState, CharactersView: ['profiles', 'all', 'all', '', 'char-1', null] },
  )
  const charProfilesText = harness.collectText(charProfilesTree)
  assert.match(charProfilesText, /林青/)
  assert.match(charProfilesText, /星尘之子/)
  assert.match(charProfilesText, /生于 1005 年/)
  assert.match(charProfilesText, /银灰短发/)
  assert.match(charProfilesText, /冷静克制/)
  assert.match(charProfilesText, /旧星舰失事/)
  assert.match(charProfilesText, /#主角/)
  assert.match(charProfilesText, /沈澜/)

  const charGraphTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: charState, CharactersView: ['graph', 'all', 'all', '', 'char-1', null] },
  )
  const charGraphText = harness.collectText(charGraphTree)
  assert.ok(harness.findNodes(charGraphTree, n => n.props?.['data-testid'] === 'character-graph-svg').length === 1)
  assert.ok(harness.findNodes(charGraphTree, n => n.props?.['data-testid'] === 'graph-character-inspector').length === 1)
  assert.ok(harness.findNodes(charGraphTree, n => n.type === 'g' && n.props?.className === 'novel-rel-node').length === 2)
  assert.ok(harness.findNodes(charGraphTree, n => n.type === 'g' && n.props?.className === 'novel-rel-edge').length === 1)
  assert.match(charGraphText, /生死搭档/)
  assert.match(charGraphText, /同舰船员/)
  assert.match(charGraphText, /盟友/)

  // 3. View 3: world — 4-Pillar World Building Studio + Inline World Consistency Check
  const worldState = [...baseState]
  worldState[0] = 'world'
  const worldTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: worldState, WorldView: ['all', '', null, null, true] },
  )
  const worldText = harness.collectText(worldTree)
  assert.ok(harness.findNodes(worldTree, n => n.props?.['data-testid'] === 'world-view').length === 1)
  assert.ok(harness.findNodes(worldTree, n => n.props?.['data-testid'] === 'world-inline-review').length === 1)
  assert.match(worldText, /规则体系/)
  assert.match(worldText, /历史纪元/)
  assert.match(worldText, /地理风貌/)
  assert.match(worldText, /文化与势力/)
  assert.match(worldText, /检视世界观一致性/)
  assert.match(worldText, /AI 深度设定检视/)
  assert.match(worldText, /跃迁代价/)
  assert.match(worldText, /大崩塌年代/)
  assert.match(worldText, /灰港星站/)
  assert.match(worldText, /星航守则/)
  assert.match(worldText, /无代价跃迁/)
  // Ensure non-world warnings (style BANNED_WORD) do NOT leak into WorldView inline review
  const worldInline = harness.findNodes(worldTree, n => n.props?.['data-testid'] === 'world-inline-review')[0]
  assert.doesNotMatch(harness.collectText(worldInline), /BANNED_WORD/)

  // 4. View 4: plot — 4-Column Foreshadowing Kanban + 1-Click Stage Transition + Quote Picker + Outlines & Visual Beats
  const plotState = [...baseState]
  plotState[0] = 'plot'
  const plotKanbanTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: plotState, PlotView: ['kanban', 'all', '', sampleBookData.records.find(r => r.id === 'thread-1')] },
  )
  const plotKanbanText = harness.collectText(plotKanbanTree)
  assert.ok(harness.findNodes(plotKanbanTree, n => n.props?.['data-testid'] === 'foreshadow-kanban').length === 1)
  assert.equal(harness.findNodes(plotKanbanTree, n => Boolean(n.props?.['data-kanban-col'])).length, 4)
  assert.ok(harness.findNodes(plotKanbanTree, n => n.props?.['data-testid'] === 'quote-picker').length === 1)
  assert.match(plotKanbanText, /已埋设/)
  assert.match(plotKanbanText, /推进中/)
  assert.match(plotKanbanText, /临近揭示/)
  assert.match(plotKanbanText, /已揭示/)
  assert.match(plotKanbanText, /断链星标来源/)
  assert.match(plotKanbanText, /核心/)
  assert.match(plotKanbanText, /已逾期/)
  assert.match(plotKanbanText, /✓ 揭示/)

  // Verify 1-click Kanban stage advance triggers record.save with fields.status='developing'
  const advanceBtn = harness.findNodes(plotKanbanTree, n => n.type === 'button' && n.props?.['aria-label'] === '推进至下一阶段' && !n.props?.disabled)[0]
  assert.ok(advanceBtn && typeof advanceBtn.props.onClick === 'function')
  advanceBtn.props.onClick()
  const transitionCall = apiPayloads.find(p => p.action === 'record.save' && p.args?.id === 'thread-1')
  assert.ok(transitionCall, 'Kanban stage advance must invoke record.save')
  assert.equal(transitionCall.args.fields.status, 'developing')
  assert.equal(transitionCall.args.resolved, false)

  // Plot sub-tab 2: Outlines & Beats Progress/Tracks
  const plotOutlineTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: plotState, PlotView: ['outline', 'all', '', null] },
  )
  const plotOutlineText = harness.collectText(plotOutlineTree)
  assert.match(plotOutlineText, /爽点与节奏看板/)
  assert.match(plotOutlineText, /首次跃迁逆转/)
  assert.match(plotOutlineText, /第一章章纲/)
  assert.ok(harness.findNodes(plotOutlineTree, n => n.props?.className === 'novel-progress-bar').length === 1)
  assert.ok(harness.findNodes(plotOutlineTree, n => n.props?.className === 'novel-beat-track').length === 2)

  // 5. View 5: timeline — Visual Timeline Spine + Auto Age Calculation + Paradox Alert + Warnings Banner + Stale Era Fallback
  const timelineState = [...baseState]
  timelineState[0] = 'timeline'
  const timelineTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: timelineState, TimelineView: ['已删除纪元', null, null] },
  )
  const timelineText = harness.collectText(timelineTree)
  assert.ok(harness.findNodes(timelineTree, n => n.props?.['data-testid'] === 'timeline-view').length === 1)
  assert.ok(harness.findNodes(timelineTree, n => n.props?.['data-testid'] === 'timeline-warnings').length === 1)
  assert.match(timelineText, /新星历/)
  assert.match(timelineText, /1024 年 · 霜月三日/)
  assert.match(timelineText, /林青 · 19岁/)
  assert.match(timelineText, /林青 · -3岁/)
  assert.match(timelineText, /出生前矛盾!/)
  assert.match(timelineText, /闪回/)
  assert.match(timelineText, /CHARACTER_PRE_BIRTH/)
  assert.match(timelineText, /核对角色出生年份或事件年份/)
  const tlWarnChip = harness.findNodes(
    harness.findNodes(timelineTree, n => n.props?.['data-testid'] === 'timeline-warnings')[0],
    n => n.type === 'button' && n.props?.className === 'novel-chip',
  )
  assert.equal(tlWarnChip.length, 1, 'Timeline warning chip must render for backend w.recordId')

  // 6. View 6: memory — memory.md + Style Rules + Story Memory
  const memoryState = [...baseState]
  memoryState[0] = 'memory'
  const memoryStyleTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: memoryState, MemoryView: ['style', null] },
  )
  const memoryStyleText = harness.collectText(memoryStyleTree)
  assert.match(memoryStyleText, /创作记忆 \(memory\.md\)/)
  assert.match(memoryStyleText, /冷峻科幻文风/)
  assert.match(memoryStyleText, /突然之间/)
  assert.match(memoryStyleText, /总而言之/)
  assert.match(memoryStyleText, /停用/)

  // 7. View 7: review — Multi-Category Consistency Check + AI Findings + Search + Export
  const reviewState = [...baseState]
  reviewState[0] = 'review'
  const reviewCheckTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: reviewState, ReviewView: ['check', '', 'all'] },
  )
  const reviewCheckText = harness.collectText(reviewCheckTree)
  assert.ok(harness.findNodes(reviewCheckTree, n => n.props?.['data-testid'] === 'review-summary-kpis').length === 1)
  assert.ok(harness.findNodes(reviewCheckTree, n => n.props?.['data-testid'] === 'ai-finding-card').length === 1)
  assert.match(reviewCheckText, /运行全面一致性检查/)
  assert.match(reviewCheckText, /启动 AI 深度一致性审查/)
  assert.match(reviewCheckText, /设定矛盾/)
  assert.match(reviewCheckText, /AI 深度发现/)
  assert.match(reviewCheckText, /OOC_TONE/)
  assert.match(reviewCheckText, /标记已解决/)
  assert.match(reviewCheckText, /BANNED_WORD/)
  assert.match(reviewCheckText, /WORLD_CONTRADICTION/)

  // Click "标记已解决" on AI Finding -> invokes review.resolveFinding
  const resolveFindingBtn = harness.findNodes(reviewCheckTree, n => n.type === 'button' && harness.collectText(n).includes('标记已解决'))[0]
  assert.ok(resolveFindingBtn && typeof resolveFindingBtn.props.onClick === 'function')
  resolveFindingBtn.props.onClick()
  const resolveCall = apiPayloads.find(p => p.action === 'review.resolveFinding' && p.args?.findingId === 'ai-f-1')
  assert.ok(resolveCall, 'Expected review.resolveFinding call')
  assert.equal(resolveCall.args.resolved, true)

  // Review sub-tab 2: Book Search
  const reviewSearchTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: reviewState, ReviewView: ['search'] },
  )
  const reviewSearchText = harness.collectText(reviewSearchTree)
  assert.ok(harness.findNodes(reviewSearchTree, n => n.props?.['data-testid'] === 'search-view').length === 1)
  assert.match(reviewSearchText, /引擎轰鸣/)
  assert.match(reviewSearchText, /定位/)

  // Review sub-tab 3: Export & Backup
  const reviewExportTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: reviewState, ReviewView: ['export'] },
  )
  const reviewExportText = harness.collectText(reviewExportTree)
  assert.ok(harness.findNodes(reviewExportTree, n => n.props?.['data-testid'] === 'export-view').length === 1)
  assert.match(reviewExportText, /ORDER_GAP/)
  assert.match(reviewExportText, /下载正文/)
  assert.match(reviewExportText, /下载笔记/)
  assert.match(reviewExportText, /导出 JSON 书包备份/)

  // 8. English locale render smoke check
  const tEn = (k) => harness.dictionaries.novelEngine.en[k] || k
  const enTree = harness.renderTree(
    harness.React.createElement(Workbench, { t: tEn, sessionId: 'sess-en' }),
    { Workbench: baseState },
  )
  const enText = harness.collectText(enTree)
  assert.match(enText, /Start writing your next novel/)
  assert.match(enText, /Characters & Interview/)
  assert.match(enText, /World Building/)
  assert.match(enText, /Foreshadow & Plot/)
  assert.match(enText, /Timeline/)
  assert.match(enText, /Assistants & Skills/)
  assert.match(enText, /Studio Workshop/)
  assert.match(enText, /Review & Versions/)

  // 9. Filtered sidebar disables chapter reorder buttons
  const filteredState = [...baseState]
  filteredState[0] = 'chapters'
  filteredState[4] = {
    ...sampleBookData,
    chapters: [
      { id: 'ch-1', title: '星港启程', volume: 1, order: 1, words: 2100, revision: 3, locked: false },
      { id: 'ch-2', title: '星港风暴', volume: 1, order: 2, words: 2100, revision: 2, locked: false },
    ],
  }
  filteredState[23] = '星港'
  const filteredTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: filteredState },
  )
  const reorderBtns = harness.findNodes(filteredTree, n => n.type === 'button' && (n.props?.['aria-label'] === '上移' || n.props?.['aria-label'] === '下移'))
  assert.equal(reorderBtns.length, 4)
  assert.ok(reorderBtns.every(btn => btn.props?.disabled === true), 'All reorder buttons must be disabled while chapterFilter is active')

  // 10. RecordEditorForm explicit clearing on edit (deep character fields + style bannedWords compat)
  const submitPayloads = []
  const submitHarness = createRenderHarness({
    fetchMock: async (_url, init) => {
      submitPayloads.push(JSON.parse(init.body))
      return { ok: true, status: 200, json: async () => ({ ok: true, data: {} }) }
    },
  })
  const SubmitWorkbench = submitHarness.registrations.find(r => r.options.name === 'sidebar.right.pane.tab').component

  const editCharState = [...baseState]
  editCharState[0] = 'characters'
  const charOverrides = Array(55).fill(undefined)
  charOverrides[0] = 'character'
  charOverrides[1] = '林青'
  charOverrides[2] = '领航员'
  charOverrides[12] = '' // motivation cleared
  charOverrides[13] = '' // growth cleared
  charOverrides[30] = '' // alias cleared
  charOverrides[33] = '' // birthYear cleared -> null
  const editCharTree = submitHarness.renderTree(
    submitHarness.React.createElement(SubmitWorkbench, { t }),
    {
      Workbench: editCharState,
      CharactersView: ['profiles', 'all', 'all', '', 'char-1', sampleBookData.records.find(r => r.id === 'char-1')],
      RecordEditorForm: charOverrides,
    },
  )
  const charForm = submitHarness.findNodes(editCharTree, n => n.props?.['data-testid'] === 'record-editor-form')[0]
  assert.ok(charForm && typeof charForm.props.onSubmit === 'function')
  charForm.props.onSubmit({ preventDefault() {} })
  const charSaveCall = submitPayloads.find(p => p.action === 'record.save' && p.args?.id === 'char-1')
  assert.ok(charSaveCall, 'Expected record.save payload for char-1')
  assert.equal(charSaveCall.args.fields.motivation, '')
  assert.equal(charSaveCall.args.fields.growth, '')
  assert.equal(charSaveCall.args.fields.alias, '')
  assert.equal(charSaveCall.args.fields.birthYear, null)

  // Relation label sync: editing an AI-created relation updates fields.label
  const editRelTree = submitHarness.renderTree(
    submitHarness.React.createElement(SubmitWorkbench, { t }),
    {
      Workbench: editCharState,
      CharactersView: ['graph', 'all', 'all', '', 'char-1', { id: 'rel-ai', type: 'relation', title: '', fields: { endpoint1: 'char-1', endpoint2: 'char-2', label: '旧日同僚', affinity: 'ally' } }],
      RecordEditorForm: ['relation', '生死之交'],
    },
  )
  const relForm = submitHarness.findNodes(editRelTree, n => n.props?.['data-testid'] === 'record-editor-form')[0]
  assert.ok(relForm && typeof relForm.props.onSubmit === 'function')
  relForm.props.onSubmit({ preventDefault() {} })
  const relSaveCall = submitPayloads.find(p => p.action === 'record.save' && p.args?.id === 'rel-ai')
  assert.ok(relSaveCall, 'Expected record.save payload for rel-ai')
  assert.equal(relSaveCall.args.title, '生死之交')
  assert.equal(relSaveCall.args.fields.label, '生死之交')

  const editStyleState = [...baseState]
  editStyleState[0] = 'memory'
  const styleOverrides = Array(42).fill(undefined)
  styleOverrides[0] = 'style'
  styleOverrides[1] = 'AI同步规则'
  styleOverrides[21] = '' // banText cleared
  const editStyleTree = submitHarness.renderTree(
    submitHarness.React.createElement(SubmitWorkbench, { t }),
    {
      Workbench: editStyleState,
      MemoryView: ['style', sampleBookData.records.find(r => r.id === 'style-2')],
      RecordEditorForm: styleOverrides,
    },
  )
  const styleForm = submitHarness.findNodes(editStyleTree, n => n.props?.['data-testid'] === 'record-editor-form')[0]
  assert.ok(styleForm && typeof styleForm.props.onSubmit === 'function')
  styleForm.props.onSubmit({ preventDefault() {} })
  const styleSaveCall = submitPayloads.find(p => p.action === 'record.save' && p.args?.id === 'style-2')
  assert.ok(styleSaveCall, 'Expected record.save payload for style-2')
  assert.deepEqual(styleSaveCall.args.fields.ban, [])
  assert.deepEqual(styleSaveCall.args.fields.bannedWords, [])
})

test('Full F01-F29 Studio UI coverage: Drafts/Branches, Protection, Impact Preview, Interview, Custom Types, Style Test, Agents/Director/Usage, Workshop(5), Snapshots/Backups & exact #70 payloads', () => {
  const calls = []
  const harness = createRenderHarness({
    fetchMock: async (_url, init) => {
      const payload = JSON.parse(init.body)
      calls.push(payload)
      return { ok: true, status: 200, json: async () => ({ ok: true, data: {} }) }
    },
  })
  const Workbench = harness.registrations.find(r => r.options.name === 'sidebar.right.pane.tab').component
  const t = (k) => harness.dictionaries.novelEngine.zh[k] || k

  const bookData = {
    meta: { id: 'book-f29', title: '灰海纪元', genre: '奇幻', summary: '群岛秘境' },
    revision: 12,
    stats: { chapters: 2, words: 3200, records: 6, unresolvedThreads: 1 },
    chapters: [
      { id: 'ch-1', title: '潮起', volume: 1, order: 1, words: 1600, revision: 3, locked: false, protectedSpans: [{ start: 0, end: 4, label: '核心独白' }] },
      { id: 'ch-2', title: '暗礁', volume: 1, order: 2, words: 1600, revision: 2, locked: false, protectedSpans: [] },
    ],
    deletedChapters: [],
    records: [
      { id: 'char-1', type: 'character', title: '顾舟', text: '领航员', fields: { role: '主角', birthYear: 990 } },
      { id: 'brief-1', type: 'brief', title: 'AI 推测立项', text: '第一人称慢热奇幻', fields: { suggestion: true, genre: '奇幻' }, revision: 1 },
      { id: 'art-1', type: 'artifact', title: '星盘罗盘', text: '指向失落航路', fields: { grade: 'SSR' }, revision: 1 },
      { id: 'sty-1', type: 'style', title: '紧凑战斗文风', enabled: true, fields: { ban: ['突然'], scene: 'combat' }, revision: 1 },
    ],
    memoryMd: '# 记忆\n- 禁止降智',
  }

  const sampleDrafts = [
    {
      id: 'dft-1',
      status: 'pending',
      stale: true,
      baseline: 11,
      title: '第一章 方案A',
      branchLabel: '悬疑版',
      parentDraftId: 'dft-0',
      dependencies: ['dft-prev'],
      conflicts: [{ code: 'PROTECTED_SPAN', message: '触及手写保护区' }],
      proseDiffs: [{ itemId: 'chg-prose', chapterId: 'ch-1', op: 'update', title: '潮起', beforeText: '旧段', afterText: '新悬疑段' }],
      recordDiffs: [{ itemId: 'chg-mem', targetType: 'record', targetId: 'sum-1', recordType: 'summary', op: 'create', title: '第一章摘要', before: null, after: { title: '第一章摘要', text: '发现罗盘' } }],
    },
    {
      id: 'dft-2',
      status: 'pending',
      stale: false,
      baseline: 12,
      title: '第一章 方案B',
      branchLabel: '热血版',
      proseDiffs: [{ itemId: 'chg-b', chapterId: 'ch-1', op: 'update', title: '潮起', beforeText: '旧段', afterText: '新热血段' }],
      recordDiffs: [],
    },
  ]

  // Workbench state slots 0..38
  const baseState = [
    'chapters',
    [{ id: 'book-f29', title: '灰海纪元', genre: '奇幻', chapters: 2, words: 3200 }],
    'book-f29',
    'book-f29',
    bookData,
    'ch-1',
    { id: 'ch-1', title: '潮起', volume: 1, order: 1, text: '潮声阵阵。\n\n星盘罗盘微亮。', summary: '', notes: '', locked: false, revision: 3, protectedSpans: [{ start: 0, end: 4, label: '核心独白' }] },
    'saved',
    null,
    { open: false, loading: false, rolling: false, revisions: [] },
    { open: false, loading: false, rolling: false, record: null, revisions: [] },
    bookData.memoryMd,
    'saved',
    null,
    {
      loading: false,
      results: [{ id: 'ch-1', type: 'chapter', title: '潮起', snippet: '潮声阵阵' }],
      sources: [{ id: 'ch-1', type: 'chapter', title: '潮起' }],
      omitted: [{ id: 'ch-2', title: '暗礁' }],
      budget: 500,
      version: 'official',
    },
    {
      loading: false,
      chapterId: '',
      draftId: 'dft-1',
      data: {
        warnings: [],
        aiFindings: [
          { id: 'f-unv', category: 'world', severity: 'warning', code: 'UNGROUNDED', message: '疑似魔力上限矛盾', verified: false, label: '待核实', resolved: false },
        ],
        summary: { total: 0, byCategory: { world: 0, character: 0, timeline: 0, plot: 0, style: 0 }, aiOpen: 1 },
      },
    },
    { loading: false, data: null },
    null,
    false,
    false,
    false,
    false,
    { title: '', genre: '奇幻', summary: '', focus: true },
    '',
    false,
    false,
    null,
    {},
    null,
    null,
    null,
    {
      open: true,
      loading: false,
      task: 'continue',
      copied: false,
      copyFallback: false,
      data: {
        task: 'continue',
        prompt: '续写提示',
        budget: 1200,
        version: 'official',
        sources: [{ id: 'char-1', type: 'character', title: '顾舟' }],
        omitted: [{ id: 'art-1', title: '星盘罗盘' }],
      },
    },
    null,
    0,
    // Appended Workbench slots 34..38:
    {
      list: sampleDrafts,
      loading: false,
      compareResult: {
        sameBase: false,
        conflicts: [{ targetType: 'chapter', targetId: 'ch-1', draftIds: ['dft-1', 'dft-2'] }],
        diffs: [{ targetType: 'chapter', targetId: 'ch-1', branches: [{ draftId: 'dft-1', branchLabel: '悬疑版', op: 'update', text: '新悬疑段' }, { draftId: 'dft-2', branchLabel: '热血版', op: 'update', text: '新热血段' }] }],
      },
    },
    {
      open: true,
      loading: false,
      kind: 'chapter',
      targetId: 'ch-1',
      label: '潮起',
      preview: { totalAffected: 2, affected: [{ id: 'out-1', type: 'outline', title: '第一章章纲', reason: 'reference' }], previewDigest: 'dig-abc123456789' },
    },
    { open: true, loading: false, rolling: false, revisions: [{ revId: 'mrev-1', revision: 1, savedAt: '2026-12-20T06:00:00Z', actor: 'human', text: '# 旧记忆' }] },
    [
      { type: 'artifact', label: '法宝神器', enabled: true, fields: { grade: { type: 'string', required: true, label: '品阶' } }, roles: ['世界观'] },
      { type: 'legacy_item', label: '停用古物', enabled: false, fields: {}, roles: ['世界观'] },
    ],
    { list: [{ id: 'bak-1', label: 'daily-bak', bookCount: 2, createdAt: '2026-12-20T07:00:00Z', checksum: 'abcdef1234567890' }], loading: false },
  ]

  // 1. Chapters: Context Pack sources/omitted/budget + Protected Spans + Drafts/Branches Drawer + Impact Preview
  const chaptersOverrides = [
    false, '', '', false, false, false, '潮声阵阵',
    { start: 0, end: 4 }, '1200',
    true, '0', '4', '开篇金句',
    true, 'all', '第一章新方案', '方案C', ['dft-1', 'dft-2'], 'dft-1', ['chg-prose'], '节奏偏慢', true, '重写后的正文', true,
  ]
  const chTree = harness.renderTree(
    harness.React.createElement(Workbench, { t, sessionId: 'sess-f29' }),
    { Workbench: baseState, ChaptersView: chaptersOverrides },
  )
  const chText = harness.collectText(chTree)
  assert.ok(harness.findNodes(chTree, n => n.props?.['data-testid'] === 'impact-preview-panel').length === 1)
  assert.ok(harness.findNodes(chTree, n => n.props?.['data-testid'] === 'protected-spans-panel').length === 1)
  assert.ok(harness.findNodes(chTree, n => n.props?.['data-testid'] === 'drafts-drawer').length === 1)
  assert.ok(harness.findNodes(chTree, n => n.props?.['data-testid'] === 'draft-compare-result').length === 1)
  assert.ok(harness.findNodes(chTree, n => n.props?.['data-testid'] === 'active-draft-inspector').length === 1)
  assert.match(chText, /来源清单: 1/)
  assert.match(chText, /超预算省略: 1/)
  assert.match(chText, /1 处手写保护/)
  assert.match(chText, /核心独白/)
  assert.match(chText, /基线已变化 · 需变基/)
  assert.match(chText, /仅采纳勾选 \(1\)/)
  assert.match(chText, /对比所选分支 \(2\)/)

  // Verify exact action contracts from buttons
  const confirmImpactDelBtn = harness.findNodes(chTree, n => n.type === 'button' && harness.collectText(n).includes('确认删除'))[0]
  confirmImpactDelBtn.props.onClick()
  assert.ok(calls.some(c => c.action === 'chapter.delete' && c.args.chapterId === 'ch-1' && c.args.previewDigest === 'dig-abc123456789'))

  const protectSelBtn = harness.findNodes(chTree, n => n.type === 'button' && harness.collectText(n).includes('保护当前选区'))[0]
  protectSelBtn.props.onClick()
  assert.ok(calls.some(c => c.action === 'chapter.protect' && c.args.chapterId === 'ch-1' && c.args.spans.length === 2))

  const partialApproveBtn = harness.findNodes(chTree, n => n.type === 'button' && harness.collectText(n).includes('仅采纳勾选'))[0]
  partialApproveBtn.props.onClick()
  assert.ok(calls.some(c => c.action === 'draft.approve' && c.args.draftId === 'dft-1' && Array.isArray(c.args.selectedIds) && c.args.selectedIds[0] === 'chg-prose'))

  const compareBtn = harness.findNodes(chTree, n => n.type === 'button' && harness.collectText(n).includes('对比所选分支'))[0]
  compareBtn.props.onClick()
  assert.ok(calls.some(c => c.action === 'draft.compare' && c.args.draftIds.length === 2))

  const rebaseBtn = harness.findNodes(chTree, n => n.type === 'button' && harness.collectText(n).includes('重新变基'))[0]
  rebaseBtn.props.onClick()
  assert.ok(calls.some(c => c.action === 'draft.rebase' && c.args.draftId === 'dft-1' && c.args.dropDependencies === true))

  // 2. Characters: F27 Character Interview sub-tab
  const charState = [...baseState]
  charState[0] = 'characters'
  charState[35] = { open: false, loading: false, kind: '', targetId: '', label: '', preview: null }
  const itvTree = harness.renderTree(
    harness.React.createElement(Workbench, { t, sessionId: 'sess-f29' }),
    {
      Workbench: charState,
      CharactersView: [
        'interview', 'all', 'all', '', 'char-1', null,
        'char-1', 'ch-1', '1020', '你为何隐瞒罗盘来历？', '', 'outline',
        {
          loading: false,
          lastContext: { knownRecords: [{ id: 'r1' }, { id: 'r2' }] },
          lastExcluded: 3,
          turns: [{
            id: 'itv-1',
            characterId: 'char-1',
            characterName: '顾舟',
            chapterId: 'ch-1',
            question: '你为何隐瞒罗盘来历？',
            answer: '那时我还不知真相。',
            excludedCount: 3,
            evidenceBroken: true,
            evidenceReason: 'Supporting excerpt no longer exists',
            adopted: false,
          }],
        },
      ],
    },
  )
  const itvText = harness.collectText(itvTree)
  assert.ok(harness.findNodes(itvTree, n => n.props?.['data-testid'] === 'character-interview-panel').length === 1)
  assert.match(itvText, /已知线索 2 条/)
  assert.match(itvText, /已屏蔽秘密\/未来信息 3 条/)
  assert.match(itvText, /支撑证据已失效/)
  const adoptBtn = harness.findNodes(itvTree, n => n.type === 'button' && harness.collectText(n).includes('采纳到情节'))[0]
  adoptBtn.props.onClick()
  assert.ok(calls.some(c => c.action === 'interview.adopt' && c.args.turnId === 'itv-1' && c.args.targetType === 'outline'))

  // 3. World: F12 Custom Type Plugins pillar & dynamic schema fields
  const worldState = [...charState]
  worldState[0] = 'world'
  const worldTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: worldState, WorldView: ['custom', '', bookData.records.find(r => r.id === 'art-1'), null, false] },
  )
  const worldText = harness.collectText(worldTree)
  assert.ok(harness.findNodes(worldTree, n => n.props?.['data-testid'] === 'custom-type-fields').length === 1)
  assert.match(worldText, /自定义类型/)
  assert.match(worldText, /法宝神器/)
  assert.match(worldText, /星盘罗盘/)
  assert.match(worldText, /品阶/)

  // 4. Memory: memory.history drawer + F02 record.confirm + F23 Style Scenario Tester
  const memState = [...charState]
  memState[0] = 'memory'
  const memBriefTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: memState, MemoryView: ['brief', null] },
  )
  assert.ok(harness.findNodes(memBriefTree, n => n.props?.['data-testid'] === 'history-drawer').length === 1)
  const confirmBriefBtn = harness.findNodes(memBriefTree, n => n.type === 'button' && harness.collectText(n).includes('确认采纳为正式默认'))[0]
  assert.ok(confirmBriefBtn)
  confirmBriefBtn.props.onClick()
  assert.ok(calls.some(c => c.action === 'record.confirm' && c.args.id === 'brief-1'))

  const memTestTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    {
      Workbench: memState,
      MemoryView: [
        'styleTest', null, [], null, '', '', '', '', '', '', '', true,
        '他突然举剑。', 'ch-1', 'combat',
        {
          ruleVersion: 'v-abc123',
          activeRules: [{ id: 'sty-1', title: '紧凑战斗文风', scope: 'book' }],
          conflicts: [{ code: 'STYLE_CONFLICT', message: '视角冲突' }],
          hits: [{ word: '突然', paragraph: 1, ruleTitle: '紧凑战斗文风', snippet: '他突然举剑。', suggestion: '建议替换为骤然' }],
          revisedText: '他骤然举剑。',
        },
        false,
      ],
    },
  )
  const memTestText = harness.collectText(memTestTree)
  assert.ok(harness.findNodes(memTestTree, n => n.props?.['data-testid'] === 'style-test-panel').length === 1)
  assert.ok(harness.findNodes(memTestTree, n => n.props?.['data-testid'] === 'style-test-result').length === 1)
  assert.match(memTestText, /v-abc123/)
  assert.match(memTestText, /视角冲突/)
  assert.match(memTestText, /建议替换为骤然/)

  // 5. AgentsView (all 4 sub-tabs: Staff, Skills, Director, Models/Usage)
  const agentsState = [...charState]
  agentsState[0] = 'agents'
  const staffTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: agentsState, AgentsView: ['staff'] },
  )
  assert.ok(harness.findNodes(staffTree, n => n.props?.['data-testid'] === 'agents-staff-panel').length === 1)
  assert.equal(harness.findNodes(staffTree, n => Boolean(n.props?.['data-staff-role'])).length, 9, '8 assistants + Editor')

  const skillsTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    {
      Workbench: agentsState,
      AgentsView: [
        'skills', [], {},
        [{ id: 'sk-1', name: '悬疑节奏', path: '/missing/SKILL.md', enabled: true, roles: ['写作'], status: 'missing', reason: 'Skill file not found' }],
        '', '', 'inline', '', '', [], '写作',
        { activeSkills: [], missingSkills: [{ id: 'sk-1' }], prompt: '### Skill: 悬疑节奏' },
      ],
    },
  )
  const skillsText = harness.collectText(skillsTree)
  assert.ok(harness.findNodes(skillsTree, n => n.props?.['data-testid'] === 'agents-skills-panel').length === 1)
  assert.match(skillsText, /Skill file not found/)
  assert.match(skillsText, /缺失/)

  const skillImportOverrides = Array(42).fill(undefined)
  skillImportOverrides[0] = 'skills'
  skillImportOverrides[3] = [
    {
      id: 'ani-book-skill', name: 'ani-book-skill', source: 'github',
      sourceUrl: 'https://github.com/ExplosiveCoderflome/ani-book-skill',
      sourceRef: 'main', sourceCommit: 'abcdef1234567890',
      description: 'Long-form fiction skill', enabled: true, roles: ['写作'], status: 'ok',
    },
  ]
  skillImportOverrides[32] = 'https://github.com/ExplosiveCoderflome/ani-book-skill'
  skillImportOverrides[39] = [
    {
      id: 'ani-book-skill', name: 'ani-book-skill', source: 'github',
      sourceUrl: 'https://github.com/ExplosiveCoderflome/ani-book-skill',
      description: 'Long-form fiction skill', enabled: true, status: 'ok', attached: false,
    },
    {
      id: 'custom-skill', name: '自定义节奏', source: 'custom',
      description: 'Custom prompt', enabled: true, status: 'ok', attached: true,
    },
  ]
  const skillsImportTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: agentsState, AgentsView: skillImportOverrides },
  )
  const skillsImportText = harness.collectText(skillsImportTree)
  assert.ok(harness.findNodes(skillsImportTree, n => n.props?.['data-testid'] === 'skills-github-import-form').length === 1)
  assert.ok(harness.findNodes(skillsImportTree, n => n.props?.['data-testid'] === 'skills-custom-form').length === 1)
  assert.ok(harness.findNodes(skillsImportTree, n => n.props?.['data-testid'] === 'skills-library-panel').length === 1)
  assert.match(skillsImportText, /从 GitHub 导入 Skill/)
  assert.match(skillsImportText, /ExplosiveCoderflome\/ani-book-skill/)
  assert.match(skillsImportText, /abcdef123456/)
  assert.match(skillsImportText, /全局 Skill 库/)
  assert.match(skillsImportText, /添加到当前作品/)
  assert.match(skillsImportText, /已绑定当前作品/)

  const dirOverrides = Array(27).fill(undefined)
  dirOverrides[0] = 'director'
  dirOverrides[12] = [{ id: 'tsk-1', status: 'paused', currentRole: '写作', stage: 'staged', goal: '写第1-2章' }]
  dirOverrides[23] = {
    task: {
      id: 'tsk-1',
      status: 'paused',
      failure: 'budget',
      failureReason: 'Task budget limit reached',
      route: ['写作', '审稿', '记忆管理'],
      stepIndex: 1,
      draftIds: ['dft-1'],
    },
    nextStep: { stepIndex: 1, role: '审稿', ticket: 'tkt-999' },
  }
  dirOverrides[24] = '5000'
  dirOverrides[25] = '20000'
  const dirTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: agentsState, AgentsView: dirOverrides },
  )
  const dirText = harness.collectText(dirTree)
  assert.ok(harness.findNodes(dirTree, n => n.props?.['data-testid'] === 'task-checkpoint-inspector').length === 1)
  assert.match(dirText, /tkt-999/)
  assert.match(dirText, /确认新额度并恢复/)
  const budgetResumeBtn = harness.findNodes(dirTree, n => n.type === 'button' && harness.collectText(n).includes('确认新额度并恢复'))[0]
  budgetResumeBtn.props.onClick()
  assert.ok(calls.some(c => c.action === 'task.resume' && c.args.taskId === 'tsk-1' && c.args.budget?.task === 20000))

  const modOverrides = Array(32).fill(undefined)
  modOverrides[0] = 'models'
  modOverrides[26] = ['deepseek-chat', 'deepseek-reasoner']
  modOverrides[30] = {
    entries: [{ id: 'u1', taskId: 'tsk-1', role: '写作', step: 0, model: 'deepseek-chat', status: 'known', totalTokens: 1200 }],
    totals: { known: 1200, knownCost: 0.02, unknown: 1, count: 2 },
  }
  const modTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: agentsState, AgentsView: modOverrides },
  )
  assert.ok(harness.findNodes(modTree, n => n.props?.['data-testid'] === 'usage-ledger').length === 1)
  assert.match(harness.collectText(modTree), /deepseek-reasoner/)
  assert.match(harness.collectText(modTree), /1200/)

  // 5b. DiscussionView: idea-first chat, thread history, structured ideation & outline proposals
  const discussionState = [...charState]
  discussionState[0] = 'discussion'
  const discussionOverrides = Array(11).fill(undefined)
  discussionOverrides[0] = 'ideation'
  discussionOverrides[1] = [{
    id: 'disc_1', title: '殡仪馆化妆师的想法', kind: 'ideation', messageCount: 2, lastSnippet: '先别急着起名',
    updatedAt: '2026-12-21T10:00:00.000Z', hasProposal: true, appliedAt: null,
  }]
  discussionOverrides[2] = {
    id: 'disc_1', kind: 'ideation', title: '殡仪馆化妆师的想法',
    messages: [
      { id: 'msg_1', role: 'user', content: '我只有一个画面：殡仪馆化妆师能听见死者最后一句话。' },
      { id: 'msg_2', role: 'assistant', content: '这个画面很有力量，先不急着起名。', meta: { provider: 'mock', model: 'mock-model' } },
    ],
    proposal: {
      id: 'prp_1', kind: 'ideation', provider: 'mock', model: 'mock-model',
      data: {
        chosenTitle: '听尸人',
        titleCandidates: ['听尸人', '最后一句话'],
        premise: '能听见死者遗言的化妆师，在无名尸的记忆里听见自己的名字。',
        genre: '都市悬疑', audience: '悬疑读者', themes: ['记忆', '告别'], coreConflict: '越接近真相越接近死亡',
        characters: [{ name: '沈默', role: '殡仪馆化妆师', motivation: '寻找母亲死亡真相', growth: '从逃避到承担' }],
        world: [{ type: 'rule', title: '遗言回响', text: '触碰遗体才能听见最后一句遗言。' }],
        volumes: [{ title: '第一卷 无名尸', conflict: '与主角同名', turn: '遗言指向旧案', order: 1 }],
        chapters: [{ title: '第一章 最后一句话', volume: 1, order: 1, goal: '展示规则', hook: '遗言喊出主角名字' }],
        foreshadowing: [{ title: '母亲录音', text: '第二卷回收', importance: 'high' }],
      },
    },
  }
  discussionOverrides[10] = '听尸人'
  const discussionTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: discussionState, DiscussionView: discussionOverrides },
  )
  const discussionText = harness.collectText(discussionTree)
  assert.ok(harness.findNodes(discussionTree, n => n.props?.['data-testid'] === 'discussion-room').length === 1)
  assert.ok(harness.findNodes(discussionTree, n => n.props?.['data-testid'] === 'discussion-messages').length === 1)
  assert.ok(harness.findNodes(discussionTree, n => n.props?.['data-testid'] === 'discussion-proposal-card').length === 1)
  assert.match(discussionText, /听尸人/)
  assert.match(discussionText, /先不急着起名/)
  assert.match(discussionText, /第一卷 无名尸/)
  assert.match(discussionText, /第一章 最后一句话/)
  assert.match(discussionText, /写入当前作品/)

  const discussionOverridesOutline = [...discussionOverrides]
  discussionOverridesOutline[0] = 'outline'
  discussionOverridesOutline[2] = {
    id: 'disc_2', kind: 'outline', title: '第一卷大纲讨论',
    messages: [{ id: 'msg_3', role: 'user', content: '第一卷节奏太慢怎么调整？' }, { id: 'msg_4', role: 'assistant', content: '建议让第一章提前抛出同名悬念。' }],
    proposal: {
      id: 'prp_2', kind: 'outline',
      data: { summary: '加强第一卷反转', changes: [
        { action: 'update', type: 'outline', id: 'out_1', title: '第一章 雨夜来客', text: '提前抛出同名悬念' },
        { action: 'add', type: 'character', title: '陈砚', text: '殡仪馆老馆长' },
      ] },
    },
  }
  const discussionOutlineTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: discussionState, DiscussionView: discussionOverridesOutline },
  )
  const discussionOutlineText = harness.collectText(discussionOutlineTree)
  assert.match(discussionOutlineText, /加强第一卷反转/)
  assert.match(discussionOutlineText, /第一章 雨夜来客/)
  assert.match(discussionOutlineText, /陈砚/)
  assert.match(discussionOutlineText, /应用修改到当前作品/)

  // 5c. LogicView: cross-record causal / conflict / reference edges and add-relation form
  const logicState = [...charState]
  logicState[0] = 'logic'
  const logicOverrides = Array(12).fill(undefined)
  logicOverrides[0] = {
    nodes: [
      { id: 'char-1', kind: 'record', type: 'character', title: '林青', group: 'character', subtitle: '领航员', degree: 2 },
      { id: 'out_1', kind: 'record', type: 'outline', title: '第一章 雨夜来客', group: 'story', subtitle: '', degree: 1 },
      { id: 'rel_1', kind: 'record', type: 'relation', title: '林青 → 雨夜来客', group: 'note', degree: 0 },
    ],
    edges: [
      { id: 'rel_1', kind: 'relation', category: 'causal', label: '她的执念导致', affinity: 'neutral', from: 'char-1', to: 'out_1', fromTitle: '林青', toTitle: '第一章 雨夜来客', fromType: 'character', toType: 'outline', text: '执念推动她闯入雨夜。', recordId: 'rel_1', missing: false },
      { id: 'ref:out_1:0', kind: 'reference', category: '', label: '引用', from: 'out_1', to: 'char-1', fromTitle: '第一章 雨夜来客', toTitle: '林青', fromType: 'outline', toType: 'character', text: '', recordId: 'out_1', missing: false },
    ],
    stats: { nodes: 2, edges: 2, relationCount: 1, chapterCount: 0, recordCount: 2, missingEndpoints: 0 },
  }
  const logicTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: logicState, LogicView: logicOverrides },
  )
  const logicText = harness.collectText(logicTree)
  assert.ok(harness.findNodes(logicTree, n => n.props?.['data-testid'] === 'logic-view').length === 1)
  assert.match(logicText, /逻辑关系图谱/)
  assert.match(logicText, /林青/)
  assert.match(logicText, /她的执念导致/)
  assert.match(logicText, /因果/)
  assert.match(logicText, /第一章 雨夜来客/)

  // Multi-agent roundtable controls in DiscussionView
  const discussionRoundtableOverrides = Array(13).fill(undefined)
  discussionRoundtableOverrides[0] = 'ideation'
  discussionRoundtableOverrides[1] = []
  discussionRoundtableOverrides[11] = true
  discussionRoundtableOverrides[12] = ['策划', '人物']
  discussionRoundtableOverrides[2] = {
    id: 'disc_rt', kind: 'ideation', title: '圆桌讨论',
    messages: [
      { id: 'm1', role: 'user', content: '帮我看看这个故事的卖点。' },
      { id: 'm2', role: 'assistant', content: '策划视角：核心冲突在于记忆与真相。', meta: { role: '策划', agentName: '军师', kind: 'roundtable', model: 'mock-model' } },
    ],
    proposal: null,
  }
  const discussionRoundtableTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: discussionState, DiscussionView: discussionRoundtableOverrides },
  )
  const roundtableText = harness.collectText(discussionRoundtableTree)
  assert.ok(harness.findNodes(discussionRoundtableTree, n => n.props?.['data-testid'] === 'discussion-roundtable-controls').length === 1)
  assert.match(roundtableText, /军师 · 策划/)
  assert.match(roundtableText, /发起多智能体讨论/)
  assert.match(roundtableText, /参与圆桌的助手/)

  // 5d0. VariablesView: plot variables state + preview + history
  const varsState = [...charState]
  varsState[0] = 'variables'
  const varsOverrides = Array(13).fill(undefined)
  varsOverrides[0] = {
    enabled: true, revision: 2, state: { 人物: { 主角: { 等级: 5 } }, 背包: ['木剑'] },
    snapshots: [
      { id: 'vsn_1', seq: 1, source: 'human', needsReview: false, anchor: { chapterId: 'ch-1', position: 'end', chapterTitle: '星港启程' }, reason: '开局', changes: [{ path: '/人物/主角/等级', kind: 'added', after: 5 }] },
    ],
  }
  varsOverrides[10] = {
    baseRevision: 2, anchor: { chapterId: 'ch-1', position: 'end' },
    changes: [{ path: '/人物/主角/等级', kind: 'changed', before: 5, after: 7 }],
    previewDigest: 'digest_1',
  }
  const varsTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: varsState, VariablesView: varsOverrides },
  )
  const varsText = harness.collectText(varsTree)
  assert.ok(harness.findNodes(varsTree, n => n.props?.['data-testid'] === 'variables-view').length === 1)
  assert.ok(harness.findNodes(varsTree, n => n.props?.['data-testid'] === 'variables-preview').length === 1)
  assert.match(varsText, /剧情变量与状态追踪/)
  assert.match(varsText, /人物/)
  assert.match(varsText, /星港启程/)
  assert.match(varsText, /变更预览/)
  assert.match(varsText, /恢复此快照/)

  // 5d0a. MarketView: public ranking scan, selection, AI signals, trends and saved topics
  const marketState = [...charState]
  marketState[0] = 'market'
  const marketReport = {
    id: 'mrep_1', scanId: 'mscan_1', createdAt: '2026-12-22T10:00:00.000Z', provider: 'mock', model: 'mock-model',
    selectedIds: ['fanqie:1001', 'qidian:20001'],
    summary: '悬疑题材在选中作品中出现，差异化机会集中在殡葬职业视角。',
    signals: [
      { type: 'genre', typeLabel: '热门题材', name: '殡葬悬疑', summary: '殡仪馆与殡葬行业切入的悬疑故事', heat: 'high', crowding: 'medium', evidence: ['雨夜殡仪馆'], trend: '当前高频' },
      { type: 'differentiation', typeLabel: '差异化机会', name: '殡葬职业 × 旧案', summary: '职业细节与旧案调查结合', heat: 'medium', crowding: 'low', evidence: ['雨夜殡仪馆', '雾港旧案'] },
      { type: 'opening', typeLabel: '开局爆点', name: '雨夜异常物件', summary: '开场用异常物件制造悬念', heat: 'high', crowding: 'high', evidence: [], unverified: true },
    ],
    productionFoundation: { genre: '悬疑', progression: '案件推进', notes: '只作为建议' },
  }
  const marketStage = {
    id: 'mscan_1', createdAt: '2026-12-22T10:00:00.000Z', partial: false, totalItems: 2,
    sources: [
      { platform: 'fanqie', platformLabel: '番茄小说', listKey: 'new_book', listLabel: '新书榜', status: 'ok', itemsCount: 1, items: [{ id: 'fanqie:1001', rank: 1, title: '雨夜殡仪馆', author: '作者甲', category: '悬疑', tags: ['推理'], heatLabel: '在读10万', sourceUrl: 'https://fanqienovel.com/page/1001' }] },
      { platform: 'qidian', platformLabel: '起点中文网', listKey: 'new_book', listLabel: '新书榜', status: 'ok', itemsCount: 1, items: [{ id: 'qidian:20001', rank: 1, title: '港城夜航', author: '作者乙', category: '悬疑', tags: [], sourceUrl: 'https://m.qidian.com/book/20001' }] },
    ],
  }
  const marketOverrides = Array(11).fill(undefined)
  marketOverrides[0] = {
    sources: [], latestScan: marketStage, previousScanAt: '2026-12-21T10:00:00.000Z', latestReport: marketReport, reports: [marketReport],
    savedTopics: [{ id: 'mtopic_1', type: 'differentiation', typeLabel: '差异化机会', name: '殡葬职业 × 旧案', summary: '职业细节与旧案调查结合', evidence: ['雨夜殡仪馆'], savedAt: '2026-12-22T10:05:00.000Z' }],
    trends: { hasHistory: true, items: [{ kind: '分类', name: '悬疑', count: 3, previousCount: 2, trend: '升温' }] },
    defaultSelectedIds: ['fanqie:1001', 'qidian:20001'],
    signalTypes: [{ id: 'genre', label: '热门题材' }, { id: 'differentiation', label: '差异化机会' }, { id: 'opening', label: '开局爆点' }],
  }
  marketOverrides[1] = false
  marketOverrides[2] = false
  marketOverrides[3] = false
  marketOverrides[4] = ''
  marketOverrides[5] = ''
  marketOverrides[6] = ['fanqie:1001', 'qidian:20001']
  marketOverrides[7] = [0, 1]
  marketOverrides[8] = marketReport
  marketOverrides[9] = false
  marketOverrides[10] = false
  const marketTree = harness.renderTree(
    harness.React.createElement(Workbench, { t, sessionId: 'sess-market' }),
    { Workbench: marketState, MarketView: marketOverrides },
  )
  const marketText = harness.collectText(marketTree)
  assert.ok(harness.findNodes(marketTree, n => n.props?.['data-testid'] === 'market-view').length === 1)
  assert.ok(harness.findNodes(marketTree, n => n.props?.['data-testid'] === 'market-sources').length === 1)
  assert.ok(harness.findNodes(marketTree, n => n.props?.['data-testid'] === 'market-report').length === 1)
  assert.ok(harness.findNodes(marketTree, n => n.props?.['data-testid'] === 'market-saved').length === 1)
  assert.ok(harness.findNodes(marketTree, n => n.props?.['data-testid'] === 'market-item').length >= 2)
  assert.ok(harness.findNodes(marketTree, n => n.props?.['data-testid'] === 'market-signal').length === 3)
  assert.match(marketText, /热门题材雷达/)
  assert.match(marketText, /雨夜殡仪馆/)
  assert.match(marketText, /港城夜航/)
  assert.match(marketText, /殡葬悬疑/)
  assert.match(marketText, /差异化机会/)
  assert.match(marketText, /待核实/)
  assert.match(marketText, /题材趋势跟踪/)
  assert.match(marketText, /升温/)
  assert.match(marketText, /保存选题收藏/)
  assert.match(marketText, /生成开书建议/)

  // MarketView selection-change warnings are explicit, not a bare stale report.
  const marketStaleOverrides = [...marketOverrides]
  marketStaleOverrides[6] = ['fanqie:1001']
  const staleMarketTree = harness.renderTree(
    harness.React.createElement(Workbench, { t, sessionId: 'sess-market' }),
    { Workbench: marketState, MarketView: marketStaleOverrides },
  )
  const staleMarketText = harness.collectText(staleMarketTree)
  assert.match(staleMarketText, /当前勾选范围已变化/)
  assert.match(staleMarketText, /更早的扫榜快照|当前勾选范围已变化/)


  // 5d0b. IllustrationsView: provider config, generation form and gallery
  const illusState = [...charState]
  illusState[0] = 'illustrations'
  const illusOverrides = Array(20).fill(undefined)
  illusOverrides[0] = {
    providers: [
      { id: 'openai', name: 'OpenAI Images', kind: 'openai', baseUrl: 'https://api.openai.com/v1', model: 'gpt-image-1', apiKeyEnv: 'OPENAI_API_KEY', keyConfigured: true, builtin: true },
      { id: 'gemini', name: 'Gemini 大香蕉（Nano Banana）', kind: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash-image', apiKeyEnv: 'GEMINI_API_KEY', keyConfigured: false, builtin: true },
      { id: 'novelai', name: 'NovelAI（NAI Diffusion）', kind: 'novelai', baseUrl: 'https://image.novelai.net', model: 'nai-diffusion-4-5-full', apiKeyEnv: 'NOVELAI_API_KEY', keyConfigured: true, builtin: true },
    ],
    defaultProviderId: 'openai',
    styles: [{ id: 'painted', label: '彩绘厚涂' }, { id: 'watercolor', label: '水彩' }],
    sizes: ['1024x1024', '1024x1536', '1536x1024', 'auto'],
    novelaiSizes: ['832x1216', '1216x832', '1024x1024'],
    aspectRatios: ['1:1', '2:3', '16:9'],
  }
  illusOverrides[1] = 'gemini'
  illusOverrides[2] = { id: 'gemini', name: 'Gemini 大香蕉（Nano Banana）', kind: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash-image', apiKeyEnv: 'GEMINI_API_KEY' }
  illusOverrides[4] = [{ id: 'img_1', kind: 'character', title: '林青立绘', targetId: 'char-1', providerId: 'gemini', model: 'gemini-2.5-flash-image', style: 'painted', prompt: '雨夜立绘', ext: 'png', mimeType: 'image/png', width: 1024, height: 1536, aspectRatio: '2:3' }]
  illusOverrides[5] = { img_1: 'data:image/png;base64,iVBORw0KGgo=' }
  illusOverrides[6] = {}
  const illusTree = harness.renderTree(
    harness.React.createElement(Workbench, { t, sessionId: 'sess-img' }),
    { Workbench: illusState, IllustrationsView: illusOverrides },
  )
  const illusText = harness.collectText(illusTree)
  assert.ok(harness.findNodes(illusTree, n => n.props?.['data-testid'] === 'illustrations-view').length === 1)
  assert.ok(harness.findNodes(illusTree, n => n.props?.['data-testid'] === 'illus-provider-panel').length === 1)
  assert.ok(harness.findNodes(illusTree, n => n.props?.['data-testid'] === 'illus-generate-panel').length === 1)
  assert.ok(harness.findNodes(illusTree, n => n.props?.['data-testid'] === 'illus-gallery').length === 1)
  assert.equal(harness.findNodes(illusTree, n => n.type === 'img' && n.props?.alt === '林青立绘').length, 1)
  assert.match(illusText, /插画工坊/)
  assert.match(illusText, /Gemini 大香蕉/)
  assert.match(illusText, /NovelAI/)
  assert.match(illusText, /新增自定义模型/)
  assert.match(illusText, /人物立绘/)
  assert.match(illusText, /彩绘场景/)
  assert.match(illusText, /林青/)
  assert.match(illusText, /雨夜立绘/)
  assert.match(illusText, /Key 未配置|Key 未配置/)

  // 5d1. ChaptersView: AI assist bar, writing wizard panel and whole-book replace preview
  const chapterUiOverrides = Array(50).fill(undefined)
  chapterUiOverrides[0] = false
  chapterUiOverrides[22] = false
  chapterUiOverrides[23] = false
  chapterUiOverrides[24] = false
  chapterUiOverrides[25] = false
  chapterUiOverrides[26] = false
  chapterUiOverrides[28] = true
  chapterUiOverrides[29] = {
    bookId: 'book-f29', chapterId: 'ch-1',
    chapter: { id: 'ch-1', title: '潮起', revision: 3, locked: false, words: 12 },
    steps: [
      { id: 'progress', label: '检查进度', done: true, warnings: [] },
      { id: 'outline', label: '准备章纲', done: true, warnings: [] },
      { id: 'draft', label: '创作候选稿', done: false, warnings: [] },
      { id: 'finalize', label: '作者定稿', done: false, warnings: [] },
    ],
    currentStep: 'draft',
    outline: { linkedCount: 1, titles: ['第一章 潮起'], unresolvedThreads: 1 },
    context: { promptPreview: '上下文预览' },
  }
  chapterUiOverrides[31] = null
  chapterUiOverrides[33] = true
  chapterUiOverrides[34] = '潮起'
  chapterUiOverrides[35] = '潮落'
  chapterUiOverrides[38] = {
    wholeBook: true, totalHits: 2, totalChapters: 1,
    chapters: [{ chapterId: 'ch-1', title: '潮起', hits: 2, skippedHits: 0, changed: true, snippets: ['潮声阵阵'] }],
    skipped: [], previewDigest: 'r1',
  }
  const chaptersState = [...charState]
  chaptersState[0] = 'chapters'
  const chaptersUiTree = harness.renderTree(
    harness.React.createElement(Workbench, { t, sessionId: 'sess-f29' }),
    { Workbench: chaptersState, ChaptersView: chapterUiOverrides },
  )
  const chaptersUiText = harness.collectText(chaptersUiTree)
  assert.ok(harness.findNodes(chaptersUiTree, n => n.props?.['data-testid'] === 'assist-bar').length === 1)
  assert.ok(harness.findNodes(chaptersUiTree, n => n.props?.['data-testid'] === 'replace-panel').length === 1)
  assert.ok(harness.findNodes(chaptersUiTree, n => n.props?.['data-testid'] === 'replace-preview').length === 1)
  assert.ok(harness.findNodes(chaptersUiTree, n => n.props?.['data-testid'] === 'guide-panel').length === 1)
  assert.ok(harness.findNodes(chaptersUiTree, n => n.props?.['data-guide-step'] === 'finalize').length === 1)
  assert.match(chaptersUiText, /AI 写作辅助/)
  assert.match(chaptersUiText, /章节写作向导/)
  assert.match(chaptersUiText, /整书查找替换/)
  assert.match(chaptersUiText, /预览替换/)
  assert.match(chaptersUiText, /确认替换/)
  assert.match(chaptersUiText, /命中 2 处/)
  assert.match(chaptersUiText, /作者定稿/)

  // 5d. CanvasView: draggable story canvas with cards, links, sticky notes and multi-page controls
  const canvasState = [...charState]
  canvasState[0] = 'canvas'
  const canvasOverrides = Array(18).fill(undefined)
  canvasOverrides[0] = [{ id: 'page_main', title: '主线规划', revision: 1, nodeCount: 2, linkCount: 1 }]
  canvasOverrides[1] = {
    id: 'page_main', title: '主线规划', revision: 1,
    nodes: [
      { id: 'c_idea', kind: 'idea', title: '殡仪馆设定', text: '主角能听见死者遗言。', x: 80, y: 80, width: 248, height: 156, color: 'amber', tags: ['核心'] },
      { id: 'c_plot', kind: 'plot', title: '第一章 雨夜来客', text: '无名尸喊出主角名字。', x: 420, y: 100, width: 248, height: 156, color: 'blue', tags: [] },
    ],
    links: [{ id: 'l_1', from: 'c_idea', to: 'c_plot', kind: 'causal', label: '推动' }],
    frames: [{ id: 'f_1', title: '第一幕', x: 50, y: 40, width: 700, height: 300, color: 'slate', collapsed: false, memberIds: ['c_idea', 'c_plot'] }],
    viewport: { x: 0, y: 0, zoom: 1 },
  }
  canvasOverrides[2] = { x: 0, y: 0, zoom: 1 }
  canvasOverrides[5] = true
  canvasOverrides[9] = ['c_idea']
  canvasOverrides[15] = false
  canvasOverrides[16] = 'all'
  canvasOverrides[17] = { kind: 'node', id: 'c_idea', x: 10, y: 10 }
  const canvasTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: canvasState, CanvasView: canvasOverrides },
  )
  const canvasText = harness.collectText(canvasTree)
  assert.ok(harness.findNodes(canvasTree, n => n.props?.['data-testid'] === 'canvas-view').length === 1)
  assert.ok(harness.findNodes(canvasTree, n => n.props?.['data-testid'] === 'canvas-shell').length === 1)
  assert.ok(harness.findNodes(canvasTree, n => n.props?.['data-testid'] === 'canvas-node-c_idea').length === 1)
  assert.ok(harness.findNodes(canvasTree, n => n.props?.['data-testid'] === 'canvas-node-c_plot').length === 1)
  assert.ok(harness.findNodes(canvasTree, n => n.props?.['data-testid'] === 'canvas-frame-f_1').length === 1)
  assert.ok(harness.findNodes(canvasTree, n => n.props?.['data-testid'] === 'canvas-inspector').length === 1)
  assert.match(canvasText, /殡仪馆设定/)
  assert.match(canvasText, /第一章 雨夜来客/)
  assert.match(canvasText, /第一幕/)
  assert.match(canvasText, /推动/)
  assert.match(canvasText, /卡片详情/)
  assert.match(canvasText, /保存画布/)
  assert.match(canvasText, /自动排布/)
  assert.match(canvasText, /从作品结构导入/)
  assert.match(canvasText, /收纳为区域/)
  assert.match(canvasText, /导出 SVG/)
  assert.match(canvasText, /导出 JSON/)
  assert.match(canvasText, /只看相关/)
  assert.ok(harness.findNodes(canvasTree, n => n.props?.['data-testid'] === 'canvas-context-menu').length === 1)
  assert.match(canvasText, /复制卡片/)
  assert.match(canvasText, /收纳为区域/)

  // 6. WorkshopView (all 5 sub-tabs: Wizard, Legacy, Reference, Short, Plugins)
  const wsState = [...charState]
  wsState[0] = 'workshop'
  const wizTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    {
      Workbench: wsState,
      WorkshopView: [
        'wizard',
        { pitches: [{ title: '灰海回响', coreConflict: '海雾吞噬群岛', targetAudience: '奇幻读者', hook: '失落星盘', tone: '悬疑' }] },
        '海雾群岛灵感', '奇幻', 'guided', [], { title: '手改书名', coreConflict: '手改核心冲突', targetAudience: '手改读者', hook: '手改卖点' }, 0,
      ],
    },
  )
  assert.ok(harness.findNodes(wizTree, n => n.props?.['data-testid'] === 'workshop-wizard-panel').length === 1)
  const wizText = harness.collectText(wizTree)
  assert.match(wizText, /灰海回响/)
  assert.match(wizText, /海雾吞噬群岛/)
  assert.match(wizText, /奇幻读者/)
  assert.match(wizText, /不编造热度排名/)
  const saveWizManualBtn = harness.findNodes(wizTree, n => n.type === 'button' && harness.collectText(n).includes('保存手改内容'))[0]
  saveWizManualBtn.props.onClick()
  assert.ok(calls.some(c => c.action === 'wizard.save' && c.args.manualEdits?.coreConflict === '手改核心冲突' && c.args.manualEdits?.targetAudience === '手改读者'))

  const legOverrides = Array(15).fill(undefined)
  legOverrides[0] = 'legacy'
  legOverrides[8] = '第一章 潮起\n内容'
  legOverrides[9] = { totalChapters: 1, totalWords: 12, chapters: [{ volume: 1, order: 1, title: '第一章 潮起', words: 12, text: '内容' }] }
  legOverrides[12] = { total: 1, autoMerged: false, candidates: { characters: [{ candidateId: 'c1', type: 'character', title: '顾舟', text: '顾舟起身', sourceChapterId: 'ch-1', paragraphIndex: 1, quote: '顾舟起身' }], rules: [], events: [], threads: [] } }
  const legTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: wsState, WorkshopView: legOverrides },
  )
  assert.ok(harness.findNodes(legTree, n => n.props?.['data-testid'] === 'legacy-extract-results').length === 1)
  assert.match(harness.collectText(legTree), /同名人物永不自动合并/)

  const refOverrides = Array(23).fill(undefined)
  refOverrides[0] = 'reference'
  refOverrides[13] = { references: [{ id: 'ref-1', title: '参考典籍', words: 500, paragraphCount: 5 }], authorizedRefIds: ['ref-1'] }
  refOverrides[18] = ['ref-1']
  refOverrides[21] = { separatedFromOfficial: true, notes: [{ id: 'rn1', refTitle: '参考典籍', paragraphIndex: 2, excerpt: '节选片段', analysis: '节奏紧凑' }] }
  const refTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: wsState, WorkshopView: refOverrides },
  )
  assert.ok(harness.findNodes(refTree, n => n.props?.['data-testid'] === 'reference-compare-result').length === 1)
  assert.match(harness.collectText(refTree), /独立研究笔记/)

  const shortOverrides = Array(32).fill(undefined)
  shortOverrides[0] = 'short'
  shortOverrides[22] = { confirmed: true, targetWords: 3000, segments: [{ index: 0, title: '起', words: 800, targetWords: 1000, text: '开篇正文', status: 'drafted' }] }
  shortOverrides[27] = { readyToExport: true, totalWords: 800, targetWords: 3000 }
  shortOverrides[28] = { text: '连续导出正文不含段号' }
  const shortTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: wsState, WorkshopView: shortOverrides },
  )
  assert.ok(harness.findNodes(shortTree, n => n.props?.['data-testid'] === 'workshop-short-panel').length === 1)
  assert.match(harness.collectText(shortTree), /计划已确认/)
  assert.ok(harness.findNodes(shortTree, n => n.type === 'textarea' && n.props?.value === '连续导出正文不含段号').length === 1)

  const plugOverrides = Array(42).fill(undefined)
  plugOverrides[0] = 'plugins'
  plugOverrides[35] = [{ id: 'plug-rev', version: '1.0.0', kind: 'reviewer', enabled: true }]
  const plugTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: wsState, WorkshopView: plugOverrides },
  )
  assert.ok(harness.findNodes(plugTree, n => n.props?.['data-testid'] === 'workshop-plugins-panel').length === 1)
  assert.match(harness.collectText(plugTree), /法宝神器/)
  assert.match(harness.collectText(plugTree), /plug-rev/)

  // 6b. WorkshopView libraries tab: prompt templates, genre templates, cross-book samples
  const libOverrides = Array(54).fill(undefined)
  libOverrides[0] = 'libraries'
  libOverrides[44] = 'prompts'
  libOverrides[45] = [{
    id: 'tpl_1', name: '冷峻续写', task: 'continue', role: '写作', genre: '', enabled: true, currentVersion: 2, currentContent: '保持冷峻克制的文风。',
    versions: [{ version: 1, content: 'v1' }, { version: 2, content: '保持冷峻克制的文风。' }],
  }]
  libOverrides[47] = [{ id: 'builtin:mystery', builtIn: true, name: '悬疑推理', genre: '悬疑', summary: '一桩案件牵出旧案', structure: ['异常', '调查'], tropes: ['雨夜'], archetypes: ['调查者'], pacing: '每章新线索' }]
  libOverrides[49] = [{ id: 'smp_1', kind: 'character', title: '沈默', text: '殡仪馆化妆师', fields: { role: '主角' }, sourceBookId: 'book-x' }]
  const libTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: wsState, WorkshopView: libOverrides },
  )
  const libText = harness.collectText(libTree)
  assert.ok(harness.findNodes(libTree, n => n.props?.['data-testid'] === 'workshop-libraries-panel').length === 1)
  assert.ok(harness.findNodes(libTree, n => n.props?.['data-testid'] === 'lib-prompts-panel').length === 1)
  assert.match(libText, /提示词模板/)
  assert.match(libText, /冷峻续写/)
  assert.match(libText, /保持冷峻克制的文风/)

  const libGenreOverrides = [...libOverrides]
  libGenreOverrides[44] = 'genres'
  const libGenreTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: wsState, WorkshopView: libGenreOverrides },
  )
  const libGenreText = harness.collectText(libGenreTree)
  assert.ok(harness.findNodes(libGenreTree, n => n.props?.['data-testid'] === 'lib-genres-panel').length === 1)
  assert.match(libGenreText, /悬疑推理/)
  assert.match(libGenreText, /作为建议写入立项/)
  assert.match(libGenreText, /内置/)

  const libSampleOverrides = [...libOverrides]
  libSampleOverrides[44] = 'samples'
  const libSampleTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: wsState, WorkshopView: libSampleOverrides },
  )
  const libSampleText = harness.collectText(libSampleTree)
  assert.ok(harness.findNodes(libSampleTree, n => n.props?.['data-testid'] === 'lib-samples-panel').length === 1)
  assert.match(libSampleText, /沈默/)
  assert.match(libSampleText, /跨书样本/)
  assert.match(libSampleText, /复制到当前作品/)

  // 7. ReviewView: unverified AI finding badge + draftId scope + Snapshots/Rollback + Library Backups + Search meta badges
  const revState = [...charState]
  revState[0] = 'review'
  const revCheckTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: revState, ReviewView: ['check', 'draft:dft-1', 'all'] },
  )
  const revCheckText = harness.collectText(revCheckTree)
  assert.match(revCheckText, /待核实/)
  assert.match(revCheckText, /候选稿: 第一章 方案A/)

  const revSnapOverrides = Array(19).fill(undefined)
  revSnapOverrides[0] = 'snapshots'
  revSnapOverrides[13] = [{ version: 2, reason: '定稿前快照', revision: 10, chaptersCount: 2 }]
  revSnapOverrides[15] = {
    targetVersion: 2,
    targetRevision: 10,
    previewDigest: 'snap-dig-999',
    diff: {
      chaptersDiff: [{
        id: 'ch-1',
        op: 'update',
        title: '潮起',
        diff: { changed: true, hunks: [{ type: 'remove', text: '现稿首段' }, { type: 'add', text: '快照旧段' }] },
      }],
      recordsDiff: [{ id: 'art-1', op: 'update', type: 'artifact', title: '星盘罗盘' }],
      memoryDiff: { changed: true, hunks: [{ type: 'remove', text: '现记忆' }, { type: 'add', text: '旧记忆' }] },
    },
  }
  const revSnapTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: revState, ReviewView: revSnapOverrides },
  )
  assert.ok(harness.findNodes(revSnapTree, n => n.props?.['data-testid'] === 'snapshots-panel').length === 1)
  assert.ok(harness.findNodes(revSnapTree, n => n.props?.['data-testid'] === 'rollback-preview-panel').length === 1)
  assert.ok(harness.findNodes(revSnapTree, n => n.props?.['data-testid'] === 'library-backups-panel').length === 1)
  const snapText = harness.collectText(revSnapTree)
  assert.match(snapText, /2 章/)
  assert.match(snapText, /现稿首段/)
  assert.match(snapText, /快照旧段/)
  assert.match(snapText, /旧记忆/)
  assert.equal(harness.findNodes(revSnapTree, n => n.props?.['data-testid'] === 'diff-table').length, 2)
  const confirmRbBtn = harness.findNodes(revSnapTree, n => n.type === 'button' && harness.collectText(n).includes('确认执行回滚'))[0]
  confirmRbBtn.props.onClick()
  assert.ok(calls.some(c => c.action === 'book.rollback' && c.args.version === 2 && c.args.previewDigest === 'snap-dig-999'))

  // Verify copied Director prompt uses exact DSH tool enum action="task_submit"
  assert.match(source, /novel_workflow \(action="task_submit"\)/)
  assert.doesNotMatch(source, /novel_workflow \(action="task\.submit"\)/)

  const revSearchTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: revState, ReviewView: ['search'] },
  )
  assert.ok(harness.findNodes(revSearchTree, n => n.props?.['data-testid'] === 'search-meta-badges').length === 1)
  assert.match(harness.collectText(revSearchTree), /来源清单: 1/)
  assert.match(harness.collectText(revSearchTree), /超预算省略: 1/)

  // 8. WelcomeStudio Library Backups shortcut panel
  const homeBkState = [...charState]
  homeBkState[0] = 'home'
  const wsBkOverrides = Array(11).fill(undefined)
  wsBkOverrides[8] = true
  const homeBkTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: homeBkState, WelcomeStudio: wsBkOverrides },
  )
  assert.ok(harness.findNodes(homeBkTree, n => n.props?.['data-testid'] === 'welcome-backups-panel').length === 1)
  assert.match(harness.collectText(homeBkTree), /daily-bak/)
})

test('Sidebar regression: 0-book state never disables or grays out sidebar nav buttons, and clicking any tab renders cleanly', () => {
  const harness = createRenderHarness()
  const Workbench = harness.registrations.find(r => r.options.name === 'sidebar.right.pane.tab').component
  const t = (k) => harness.dictionaries.novelEngine.zh[k] || k

  // Empty library state (0 books, bookId='', bookData=null)
  const emptyState = Array(38).fill(undefined)
  emptyState[0] = 'home'
  emptyState[1] = []
  emptyState[2] = null
  emptyState[3] = ''
  emptyState[4] = null

  const homeEmptyTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: emptyState },
  )
  const navTabs = harness.findNodes(homeEmptyTree, n => n.type === 'button' && n.props?.role === 'tab')
  assert.equal(navTabs.length, 16, 'All 16 sidebar nav tabs must render when books is empty')
  for (const btn of navTabs) {
    assert.ok(!btn.props.disabled, `Sidebar nav tab "${btn.props.title}" must NOT be disabled when no book is open`)
  }
  const iconChips = harness.findNodes(homeEmptyTree, n => /\bnovel-nav-icon\b/.test(n.props?.className || ''))
  assert.equal(iconChips.length, 16, 'Each sidebar nav tab should render a colored icon chip')
  const narrowPills = harness.findNodes(homeEmptyTree, n => /\bnovel-narrow-pill\b/.test(n.props?.className || ''))
  assert.equal(narrowPills.length, 16, 'Narrow nav pills must render even when no book is open')
  for (const pill of narrowPills) {
    assert.ok(!pill.props.disabled, 'Narrow nav pill must NOT be disabled when no book is open')
  }

  // Clicking a book-only tab with 0 books renders an inline empty-book card cleanly without throwing
  for (const bookOnlyView of ['canvas', 'illustrations', 'chapters', 'characters', 'logic', 'variables', 'world', 'plot', 'timeline']) {
    const viewState = [...emptyState]
    viewState[0] = bookOnlyView
    const tree = harness.renderTree(
      harness.React.createElement(Workbench, { t }),
      { Workbench: viewState },
    )
    const tabs = harness.findNodes(tree, n => n.type === 'button' && n.props?.role === 'tab')
    assert.equal(tabs.length, 16)
    assert.ok(tabs.every(b => !b.props.disabled))
    const emptyCards = harness.findNodes(tree, n => n.props?.['data-testid'] === 'empty-book-card')
    assert.equal(emptyCards.length, 1, `View "${bookOnlyView}" must show inline empty-book card when !bookData`)
    const text = harness.collectText(tree)
    assert.match(text, /新建第一本作品/)
    assert.match(text, /打开书架/)
  }

  // Skill management is globally accessible even with 0 books (defaults to Skill tab and loads GitHub/custom/global library)
  const agentsEmptyState = [...emptyState]
  agentsEmptyState[0] = 'agents'
  const agentsEmptyTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: agentsEmptyState },
  )
  assert.equal(harness.findNodes(agentsEmptyTree, n => n.props?.['data-testid'] === 'agents-skills-panel').length, 1)
  assert.equal(harness.findNodes(agentsEmptyTree, n => n.props?.['data-testid'] === 'skills-github-import-form').length, 1)
  assert.equal(harness.findNodes(agentsEmptyTree, n => n.props?.['data-testid'] === 'skills-custom-form').length, 1)
  assert.equal(harness.findNodes(agentsEmptyTree, n => n.props?.['data-testid'] === 'skills-library-panel').length, 1)
  assert.match(harness.collectText(agentsEmptyTree), /未选择作品/)

  // Dedicated Skill Management sidebar entry renders the skills panel directly (even with 0 books)
  const skillsEmptyState = [...emptyState]
  skillsEmptyState[0] = 'skills'
  const skillsEmptyTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: skillsEmptyState },
  )
  assert.equal(harness.findNodes(skillsEmptyTree, n => n.props?.['data-testid'] === 'agents-skills-panel').length, 1)
  assert.equal(harness.findNodes(skillsEmptyTree, n => n.props?.['data-testid'] === 'skills-github-import-form').length, 1)
  assert.match(harness.collectText(skillsEmptyTree), /Skill 管理/)

  // Ideation & Outline Discussion works with 0 books and starts from an idea rather than a book title
  const discussionEmptyState = [...emptyState]
  discussionEmptyState[0] = 'discussion'
  const discussionEmptyTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: discussionEmptyState },
  )
  const discussionEmptyText = harness.collectText(discussionEmptyTree)
  assert.equal(harness.findNodes(discussionEmptyTree, n => n.props?.['data-testid'] === 'discussion-room').length, 1)
  assert.equal(harness.findNodes(discussionEmptyTree, n => n.props?.['data-testid'] === 'discussion-composer').length, 1)
  assert.equal(harness.findNodes(discussionEmptyTree, n => n.props?.['data-testid'] === 'welcome-discussion-cta').length, 0)
  assert.match(discussionEmptyText, /你想写一个什么故事/)
  assert.match(discussionEmptyText, /不必先想好书名/)
  assert.match(discussionEmptyText, /我只有一个画面或一句台词/)
  assert.match(discussionEmptyText, /发送给 AI/)

  // Book-independent tools work cleanly even with 0 books
  const wsState = [...emptyState]
  wsState[0] = 'workshop'
  for (const subTab of ['wizard', 'reference', 'plugins']) {
    const wsTree = harness.renderTree(
      harness.React.createElement(Workbench, { t }),
      { Workbench: wsState, WorkshopView: [subTab] },
    )
    assert.ok(harness.findNodes(wsTree, n => n.props?.['data-testid'] === `workshop-${subTab}-panel`).length === 1)
  }

  const memState = [...emptyState]
  memState[0] = 'memory'
  const memGlobalTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: memState, MemoryView: ['globalStyle'] },
  )
  assert.ok(harness.findNodes(memGlobalTree, n => n.props?.['data-testid'] === 'global-style-panel').length === 1)

  const revState = [...emptyState]
  revState[0] = 'review'
  const revBackupTree = harness.renderTree(
    harness.React.createElement(Workbench, { t }),
    { Workbench: revState, ReviewView: ['snapshots'] },
  )
  assert.ok(harness.findNodes(revBackupTree, n => n.props?.['data-testid'] === 'library-backups-panel').length === 1)

  // Verify high-contrast sidebar CSS markers
  assert.match(source, /\.novel-panel \.novel-nav-item\{[^}]*color:var\(--dsw-alias-label-primary\)/)
  assert.match(source, /\.novel-nav-icon\.is-create\b/)
  assert.match(source, /\.novel-nav-icon\.is-lore\b/)
  assert.match(source, /\.novel-nav-icon\.is-tools\b/)
  assert.match(source, /--dsw-alias-state-business-primary/)
})
