import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'

import {
  DomainError,
  RECORD_TYPES,
  applyTextMode,
  checkSecrets,
} from '../dsh/core/domain.js'
import { createNovelService } from '../dsh/core/service.js'
import { createNovelStore, defaultDataDir } from '../dsh/core/store.js'

function makeTempDir(prefix = 'novel-core-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix))
}

test('store defaults to ~/.novel-engine/library, validates absolute path, and prevents path traversal', async () => {
  const tmpDir = makeTempDir()
  try {
    const fakeHome = path.join(tmpDir, 'home')
    assert.equal(defaultDataDir({ HOME: fakeHome }), path.join(fakeHome, '.novel-engine', 'library'))
    assert.equal(defaultDataDir({ HOME: fakeHome, NOVEL_DATA_DIR: '/tmp/custom-lib' }), '/tmp/custom-lib')

    assert.throws(
      () => createNovelStore({ dataDir: 'relative/path' }),
      (err) => err instanceof DomainError && err.code === 'CONFIG',
    )

    const service = createNovelService({ dataDir: path.join(tmpDir, 'lib') })
    const bad = await service.dispatch({ action: 'chapter.get', args: { bookId: '../escape', chapterId: 'ch1' } })
    assert.equal(bad.ok, false)
    assert.equal(bad.code, 'INVALID')
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('book CRUD, per-session focus persistence, and workbench.view stats', async () => {
  const tmpDir = makeTempDir()
  try {
    const dataDir = path.join(tmpDir, 'lib')
    const service = createNovelService({ dataDir })

    const empty = await service.dispatch({ action: 'workbench.view', args: {} })
    assert.equal(empty.ok, true)
    assert.deepEqual(empty.data.books, [])
    assert.equal(empty.data.focusedBookId, null)
    assert.equal(empty.data.book, null)

    const created1 = await service.dispatch({
      action: 'book.create',
      args: { title: '山海余烬', genre: '仙侠', summary: '旧纪元残火' },
      sessionId: 'sess-a',
    })
    assert.equal(created1.ok, true)
    const book1Id = created1.data.book.meta.id

    const created2 = await service.dispatch({
      action: 'book.create',
      args: { title: '山海余烬', genre: '科幻', summary: '同名独立作品', focus: false },
    })
    assert.equal(created2.ok, true)
    const book2Id = created2.data.book.meta.id
    assert.notEqual(book1Id, book2Id)

    // Session-scoped focus isolation
    const focusB = await service.dispatch({
      action: 'book.focus',
      args: { bookId: book2Id },
      sessionId: 'sess-b',
    })
    assert.equal(focusB.ok, true)
    assert.equal(focusB.data.focusedBookId, book2Id)

    // Fresh service instance reads persisted focus from disk
    const reloaded = createNovelService({ dataDir })
    const viewA = await reloaded.dispatch({ action: 'workbench.view', args: {}, sessionId: 'sess-a' })
    const viewB = await reloaded.dispatch({ action: 'workbench.view', args: {}, sessionId: 'sess-b' })
    assert.equal(viewA.data.focusedBookId, book1Id)
    assert.equal(viewA.data.book.meta.genre, '仙侠')
    assert.equal(viewB.data.focusedBookId, book2Id)
    assert.equal(viewB.data.book.meta.genre, '科幻')

    const updated = await reloaded.dispatch({
      action: 'book.update',
      args: { bookId: book1Id, title: '山海余烬·修订', summary: '新版简介' },
    })
    assert.equal(updated.ok, true)
    assert.equal(updated.data.book.meta.title, '山海余烬·修订')
    assert.equal(updated.data.book.revision, 1)

    const del = await reloaded.dispatch({ action: 'book.delete', args: { bookId: book2Id } })
    assert.equal(del.ok, true)
    assert.equal(del.data.deleted, true)
    const afterDel = await reloaded.dispatch({ action: 'workbench.view', args: {} })
    assert.equal(afterDel.data.books.length, 1)
    assert.equal(afterDel.data.books[0].id, book1Id)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('chapters support replace/append/Unicode-range, CAS conflicts, lock guard, history, rollback, reorder, and recycle bin', async () => {
  const tmpDir = makeTempDir()
  try {
    const dataDir = path.join(tmpDir, 'lib')
    const service = createNovelService({ dataDir })
    const { data: { book } } = await service.dispatch({ action: 'book.create', args: { title: '长夜行' } })
    const bookId = book.meta.id

    // Create ch1 with surrogate-pair emoji to verify Unicode codepoint span
    const c1 = await service.dispatch({
      action: 'chapter.save',
      args: { bookId, title: '第一章 启程', text: '🌧️春雨初歇。', summary: '雨夜出发', notes: '注意氛围' },
    }, { kind: 'human' })
    assert.equal(c1.ok, true)
    const ch1Id = c1.data.chapter.id
    assert.equal(c1.data.chapter.revision, 1)
    assert.equal(c1.data.chapter.updatedBy, 'human')

    // Append mode by agent
    const appended = await service.dispatch({
      action: 'chapter.save',
      args: { bookId, chapterId: ch1Id, mode: 'append', text: '灯火微明。', expectedRevision: 1 },
    }, { kind: 'agent', sessionId: 's1', requestId: 'req-append-1' })
    assert.equal(appended.ok, true)
    assert.equal(appended.data.chapter.text, '🌧️春雨初歇。灯火微明。')
    assert.equal(appended.data.chapter.revision, 2)
    assert.equal(appended.data.chapter.updatedBy, 'agent')

    // Idempotent replay with same requestId returns same result without bumping revision
    const replay = await service.dispatch({
      action: 'chapter.save',
      args: { bookId, chapterId: ch1Id, mode: 'append', text: '灯火微明。', expectedRevision: 1 },
    }, { kind: 'agent', sessionId: 's1', requestId: 'req-append-1' })
    assert.equal(replay.ok, true)
    assert.equal(replay.data.chapter.revision, 2)

    // Range mode with Unicode codepoints: index 0 is '🌧', index 1 is '\uFE0F', let's verify using Array.from
    const chars = Array.from(appended.data.chapter.text)
    const idxSpring = chars.indexOf('春')
    const ranged = await service.dispatch({
      action: 'chapter.save',
      args: { bookId, chapterId: ch1Id, mode: 'range', span: [idxSpring, idxSpring + 2], text: '秋雨', expectedRevision: 2 },
    }, { kind: 'human' })
    assert.equal(ranged.ok, true)
    assert.equal(ranged.data.chapter.text, '🌧️秋雨初歇。灯火微明。')
    assert.equal(ranged.data.chapter.revision, 3)

    // CAS conflict returns details.current
    const conflict = await service.dispatch({
      action: 'chapter.save',
      args: { bookId, chapterId: ch1Id, text: '过期覆盖', expectedRevision: 1 },
    })
    assert.equal(conflict.ok, false)
    assert.equal(conflict.code, 'CONFLICT')
    assert.equal(conflict.details.current.revision, 3)
    assert.equal(conflict.details.current.text, '🌧️秋雨初歇。灯火微明。')

    // Lock enforcement
    const locked = await service.dispatch({ action: 'chapter.lock', args: { bookId, chapterId: ch1Id, locked: true } })
    assert.equal(locked.ok, true)
    assert.equal(locked.data.chapter.locked, true)
    const blocked = await service.dispatch({ action: 'chapter.save', args: { bookId, chapterId: ch1Id, text: '尝试改锁章' } })
    assert.equal(blocked.ok, false)
    assert.equal(blocked.code, 'LOCKED')
    // Force unlock or force save works
    const unlocked = await service.dispatch({ action: 'chapter.lock', args: { bookId, chapterId: ch1Id, locked: false } })
    assert.equal(unlocked.ok, true)

    // History is newest first and rollback snapshots current before restoring
    const hist = await service.dispatch({ action: 'chapter.history', args: { bookId, chapterId: ch1Id } })
    assert.equal(hist.ok, true)
    assert.equal(hist.data.revisions.length, 2)
    assert.equal(hist.data.revisions[0].revision, 2)
    assert.equal(hist.data.revisions[1].revision, 1)

    const oldestRevId = hist.data.revisions[1].revId
    const rolled = await service.dispatch({
      action: 'chapter.rollback',
      args: { bookId, chapterId: ch1Id, revId: oldestRevId },
    })
    assert.equal(rolled.ok, true)
    assert.equal(rolled.data.chapter.text, '🌧️春雨初歇。')
    const histAfterRollback = await service.dispatch({ action: 'chapter.history', args: { bookId, chapterId: ch1Id } })
    assert.equal(histAfterRollback.data.revisions.length, 3)
    assert.equal(histAfterRollback.data.revisions[0].text, '🌧️秋雨初歇。灯火微明。')

    // Create ch2, reorder preserves IDs and prose
    const c2 = await service.dispatch({
      action: 'chapter.save',
      args: { bookId, title: '第二章 渡口', text: '江雾弥漫。' },
    })
    const ch2Id = c2.data.chapter.id
    const reordered = await service.dispatch({
      action: 'chapter.reorder',
      args: {
        bookId,
        order: [
          { id: ch2Id, volume: 1, order: 1 },
          { id: ch1Id, volume: 1, order: 2 },
        ],
      },
    })
    assert.equal(reordered.ok, true)
    assert.deepEqual(reordered.data.chapters.map((c) => c.id), [ch2Id, ch1Id])
    const gotCh2 = await service.dispatch({ action: 'chapter.get', args: { bookId, chapterId: ch2Id } })
    assert.equal(gotCh2.data.chapter.text, '江雾弥漫。')

    // Soft-delete into recycle bin preserves history, and restore brings it back
    const softDel = await service.dispatch({ action: 'chapter.delete', args: { bookId, chapterId: ch1Id } })
    assert.equal(softDel.ok, true)
    const viewWithBin = await service.dispatch({ action: 'workbench.view', args: { bookId } })
    assert.equal(viewWithBin.data.book.chapters.length, 1)
    assert.equal(viewWithBin.data.book.deletedChapters.length, 1)
    assert.equal(viewWithBin.data.book.deletedChapters[0].id, ch1Id)

    const histWhileDeleted = await service.dispatch({ action: 'chapter.history', args: { bookId, chapterId: ch1Id } })
    assert.equal(histWhileDeleted.ok, true)
    assert.equal(histWhileDeleted.data.revisions.length, 3)

    const restored = await service.dispatch({ action: 'chapter.restore', args: { bookId, chapterId: ch1Id } })
    assert.equal(restored.ok, true)
    assert.equal(restored.data.chapter.deletedAt, null)
    const viewAfterRestore = await service.dispatch({ action: 'workbench.view', args: { bookId } })
    assert.equal(viewAfterRestore.data.book.chapters.length, 2)
    assert.equal(viewAfterRestore.data.book.deletedChapters.length, 0)

    // Verify no leftover .tmp files exist under dataDir
    const walkFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((ent) => {
      const full = path.join(dir, ent.name)
      return ent.isDirectory() ? walkFiles(full) : [full]
    })
    const tmpLeftovers = walkFiles(dataDir).filter((f) => f.includes('.tmp.'))
    assert.deepEqual(tmpLeftovers, [])
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('concurrent writes to the same book serialize cleanly via in-process mutex', async () => {
  const tmpDir = makeTempDir()
  try {
    const service = createNovelService({ dataDir: path.join(tmpDir, 'lib') })
    const { data: { book } } = await service.dispatch({ action: 'book.create', args: { title: '并发验证' } })
    const bookId = book.meta.id

    const saves = await Promise.all(
      Array.from({ length: 12 }, (_, idx) => service.dispatch({
        action: 'chapter.save',
        args: { bookId, chapterId: `ch_${idx + 1}`, volume: 1, order: idx + 1, title: `第${idx + 1}章`, text: `内容${idx + 1}` },
      })),
    )
    assert.ok(saves.every((res) => res.ok))
    const view = await service.dispatch({ action: 'workbench.view', args: { bookId } })
    assert.equal(view.data.book.chapters.length, 12)
    assert.equal(view.data.book.revision, 12)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('records support all 23 types, type immutability, unknown fields preservation, history/rollback, and memory.saveMd', async () => {
  const tmpDir = makeTempDir()
  try {
    assert.equal(RECORD_TYPES.length, 23)
    assert.ok(RECORD_TYPES.includes('history'))
    assert.ok(RECORD_TYPES.includes('culture'))
    assert.ok(RECORD_TYPES.includes('timeline'))
    const service = createNovelService({ dataDir: path.join(tmpDir, 'lib') })
    const { data: { book } } = await service.dispatch({ action: 'book.create', args: { title: '设定全集' } })
    const bookId = book.meta.id

    for (const type of RECORD_TYPES) {
      const saved = await service.dispatch({
        action: 'record.save',
        args: { bookId, type, title: `样本-${type}`, text: `描述-${type}`, fields: { customTag: type } },
      })
      assert.equal(saved.ok, true, `Failed to save record type ${type}`)
      assert.equal(saved.data.record.type, type)
    }

    const view = await service.dispatch({ action: 'workbench.view', args: { bookId } })
    assert.equal(view.data.book.records.length, RECORD_TYPES.length)

    // Preserve unknown fields & forbid type mutation on existing ID
    const charRec = view.data.book.records.find((r) => r.type === 'character')
    const edited = await service.dispatch({
      action: 'record.save',
      args: { bookId, id: charRec.id, title: '林晚', fields: { role: '主角' }, expectedRevision: 1 },
    })
    assert.equal(edited.ok, true)
    assert.equal(edited.data.record.fields.customTag, 'character')
    assert.equal(edited.data.record.fields.role, '主角')
    assert.equal(edited.data.record.revision, 2)

    const typeChange = await service.dispatch({
      action: 'record.save',
      args: { bookId, id: charRec.id, type: 'place', text: '偷换类型' },
    })
    assert.equal(typeChange.ok, false)
    assert.equal(typeChange.code, 'TYPE')

    const recHist = await service.dispatch({ action: 'record.history', args: { bookId, id: charRec.id } })
    assert.equal(recHist.ok, true)
    assert.equal(recHist.data.revisions.length, 1)
    const rolled = await service.dispatch({
      action: 'record.rollback',
      args: { bookId, id: charRec.id, revId: recHist.data.revisions[0].revId },
    })
    assert.equal(rolled.ok, true)
    assert.equal(rolled.data.record.title, '样本-character')

    const delRec = await service.dispatch({ action: 'record.delete', args: { bookId, id: charRec.id } })
    assert.equal(delRec.ok, true)

    // memory.saveMd with CAS & history
    const m1 = await service.dispatch({
      action: 'memory.saveMd',
      args: { bookId, text: '# 创作记忆\n- 保持冷峻克制', expectedRevision: 0 },
    })
    assert.equal(m1.ok, true)
    assert.equal(m1.data.revision, 1)

    const mConflict = await service.dispatch({
      action: 'memory.saveMd',
      args: { bookId, text: '覆盖', expectedRevision: 0 },
    })
    assert.equal(mConflict.ok, false)
    assert.equal(mConflict.code, 'CONFLICT')

    const m2 = await service.dispatch({
      action: 'memory.saveMd',
      args: { bookId, text: '# 创作记忆\n- 新增主角伤势记录', expectedRevision: 1 },
    })
    assert.equal(m2.ok, true)
    assert.equal(m2.data.revision, 2)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('search.query, review.run, beats.board, render.export, book.export/import, and prompt section isolation', async () => {
  const tmpDir = makeTempDir()
  try {
    const service = createNovelService({ dataDir: path.join(tmpDir, 'lib') })
    const { data: { book: b1 } } = await service.dispatch({
      action: 'book.create',
      args: { title: '星海孤帆', genre: '科幻', summary: '深空漂流' },
    })
    const { data: { book: b2 } } = await service.dispatch({
      action: 'book.create',
      args: { title: '另一本书', focus: false },
    })
    const bookId = b1.meta.id

    // Add 3 chapters with an intentional order gap (1, 2, 4)
    const ch1 = (await service.dispatch({
      action: 'chapter.save',
      args: { bookId, chapterId: 'ch_1', volume: 1, order: 1, title: '第一章 启航', text: '飞船离开港口，突然警报大作。', summary: '离港遇险', notes: '伏笔A' },
    })).data.chapter
    const ch2 = (await service.dispatch({
      action: 'chapter.save',
      args: { bookId, chapterId: 'ch_2', volume: 1, order: 2, title: '第二章 暗潮', text: '舰长冷静指挥。', notes: '推进冲突' },
    })).data.chapter
    const ch4 = (await service.dispatch({
      action: 'chapter.save',
      args: { bookId, chapterId: 'ch_4', volume: 1, order: 4, title: '第四章 真相', text: '核心舱门缓缓开启。' },
    })).data.chapter
    await service.dispatch({
      action: 'chapter.save',
      args: { bookId: b2.meta.id, chapterId: 'other_1', title: '别书章', text: '飞船离开港口' },
    })

    // Add brief, style rules (banned word + preference conflict), unresolved thread, broken ref, beats
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'brief_1', type: 'brief', title: '核心立项', text: '硬核太空歌剧，禁用爽文套话' },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'style_1', type: 'style', title: '文风一', text: '禁写突然', fields: { ban: ['突然'], preferences: { pov: '第三人称' } } },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'style_2', type: 'style', title: '文风二', text: '视角冲突', fields: { preferences: { pov: '第一人称' } } },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'style_off', type: 'style', title: '已禁用规则', text: '禁写舰长', enabled: false, fields: { ban: ['舰长'] } },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'thread_1', type: 'thread', title: '神秘信号', text: '来自未知星区', source: ch1.id, quote: '警报大作', resolved: false },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'broken_1', type: 'relation', title: '残缺关系', text: '指向不存在角色', refs: ['ghost_char'] },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'beat_overdue', type: 'beat', title: '旧仇揭晓', setup: ch1.id, goal: ch2.id, refs: [ch1.id, ch2.id] },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'beat_late', type: 'beat', title: '引擎重启', setup: ch1.id, goal: ch2.id, actual: ch4.id, refs: [ch1.id, ch2.id, ch4.id] },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'beat_ok', type: 'beat', title: '终局伏笔', setup: ch2.id, goal: ch4.id, actual: ch4.id, refs: [ch2.id, ch4.id] },
    })
    await service.dispatch({
      action: 'memory.saveMd',
      args: { bookId, text: '- 舰长姓名：沈岚\n- 飞船名：孤帆号' },
    })

    // 1. Search isolation
    const found = await service.dispatch({ action: 'search.query', args: { bookId, keyword: '飞船' } })
    assert.equal(found.ok, true)
    assert.deepEqual(found.data.results.map((r) => r.id), ['ch_1'])
    const emptySearch = await service.dispatch({ action: 'search.query', args: { bookId, keyword: '完全不存在的词' } })
    assert.deepEqual(emptySearch.data.results, [])

    // 2. Review checks all 5 categories and ignores disabled style rules
    const rev = await service.dispatch({ action: 'review.run', args: { bookId } })
    assert.equal(rev.ok, true)
    const codes = new Set(rev.data.warnings.map((w) => w.code))
    assert.ok(codes.has('BANNED_WORD'))
    assert.ok(codes.has('STYLE_CONFLICT'))
    assert.ok(codes.has('UNRESOLVED_THREAD'))
    assert.ok(codes.has('BROKEN_REF'))
    assert.ok(codes.has('CHAPTER_ORDER_GAP'))
    assert.equal(rev.data.warnings.some((w) => w.word === '舰长'), false)

    // 3. Beats board tracks overdue, late, fulfilled
    const board = await service.dispatch({ action: 'beats.board', args: { bookId } })
    assert.equal(board.ok, true)
    const byId = Object.fromEntries(board.data.beats.map((b) => [b.id, b]))
    assert.equal(byId.beat_overdue.status, 'overdue')
    assert.equal(byId.beat_late.status, 'late')
    assert.equal(byId.beat_late.delay, 1)
    assert.equal(byId.beat_ok.status, 'fulfilled')
    assert.equal(board.data.volumes.length, 1)
    assert.deepEqual(board.data.volumes[0].overdue, ['beat_overdue'])
    assert.deepEqual(board.data.volumes[0].late, ['beat_late'])

    // 4. Render export TXT / MD + separated notes + gap warnings
    const renderedMd = await service.dispatch({
      action: 'render.export',
      args: { bookId, format: 'md', notes: true },
    })
    assert.equal(renderedMd.ok, true)
    assert.match(renderedMd.data.text, /^# 星海孤帆/)
    assert.match(renderedMd.data.text, /## 第一章 启航/)
    assert.doesNotMatch(renderedMd.data.text, /伏笔A/)
    assert.match(renderedMd.data.notesText, /伏笔A/)
    assert.ok(renderedMd.data.warnings.some((w) => w.code === 'ORDER_GAP'))

    // 5. Export & Import round-trip + checksum mismatch + secret rejection
    const exported = await service.dispatch({ action: 'book.export', args: { bookId } })
    assert.equal(exported.ok, true)
    assert.ok(exported.data.checksum)

    const badChecksum = await service.dispatch({
      action: 'book.import',
      args: { package: exported.data.package, checksum: 'deadbeef' },
    })
    assert.equal(badChecksum.ok, false)
    assert.equal(badChecksum.code, 'CHECKSUM')

    const imported = await service.dispatch({
      action: 'book.import',
      args: { package: exported.data.package, checksum: exported.data.checksum },
    })
    assert.equal(imported.ok, true)
    assert.notEqual(imported.data.book.meta.id, bookId)
    assert.deepEqual(imported.data.book.chapters.map((c) => c.id), ['ch_1', 'ch_2', 'ch_4'])
    assert.equal(imported.data.book.memoryMd, '- 舰长姓名：沈岚\n- 飞船名：孤帆号')

    // Secret rejection on export
    await service.dispatch({
      action: 'record.save',
      args: { bookId, type: 'note', title: '泄露测试', text: 'api_key: sk-1234567890abcdef' },
    })
    const secretExport = await service.dispatch({ action: 'book.export', args: { bookId } })
    assert.equal(secretExport.ok, false)
    assert.equal(secretExport.code, 'SECRET')

    // 6. Prompt section includes metadata, brief, banned words, style, memory.md, NEVER raw chapter prose
    const promptSection = await service.buildPromptSection()
    assert.match(promptSection, /星海孤帆/)
    assert.match(promptSection, /硬核太空歌剧/)
    assert.match(promptSection, /突然/)
    assert.match(promptSection, /沈岚/)
    assert.doesNotMatch(promptSection, /核心舱门缓缓开启/)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('domain checkSecrets and applyTextMode edge cases', () => {
  assert.throws(() => checkSecrets({ apiKey: 'foo' }), (e) => e.code === 'SECRET')
  assert.throws(() => checkSecrets('Bearer abcdef12345'), (e) => e.code === 'SECRET')
  assert.throws(() => checkSecrets('密码: 123456'), (e) => e.code === 'SECRET')
  assert.doesNotThrow(() => checkSecrets({ title: '正常文本', summary: '无密钥' }))

  assert.equal(applyTextMode('你好世界', { mode: 'range', span: [2, 4], text: '宇宙' }), '你好宇宙')
  assert.throws(() => applyTextMode('abc', { mode: 'range', span: [2, 1], text: 'x' }), (e) => e.code === 'INVALID')
  assert.throws(() => applyTextMode('abc', { mode: 'unknown', text: 'x' }), (e) => e.code === 'INVALID')
})

test('character.graph builds rich character nodes, relation edges from endpoints or refs, and accurate relationCount', async () => {
  const tmpDir = makeTempDir()
  try {
    const service = createNovelService({ dataDir: path.join(tmpDir, 'lib') })
    const { data: { book } } = await service.dispatch({ action: 'book.create', args: { title: '群像志' } })
    const bookId = book.meta.id

    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'char_lin',
        type: 'character',
        title: '林青',
        text: '剑修主角',
        fields: {
          alias: '青衣客',
          role: '主角',
          age: 19,
          birthYear: 1001,
          appearance: '眉目清冷，腰悬旧剑',
          personality: '外冷内热，守信重诺',
          backstory: '旧宗门遗孤',
          motivation: '查清灭门真相',
          growth: '从独行到信任同伴',
          tags: ['剑修', '主角'],
        },
      },
    })
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'char_su',
        type: 'character',
        title: '苏衡',
        text: '机关师',
        fields: { alias: '墨羽', role: '盟友', birthYear: '998', tags: '机关, 谋士' },
      },
    })
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'char_mo',
        type: 'character',
        title: '莫尘',
        fields: { birthYear: 'not-a-year' },
      },
    })
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'rel_1',
        type: 'relation',
        title: '生死之交',
        text: '共赴北境',
        refs: ['char_lin', 'char_su'],
        fields: { endpoint1: 'char_lin', endpoint2: 'char_su', label: '挚友', category: '同伴', affinity: 'ally' },
      },
    })
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'rel_2',
        type: 'relation',
        title: '宿敌',
        refs: ['char_lin', 'char_mo'],
        fields: { affinity: 'rival' },
      },
    })

    const res = await service.dispatch({ action: 'character.graph', args: { bookId } })
    assert.equal(res.ok, true)
    assert.equal(res.data.nodes.length, 3)
    assert.equal(res.data.edges.length, 2)

    const byId = Object.fromEntries(res.data.nodes.map((n) => [n.id, n]))
    assert.equal(byId.char_lin.name, '林青')
    assert.equal(byId.char_lin.alias, '青衣客')
    assert.equal(byId.char_lin.birthYear, 1001)
    assert.deepEqual(byId.char_lin.tags, ['剑修', '主角'])
    assert.equal(byId.char_lin.relationCount, 2)
    assert.equal(byId.char_su.birthYear, 998)
    assert.deepEqual(byId.char_su.tags, ['机关', '谋士'])
    assert.equal(byId.char_su.relationCount, 1)
    assert.equal(byId.char_mo.birthYear, null)
    assert.equal(byId.char_mo.relationCount, 1)

    const edgeById = Object.fromEntries(res.data.edges.map((e) => [e.id, e]))
    assert.equal(edgeById.rel_1.from, 'char_lin')
    assert.equal(edgeById.rel_1.to, 'char_su')
    assert.equal(edgeById.rel_1.label, '挚友')
    assert.equal(edgeById.rel_1.affinity, 'ally')
    assert.equal(edgeById.rel_2.from, 'char_lin')
    assert.equal(edgeById.rel_2.to, 'char_mo')
    assert.equal(edgeById.rel_2.label, '宿敌')
    assert.equal(edgeById.rel_2.affinity, 'rival')
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('foreshadow.board tracks 4-stage lifecycle, syncs resolved status in record.save, and flags overdue/quote warnings', async () => {
  const tmpDir = makeTempDir()
  try {
    const service = createNovelService({ dataDir: path.join(tmpDir, 'lib') })
    const { data: { book } } = await service.dispatch({ action: 'book.create', args: { title: '伏笔棋局' } })
    const bookId = book.meta.id

    await service.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', volume: 1, order: 1, title: '第一章 铜镜', text: '古镜背面刻着残缺星纹。' } })
    await service.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_2', volume: 1, order: 2, title: '第二章 暗市', text: '黑袍人冷笑离去。' } })
    await service.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_3', volume: 1, order: 3, title: '第三章 破阵', text: '阵眼碎裂，真相浮现。' } })

    // 1. Planted + overdue (target ch_2 < latest ch_3) + valid quote
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'th_1',
        type: 'thread',
        title: '铜镜星纹',
        text: '指向星宫密道',
        source: 'ch_1',
        quote: '残缺星纹',
        fields: { status: 'planted', importance: 'core', targetChapter: 'ch_2' },
      },
    })
    // 2. Developing + unverified quote
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'th_2',
        type: 'thread',
        title: '黑袍身份',
        source: 'ch_2',
        quote: '不存在的台词',
        fields: { status: 'developing', targetChapter: 'ch_3' },
      },
    })
    // 3. Hinted -> later transitioned to resolved via fields.status
    const th3 = await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'th_3', type: 'thread', title: '阵眼钥匙', source: 'ch_1', fields: { status: 'hinted' } },
    })
    assert.equal(th3.data.record.resolved, false)

    // Transition th_3 to resolved via fields.status -> resolved boolean auto-syncs to true
    const th3Resolved = await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'th_3', fields: { status: 'resolved', revealChapter: 'ch_3' } },
    })
    assert.equal(th3Resolved.data.record.resolved, true)
    assert.equal(th3Resolved.data.record.fields.status, 'resolved')

    // Reopen th_3 via fields.status='hinted' -> resolved boolean auto-syncs to false
    const th3Reopened = await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'th_3', fields: { status: 'hinted' } },
    })
    assert.equal(th3Reopened.data.record.resolved, false)

    // 4. Resolved without revealChapter
    const th4 = await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'th_4', type: 'thread', title: '旧玉佩', resolved: true },
    })
    assert.equal(th4.data.record.fields.status, 'resolved')

    // Clearing targetChapter/revealChapter explicitly in fields must not fall back to stale goal/actual
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'th_clear', type: 'thread', title: '清除验证', goal: 'ch_1', actual: 'ch_2', fields: { status: 'planted', targetChapter: '', revealChapter: '' } },
    })

    const board = await service.dispatch({ action: 'foreshadow.board', args: { bookId } })
    assert.equal(board.ok, true)
    assert.deepEqual(board.data.stats, {
      total: 5,
      planted: 2,
      developing: 1,
      hinted: 1,
      resolved: 1,
      overdue: 1,
    })
    const clearedItem = board.data.items.find((i) => i.id === 'th_clear')
    assert.equal(clearedItem.targetChapter, null)
    assert.equal(clearedItem.revealChapter, null)
    assert.equal(clearedItem.overdue, false)
    assert.equal(board.data.columns.planted.find((i) => i.id === 'th_1').overdue, true)
    assert.equal(board.data.columns.planted.find((i) => i.id === 'th_1').importance, 'core')
    assert.equal(board.data.columns.planted.find((i) => i.id === 'th_1').sourceTitle, '第一章 铜镜')
    assert.equal(board.data.columns.planted.find((i) => i.id === 'th_1').targetTitle, '第二章 暗市')
    assert.equal(board.data.columns.developing[0].overdue, false)
    assert.ok(board.data.warnings.some((w) => w.code === 'OVERDUE_FORESHADOW' && w.recordId === 'th_1'))
    assert.ok(board.data.warnings.some((w) => w.code === 'UNVERIFIED_QUOTE' && w.recordId === 'th_2'))
    assert.ok(board.data.warnings.some((w) => w.code === 'RESOLVED_WITHOUT_REVEAL' && w.recordId === 'th_4'))

    // Clearing beat setup/goal/actual removes stale values from fields as well
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'beat_clr', type: 'beat', title: '清除节点', setup: 'ch_1', goal: 'ch_2', fields: { setup: 'ch_1', goal: 'ch_2' } },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'beat_clr', setup: '', goal: null },
    })
    const beatsAfterClear = await service.dispatch({ action: 'beats.board', args: { bookId } })
    const clearedBeat = beatsAfterClear.data.beats.find((b) => b.id === 'beat_clr')
    assert.equal(clearedBeat.setup, null)
    assert.equal(clearedBeat.goal, null)
    assert.equal(clearedBeat.status, 'unscheduled')
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('timeline.board orders chronologically, calculates participant ages, and detects pre-birth, causal inversion, and chronology paradoxes', async () => {
  const tmpDir = makeTempDir()
  try {
    const service = createNovelService({ dataDir: path.join(tmpDir, 'lib') })
    const { data: { book } } = await service.dispatch({ action: 'book.create', args: { title: '纪年录' } })
    const bookId = book.meta.id

    await service.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_1', volume: 1, order: 1, title: '第一章 初遇', text: '旧历1020年。' } })
    await service.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_2', volume: 1, order: 2, title: '第二章 倒流', text: '旧历1018年。' } })
    await service.dispatch({ action: 'chapter.save', args: { bookId, chapterId: 'ch_3', volume: 1, order: 3, title: '第三章 回忆', text: '闪回。' } })

    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'char_a', type: 'character', title: '沈砚', fields: { birthYear: 1000 } },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'char_b', type: 'character', title: '叶灵', fields: { birthYear: 1015 } },
    })

    // Event in 1010: char_a is 10, char_b is -5 (PRE_BIRTH paradox!), depends on ev_later (CAUSAL_INVERSION!)
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'ev_early',
        type: 'timeline',
        title: '北境立盟',
        order: 1,
        fields: {
          era: '旧历',
          year: 1010,
          dateLabel: '旧历1010年秋',
          location: '北境关',
          participants: ['char_a', 'char_b'],
          dependsOn: ['ev_ch1'],
        },
      },
    })
    // Story event record linked to ch_1 in year 1020
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'ev_ch1',
        type: 'event',
        title: '主城启程',
        source: 'ch_1',
        refs: ['char_a'],
        fields: { era: '新历', year: 1020 },
      },
    })
    // Non-flashback event linked to ch_2 in year 1018 (< ch_1's 1020 -> CHAPTER_CHRONOLOGY!)
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'ev_ch2',
        type: 'timeline',
        title: '驿站伏击',
        source: 'ch_2',
        fields: { era: '新历', year: 1018, flashback: false },
      },
    })
    // Flashback event linked to ch_3 in year 1005 (flashback=true -> NO CHAPTER_CHRONOLOGY!)
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'ev_flashback',
        type: 'timeline',
        title: '童年回忆',
        source: 'ch_3',
        fields: { era: '旧历', year: 1005, flashback: true, participants: ['char_a'] },
      },
    })
    // Undated event -> default era '未分纪元'
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'ev_undated', type: 'timeline', title: '传说起源' },
    })

    const board = await service.dispatch({ action: 'timeline.board', args: { bookId } })
    assert.equal(board.ok, true)
    assert.deepEqual(
      board.data.events.map((e) => e.id),
      ['ev_flashback', 'ev_early', 'ev_ch2', 'ev_ch1', 'ev_undated'],
    )
    assert.deepEqual(board.data.eras.map((e) => e.era), ['旧历', '新历', '未分纪元'])

    const earlyEv = board.data.events.find((e) => e.id === 'ev_early')
    const pA = earlyEv.participants.find((p) => p.id === 'char_a')
    const pB = earlyEv.participants.find((p) => p.id === 'char_b')
    assert.equal(pA.age, 10)
    assert.equal(pA.paradox, false)
    assert.equal(pB.age, -5)
    assert.equal(pB.paradox, true)

    assert.ok(board.data.warnings.some((w) => w.code === 'CHARACTER_PRE_BIRTH' && w.characterId === 'char_b'))
    assert.ok(board.data.warnings.some((w) => w.code === 'CAUSAL_INVERSION' && w.recordId === 'ev_early' && w.dependsOnId === 'ev_ch1'))
    assert.ok(board.data.warnings.some((w) => w.code === 'CHAPTER_CHRONOLOGY' && w.recordId === 'ev_ch2'))
    assert.equal(board.data.warnings.some((w) => w.code === 'CHAPTER_CHRONOLOGY' && w.recordId === 'ev_flashback'), false)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})

