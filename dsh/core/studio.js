import { randomBytes } from 'node:crypto'
import {
  DomainError,
  assertAuthorConfirm,
  assertSafeId,
  canonicalStringify,
  chapterSummary,
  checkSecrets,
  countWords,
  evaluateStyleRules,
  isAuthorConfirmed,
  isNonEmptyString,
  isPlainObject,
  runReview,
  sha256Hex,
  sortChapters,
} from './domain.js'

export const STUDIO_ACTIONS = Object.freeze([
  'reference.list',
  'reference.import',
  'reference.authorize',
  'reference.revoke',
  'reference.compare',
  'wizard.get',
  'wizard.generate',
  'wizard.save',
  'wizard.apply',
  'legacy.preview',
  'legacy.import',
  'legacy.extract',
  'style.globalList',
  'style.globalSave',
  'style.test',
  'short.plan',
  'short.generateSegment',
  'short.review',
  'short.export',
  'short.derive',
  'interview.ask',
  'interview.adopt',
  'interview.list',
])

const COMPARE_FOCUSES = new Set(['characters', 'pacing', 'structure'])
const INTERVIEW_ADOPT_TYPES = new Set(['outline', 'plan', 'note', 'scene'])

function uid(prefix) {
  return `${prefix}_${randomBytes(6).toString('hex')}`
}

function nowIso() {
  return new Date().toISOString()
}

function actorKind(actor) {
  return actor?.kind === 'agent' ? 'agent' : 'human'
}

function splitParagraphs(text) {
  return String(text || '')
    .split(/\r?\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, idx) => ({ index: idx + 1, text: p }))
}

function parseChineseOrArabicNum(raw) {
  if (!raw) return null
  const num = Number(raw)
  if (Number.isInteger(num) && num >= 1) return num
  const map = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
  let total = 0
  let current = 0
  for (const ch of String(raw)) {
    if (map[ch] !== undefined) {
      current = map[ch]
    } else if (ch === '十') {
      total += (current || 1) * 10
      current = 0
    } else if (ch === '百') {
      total += (current || 1) * 100
      current = 0
    } else if (ch === '千') {
      total += (current || 1) * 1000
      current = 0
    }
  }
  total += current
  return total >= 1 ? total : null
}

function parseLegacyManuscript(rawText) {
  const text = String(rawText || '').replace(/\r\n/g, '\n')
  if (!text.trim()) {
    throw new DomainError('INVALID', 'rawText must be non-empty')
  }
  const lines = text.split('\n')
  const volRe = /^\s*(?:第([一二两三四五六七八九十百千0-9]+)卷|Volume\s+(\d+))\s*(.*)$/i
  const chRe = /^\s*(?:第([一二两三四五六七八九十百千0-9]+)[章回节]|Chapter\s+(\d+))(?:\s*[:：\-—]?\s*(.*))?$/i

  const chapters = []
  let currentVolume = 1
  let currentOrder = 0
  let active = null
  let offset = 0

  const flush = (endOffset) => {
    if (!active) return
    const body = active.lines.join('\n').trim()
    chapters.push({
      index: chapters.length,
      volume: active.volume,
      order: active.order,
      title: active.title,
      startOffset: active.startOffset,
      endOffset,
      words: countWords(body),
      preview: body.slice(0, 120),
      text: body,
    })
    active = null
  }

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const lineStart = offset
    offset += line.length + 1

    const vMatch = line.match(volRe)
    if (vMatch) {
      flush(lineStart)
      const parsedVol = parseChineseOrArabicNum(vMatch[1] || vMatch[2])
      currentVolume = parsedVol || (currentVolume + 1)
      currentOrder = 0
      continue
    }

    const cMatch = line.match(chRe)
    if (cMatch) {
      flush(lineStart)
      const parsedOrd = parseChineseOrArabicNum(cMatch[1] || cMatch[2])
      currentOrder = parsedOrd || (currentOrder + 1)
      active = {
        volume: currentVolume,
        order: currentOrder,
        title: line.trim(),
        startOffset: lineStart,
        lines: [],
      }
      continue
    }

    if (!active) {
      if (!line.trim()) continue
      currentOrder += 1
      active = {
        volume: currentVolume,
        order: currentOrder,
        title: `第${currentOrder}章`,
        startOffset: lineStart,
        lines: [line],
      }
    } else {
      active.lines.push(line)
    }
  }
  flush(text.length)
  return chapters
}

function extractCandidatesFromChapter(chapter) {
  const paragraphs = splitParagraphs(chapter.text)
  const characters = []
  const rules = []
  const events = []
  const threads = []

  const charPatterns = [
    /(?:^|[，。！？；：、“”「」\s])([\u4e00-\u9fa5]{2,3}?)(?:冷声道|低声道|沉声道|冷笑道|说道|笑道|问道|叹道|道|目光|举剑|拔刀|起身)/g,
    /「([\u4e00-\u9fa5]{2,4})」/g,
  ]
  const stopWords = new Set(['这时', '此时', '忽然', '突然', '众人', '有人', '无人', '什么', '怎么', '自己', '这里', '那里', '大家', '他们', '她们', '我们', '你们', '不知', '只见', '原来', '如今'])

  for (const para of paragraphs) {
    // Characters: NEVER auto-merge same-name candidates across occurrences!
    const seenInPara = new Set()
    for (const re of charPatterns) {
      re.lastIndex = 0
      let match
      while ((match = re.exec(para.text)) !== null) {
        const name = match[1]
        if (!name || stopWords.has(name) || seenInPara.has(name)) continue
        seenInPara.add(name)
        characters.push({
          candidateId: uid('cand_chr'),
          type: 'character',
          title: name,
          text: para.text.slice(0, 140),
          sourceChapterId: chapter.id,
          paragraphIndex: para.index,
          quote: para.text.slice(0, 120),
          autoMerged: false,
        })
      }
    }

    // World rules / constraints
    if (/(?:规则|法则|禁忌|代价|定律|铁律|铁则|禁止|不得|禁术)/.test(para.text)) {
      rules.push({
        candidateId: uid('cand_rul'),
        type: 'rule',
        title: `规则线索（${chapter.title || chapter.id} · P${para.index}）`,
        text: para.text.slice(0, 180),
        sourceChapterId: chapter.id,
        paragraphIndex: para.index,
        quote: para.text.slice(0, 120),
      })
    }

    // Story events
    if (/(?:当年|大战|爆发|坠落|毁灭|登基|叛乱|失踪|事件|决战|那年|十年前|百年前)/.test(para.text)) {
      events.push({
        candidateId: uid('cand_evt'),
        type: 'event',
        title: `事件线索（${chapter.title || chapter.id} · P${para.index}）`,
        text: para.text.slice(0, 180),
        sourceChapterId: chapter.id,
        paragraphIndex: para.index,
        quote: para.text.slice(0, 120),
      })
    }

    // Unresolved threads / mysteries
    if (/(?:伏笔|谜团|秘密|线索|究竟|真相|隐藏|不知所踪|未解|暗藏|奇怪|为何)/.test(para.text)) {
      threads.push({
        candidateId: uid('cand_thr'),
        type: 'thread',
        title: `伏笔线索（${chapter.title || chapter.id} · P${para.index}）`,
        text: para.text.slice(0, 180),
        sourceChapterId: chapter.id,
        paragraphIndex: para.index,
        quote: para.text.slice(0, 120),
      })
    }
  }

  return { characters, rules, events, threads }
}

