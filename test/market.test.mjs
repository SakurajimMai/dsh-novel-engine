import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { createNovelService } from '../dsh/core/service.js'
import { computeMarketTrends, parseFanqieRanking, parseQidianRanking, parseJinjiangRanking } from '../dsh/core/market.js'

const HUMAN = { kind: 'human', confirm: true }
const AGENT = { kind: 'agent', confirm: false, sessionId: 'agent-market' }

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'novel-market-'))
}

function makeRunner(responses) {
  const queue = [...responses]
  const calls = []
  const runner = async (req) => {
    calls.push(req)
    const next = queue.shift()
    if (next instanceof Error) throw next
    return { text: next ?? '{}', provider: 'mock', model: 'mock-model', usage: { inputTokens: 2, outputTokens: 3, totalTokens: 5 } }
  }
  runner.calls = calls
  return runner
}

function makeFetch(variant = 0) {
  const calls = []
  const impl = async (url) => {
    const u = String(url)
    calls.push(u)
    if (u === 'https://fanqienovel.com/rank' || u === 'https://fanqienovel.com/rank/1_1') {
      const count = variant === 1 ? 2 : 2
      const items = []
      for (let i = 1; i <= count; i += 1) {
        const extra = variant === 1 && i === 2 ? '第二本' : ''
        items.push(`<div class="rank-book-item"><div class="book-item-index"><h1>${i}</h1></div><div class="title"><a href="/page/${1000 + i}">${i === 1 ? '雨夜殡仪馆' : '雾港旧案'}${extra}</a></div><div class="desc abstract">【悬疑+推理】${i === 1 ? '殡仪馆化妆师寻找真相' : '旧案重启'}</div><div class="author"><span>作者${i}</span></div><div class="book-item-footer">连载中 · 在读${i}00万</div></div>`)
      }
      return new Response(items.join('') + '</main>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
    }
    if (u.startsWith('https://m.qidian.com/rank/')) {
      const listLabel = u.includes('hotsales') ? '畅销榜' : u.includes('yuepiao') ? '月票榜' : '新书榜'
      const html = `<a href="//m.qidian.com/book/20001/"><h2 title="${listLabel}第1位">港城夜航</h2><p class="subTitle">作者乙 · 悬疑 · 月票1000</p></a>`
      return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
    }
    if (u.startsWith('https://m.jjwxc.net/rank/naturalmore/')) {
      const html = '<ul><li><a href="/book2/30001">长夜将明</a></li><li><a href="/book2/30002">春日来信</a></li></ul>'
      return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } })
    }
    return new Response('not found', { status: 404 })
  }
  impl.calls = calls
  return impl
}

test('market parsers and trends: source parsing, unique ids, trend classification with and without history', () => {
  const fanqie = parseFanqieRanking('<div class="rank-book-item"><div class="book-item-index"><h1>1</h1></div><div class="title"><a href="/page/123">雨夜殡仪馆</a></div><div class="desc abstract">【悬疑+推理】简介</div><div class="author"><span>甲</span></div><div class="book-item-footer">连载中 · 在读10万</div></div></main>', { platformLabel: '番茄小说', listKey: 'new_book', listLabel: '新书榜', sourceUrl: 'https://fanqienovel.com/rank/1_1' })
  assert.equal(fanqie.length, 1)
  assert.equal(fanqie[0].title, '雨夜殡仪馆')
  assert.equal(fanqie[0].id, 'fanqie:123')
  assert.deepEqual(fanqie[0].tags, ['悬疑', '推理'])
  assert.match(fanqie[0].sourceUrl, /fanqienovel\.com\/page\/123/)
  const qidian = parseQidianRanking('<a href="//m.qidian.com/book/456/"><h2 title="新书榜第2位">港城夜航</h2><p class="subTitle">乙 · 悬疑 · 月票200</p></a>', { platformLabel: '起点中文网', listKey: 'new_book', listLabel: '新书榜', sourceUrl: 'https://m.qidian.com/rank/' })
  assert.equal(qidian[0].id, 'qidian:456')
  assert.equal(qidian[0].author, '乙')
  assert.equal(qidian[0].category, '悬疑')
  const jj = parseJinjiangRanking('<li><a href="/book2/789">长夜将明</a></li>', { platformLabel: '晋江文学城', listKey: 'monthly', listLabel: '月度榜', sourceUrl: 'https://m.jjwxc.net/rank/naturalmore/5' })
  assert.equal(jj[0].id, 'jinjiang:789')

  const scan1 = { sources: [{ items: [{ id: 'a', title: 'A', category: '悬疑', tags: ['推理'] }, { id: 'b', title: 'B', category: '悬疑', tags: ['推理'] }, { id: 'e', title: 'E', category: '悬疑', tags: ['甜宠'] }] }] }
  const scan2 = { sources: [{ items: [{ id: 'a', title: 'A', category: '悬疑', tags: ['推理'] }, { id: 'c', title: 'C', category: '悬疑', tags: ['推理'] }, { id: 'd', title: 'D', category: '悬疑', tags: ['团宠'] }] }] }
  const noHistory = computeMarketTrends(scan1, null)
  assert.equal(noHistory.hasHistory, false)
  assert.equal(noHistory.items[0].trend, '当前高频')
  const withHistory = computeMarketTrends(scan2, scan1)
  assert.equal(withHistory.hasHistory, true)
  const map = Object.fromEntries(withHistory.items.map((i) => [`${i.kind}:${i.name}`, i]))
  assert.equal(map['分类:悬疑'].trend, '稳定')
  assert.equal(map['标签:推理'].trend, '稳定')
  assert.equal(map['标签:团宠'].trend, '新出现')
})

