import {
  DomainError,
  assertAuthorConfirm,
  assertSafeId,
  checkSecrets,
  countWords,
  isNonEmptyString,
  isPlainObject,
} from './domain.js'

export const GUIDE_ACTIONS = Object.freeze(['guide.get', 'guide.step', 'guide.reset'])

export const GUIDE_STEPS = Object.freeze([
  { id: 'progress', label: '检查进度' },
  { id: 'context', label: '了解项目' },
  { id: 'outline', label: '准备章纲' },
  { id: 'draft', label: '创作候选稿' },
  { id: 'polish', label: '润色候选稿' },
  { id: 'review', label: '审稿复核' },
  { id: 'finalize', label: '作者定稿' },
])
const STEP_IDS = new Set(GUIDE_STEPS.map((s) => s.id))

function nowIso() {
  return new Date().toISOString()
}

function emptyDoc() {
  return { version: 1, chapters: {} }
}

function readDoc(raw) {
  if (!isPlainObject(raw) || !isPlainObject(raw.chapters)) return emptyDoc()
  return { version: 1, chapters: raw.chapters }
}

export function createGuideHandlers(deps) {
  const {
    store,
    requireBookExists,
    getChapter,
    buildContext,
    runAssist,
    listDrafts,
    listFindings,
  } = deps

  async function chapterOutlines(bookId, chapter) {
    const recordsMap = await store.readRecords(bookId)
    const records = Object.values(recordsMap || {})
    const linked = records.filter((r) => ['volume', 'outline', 'scene', 'plan', 'beat'].includes(r.type) && (
      r.source === chapter.id
      || (Array.isArray(r.refs) && r.refs.includes(chapter.id))
      || (r.volume === (chapter.volume ?? 1) && (r.order === undefined || r.order === chapter.order))
    ))
    const unresolvedThreads = records.filter((r) => r.type === 'thread' && r.resolved !== true && r.fields?.status !== 'resolved')
    return { linked, unresolvedThreads }
  }

  async function computeView(bookId, chapterId) {
    const chapter = await getChapter(bookId, chapterId)
    const state = readDoc(await store.readGuide(bookId)).chapters[chapterId] || {}
    const revision = chapter.revision ?? 1
    const text = typeof chapter.text === 'string' ? chapter.text : ''
    const { linked, unresolvedThreads } = await chapterOutlines(bookId, chapter)
    const drafts = typeof listDrafts === 'function' ? await listDrafts(bookId, chapterId) : []
    const findings = typeof listFindings === 'function' ? await listFindings(bookId, chapterId) : []
    const context = await buildContext({ bookId, chapterId, task: text.trim() ? 'continue' : 'draft' }).catch(() => null)
    const completed = {}
    completed.progress = true
    completed.context = Boolean(context && Array.isArray(context.sources))
    completed.outline = linked.length > 0
    completed.draft = text.trim().length > 0
    completed.polish = state.polishRevision === revision
    completed.review = state.reviewRevision === revision || findings.length > 0
    completed.finalize = state.finalizedRevision === revision
    const steps = GUIDE_STEPS.map((step) => ({
      id: step.id,
      label: step.label,
      done: Boolean(completed[step.id]),
      warnings: step.id === 'outline' && linked.length === 0 ? ['尚未找到本章的卷章大纲/场景记录'] :
        step.id === 'draft' && !text.trim() ? ['章节还没有正文，可先生成候选稿'] : [],
    }))
    const nextStep = GUIDE_STEPS.find((s) => !completed[s.id])?.id || 'finalize'
    return {
      bookId,
      chapterId,
      chapter: {
        id: chapter.id,
        title: chapter.title,
        revision,
        locked: Boolean(chapter.locked),
        words: countWords(text),
        hasProtectedSpans: Array.isArray(chapter.protectedSpans) && chapter.protectedSpans.length > 0,
      },
      steps,
      currentStep: nextStep,
      context: {
        sources: context?.sources || [],
        omitted: context?.omitted || [],
        promptPreview: typeof context?.prompt === 'string' ? context.prompt.slice(0, 600) : '',
      },
      outline: { linkedCount: linked.length, titles: linked.slice(0, 8).map((r) => r.title || r.id), unresolvedThreads: unresolvedThreads.length },
      drafts: drafts.slice(0, 6).map((d) => ({ id: d.id, title: d.title, status: d.status, createdAt: d.createdAt })),
      findings: findings.length,
      state: {
        updatedAt: state.updatedAt || null,
        polishRevision: state.polishRevision || null,
        reviewRevision: state.reviewRevision || null,
        finalizedRevision: state.finalizedRevision || null,
        finalizedAt: state.finalizedAt || null,
      },
    }
  }

  async function handleGet(args = {}) {
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const chapterId = assertSafeId(String(args.chapterId || ''), 'chapterId')
    await requireBookExists(bookId)
    return computeView(bookId, chapterId)
  }

  async function handleReset(args = {}, actor) {
    assertAuthorConfirm(actor, 'Resetting the chapter writing wizard requires author confirmation')
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const chapterId = assertSafeId(String(args.chapterId || ''), 'chapterId')
    return store.withBookLock(bookId, async () => {
      await requireBookExists(bookId)
      await getChapter(bookId, chapterId)
      const doc = readDoc(await store.readGuide(bookId))
      delete doc.chapters[chapterId]
      await store.writeGuide(bookId, doc)
      return computeView(bookId, chapterId)
    })
  }

  async function handleStep(args = {}, actor) {
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const chapterId = assertSafeId(String(args.chapterId || ''), 'chapterId')
    const step = isNonEmptyString(args.step) ? args.step.trim() : ''
    if (!STEP_IDS.has(step)) throw new DomainError('INVALID', `step must be one of ${GUIDE_STEPS.map((s) => s.id).join(' | ')}`)
    await requireBookExists(bookId)
    const chapter = await getChapter(bookId, chapterId)
    const revision = chapter.revision ?? 1
    const text = typeof chapter.text === 'string' ? chapter.text : ''
    const updateState = async (patch) => {
      await store.withBookLock(bookId, async () => {
        const doc = readDoc(await store.readGuide(bookId))
        doc.chapters[chapterId] = { ...(doc.chapters[chapterId] || {}), ...patch, updatedAt: nowIso() }
        await store.writeGuide(bookId, doc)
      })
    }

    if (step === 'progress') {
      return { step, view: await computeView(bookId, chapterId) }
    }
    if (step === 'context') {
      const context = await buildContext({ bookId, chapterId, task: text.trim() ? 'continue' : 'draft' })
      await updateState({ contextRevision: revision })
      return { step, context: { sources: context.sources, omitted: context.omitted, promptPreview: context.prompt.slice(0, 1200) }, view: await computeView(bookId, chapterId) }
    }
    if (step === 'outline') {
      const { linked, unresolvedThreads } = await chapterOutlines(bookId, chapter)
      if (linked.length === 0) {
        throw new DomainError('OUTLINE_MISSING', '本章还没有关联的卷章大纲/场景记录，请先在「大纲」或「故事画布」补充，再继续创作。')
      }
      return {
        step,
        outline: { linked: linked.map((r) => ({ id: r.id, type: r.type, title: r.title, text: r.text })), unresolvedThreads: unresolvedThreads.map((r) => ({ id: r.id, title: r.title })) },
        view: await computeView(bookId, chapterId),
      }
    }
    if (step === 'draft' || step === 'polish') {
      if (chapter.locked) throw new DomainError('LOCKED', `Chapter ${chapterId} is locked`, { chapterId, locked: true })
      if (isNonEmptyString(args.instruction)) checkSecrets(args.instruction, 'SECRET')
      let selection
      if (step === 'polish' && args.selection) {
        selection = args.selection
      }
      const task = step === 'draft' ? 'continue' : 'polish'
      if (step === 'polish' && !text.trim()) throw new DomainError('EMPTY', '章节还没有正文，无法润色')
      const assistArgs = {
        bookId, chapterId, task,
        ...(isNonEmptyString(args.instruction) ? { instruction: args.instruction } : {}),
        ...(selection ? { selection } : {}),
      }
      if (step === 'draft' && !text.trim()) {
        assistArgs.instruction = isNonEmptyString(args.instruction) ? args.instruction : '请根据本章大纲和设定，写出本章开篇正文（约 600-1200 字）。'
      }
      const result = await runAssist(assistArgs, { kind: 'agent' })
      if (step === 'polish') await updateState({ polishRevision: revision, polishDraftId: result.draft?.id || null })
      else await updateState({ draftAt: nowIso(), draftId: result.draft?.id || null })
      return { step, draft: result.draft, meta: result.meta, view: await computeView(bookId, chapterId) }
    }
    if (step === 'review') {
      const result = await runAssist({ bookId, chapterId, task: 'review' }, { kind: 'agent' })
      await updateState({ reviewRevision: revision, reviewReport: String(result.report || '').slice(0, 4000) })
      return { step, report: result.report, meta: result.meta, view: await computeView(bookId, chapterId) }
    }
    // finalize
    assertAuthorConfirm(actor, 'Finalizing a chapter in the writing wizard requires author confirmation')
    if (!text.trim()) throw new DomainError('EMPTY', '章节还没有正文，不能定稿')
    await updateState({ finalizedRevision: revision, finalizedAt: nowIso() })
    return { step: 'finalize', finalized: true, view: await computeView(bookId, chapterId) }
  }

  return {
    'guide.get': handleGet,
    'guide.step': handleStep,
    'guide.reset': handleReset,
  }
}