test('context.pack, multi-category review.run, review.saveFindings/resolveFinding/listFindings, and upgraded buildPromptSection', async () => {
  const tmpDir = makeTempDir()
  try {
    const dataDir = path.join(tmpDir, 'lib')
    const service = createNovelService({ dataDir })
    const { data: { book } } = await service.dispatch({
      action: 'book.create',
      args: { title: '沧溟纪', genre: '东方奇幻', summary: '灵脉复苏之谜' },
    })
    const bookId = book.meta.id

    await service.dispatch({
      action: 'chapter.save',
      args: {
        bookId,
        chapterId: 'ch_1',
        volume: 1,
        order: 1,
        title: '第一章 潮起',
        text: '顾长风忽然御剑飞升，禁海之中竟亮起白昼之火。',
      },
    })
    await service.dispatch({
      action: 'chapter.save',
      args: {
        bookId,
        chapterId: 'ch_2',
        volume: 1,
        order: 2,
        title: '第二章 潮落',
        text: '众人回到港口。',
      },
    })
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'rule_1',
        type: 'rule',
        title: '禁海铁律',
        text: '禁海不可御剑',
        fields: { contradictions: ['御剑飞升'] },
      },
    })
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'hist_1',
        type: 'history',
        title: '旧海纪元',
        text: '千年前沧溟封印',
        fields: { era: '上古', contradictions: ['白昼之火'] },
      },
    })
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'cult_1',
        type: 'culture',
        title: '海民礼俗',
        text: '敬畏潮汐',
        fields: { region: '东岸' },
      },
    })
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'fac_1',
        type: 'faction',
        title: '沧海阁',
        text: '严禁弟子私入港口',
        fields: { contradictions: ['回到港口'] },
      },
    })
    await service.dispatch({
      action: 'record.save',
      args: {
        bookId,
        id: 'style_1',
        type: 'style',
        title: '禁用词',
        fields: { ban: ['忽然'] },
      },
    })
    // Duplicate character names without alias + missing profile fields
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'char_1', type: 'character', title: '顾长风', fields: { birthYear: 950 } },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'char_2', type: 'character', title: '顾长风', fields: { birthYear: 960 } },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'tl_1', type: 'timeline', title: '海眼初开', source: 'ch_1', fields: { era: '初纪', year: 940, participants: ['char_1'] } },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'tl_2', type: 'timeline', title: '港口休整', source: 'ch_2', fields: { era: '初纪', year: 980, participants: ['char_1'] } },
    })
    await service.dispatch({
      action: 'record.save',
      args: { bookId, id: 'th_1', type: 'thread', title: '海眼密钥', source: 'ch_1', fields: { status: 'planted', targetChapter: 'ch_1' } },
    })
    await service.dispatch({
      action: 'memory.saveMd',
      args: { bookId, text: '- 禁海禁用一切御剑术' },
    })

    // 1. context.pack for continue & check
    const packContinue = await service.dispatch({
      action: 'context.pack',
      args: { bookId, chapterId: 'ch_1', task: 'continue', selection: '禁海之中竟亮起白昼之火。' },
    })
    assert.equal(packContinue.ok, true)
    assert.equal(packContinue.data.task, 'continue')
    assert.equal(packContinue.data.bookTitle, '沧溟纪')
    assert.equal(packContinue.data.chapter.id, 'ch_1')
    assert.equal(packContinue.data.characters.length, 2)
    assert.equal(packContinue.data.world.length, 4)
    assert.equal(packContinue.data.foreshadowing.length, 1)
    assert.equal(packContinue.data.timeline.length, 2)
    assert.equal(packContinue.data.styles.length, 1)
    assert.match(packContinue.data.prompt, new RegExp(bookId))
    assert.match(packContinue.data.prompt, /ch_1/)
    assert.match(packContinue.data.prompt, /白昼之火/)

    const packCheck = await service.dispatch({
      action: 'context.pack',
      args: { bookId, task: 'check' },
    })
    assert.equal(packCheck.ok, true)
    assert.equal(packCheck.data.chapter, null)
    assert.match(packCheck.data.prompt, /save_findings/)

    // 2. review.saveFindings + listFindings + resolveFinding + atomic disk persistence
    const savedFindings = await service.dispatch({
      action: 'review.saveFindings',
      args: {
        bookId,
        replaceOpen: true,
        findings: [
          {
            id: 'ai_f1',
            category: 'world',
            severity: 'error',
            code: 'AI_WORLD_BREACH',
            message: '第一章主角在禁海御剑，直接违背禁海铁律',
            suggestion: '改为借助潮汐木舟渡海',
            chapterId: 'ch_1',
            recordId: 'rule_1',
            quote: '御剑飞升',
          },
          {
            id: 'ai_f2',
            category: 'character',
            severity: 'warning',
            code: 'AI_OOC',
            message: '顾长风性格尚未展开',
            chapterId: 'ch_1',
          },
        ],
      },
    }, { kind: 'agent', requestId: 'req-ai-find-1' })
    assert.equal(savedFindings.ok, true)
    assert.equal(savedFindings.data.savedCount, 2)
    assert.equal(savedFindings.data.openCount, 2)

    const findingsFile = path.join(dataDir, 'books', bookId, 'ai_findings.json')
    assert.ok(fs.existsSync(findingsFile))

    const resolved = await service.dispatch({
      action: 'review.resolveFinding',
      args: { bookId, findingId: 'ai_f1', resolved: true },
    })
    assert.equal(resolved.ok, true)
    assert.equal(resolved.data.finding.resolved, true)
    assert.equal(resolved.data.openCount, 1)

    // replaceOpen keeps resolved ai_f1 and replaces open ai_f2
    const replaced = await service.dispatch({
      action: 'review.saveFindings',
      args: {
        bookId,
        replaceOpen: true,
        findings: [
          { id: 'ai_f3', category: 'plot', severity: 'info', message: '伏笔回收节奏偏快', chapterId: 'ch_2' },
        ],
      },
    })
    assert.equal(replaced.ok, true)
    assert.deepEqual(replaced.data.findings.map((f) => f.id).sort(), ['ai_f1', 'ai_f3'])
    assert.equal(replaced.data.openCount, 1)

    const openList = await service.dispatch({
      action: 'review.listFindings',
      args: { bookId, openOnly: true },
    })
    assert.equal(openList.ok, true)
    assert.deepEqual(openList.data.findings.map((f) => f.id), ['ai_f3'])

    // 3. Multi-category review.run covers ALL 5 categories + attaches aiFindings & summary
    const review = await service.dispatch({ action: 'review.run', args: { bookId } })
    assert.equal(review.ok, true)
    assert.ok(review.data.warnings.every((w) => w.id && w.category && w.code && w.severity && w.message))
    assert.ok(review.data.summary.byCategory.world >= 2)
    assert.ok(review.data.summary.byCategory.character >= 2)
    assert.ok(review.data.summary.byCategory.timeline >= 1)
    assert.ok(review.data.summary.byCategory.plot >= 2)
    assert.ok(review.data.summary.byCategory.style >= 1)
    assert.equal(review.data.summary.aiOpen, 1)
    assert.equal(review.data.aiFindings.length, 2)
    const codes = new Set(review.data.warnings.map((w) => w.code))
    assert.ok(codes.has('WORLD_CONTRADICTION'))
    assert.ok(review.data.warnings.some((w) => w.code === 'WORLD_CONTRADICTION' && w.recordId === 'fac_1'))
    assert.ok(codes.has('DUPLICATE_CHARACTER_NAME'))
    assert.ok(codes.has('CHARACTER_PROFILE_INCOMPLETE'))
    assert.ok(codes.has('CHARACTER_PRE_BIRTH'))
    assert.ok(codes.has('OVERDUE_FORESHADOW'))
    assert.ok(codes.has('BANNED_WORD'))

    // 4. buildPromptSection includes character count, open foreshadow count, timeline range, and NO raw chapter prose
    const promptSection = await service.buildPromptSection()
    assert.match(promptSection, /角色 2 人/)
    assert.match(promptSection, /未回收伏笔 1 条/)
    assert.match(promptSection, /940年 ~ 980年/)
    assert.doesNotMatch(promptSection, /禁海之中竟亮起白昼之火/)
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true })
  }
})