export function createStudioHandlers({
  store,
  requireBookExists,
  assembleBookView,
  syncLibraryEntry,
}) {
  // --- F14: Read-Only Reference Book Research ---
  async function handleReferenceList(args) {
    const index = await store.readReferenceIndex()
    const references = Object.values(index).sort((a, b) => String(b.importedAt || '').localeCompare(String(a.importedAt || '')))
    let authorizedRefIds = []
    if (isNonEmptyString(args.bookId)) {
      const bookId = assertSafeId(args.bookId.trim(), 'bookId')
      await requireBookExists(bookId)
      const auth = await store.readRefAuth(bookId)
      authorizedRefIds = auth.authorizedRefIds
    }
    return { references, authorizedRefIds }
  }

  async function handleReferenceImport(args) {
    if (!isNonEmptyString(args.title)) {
      throw new DomainError('INVALID', 'title must be a non-empty string')
    }
    if (!isNonEmptyString(args.content)) {
      throw new DomainError('INVALID', 'content must be a non-empty string')
    }
    checkSecrets({ title: args.title, content: args.content, source: args.source }, 'SECRET')
    const paragraphs = splitParagraphs(args.content)
    if (paragraphs.length === 0) {
      throw new DomainError('INVALID', 'content must contain at least one non-empty paragraph')
    }

    return store.withLibraryLock(async () => {
      const id = isNonEmptyString(args.id) ? assertSafeId(args.id.trim(), 'id') : uid('ref')
      const index = await store.readReferenceIndex()
      if (index[id]) {
        throw new DomainError('CONFLICT', `Reference already exists (references are read-only): ${id}`)
      }
      const now = nowIso()
      const ref = {
        id,
        title: args.title.trim(),
        source: isNonEmptyString(args.source) ? args.source.trim() : '',
        author: isNonEmptyString(args.author) ? args.author.trim() : '',
        readOnly: true,
        words: countWords(args.content),
        paragraphCount: paragraphs.length,
        paragraphs,
        importedAt: now,
      }
      await store.writeReference(ref)
      index[id] = {
        id: ref.id,
        title: ref.title,
        source: ref.source,
        author: ref.author,
        readOnly: true,
        words: ref.words,
        paragraphCount: ref.paragraphCount,
        importedAt: now,
      }
      await store.writeReferenceIndex(index)
      return { reference: index[id] }
    })
  }

  async function handleReferenceAuthorize(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to authorize reference books for cross-book research')
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (!Array.isArray(args.refIds) || args.refIds.length === 0) {
      throw new DomainError('INVALID', 'refIds must be a non-empty array')
    }
    const refIds = [...new Set(args.refIds.map((r) => assertSafeId(String(r), 'refId')))]
    const index = await store.readReferenceIndex()
    for (const refId of refIds) {
      if (!index[refId]) throw new DomainError('NOT_FOUND', `Reference not found: ${refId}`)
    }
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const auth = await store.readRefAuth(bookId)
      const set = new Set([...auth.authorizedRefIds, ...refIds])
      auth.authorizedRefIds = [...set]
      await store.writeRefAuth(bookId, auth)
      return { bookId, authorizedRefIds: auth.authorizedRefIds }
    })
  }

  async function handleReferenceRevoke(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to revoke reference book authorization')
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (!Array.isArray(args.refIds) || args.refIds.length === 0) {
      throw new DomainError('INVALID', 'refIds must be a non-empty array')
    }
    const revokeSet = new Set(args.refIds.map((r) => assertSafeId(String(r), 'refId')))
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const auth = await store.readRefAuth(bookId)
      auth.authorizedRefIds = auth.authorizedRefIds.filter((id) => !revokeSet.has(id))
      // Clear cached research and notes referencing revoked reference books!
      auth.notes = (auth.notes || []).filter((n) => !revokeSet.has(n.refId))
      const nextCache = {}
      for (const [k, v] of Object.entries(auth.cache || {})) {
        const usedRefs = Array.isArray(v?.refIds) ? v.refIds : []
        if (!usedRefs.some((id) => revokeSet.has(id))) {
          nextCache[k] = v
        }
      }
      auth.cache = nextCache
      await store.writeRefAuth(bookId, auth)
      return {
        bookId,
        authorizedRefIds: auth.authorizedRefIds,
        cacheCleared: true,
        remainingCachedEntries: Object.keys(nextCache).length,
        remainingNotes: auth.notes.length,
      }
    })
  }

  async function handleReferenceCompare(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (!Array.isArray(args.refIds) || args.refIds.length === 0) {
      throw new DomainError('INVALID', 'refIds must be a non-empty array of authorized reference IDs')
    }
    const focus = isNonEmptyString(args.focus) ? args.focus.trim() : 'structure'
    if (!COMPARE_FOCUSES.has(focus)) {
      throw new DomainError('INVALID', `focus must be characters, pacing, or structure (got ${String(args.focus)})`)
    }
    const keyword = isNonEmptyString(args.keyword) ? args.keyword.trim() : ''
    const refIds = [...new Set(args.refIds.map((r) => assertSafeId(String(r), 'refId')))]

    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const auth = await store.readRefAuth(bookId)
      const allowedSet = new Set(auth.authorizedRefIds)
      for (const refId of refIds) {
        if (!allowedSet.has(refId)) {
          throw new DomainError('DENIED', `Reference "${refId}" is not authorized for book "${bookId}"`)
        }
      }

      const focusTerms = {
        characters: ['人物', '角色', '主角', '动机', '性格', '关系', '说道', '笑道', '心想'],
        pacing: ['节奏', '冲突', '转折', '悬念', '突然', '高潮', '危机', '反转'],
        structure: ['卷', '章', '开篇', '结局', '铺垫', '回收', '主线', '支线'],
      }[focus]

      const notes = []
      const comparison = []

      for (const refId of refIds) {
        const ref = await store.readReference(refId)
        if (!ref) throw new DomainError('NOT_FOUND', `Reference not found: ${refId}`)

        const matchedParagraphs = ref.paragraphs.filter((p) => {
          if (keyword && p.text.toLowerCase().includes(keyword.toLowerCase())) return true
          if (!keyword && focusTerms.some((t) => p.text.includes(t))) return true
          return false
        })
        const picks = (matchedParagraphs.length > 0 ? matchedParagraphs : ref.paragraphs.slice(0, 2)).slice(0, 5)

        for (const p of picks) {
          notes.push({
            id: uid('rnote'),
            refId: ref.id,
            refTitle: ref.title,
            focus,
            paragraphIndex: p.index,
            excerpt: p.text.slice(0, 160),
            analysis: `《${ref.title}》第 ${p.index} 段（${focus} 参考观察，仅作研究笔记，未写入正式设定）`,
          })
        }

        comparison.push({
          refId: ref.id,
          title: ref.title,
          words: ref.words,
          paragraphCount: ref.paragraphCount,
          matchedCount: matchedParagraphs.length,
          avgParagraphWords: ref.paragraphCount > 0 ? Math.round(ref.words / ref.paragraphCount) : 0,
        })
      }

      const cacheKey = sha256Hex(canonicalStringify({ refIds: [...refIds].sort(), focus, keyword })).slice(0, 16)
      const result = {
        bookId,
        focus,
        refIds,
        keyword: keyword || null,
        notes,
        comparison,
        separatedFromOfficial: true,
        generatedAt: nowIso(),
      }
      auth.cache[cacheKey] = result
      auth.notes = [...notes, ...(auth.notes || [])].slice(0, 100)
      await store.writeRefAuth(bookId, auth)
      return result
    })
  }

  // --- F18: Opening Wizard ---
  async function handleWizardGet(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const saved = await store.readWizard(bookId)
    return {
      wizard: saved || {
        bookId,
        mode: 'guided',
        inspiration: '',
        genre: '',
        manualEdits: {},
        pitches: [],
        selectedIndex: null,
        externalTrendData: false,
        appliedAt: null,
      },
    }
  }

  async function handleWizardGenerate(args) {
    if (!isNonEmptyString(args.inspiration)) {
      throw new DomainError('INVALID', 'inspiration must be a non-empty string')
    }
    const inspiration = args.inspiration.trim()
    const genre = isNonEmptyString(args.genre) ? args.genre.trim() : '长篇小说'
    const mode = args.mode === 'free' ? 'free' : 'guided'
    const refIds = Array.isArray(args.refIds) ? [...new Set(args.refIds.map((r) => assertSafeId(String(r), 'refId')))] : []

    let refCitations = []
    if (isNonEmptyString(args.bookId)) {
      const bookId = assertSafeId(args.bookId.trim(), 'bookId')
      await requireBookExists(bookId)
      if (refIds.length > 0) {
        const auth = await store.readRefAuth(bookId)
        const allowed = new Set(auth.authorizedRefIds)
        for (const rId of refIds) {
          if (!allowed.has(rId)) {
            throw new DomainError('DENIED', `Reference "${rId}" is not authorized for book "${bookId}"`)
          }
          const ref = await store.readReference(rId)
          if (ref) {
            refCitations.push({ refId: ref.id, title: ref.title, excerpt: ref.paragraphs[0]?.text?.slice(0, 80) || '' })
          }
        }
      }
    } else if (refIds.length > 0) {
      throw new DomainError('INVALID', 'bookId is required when passing authorized refIds')
    }

    const corePhrase = inspiration.slice(0, 18)
    const refNote = refCitations.length > 0
      ? `（参考研究：${refCitations.map((r) => `《${r.title}》`).join('、')}）`
      : ''

    const pitches = [
      {
        index: 0,
        title: `${corePhrase}·破局录`,
        coreConflict: `主角围绕「${inspiration}」被卷入层层反转的棋局，必须在代价与底线间抉择。`,
        targetAudience: `偏好强冲突与严密伏笔的${genre}读者`,
        hook: `开篇即抛出不可逆转的异变事件，三章内完成核心立意落地。${refNote}`,
        tone: '凌厉紧凑',
        basedOnRefs: refCitations.map((r) => r.refId),
      },
      {
        index: 1,
        title: `${corePhrase}·长夜志`,
        coreConflict: `在秩序崩塌与旧约复苏的夹缝中，围绕「${inspiration}」展开群像命运交织。`,
        targetAudience: `偏好厚重世界观与人物成长弧光的${genre}读者`,
        hook: `双线并进：一条明线追索真相，一条暗线揭开百年隐秘。${refNote}`,
        tone: '沉郁厚重',
        basedOnRefs: refCitations.map((r) => r.refId),
      },
      {
        index: 2,
        title: `${corePhrase}·逆旅传`,
        coreConflict: `原本置身事外的边缘人物因「${inspiration}」获得反制筹码，以弱胜强改写规则。`,
        targetAudience: `偏好快节奏爽点与智斗破局的${genre}读者`,
        hook: `每卷设立明确阶段目标与兑现节点，持续强化预期与反转。${refNote}`,
        tone: '明快锐利',
        basedOnRefs: refCitations.map((r) => r.refId),
      },
    ]

    const now = nowIso()
    if (!isNonEmptyString(args.bookId)) {
      return {
        wizard: {
          bookId: null,
          mode,
          inspiration,
          genre,
          manualEdits: {},
          pitches,
          selectedIndex: null,
          externalTrendData: false,
          trendNotice: '无外部市场热度数据，方案仅依据输入灵感与已授权研究笔记生成。',
          updatedAt: now,
        },
      }
    }

    const bookId = assertSafeId(args.bookId.trim(), 'bookId')
    return store.withBookLock(bookId, async () => {
      const existing = await store.readWizard(bookId)
      const wizard = {
        bookId,
        mode,
        inspiration,
        genre,
        manualEdits: isPlainObject(existing?.manualEdits) ? existing.manualEdits : {},
        pitches,
        selectedIndex: null,
        externalTrendData: false,
        trendNotice: '无外部市场热度数据，方案仅依据输入灵感与已授权研究笔记生成。',
        appliedAt: existing?.appliedAt ?? null,
        updatedAt: now,
      }
      await store.writeWizard(bookId, wizard)
      return { wizard }
    })
  }

  async function handleWizardSave(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const existing = (await store.readWizard(bookId)) || {
        bookId,
        mode: 'guided',
        inspiration: '',
        genre: '',
        manualEdits: {},
        pitches: [],
        selectedIndex: null,
        externalTrendData: false,
        appliedAt: null,
      }
      if (args.mode !== undefined && !['guided', 'free'].includes(args.mode)) {
        throw new DomainError('INVALID', 'mode must be guided or free')
      }
      const nextManualEdits = isPlainObject(args.manualEdits)
        ? { ...(existing.manualEdits || {}), ...args.manualEdits }
        : (existing.manualEdits || {})

      const wizard = {
        ...existing,
        mode: args.mode ?? existing.mode,
        inspiration: args.inspiration !== undefined ? String(args.inspiration) : existing.inspiration,
        genre: args.genre !== undefined ? String(args.genre) : existing.genre,
        manualEdits: nextManualEdits,
        pitches: Array.isArray(args.pitches) ? args.pitches : existing.pitches,
        selectedIndex: args.selectedIndex !== undefined ? args.selectedIndex : existing.selectedIndex,
        externalTrendData: false,
        updatedAt: nowIso(),
      }
      await store.writeWizard(bookId, wizard)
      return { wizard }
    })
  }

  async function handleWizardApply(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (!Number.isInteger(args.pitchIndex) || args.pitchIndex < 0) {
      throw new DomainError('INVALID', 'pitchIndex must be a non-negative integer')
    }
    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const wizard = await store.readWizard(bookId)
      if (!wizard || !Array.isArray(wizard.pitches) || !wizard.pitches[args.pitchIndex]) {
        throw new DomainError('NOT_FOUND', `Wizard pitch index ${args.pitchIndex} not found`)
      }
      const chosen = wizard.pitches[args.pitchIndex]
      const edits = isPlainObject(wizard.manualEdits) ? wizard.manualEdits : {}
      const finalTitle = isNonEmptyString(edits.title) ? edits.title.trim() : chosen.title
      const finalConflict = isNonEmptyString(edits.coreConflict) ? edits.coreConflict.trim() : chosen.coreConflict
      const finalAudience = isNonEmptyString(edits.targetAudience) ? edits.targetAudience.trim() : chosen.targetAudience
      const finalHook = isNonEmptyString(edits.hook) ? edits.hook.trim() : chosen.hook

      const recordsMap = await store.readRecords(bookId)
      const now = nowIso()
      const who = actorKind(actor)
      const confirmed = isAuthorConfirmed(actor)

      const briefId = 'brief_wizard'
      const ideaId = 'idea_wizard'
      const briefRec = {
        id: briefId,
        type: 'brief',
        title: `立项：${finalTitle}`,
        text: `目标读者：${finalAudience}\n核心冲突：${finalConflict}`,
        fields: {
          genre: wizard.genre,
          targetAudience: finalAudience,
          coreConflict: finalConflict,
          suggestion: !confirmed,
          ...(confirmed ? { confirmedAt: now, confirmedBy: 'human' } : {}),
        },
        refs: [],
        source: null,
        quote: null,
        enabled: true,
        resolved: false,
        revision: (recordsMap[briefId]?.revision ?? 0) + 1,
        createdAt: recordsMap[briefId]?.createdAt || now,
        updatedAt: now,
        updatedBy: who,
      }
      const ideaRec = {
        id: ideaId,
        type: 'idea',
        title: `核心卖点：${finalTitle}`,
        text: finalHook,
        fields: {
          tone: chosen.tone,
          pitchIndex: args.pitchIndex,
          suggestion: !confirmed,
        },
        refs: [briefId],
        source: null,
        quote: null,
        enabled: true,
        resolved: false,
        revision: (recordsMap[ideaId]?.revision ?? 0) + 1,
        createdAt: recordsMap[ideaId]?.createdAt || now,
        updatedAt: now,
        updatedBy: who,
      }
      recordsMap[briefId] = briefRec
      recordsMap[ideaId] = ideaRec
      await store.writeRecords(bookId, recordsMap)

      wizard.selectedIndex = args.pitchIndex
      wizard.appliedAt = now
      wizard.updatedAt = now
      await store.writeWizard(bookId, wizard)

      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      const chapterIndex = await store.readChapterIndex(bookId)
      await syncLibraryEntry(bookId, state, chapterIndex)

      return { wizard, appliedPitch: chosen, records: [briefRec, ideaRec] }
    })
  }

  // --- F19: Legacy Manuscript Import & Extraction ---
  async function handleLegacyPreview(args) {
    const chapters = parseLegacyManuscript(args.rawText)
    return {
      chapters,
      totalChapters: chapters.length,
      totalWords: chapters.reduce((sum, c) => sum + c.words, 0),
    }
  }

  async function handleLegacyImport(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (!Array.isArray(args.chapters) || args.chapters.length === 0) {
      throw new DomainError('INVALID', 'chapters must be a non-empty array')
    }
    const jobId = isNonEmptyString(args.jobId) ? assertSafeId(args.jobId.trim(), 'jobId') : uid('leg')

    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const jobs = await store.readLegacyJobs(bookId)
      const job = jobs[jobId] || { jobId, importedKeys: {}, createdAt: nowIso() }
      const chapterIndex = await store.readChapterIndex(bookId)
      const now = nowIso()
      const who = actorKind(actor)

      let importedCount = 0
      let skippedCount = 0
      const resultChapters = []

      for (let i = 0; i < args.chapters.length; i += 1) {
        const raw = args.chapters[i]
        if (!isPlainObject(raw)) throw new DomainError('INVALID', `chapters[${i}] must be an object`)
        const volume = Number.isInteger(raw.volume) && raw.volume >= 1 ? raw.volume : 1
        const order = Number.isInteger(raw.order) && raw.order >= 1 ? raw.order : (i + 1)
        const title = isNonEmptyString(raw.title) ? raw.title.trim() : `第${order}章`
        const text = typeof raw.text === 'string' ? raw.text : ''
        const key = raw.key
          ? String(raw.key)
          : `${volume}:${order}:${sha256Hex(`${title}\n${text}`).slice(0, 16)}`

        if (job.importedKeys[key]) {
          skippedCount += 1
          const existing = await store.readChapter(bookId, job.importedKeys[key])
          if (existing) resultChapters.push(chapterSummary(existing))
          continue
        }

        const chId = isNonEmptyString(raw.id) ? assertSafeId(raw.id.trim(), `chapters[${i}].id`) : uid('ch')
        const chapter = {
          id: chId,
          title,
          volume,
          order,
          text,
          summary: typeof raw.summary === 'string' ? raw.summary : '',
          notes: typeof raw.notes === 'string' ? raw.notes : '',
          locked: false,
          protectedSpans: [],
          revision: 1,
          createdAt: now,
          updatedAt: now,
          updatedBy: who,
          deletedAt: null,
        }
        await store.writeChapter(bookId, chapter)
        chapterIndex[chId] = chapterSummary(chapter)
        job.importedKeys[key] = chId
        importedCount += 1
        resultChapters.push(chapterSummary(chapter))
      }

      job.updatedAt = now
      jobs[jobId] = job
      await store.writeLegacyJobs(bookId, jobs)

      if (importedCount > 0) {
        await store.writeChapterIndex(bookId, chapterIndex)
        state.revision = (state.revision ?? 0) + 1
        state.updatedAt = now
        state.meta.updatedAt = now
        await store.writeBookState(bookId, state)
        await syncLibraryEntry(bookId, state, chapterIndex)
      }

      return { jobId, importedCount, skippedCount, chapters: resultChapters }
    })
  }

  async function handleLegacyExtract(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const allChapters = sortChapters((await store.readAllChapters(bookId)).filter((c) => !c.deletedAt))
    let targetChapters = allChapters
    if (Array.isArray(args.chapterIds) && args.chapterIds.length > 0) {
      const idSet = new Set(args.chapterIds.map((id) => assertSafeId(String(id), 'chapterId')))
      targetChapters = allChapters.filter((c) => idSet.has(c.id))
      if (targetChapters.length === 0) {
        throw new DomainError('NOT_FOUND', 'No matching active chapters found for extraction')
      }
    }

    const combined = { characters: [], rules: [], events: [], threads: [] }
    for (const ch of targetChapters) {
      const extracted = extractCandidatesFromChapter(ch)
      combined.characters.push(...extracted.characters)
      combined.rules.push(...extracted.rules)
      combined.events.push(...extracted.events)
      combined.threads.push(...extracted.threads)
    }

    return {
      bookId,
      chapterIds: targetChapters.map((c) => c.id),
      candidates: combined,
      autoMerged: false,
      total: combined.characters.length + combined.rules.length + combined.events.length + combined.threads.length,
    }
  }

  // --- F23: Enhanced Style Rules & Scenario Tester ---
  async function handleStyleGlobalList() {
    const rules = await store.readGlobalStyles()
    return { rules }
  }

  async function handleStyleGlobalSave(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to save a global style rule')
    if (!isNonEmptyString(args.title)) {
      throw new DomainError('INVALID', 'title must be a non-empty string')
    }
    checkSecrets(args, 'SECRET')

    return store.withLibraryLock(async () => {
      const rules = await store.readGlobalStyles()
      let id
      if (isNonEmptyString(args.id)) {
        const rawId = args.id.trim()
        id = assertSafeId(rawId.startsWith('global:') ? rawId : `global:${rawId}`, 'id')
      } else {
        id = `global:${uid('sty')}`
      }
      const idx = rules.findIndex((r) => r.id === id)
      const existing = idx >= 0 ? rules[idx] : null
      const now = nowIso()

      const extraFields = {}
      for (const k of ['ban', 'bannedWords', 'preferences', 'contradictions', 'scene', 'replacements']) {
        if (args[k] !== undefined) extraFields[k] = args[k]
      }
      const rule = {
        id,
        type: 'style',
        scope: 'global',
        title: args.title.trim(),
        text: typeof args.text === 'string' ? args.text : (existing?.text ?? ''),
        fields: {
          ...(isPlainObject(existing?.fields) ? existing.fields : {}),
          ...extraFields,
          ...(isPlainObject(args.fields) ? args.fields : {}),
        },
        enabled: args.enabled !== undefined ? Boolean(args.enabled) : (existing?.enabled ?? true),
        revision: (existing?.revision ?? 0) + 1,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
        updatedBy: 'human',
      }
      if (idx >= 0) rules[idx] = rule
      else rules.push(rule)
      await store.writeGlobalStyles(rules)
      return { rule, rules }
    })
  }

  async function handleStyleTest(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (typeof args.text !== 'string') {
      throw new DomainError('INVALID', 'text must be a string')
    }
    await requireBookExists(bookId)
    const [globalStyles, recordsMap] = await Promise.all([
      store.readGlobalStyles(),
      store.readRecords(bookId),
    ])
    const bookStyles = Object.values(recordsMap).filter((r) => r.type === 'style')
    const rules = [...globalStyles, ...bookStyles]
    if (isPlainObject(args.draftRule)) {
      rules.push({
        id: args.draftRule.id || 'draft_rule_preview',
        type: 'style',
        scope: args.draftRule.scope || 'preview',
        title: args.draftRule.title || '试测规则',
        text: args.draftRule.text || '',
        source: args.draftRule.source || null,
        fields: {
          ...(isPlainObject(args.draftRule.fields) ? args.draftRule.fields : {}),
          ...(args.draftRule.ban !== undefined ? { ban: args.draftRule.ban } : {}),
          ...(args.draftRule.preferences !== undefined ? { preferences: args.draftRule.preferences } : {}),
          ...(args.draftRule.replacements !== undefined ? { replacements: args.draftRule.replacements } : {}),
          ...(args.draftRule.scene !== undefined ? { scene: args.draftRule.scene } : {}),
        },
        enabled: args.draftRule.enabled !== false,
        revision: 0,
      })
    }

    const evaluation = evaluateStyleRules({
      text: args.text,
      rules,
      chapterId: isNonEmptyString(args.chapterId) ? args.chapterId.trim() : null,
      scene: isNonEmptyString(args.scene) ? args.scene.trim() : null,
    })
    return { bookId, ...evaluation }
  }

  // --- F25: Short Story & Long-Novel Derivation ---
  async function handleShortPlan(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (args.confirm === true) {
      assertAuthorConfirm(actor, 'Author confirmation required to confirm short story plan')
    }

    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const existing = await store.readShort(bookId)

      const targetWords = args.targetWords !== undefined
        ? Number(args.targetWords)
        : (existing?.targetWords ?? 3000)
      if (!Number.isInteger(targetWords) || targetWords < 100) {
        throw new DomainError('INVALID', 'targetWords must be an integer >= 100')
      }

      const ending = args.ending !== undefined
        ? String(args.ending).trim()
        : (existing?.ending ?? '')

      let segments
      if (args.segments !== undefined) {
        if (Number.isInteger(args.segments) && args.segments >= 1) {
          const perSeg = Math.max(100, Math.round(targetWords / args.segments))
          segments = Array.from({ length: args.segments }, (_, i) => ({
            index: i,
            title: existing?.segments?.[i]?.title || `段落 ${i + 1}`,
            goal: existing?.segments?.[i]?.goal || '',
            targetWords: perSeg,
            text: existing?.segments?.[i]?.text || '',
            words: existing?.segments?.[i]?.words || 0,
            status: existing?.segments?.[i]?.text ? 'drafted' : 'pending',
          }))
        } else if (Array.isArray(args.segments) && args.segments.length > 0) {
          segments = args.segments.map((s, i) => {
            const prev = existing?.segments?.[i]
            return {
              index: i,
              title: isNonEmptyString(s?.title) ? s.title.trim() : `段落 ${i + 1}`,
              goal: typeof s?.goal === 'string' ? s.goal.trim() : '',
              targetWords: Number.isInteger(s?.targetWords) && s.targetWords > 0
                ? s.targetWords
                : Math.max(100, Math.round(targetWords / args.segments.length)),
              text: prev?.text || '',
              words: prev?.words || 0,
              status: prev?.text ? 'drafted' : 'pending',
            }
          })
        } else {
          throw new DomainError('INVALID', 'segments must be a positive integer or non-empty array')
        }
      } else {
        segments = existing?.segments || [
          { index: 0, title: '起', goal: '铺开设定与冲突', targetWords: Math.round(targetWords / 3), text: '', words: 0, status: 'pending' },
          { index: 1, title: '承转', goal: '冲突升级与反转', targetWords: Math.round(targetWords / 3), text: '', words: 0, status: 'pending' },
          { index: 2, title: '合', goal: '高潮兑现与收束', targetWords: Math.round(targetWords / 3), text: '', words: 0, status: 'pending' },
        ]
      }

      const planChanged = Boolean(
        existing
        && (existing.targetWords !== targetWords
          || existing.ending !== ending
          || existing.segments.length !== segments.length),
      )

      const now = nowIso()
      let confirmed = existing?.confirmed ?? false
      if (planChanged) {
        confirmed = false
      }
      if (args.confirm === true) {
        confirmed = true
      } else if (args.confirm === false) {
        confirmed = false
      }

      const plan = {
        bookId,
        targetWords,
        ending,
        segments,
        confirmed,
        confirmedAt: confirmed ? (existing?.confirmedAt && !planChanged ? existing.confirmedAt : now) : null,
        planVersion: (existing?.planVersion ?? 0) + 1,
        updatedAt: now,
      }
      await store.writeShort(bookId, plan)
      return { plan }
    })
  }

  async function handleShortGenerateSegment(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (!Number.isInteger(args.segmentIndex) || args.segmentIndex < 0) {
      throw new DomainError('INVALID', 'segmentIndex must be a non-negative integer')
    }
    if (!isNonEmptyString(args.text)) {
      throw new DomainError('EMPTY', 'Segment text must be non-empty')
    }
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const plan = await store.readShort(bookId)
      if (!plan) throw new DomainError('NOT_FOUND', 'Short story plan not initialized; call short.plan first')
      if (!plan.confirmed) {
        throw new DomainError('PLAN_UNCONFIRMED', 'Short story plan must be confirmed by the author before generating segments')
      }
      if (!plan.segments[args.segmentIndex]) {
        throw new DomainError('NOT_FOUND', `Segment index out of range: ${args.segmentIndex}`)
      }
      const cleanText = String(args.text).trim()
      const seg = {
        ...plan.segments[args.segmentIndex],
        text: cleanText,
        words: countWords(cleanText),
        status: 'drafted',
        updatedAt: nowIso(),
      }
      plan.segments[args.segmentIndex] = seg
      plan.updatedAt = nowIso()
      await store.writeShort(bookId, plan)
      return { segment: seg, plan }
    })
  }

  async function handleShortReview(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const [plan, recordsMap, globalStyles] = await Promise.all([
      store.readShort(bookId),
      store.readRecords(bookId),
      store.readGlobalStyles(),
    ])
    if (!plan) throw new DomainError('NOT_FOUND', 'Short story plan not initialized')

    const missingSegments = plan.segments.filter((s) => !isNonEmptyString(s.text)).map((s) => s.index)
    const continuousText = plan.segments.map((s) => String(s.text || '').trim()).filter(Boolean).join('\n\n')
    const totalWords = countWords(continuousText)
    const review = runReview({
      chapters: [{ id: 'short_full', title: '短篇全稿', volume: 1, order: 1, text: continuousText, deletedAt: null }],
      records: Object.values(recordsMap),
      globalStyles,
    })

    return {
      bookId,
      confirmed: plan.confirmed,
      totalWords,
      targetWords: plan.targetWords,
      variance: totalWords - plan.targetWords,
      missingSegments,
      review,
      readyToExport: plan.confirmed && missingSegments.length === 0,
    }
  }

  async function handleShortExport(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const format = args.format === 'md' ? 'md' : 'txt'
    const { state } = await requireBookExists(bookId)
    const plan = await store.readShort(bookId)
    if (!plan) throw new DomainError('NOT_FOUND', 'Short story plan not initialized')

    // Continuous prose with ZERO internal segment numbers or markers!
    const parts = plan.segments.map((s) => String(s.text || '').trim()).filter(Boolean)
    const body = parts.join('\n\n')
    const text = format === 'md' && state.meta?.title ? `# ${state.meta.title}\n\n${body}` : body
    return {
      bookId,
      format,
      text,
      words: countWords(body),
      segmentCount: parts.length,
    }
  }

  async function handleShortDerive(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to derive a new long novel from a short story')
    const bookId = assertSafeId(args.bookId, 'bookId')
    if (!isNonEmptyString(args.newTitle)) {
      throw new DomainError('INVALID', 'newTitle must be a non-empty string')
    }

    const { state: sourceState } = await requireBookExists(bookId)
    const [sourceRecordsMap, sourceShort] = await Promise.all([
      store.readRecords(bookId),
      store.readShort(bookId),
    ])

    const newBookId = await store.withLibraryLock(async () => {
      const id = uid('bk')
      const now = nowIso()
      const meta = {
        id,
        title: args.newTitle.trim(),
        genre: isNonEmptyString(args.genre) ? args.genre.trim() : (sourceState.meta.genre || ''),
        summary: sourceState.meta.summary || `衍生自短篇《${sourceState.meta.title}》`,
        derivedFromBookId: bookId,
        createdAt: now,
        updatedAt: now,
      }
      const newState = { meta, revision: 1, memoryRevision: 0, updatedAt: now }
      await store.writeBookState(id, newState)
      await store.writeMemoryMd(id, sourceShort?.ending ? `# 衍生原作参考\n- 原短篇：《${sourceState.meta.title}》（${bookId}）\n- 原定结局：${sourceShort.ending}\n` : '')
      await store.writeChapterIndex(id, {})

      // Copy characters, world, outlines, and brief into new book WITHOUT touching original short story!
      const carryTypes = new Set(['brief', 'idea', 'rule', 'place', 'faction', 'ability', 'history', 'culture', 'character', 'relation', 'volume', 'outline', 'scene', 'plan'])
      const newRecords = {}
      for (const rec of Object.values(sourceRecordsMap)) {
        if (!carryTypes.has(rec.type)) continue
        newRecords[rec.id] = {
          ...structuredClone(rec),
          fields: {
            ...(isPlainObject(rec.fields) ? rec.fields : {}),
            derivedFromBookId: bookId,
          },
          revision: 1,
          createdAt: now,
          updatedAt: now,
        }
      }
      await store.writeRecords(id, newRecords)

      const lib = await store.readLibrary()
      lib.books[id] = { ...meta, chapters: 0, words: 0, revision: 1 }
      await store.writeLibrary(lib)
      return id
    })

    const book = await assembleBookView(newBookId)
    return { book, sourceBookId: bookId }
  }

  // --- F27: Character Interview (Timepoint & Secret Gated) ---
  async function handleInterviewAsk(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const characterId = assertSafeId(args.characterId, 'characterId')
    if (!isNonEmptyString(args.question)) {
      throw new DomainError('INVALID', 'question must be a non-empty string')
    }

    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      const [allChapters, recordsMap, turns] = await Promise.all([
        store.readAllChapters(bookId),
        store.readRecords(bookId),
        store.readInterviews(bookId),
      ])
      const character = recordsMap[characterId]
      if (!character || character.type !== 'character') {
        throw new DomainError('NOT_FOUND', `Character not found: ${characterId}`)
      }

      const activeChapters = sortChapters(allChapters.filter((c) => !c.deletedAt))
      const chapterPos = new Map(activeChapters.map((c, idx) => [c.id, idx]))

      let chapterId = null
      let maxChapterPos = Infinity
      if (isNonEmptyString(args.chapterId)) {
        chapterId = assertSafeId(args.chapterId.trim(), 'chapterId')
        if (!chapterPos.has(chapterId)) {
          throw new DomainError('NOT_FOUND', `Active chapter not found: ${chapterId}`)
        }
        maxChapterPos = chapterPos.get(chapterId)
      }

      const timelineYear = args.timelineYear !== undefined && args.timelineYear !== null && args.timelineYear !== ''
        ? Number(args.timelineYear)
        : null
      if (timelineYear !== null && !Number.isFinite(timelineYear)) {
        throw new DomainError('INVALID', 'timelineYear must be a finite number')
      }

      const knownRecords = []
      const excludedIds = []

      for (const rec of Object.values(recordsMap)) {
        if (rec.id === characterId) continue
        const fields = isPlainObject(rec.fields) ? rec.fields : {}

        // Secret gate: exclude secret records unless explicitly known by this character!
        if (fields.secret === true) {
          const knownBy = Array.isArray(fields.knownBy) ? fields.knownBy : []
          if (!knownBy.includes(characterId)) {
            excludedIds.push(rec.id)
            continue
          }
        }

        // Chapter timepoint gate: exclude records from future chapters
        if (chapterId && rec.source && chapterPos.has(rec.source)) {
          if (chapterPos.get(rec.source) > maxChapterPos) {
            excludedIds.push(rec.id)
            continue
          }
        }

        // Timeline year gate: exclude events occurring after timelineYear
        const recYear = fields.year !== undefined && fields.year !== null && fields.year !== '' ? Number(fields.year) : null
        if (timelineYear !== null && recYear !== null && Number.isFinite(recYear) && recYear > timelineYear) {
          excludedIds.push(rec.id)
          continue
        }

        knownRecords.push({
          id: rec.id,
          type: rec.type,
          title: rec.title || rec.id,
          text: rec.text || '',
          source: rec.source || null,
        })
      }

      const knownChapters = activeChapters
        .filter((_, idx) => idx <= maxChapterPos)
        .map((c) => ({ id: c.id, title: c.title, summary: c.summary || '' }))

      const knownContext = {
        character: {
          id: character.id,
          name: character.title || character.id,
          role: character.fields?.role || '',
          personality: character.fields?.personality || '',
          motivation: character.fields?.motivation || '',
        },
        timepoint: { chapterId, timelineYear },
        knownChapters,
        knownRecords,
      }

      const question = args.question.trim()
      const charName = character.title || character.id
      const answer = isNonEmptyString(args.answer)
        ? args.answer.trim()
        : `【${charName}】基于截至${chapterId ? `章节 ${chapterId}` : (timelineYear !== null ? `${timelineYear}年` : '当前')}已知经历回应「${question}」：我按自身立场（${character.fields?.motivation || character.fields?.personality || '当前认知'}）行动，已知相关线索 ${knownRecords.length} 条。`

      const targetChapterObj = chapterId ? activeChapters[maxChapterPos] : null
      const evidenceQuote = isNonEmptyString(args.evidenceQuote)
        ? args.evidenceQuote.trim()
        : (targetChapterObj?.text ? targetChapterObj.text.trim().slice(0, 40) : null)

      const turn = {
        id: uid('itv'),
        characterId,
        characterName: charName,
        chapterId,
        timelineYear,
        question,
        answer,
        evidenceChapterId: chapterId,
        evidenceQuote,
        excludedCount: excludedIds.length,
        excludedIds,
        adopted: false,
        adoptedRecordId: null,
        createdAt: nowIso(),
      }
      turns.push(turn)
      await store.writeInterviews(bookId, turns)

      return {
        turn,
        knownContext,
        excludedCount: excludedIds.length,
        excludedIds,
      }
    })
  }

  async function handleInterviewAdopt(args, actor) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const turnId = assertSafeId(args.turnId, 'turnId')
    const targetType = isNonEmptyString(args.targetType) ? args.targetType.trim() : 'outline'
    if (!INTERVIEW_ADOPT_TYPES.has(targetType)) {
      throw new DomainError('INVALID', `targetType must be outline, plan, note, or scene (got ${targetType})`)
    }

    return store.withBookLock(bookId, async () => {
      const { state } = await requireBookExists(bookId)
      const [turns, recordsMap] = await Promise.all([
        store.readInterviews(bookId),
        store.readRecords(bookId),
      ])
      const turn = turns.find((t) => t.id === turnId)
      if (!turn) throw new DomainError('NOT_FOUND', `Interview turn not found: ${turnId}`)

      const now = nowIso()
      const recId = uid(targetType.slice(0, 3))
      const record = {
        id: recId,
        type: targetType,
        title: isNonEmptyString(args.title) ? args.title.trim() : `访谈采纳：${turn.characterName}`,
        text: isNonEmptyString(args.text) ? args.text.trim() : `问：${turn.question}\n答：${turn.answer}`,
        fields: {
          sourceTurnId: turn.id,
          sourceCharacterId: turn.characterId,
          evidenceChapterId: turn.evidenceChapterId || null,
          evidenceQuote: turn.evidenceQuote || null,
        },
        refs: [turn.characterId, ...(turn.evidenceChapterId ? [turn.evidenceChapterId] : [])],
        source: turn.evidenceChapterId || null,
        quote: turn.evidenceQuote || null,
        enabled: true,
        resolved: false,
        revision: 1,
        createdAt: now,
        updatedAt: now,
        updatedBy: actorKind(actor),
      }
      recordsMap[recId] = record
      await store.writeRecords(bookId, recordsMap)

      turn.adopted = true
      turn.adoptedRecordId = recId
      turn.adoptedAt = now
      await store.writeInterviews(bookId, turns)

      state.revision = (state.revision ?? 0) + 1
      state.updatedAt = now
      state.meta.updatedAt = now
      await store.writeBookState(bookId, state)
      const chapterIndex = await store.readChapterIndex(bookId)
      await syncLibraryEntry(bookId, state, chapterIndex)

      return { turn, record }
    })
  }

  async function handleInterviewList(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    await requireBookExists(bookId)
    const [turns, allChapters] = await Promise.all([
      store.readInterviews(bookId),
      store.readAllChapters(bookId),
    ])
    const activeById = new Map(allChapters.filter((c) => !c.deletedAt).map((c) => [c.id, c]))
    const filterCharId = isNonEmptyString(args.characterId) ? args.characterId.trim() : null

    const annotated = turns
      .filter((t) => !filterCharId || t.characterId === filterCharId)
      .map((t) => {
        let evidenceBroken = false
        let evidenceReason = null
        if (t.evidenceChapterId) {
          const ch = activeById.get(t.evidenceChapterId)
          if (!ch) {
            evidenceBroken = true
            evidenceReason = `Supporting chapter ${t.evidenceChapterId} was deleted`
          } else if (t.evidenceQuote && !String(ch.text || '').includes(t.evidenceQuote)) {
            evidenceBroken = true
            evidenceReason = `Supporting excerpt no longer exists in chapter ${t.evidenceChapterId}`
          }
        }
        return {
          ...t,
          evidenceBroken,
          ...(evidenceReason ? { evidenceReason } : {}),
        }
      })

    return { turns: annotated }
  }

  return {
    'reference.list': handleReferenceList,
    'reference.import': handleReferenceImport,
    'reference.authorize': handleReferenceAuthorize,
    'reference.revoke': handleReferenceRevoke,
    'reference.compare': handleReferenceCompare,
    'wizard.get': handleWizardGet,
    'wizard.generate': handleWizardGenerate,
    'wizard.save': handleWizardSave,
    'wizard.apply': handleWizardApply,
    'legacy.preview': handleLegacyPreview,
    'legacy.import': handleLegacyImport,
    'legacy.extract': handleLegacyExtract,
    'style.globalList': handleStyleGlobalList,
    'style.globalSave': handleStyleGlobalSave,
    'style.test': handleStyleTest,
    'short.plan': handleShortPlan,
    'short.generateSegment': handleShortGenerateSegment,
    'short.review': handleShortReview,
    'short.export': handleShortExport,
    'short.derive': handleShortDerive,
    'interview.ask': handleInterviewAsk,
    'interview.adopt': handleInterviewAdopt,
    'interview.list': handleInterviewList,
  }
}
