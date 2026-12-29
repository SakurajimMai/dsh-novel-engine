import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { createNovelService } from '../dsh/core/service.js'
import { MAX_REQUEST_BYTES, NOVEL_HTTP_PATH, createNovelHttpRoute } from '../dsh/http.js'

function post(body) {
  return new Request(`http://127.0.0.1${NOVEL_HTTP_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

test('HTTP route dispatches unified actions directly to pure-Node service with human actor', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novel-http-'))
  try {
    const service = createNovelService({ dataDir: path.join(root, 'lib') })
    const route = createNovelHttpRoute(service)

    const emptyRes = await route(post({ action: 'workbench.view', args: {} }))
    assert.equal(emptyRes.status, 200)
    assert.equal(emptyRes.headers.get('cache-control'), 'no-store')
    assert.equal(emptyRes.headers.get('x-content-type-options'), 'nosniff')
    const emptyBody = await emptyRes.json()
    assert.equal(emptyBody.ok, true)
    assert.deepEqual(emptyBody.data.books, [])

    const created = await (await route(post({
      action: 'book.create',
      args: { title: '侧栏直写验收', genre: '玄幻' },
      sessionId: 'chat-1',
    }))).json()
    assert.equal(created.ok, true)
    const bookId = created.data.book.meta.id

    const ch1 = await (await route(post({
      action: 'chapter.save',
      args: { bookId, title: '第一章', text: '春雨落檐。' },
    }))).json()
    assert.equal(ch1.ok, true)
    assert.equal(ch1.data.chapter.updatedBy, 'human')
    const chapterId = ch1.data.chapter.id

    const ch2 = await (await route(post({
      action: 'chapter.save',
      args: { bookId, chapterId, text: '春雨落檐，寒灯初亮。', expectedRevision: 1 },
    }))).json()
    assert.equal(ch2.ok, true)
    assert.equal(ch2.data.chapter.revision, 2)

    const conflict = await (await route(post({
      action: 'chapter.save',
      args: { bookId, chapterId, text: '冲突写入', expectedRevision: 1 },
    }))).json()
    assert.equal(conflict.ok, false)
    assert.equal(conflict.code, 'CONFLICT')
    assert.equal(conflict.details.current.revision, 2)

    const unknown = await (await route(post({ action: 'nonexistent.action', args: {} }))).json()
    assert.equal(unknown.ok, false)
    assert.equal(unknown.code, 'UNKNOWN_ACTION')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test('HTTP route rejects duplicate JSON keys including nested and unicode-escaped duplicates', async () => {
  let called = 0
  const route = createNovelHttpRoute({
    async dispatch() {
      called += 1
      return { ok: true, data: {} }
    },
  })

  for (const body of [
    '{"action":"workbench.view","action":"book.create"}',
    '{"action":"workbench.view","args":{"a":1,"a":2}}',
    '{"action":"workbench.view","\\u0061ction":"book.create"}',
  ]) {
    const response = await route(post(body))
    assert.equal(response.status, 400)
    const value = await response.json()
    assert.equal(value.ok, false)
    assert.equal(value.code, 'INVALID')
  }
  assert.equal(called, 0)

  const ok = await route(post('{"action":"workbench.view","args":{"items":[{"a":1},{"a":2}]}}'))
  assert.equal(ok.status, 200)
  assert.equal(called, 1)
})

test('HTTP route enforces 2 MiB size limit, JSON envelope validation, and bounded error responses', async () => {
  const route = createNovelHttpRoute({
    async dispatch() {
      return { ok: true, data: {} }
    },
  })

  const tooLarge = await route(post(JSON.stringify({
    action: 'chapter.save',
    args: { text: 'x'.repeat(MAX_REQUEST_BYTES + 64) },
  })))
  assert.equal(tooLarge.status, 413)
  assert.equal((await tooLarge.json()).code, 'TOO_LARGE')

  for (const badBody of ['{', '[]', '{}', '{"action":"  "}', '{"action":"workbench.view","args":[]}']) {
    const res = await route(post(badBody))
    assert.equal(res.status, 400)
    const body = await res.json()
    assert.equal(body.ok, false)
    assert.equal(body.code, 'INVALID')
  }

  const failingRoute = createNovelHttpRoute({
    async dispatch() {
      throw new Error('disk full')
    },
  })
  const errRes = await failingRoute(post({ action: 'workbench.view' }))
  assert.equal(errRes.status, 500)
  const errBody = await errRes.json()
  assert.equal(errBody.ok, false)
  assert.equal(errBody.code, 'INTERNAL')
  assert.equal(errBody.message, 'Internal server error')
  assert.doesNotMatch(errBody.message, /disk full/)
})

test('HTTP route exposes character.graph, foreshadow.board, timeline.board, context.pack, and AI review findings actions', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novel-http-v2-'))
  try {
    const service = createNovelService({ dataDir: path.join(root, 'lib') })
    const route = createNovelHttpRoute(service)

    const { data: { book } } = await (await route(post({
      action: 'book.create',
      args: { title: 'HTTP V2 联调', genre: '悬疑' },
    }))).json()
    const bookId = book.meta.id

    const ch1 = (await (await route(post({
      action: 'chapter.save',
      args: { bookId, chapterId: 'ch_1', volume: 1, order: 1, title: '第一章 雾港', text: '旧钟敲响三下。' },
    }))).json()).data.chapter
    await route(post({
      action: 'chapter.save',
      args: { bookId, chapterId: 'ch_2', volume: 1, order: 2, title: '第二章 钟楼', text: '指针停在午夜。' },
    }))

    await route(post({
      action: 'record.save',
      args: { bookId, id: 'c_1', type: 'character', title: '陆明', fields: { birthYear: 1995, role: '侦探' } },
    }))
    await route(post({
      action: 'record.save',
      args: { bookId, id: 'c_2', type: 'character', title: '周宁', fields: { birthYear: 1998, role: '法医' } },
    }))
    await route(post({
      action: 'record.save',
      args: { bookId, id: 'r_1', type: 'relation', title: '搭档', fields: { endpoint1: 'c_1', endpoint2: 'c_2', affinity: 'ally' } },
    }))
    await route(post({
      action: 'record.save',
      args: { bookId, id: 't_1', type: 'thread', title: '旧钟停摆', source: ch1.id, quote: '敲响三下', fields: { status: 'planted', targetChapter: ch1.id } },
    }))
    await route(post({
      action: 'record.save',
      args: { bookId, id: 'tl_1', type: 'timeline', title: '雾港命案', source: ch1.id, fields: { era: '现代', year: 2020, participants: ['c_1'] } },
    }))

    const graphRes = await (await route(post({ action: 'character.graph', args: { bookId } }))).json()
    assert.equal(graphRes.ok, true)
    assert.equal(graphRes.data.nodes.length, 2)
    assert.equal(graphRes.data.edges.length, 1)

    const fRes = await (await route(post({ action: 'foreshadow.board', args: { bookId } }))).json()
    assert.equal(fRes.ok, true)
    assert.equal(fRes.data.stats.overdue, 1)

    const tlRes = await (await route(post({ action: 'timeline.board', args: { bookId } }))).json()
    assert.equal(tlRes.ok, true)
    assert.equal(tlRes.data.events[0].participants[0].age, 25)

    const packRes = await (await route(post({ action: 'context.pack', args: { bookId, chapterId: ch1.id, task: 'polish' } }))).json()
    assert.equal(packRes.ok, true)
    assert.equal(packRes.data.task, 'polish')
    assert.match(packRes.data.prompt, /ch_1/)

    const saveF = await (await route(post({
      action: 'review.saveFindings',
      args: {
        bookId,
        findings: [{ id: 'f_http_1', category: 'plot', severity: 'warning', message: '旧钟停摆线索待呼应', chapterId: ch1.id }],
      },
    }))).json()
    assert.equal(saveF.ok, true)
    assert.equal(saveF.data.openCount, 1)

    const listF = await (await route(post({ action: 'review.listFindings', args: { bookId } }))).json()
    assert.equal(listF.ok, true)
    assert.equal(listF.data.findings.length, 1)

    const revRun = await (await route(post({ action: 'review.run', args: { bookId } }))).json()
    assert.equal(revRun.ok, true)
    assert.equal(revRun.data.summary.aiOpen, 1)

    const resolveF = await (await route(post({
      action: 'review.resolveFinding',
      args: { bookId, findingId: 'f_http_1', resolved: true },
    }))).json()
    assert.equal(resolveF.ok, true)
    assert.equal(resolveF.data.openCount, 0)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
