import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import { createNovelService } from '../dsh/core/service.js'

const HUMAN = { kind: 'human', confirm: true }
const AGENT = { kind: 'agent', confirm: false, sessionId: 'agent-canvas' }

function makeTmp(prefix = 'novel-canvas-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

test('story canvas: save/load validation, pages, auto-layout, and author confirmation gate', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '画布测试', genre: '悬疑' } }, HUMAN)).data.book.meta.id

    const initial = await svc.dispatch({ action: 'canvas.get', args: { bookId } }, HUMAN)
    assert.equal(initial.ok, true, JSON.stringify(initial))
    assert.equal(initial.data.page.id, 'page_main')
    assert.equal(initial.data.page.nodes.length, 0)
    assert.equal(initial.data.persisted, false)
    assert.equal(initial.data.pages.length, 1)

    const pagePayload = {
      title: '主线规划',
      revision: 99,
      nodes: [
        { id: 'n1', kind: 'idea', title: '殡仪馆设定', text: '主角能听见死者最后一句话。', x: 100, y: 120, width: 260, height: 170, color: 'amber', tags: ['核心', '规则', '核心'] },
        { id: 'n2', kind: 'plot', title: '第一章 雨夜来客', text: '无名尸喊出主角名字。', x: 480, y: 160, tags: [] },
        { id: 'n3', kind: 'note', title: '待定', text: '老馆长是否知道旧案？', x: 120, y: 380 },
      ],
      links: [
        { id: 'l1', from: 'n1', to: 'n2', kind: 'causal', label: '推动主线' },
        { id: 'l2', from: 'n2', to: 'n3', kind: 'foreshadow', label: '留下疑问' },
      ],
      frames: [
        { id: 'f1', title: '第一幕', x: 70, y: 40, width: 740, height: 360, color: 'slate', collapsed: false, memberIds: ['n1', 'n2'] },
      ],
      viewport: { x: 24, y: -12, zoom: 1.2 },
    }

    // Agent cannot save canvas without author confirmation
    const agentSave = await svc.dispatch({ action: 'canvas.save', args: { bookId, pageId: 'page_main', page: pagePayload } }, AGENT)
    assert.equal(agentSave.ok, false)
    assert.equal(agentSave.code, 'CONFIRMATION_REQUIRED')

    // Reject links to missing nodes and duplicate node IDs
    const badLink = await svc.dispatch({
      action: 'canvas.save',
      args: { bookId, pageId: 'page_main', page: { title: 'bad', nodes: [{ id: 'a', title: 'A' }], links: [{ id: 'l', from: 'a', to: 'ghost' }] } },
    }, HUMAN)
    assert.equal(badLink.ok, false)
    assert.equal(badLink.code, 'INVALID')
    const duplicateNode = await svc.dispatch({
      action: 'canvas.save',
      args: { bookId, pageId: 'page_main', page: { title: 'bad', nodes: [{ id: 'a', title: 'A' }, { id: 'a', title: 'B' }], links: [] } },
    }, HUMAN)
    assert.equal(duplicateNode.ok, false)
    assert.equal(duplicateNode.code, 'INVALID')
    const selfLink = await svc.dispatch({
      action: 'canvas.save',
      args: { bookId, pageId: 'page_main', page: { title: 'bad', nodes: [{ id: 'a', title: 'A' }], links: [{ id: 'l', from: 'a', to: 'a' }] } },
    }, HUMAN)
    assert.equal(selfLink.ok, false)
    assert.equal(selfLink.code, 'INVALID')
    const secret = await svc.dispatch({
      action: 'canvas.save',
      args: { bookId, pageId: 'page_main', page: { title: 'bad', nodes: [{ id: 'a', title: '密钥', text: 'api_key: sk-1234567890abcdef' }], links: [] } },
    }, HUMAN)
    assert.equal(secret.ok, false)
    assert.equal(secret.code, 'SECRET')
    const duplicateFrameMember = await svc.dispatch({
      action: 'canvas.save',
      args: {
        bookId, pageId: 'page_main',
        page: {
          title: 'bad',
          nodes: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }],
          links: [],
          frames: [
            { id: 'f1', title: 'F1', memberIds: ['a'] },
            { id: 'f2', title: 'F2', memberIds: ['a'] },
          ],
        },
      },
    }, HUMAN)
    assert.equal(duplicateFrameMember.ok, false)
    assert.equal(duplicateFrameMember.code, 'INVALID')
    const missingFrameMember = await svc.dispatch({
      action: 'canvas.save',
      args: { bookId, pageId: 'page_main', page: { title: 'bad', nodes: [{ id: 'a', title: 'A' }], links: [], frames: [{ id: 'f1', title: 'F1', memberIds: ['ghost'] }] } },
    }, HUMAN)
    assert.equal(missingFrameMember.ok, false)
    assert.equal(missingFrameMember.code, 'INVALID')

    const saved = await svc.dispatch({ action: 'canvas.save', args: { bookId, pageId: 'page_main', page: pagePayload } }, HUMAN)
    assert.equal(saved.ok, true, JSON.stringify(saved))
    assert.equal(saved.data.page.revision, 1)
    assert.equal(saved.data.page.nodes.length, 3)
    assert.deepEqual(saved.data.page.nodes[0].tags, ['核心', '规则'])
    assert.equal(saved.data.page.nodes[1].color, 'blue')
    assert.equal(saved.data.page.links.length, 2)
    assert.equal(saved.data.page.frames.length, 1)
    assert.deepEqual(saved.data.page.frames[0].memberIds, ['n1', 'n2'])
    assert.equal(saved.data.page.frames[0].title, '第一幕')
    assert.equal(saved.data.page.viewport.zoom, 1.2)

    const loaded = await svc.dispatch({ action: 'canvas.get', args: { bookId } }, HUMAN)
    assert.equal(loaded.ok, true)
    assert.equal(loaded.data.persisted, true)
    assert.equal(loaded.data.page.revision, 1)
    assert.equal(loaded.data.page.nodes[0].title, '殡仪馆设定')
    assert.equal(loaded.data.page.links[0].label, '推动主线')

    const stale = await svc.dispatch({ action: 'canvas.save', args: { bookId, pageId: 'page_main', page: pagePayload, expectedRevision: 0 } }, HUMAN)
    assert.equal(stale.ok, false)
    assert.equal(stale.code, 'CONFLICT')

    // Multi-page create/switch/delete
    const created = await svc.dispatch({ action: 'canvas.pageCreate', args: { bookId, title: '决战推演' } }, HUMAN)
    assert.equal(created.ok, true, JSON.stringify(created))
    const page2 = created.data.page.id
    assert.notEqual(page2, 'page_main')
    assert.equal(created.data.pages.length, 2)
    assert.equal(created.data.activePageId, page2)
    const page2Saved = await svc.dispatch({
      action: 'canvas.save',
      args: { bookId, pageId: page2, page: { title: '决战推演', nodes: [{ id: 'b1', title: '决战' }, { id: 'b2', title: '反转' }], links: [{ id: 'lb', from: 'b1', to: 'b2', kind: 'conflict', label: '对决' }] } },
    }, HUMAN)
    assert.equal(page2Saved.ok, true)
    const switched = await svc.dispatch({ action: 'canvas.get', args: { bookId, pageId: 'page_main' } }, HUMAN)
    assert.equal(switched.ok, true)
    assert.equal(switched.data.page.id, 'page_main')
    const auto = await svc.dispatch({ action: 'canvas.autoLayout', args: { bookId, pageId: 'page_main' } }, HUMAN)
    assert.equal(auto.ok, true, JSON.stringify(auto))
    assert.ok(auto.data.page.revision > 1)
    assert.ok(auto.data.page.nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y)))
    assert.equal(auto.data.page.frames.length, 1)
    const autoFrame = auto.data.page.frames[0]
    const frameMembers = auto.data.page.nodes.filter((n) => autoFrame.memberIds.includes(n.id))
    assert.ok(frameMembers.every((n) => n.x >= autoFrame.x && n.y >= autoFrame.y && n.x + (n.width || 248) <= autoFrame.x + autoFrame.width && n.y + (n.height || 156) <= autoFrame.y + autoFrame.height))
    const deleted = await svc.dispatch({ action: 'canvas.pageDelete', args: { bookId, pageId: page2 } }, HUMAN)
    assert.equal(deleted.ok, true)
    assert.equal(deleted.data.pages.length, 1)
    const lastDelete = await svc.dispatch({ action: 'canvas.pageDelete', args: { bookId, pageId: 'page_main' } }, HUMAN)
    assert.equal(lastDelete.ok, false)
    assert.equal(lastDelete.code, 'INVALID')
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('story canvas import from book structure, context pack, AI discussion context and book export/import', async () => {
  const tmp = makeTmp()
  try {
    const svc = createNovelService({ dataDir: path.join(tmp, 'lib') })
    const bookId = (await svc.dispatch({ action: 'book.create', args: { title: '画布导入测试', genre: '悬疑' } }, HUMAN)).data.book.meta.id
    await svc.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', title: '第一章 雨夜', text: '林青在雨夜出发。', volume: 1, order: 1 } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'char_1', type: 'character', title: '林青', text: '领航员', fields: { role: '主角', motivation: '寻找真相' } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'out_1', type: 'outline', title: '第一章 雨夜来客', text: '章纲', volume: 1, order: 1, refs: ['char_1'] } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'thread_1', type: 'thread', title: '旧案线索', text: '伏笔', fields: { status: 'planted', targetChapter: 'ch_1' } } }, HUMAN)
    await svc.dispatch({ action: 'record.save', args: { bookId, id: 'rel_1', type: 'relation', title: '林青 → 雨夜来客', text: '她的执念推动行动。', fields: { endpoint1: 'char_1', endpoint2: 'out_1', label: '执念推动行动', category: 'causal' } } }, HUMAN)

    const imported = await svc.dispatch({ action: 'canvas.importFromBook', args: { bookId, title: '作品导入画布' } }, HUMAN)
    assert.equal(imported.ok, true, JSON.stringify(imported))
    assert.equal(imported.data.page.title, '作品导入画布')
    assert.ok(imported.data.page.nodes.some((n) => n.id === 'char_1' && n.kind === 'character'))
    assert.ok(imported.data.page.nodes.some((n) => n.id === 'out_1' && n.kind === 'plot'))
    assert.ok(imported.data.page.nodes.some((n) => n.id === 'ch_1' && n.kind === 'chapter'))
    assert.ok(imported.data.page.nodes.some((n) => n.id === 'thread_1' && n.kind === 'foreshadow'))
    assert.ok(imported.data.page.links.some((l) => l.from === 'char_1' && l.to === 'out_1' && l.kind === 'causal'))
    assert.ok(imported.data.page.links.some((l) => l.from === 'out_1' && l.to === 'char_1' && l.kind === 'reference'))
    assert.ok(imported.data.page.links.some((l) => l.from === 'thread_1' && l.to === 'ch_1' && l.kind === 'foreshadow'))
    assert.ok(imported.data.imported.nodes >= 4)
    assert.ok(imported.data.imported.links >= 3)

    // Context pack includes canvas summary
    const pack = await svc.dispatch({ action: 'context.pack', args: { bookId, task: 'continue' } }, HUMAN)
    assert.equal(pack.ok, true, JSON.stringify(pack))
    assert.match(pack.data.prompt, /故事画布摘要/)
    assert.match(pack.data.prompt, /作品导入画布/)
    assert.match(pack.data.prompt, /林青/)
    assert.ok(pack.data.canvas && pack.data.canvas.includes('作品导入画布'))

    // Book export/import preserves canvas pages, nodes and links
    const exported = await svc.dispatch({ action: 'book.export', args: { bookId } }, HUMAN)
    assert.equal(exported.ok, true)
    assert.ok(exported.data.package.canvas)
    assert.equal(exported.data.package.canvas.pages.length, 2)
    const importedBook = await svc.dispatch({ action: 'book.import', args: { package: exported.data.package, checksum: exported.data.checksum } }, HUMAN)
    assert.equal(importedBook.ok, true, JSON.stringify(importedBook))
    const newBookId = importedBook.data.book.meta.id
    const newCanvas = await svc.dispatch({ action: 'canvas.get', args: { bookId: newBookId } }, HUMAN)
    assert.equal(newCanvas.ok, true)
    assert.equal(newCanvas.data.pages.length, 2)
    assert.ok(newCanvas.data.page.nodes.length >= 4)
    assert.ok(newCanvas.data.page.links.length >= 3)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