test('market radar: scan, caching, partial source failure, AI analysis only on selected works, save topics, brief suggestion and author gates', async () => {
  const tmp = tmpDir()
  try {
    const runner = makeRunner([
      JSON.stringify({
        summary: '悬疑与殡葬题材在选中范围中出现，开局偏重异常场景，需注意同质化。',
        signals: [
          { type: 'genre', name: '殡葬悬疑', summary: '殡仪馆/殡葬师作为入口的悬疑故事', heat: 'high', crowding: 'medium', evidence: ['雨夜殡仪馆', '不存在的书'], trend: '当前高频' },
          { type: 'protagonist', name: '殡仪馆化妆师', summary: '以殡葬行业从业者视角切入', heat: 'medium', crowding: 'low', evidence: ['雨夜殡仪馆'] },
          { type: 'differentiation', name: '殡葬职业 × 旧案', summary: '把职业细节和旧案调查结合，区别于纯法医/刑警开场', heat: 'medium', crowding: 'low', evidence: ['雨夜殡仪馆', '雾港旧案'] },
          { type: 'opening', name: '雨夜异常物件', summary: '开场用异常场景或物品制造悬念', heat: 'high', crowding: 'high', evidence: [] },
          { type: 'bad_type', name: '无效', summary: '应被忽略' },
        ],
        productionFoundation: { genre: '悬疑', progression: '案件推进', notes: '只作为开书建议' },
      }),
      JSON.stringify({
        premise: '殡仪馆化妆师在雨夜接手一具身份不明的遗体，发现死者与母亲旧案有关，决定暗中调查。',
        goldenFinger: '对尸体细节的敏锐观察力',
        coreSellingPoints: ['殡葬行业细节', '旧案悬疑'],
        first30Promise: '前30章完成第一起案件并揭开旧案一角',
        genre: '悬疑',
        targetAudience: '悬疑推理读者',
        progression: '单元案件推进',
        titleCandidates: ['雨夜殡仪馆', '无声的遗容'],
      }),
    ])
    const fetchImpl = makeFetch(0)
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), fetchImpl, llmRunner: runner })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '新书测试', genre: '悬疑' } }, HUMAN)).data.book.meta.id

    // Empty state
    const empty = await svc.dispatch({ action: 'market.get', args: {} }, HUMAN)
    assert.equal(empty.ok, true)
    assert.equal(empty.data.latestScan, null)
    assert.equal(empty.data.trends.hasHistory, false)
    assert.equal((await svc.dispatch({ action: 'market.analyze', args: { selectedIds: ['x'] } }, HUMAN)).code, 'NOT_FOUND')

    // Scan all sources
    const scan = await svc.dispatch({ action: 'market.scan', args: { force: true } }, HUMAN)
    assert.equal(scan.ok, true, JSON.stringify(scan))
    assert.equal(scan.data.cached, false)
    assert.equal(scan.data.scan.sources.length, 8)
    assert.ok(scan.data.scan.sources.every((s) => s.status === 'ok'))
    assert.equal(scan.data.scan.sources.find((s) => s.platform === 'fanqie' && s.listKey === 'new_book').items.length, 2)
    assert.equal(scan.data.scan.sources.find((s) => s.platform === 'qidian' && s.listKey === 'new_book').items[0].title, '港城夜航')
    assert.equal(scan.data.scan.sources.find((s) => s.platform === 'jinjiang' && s.listKey === 'new_author').items.length, 2)
    assert.equal(runner.calls.length, 0, 'scanning must not call the LLM')

    // Cached scan within 30min
    const cached = await svc.dispatch({ action: 'market.scan', args: {} }, HUMAN)
    assert.equal(cached.ok, true)
    assert.equal(cached.data.cached, true)
    assert.equal(cached.data.scan.id, scan.data.scan.id)

    // AI analysis requires selection in snapshot
    assert.equal((await svc.dispatch({ action: 'market.analyze', args: { scanId: scan.data.scan.id, selectedIds: [] } }, HUMAN)).code, 'INVALID')
    assert.equal((await svc.dispatch({ action: 'market.analyze', args: { scanId: scan.data.scan.id, selectedIds: ['fanqie:999'] } }, HUMAN)).code, 'INVALID')

    const scanData = (await svc.dispatch({ action: 'market.get', args: {} }, HUMAN)).data
    const selectedIds = scanData.defaultSelectedIds
    assert.ok(selectedIds.includes('fanqie:1001'))
    assert.ok(selectedIds.includes('qidian:20001'))
    assert.ok(selectedIds.includes('jinjiang:30001'))
    const reportRes = await svc.dispatch({ action: 'market.analyze', args: { scanId: scan.data.scan.id, selectedIds } }, HUMAN)
    assert.equal(reportRes.ok, true, JSON.stringify(reportRes))
    const report = reportRes.data.report
    assert.equal(report.signals.length, 4)
    assert.equal(report.signals[0].evidence.length, 1)
    assert.equal(report.signals[0].evidence[0], '雨夜殡仪馆')
    assert.equal(report.signals[0].unverified, undefined)
    assert.equal(report.signals[3].unverified, true)
    assert.equal(runner.calls.length, 1)
    assert.match(runner.calls[0].messages[0].content[0].text, /雨夜殡仪馆/)
    assert.match(runner.calls[0].messages[0].content[0].text, /是否具备可比较历史快照：否/)
    assert.equal(report.productionFoundation.genre, '悬疑')
    const afterAnalyze = (await svc.dispatch({ action: 'market.get', args: {} }, HUMAN)).data
    assert.equal(afterAnalyze.latestReport.id, report.id)
    assert.equal(afterAnalyze.reports.length, 1)

    // Save topics requires author; save 2 signals; delete topic
    assert.equal((await svc.dispatch({ action: 'market.saveTopics', args: { reportId: report.id, signalIndexes: [0, 2] } }, AGENT)).code, 'CONFIRMATION_REQUIRED')
    const saved = await svc.dispatch({ action: 'market.saveTopics', args: { reportId: report.id, signalIndexes: [0, 2] } }, HUMAN)
    assert.equal(saved.ok, true, JSON.stringify(saved))
    assert.equal(saved.data.savedTopics.length, 2)
    assert.equal(saved.data.savedTopics[0].type, 'differentiation')
    assert.equal(saved.data.savedTopics[0].reportId, report.id)
    const deleted = await svc.dispatch({ action: 'market.deleteTopic', args: { id: saved.data.savedTopics[0].id } }, HUMAN)
    assert.equal(deleted.ok, true)
    assert.equal((await svc.dispatch({ action: 'market.get', args: {} }, HUMAN)).data.savedTopics.length, 1)

    // Create brief requires author, creates suggestion-only brief record
    assert.equal((await svc.dispatch({ action: 'market.createBrief', args: { bookId, reportId: report.id, signalIndexes: [0, 2] } }, AGENT)).code, 'CONFIRMATION_REQUIRED')
    const brief = await svc.dispatch({ action: 'market.createBrief', args: { bookId, reportId: report.id, signalIndexes: [0, 2] } }, HUMAN)
    assert.equal(brief.ok, true, JSON.stringify(brief))
    assert.equal(brief.data.record.type, 'brief')
    assert.equal(brief.data.record.fields.suggestion, true)
    assert.equal(brief.data.record.fields.source, 'market_radar')
    assert.equal(brief.data.record.fields.signals.length, 2)
    assert.match(brief.data.record.text, /殡仪馆化妆师在雨夜/)
    const promptBefore = (await svc.dispatch({ action: 'context.pack', args: { bookId, task: 'continue' } }, HUMAN)).data.prompt
    assert.doesNotMatch(promptBefore, /市场选题建议/)
    assert.equal((await svc.dispatch({ action: 'record.confirm', args: { bookId, id: brief.data.record.id } }, HUMAN)).ok, true)
    const promptAfter = (await svc.dispatch({ action: 'context.pack', args: { bookId, task: 'continue' } }, HUMAN)).data.prompt
    assert.match(promptAfter, /市场选题建议/)

    // Second scan with changed data gives history/trends; partial failure keeps successful sources
    const fetch2 = makeFetch(1)
    const failSource = async (url, options) => {
      if (String(url) === 'https://fanqienovel.com/rank') return new Response('boom', { status: 502 })
      return fetch2(url, options)
    }
    const svc2 = createNovelService({ dataDir: path.join(tmp, 'lib2'), fetchImpl: failSource })
    const scanA = await svc2.dispatch({ action: 'market.scan', args: { force: true } }, HUMAN)
    assert.equal(scanA.ok, true, JSON.stringify(scanA))
    const scanB = await svc2.dispatch({ action: 'market.scan', args: { force: true } }, HUMAN)
    assert.equal(scanB.ok, true, JSON.stringify(scanB))
    assert.equal(scanB.data.scan.sources.find((s) => s.sourceUrl === 'https://fanqienovel.com/rank').status, 'failed')
    assert.ok(scanB.data.scan.sources.some((s) => s.status === 'ok'))
    assert.equal(scanB.data.scan.partial, true)
    const state2 = (await svc2.dispatch({ action: 'market.get', args: {} }, HUMAN)).data
    assert.equal(state2.trends.hasHistory, true)
    assert.ok(state2.trends.items.length > 0)
    assert.ok(state2.trends.items.every((t) => ['升温', '降温', '稳定', '新出现'].includes(t.trend)))

    // All sources fail: do not overwrite old snapshot
    const allFail = async () => new Response('down', { status: 503 })
    const svc3 = createNovelService({ dataDir: path.join(tmp, 'lib3'), fetchImpl: allFail })
    const totalFail = await svc3.dispatch({ action: 'market.scan', args: { force: true } }, HUMAN)
    assert.equal(totalFail.ok, false)
    assert.equal(totalFail.code, 'MARKET_SCAN_EMPTY')
    assert.equal((await svc3.dispatch({ action: 'market.get', args: {} }, HUMAN)).data.latestScan, null)
    // Invalid platform
    assert.equal((await svc3.dispatch({ action: 'market.scan', args: { platforms: ['nope'] } }, HUMAN)).code, 'INVALID')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('market radar: selected-scope trend frequency, incomparable source history and concurrent scan writes', async () => {
  const tmp = tmpDir()
  try {
    const runner = makeRunner([
      JSON.stringify({
        summary: '只分析已选作品。',
        signals: [
          { type: 'genre', name: '殡葬悬疑', summary: '殡仪馆切入的悬疑', heat: 'high', crowding: 'medium', evidence: ['雨夜殡仪馆'], trend: '升温' },
        ],
        productionFoundation: { genre: '悬疑', progression: '案件推进', notes: '' },
      }),
    ])
    const fetchImpl = makeFetch(0)
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib'), fetchImpl, llmRunner: runner })
    const scan = await svc.dispatch({ action: 'market.scan', args: { force: true } }, HUMAN)
    assert.equal(scan.ok, true, JSON.stringify(scan))
    const scanId = scan.data.scan.id

    // Selecting only one work must not feed unselected works into the prompt or frequencies.
    const analyzed = await svc.dispatch({ action: 'market.analyze', args: { scanId, selectedIds: ['fanqie:1001'] } }, HUMAN)
    assert.equal(analyzed.ok, true, JSON.stringify(analyzed))
    const prompt = runner.calls[0].messages[0].content[0].text
    assert.match(prompt, /雨夜殡仪馆/)
    assert.doesNotMatch(prompt, /雾港旧案/)
    assert.doesNotMatch(prompt, /港城夜航/)
    assert.match(prompt, /是否具备可比较历史快照：否/)
    assert.equal(analyzed.data.report.signals[0].trend, '当前高频')
    assert.equal(analyzed.data.report.trends[0].count, 1)

    // Different successful source sets are not comparable history.
    const fanqieOnly = await svc.dispatch({ action: 'market.scan', args: { force: true, platforms: ['fanqie'] } }, HUMAN)
    assert.equal(fanqieOnly.ok, true, JSON.stringify(fanqieOnly))
    const state = (await svc.dispatch({ action: 'market.get', args: {} }, HUMAN)).data
    assert.equal(state.trends.hasHistory, false)
    assert.ok(state.trends.items.every((t) => t.trend === '当前高频'))

    // Two concurrent forced scans must not lose either snapshot (read-modify-write under lock).
    const svc2 = createNovelService({ dataDir: path.join(tmp, 'lib2'), fetchImpl: makeFetch(0) })
    const [a, b] = await Promise.all([
      svc2.dispatch({ action: 'market.scan', args: { force: true } }, HUMAN),
      svc2.dispatch({ action: 'market.scan', args: { force: true } }, HUMAN),
    ])
    assert.equal(a.ok, true, JSON.stringify(a))
    assert.equal(b.ok, true, JSON.stringify(b))
    const doc = await svc2.store.readMarketRadar()
    assert.equal(doc.scans.length, 2)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
