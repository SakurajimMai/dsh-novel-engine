import {
  DomainError,
  assertSafeId,
  checkProtectedSpanOverlap,
  checkSecrets,
  countWords,
  isNonEmptyString,
  isPlainObject,
} from './domain.js'

export const ASSIST_ACTIONS = Object.freeze(['assist.run'])

export const ASSIST_TASKS = Object.freeze(['continue', 'expand', 'polish', 'review'])
const MAX_SELECTION_CHARS = 8000
const MAX_INSTRUCTION_CHARS = 1000
const MAX_CHAPTER_CONTEXT = 3000
const LLM_TIMEOUT_MS = 120000

const SYSTEM_PROMPTS = Object.freeze({
  continue: '你是长篇小说续写助手。紧接给定章节结尾自然续写，保持人物语气、场景连贯与叙事视角；只输出新增的正文，不要重复已有文字，不要输出标题、解释、Markdown 代码围栏或工具调用。',
  expand: '你是长篇小说扩写助手。把作者选中的片段在不改变剧情事实、人物动机和设定的前提下扩写得更丰富（环境、动作、神态、心理、对话）；只输出扩写后的替换文本，不要输出解释、标题或 Markdown 代码围栏。',
  polish: '你是长篇小说润色助手。打磨作者选中文本的句式节奏、用词与文风一致性；不得虚构新道具、新设定，不得改变剧情事实与人物动机，不得删去关键信息；只输出润色后的替换文本，不要输出解释、标题或 Markdown 代码围栏。',
  review: '你是严谨的小说审稿编辑。对给定文本做连贯性与文风审查：逐条列出问题，每条包含「位置/引用原句」「问题」「依据（引用设定或前文，没有依据就标注“待核实”）」「修改建议」。不要改写全文，不要声称已修改任何内容。',
})

function clip(value, max) {
  const text = String(value ?? '')
  return text.length > max ? `${text.slice(0, max)}…` : text
}

function normalizeSelection(raw, text) {
  if (raw === undefined || raw === null) return null
  if (!isPlainObject(raw)) throw new DomainError('INVALID', 'selection must be an object { start, end }')
  const total = Array.from(text).length
  const start = raw.start
  const end = raw.end
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > total || start >= end) {
    throw new DomainError('INVALID', `selection must satisfy 0 <= start < end <= ${total}`)
  }
  const chars = Array.from(text).slice(start, end)
  if (chars.length > MAX_SELECTION_CHARS) throw new DomainError('INVALID', `selection exceeds ${MAX_SELECTION_CHARS} characters`)
  return { start, end, text: chars.join('') }
}

export function cleanModelOutput(value) {
  let text = String(value ?? '').replace(/\r\n?/g, '\n').trim()
  const fenced = text.match(/^```[a-zA-Z]*\n([\s\S]*?)\n```$/)
  if (fenced) text = fenced[1].trim()
  // Drop tool-call markup models sometimes emit; never let it become prose.
  if (/<\/?(tool_call|function_call|invoke|antml:)/i.test(text)) {
    throw new DomainError('INVALID_OUTPUT', '模型返回了工具调用标记而不是正文，已丢弃，请重试。')
  }
  return text
}

export function createAssistHandlers(deps) {
  const {
    store,
    requireBookExists,
    getLlmRunner,
    buildContext,
    createDraftLocked,
    appendUsageEntryLocked,
    resolveTemplate,
  } = deps

  async function callModel({ system, prompt, maxTokens }) {
    const runner = typeof getLlmRunner === 'function' ? getLlmRunner() : null
    if (typeof runner !== 'function') {
      throw new DomainError('MODEL_UNAVAILABLE', '未检测到可用的 DSH 默认模型，无法调用 AI 写作辅助；请先在 DSH 中配置默认模型。')
    }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS)
    try {
      const result = await runner({
        system,
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
        maxTokens,
        signal: controller.signal,
      })
      return {
        text: isNonEmptyString(result?.text) ? result.text : '',
        provider: isNonEmptyString(result?.provider) ? result.provider : '',
        model: isNonEmptyString(result?.model) ? result.model : '',
        usage: isPlainObject(result?.usage) ? result.usage : null,
      }
    } catch (error) {
      if (error instanceof DomainError) throw error
      const message = error?.name === 'AbortError' ? 'AI 调用超时，请稍后重试。' : (error?.message || String(error))
      throw new DomainError('MODEL_ERROR', `AI 写作辅助调用失败：${message}`)
    } finally {
      clearTimeout(timer)
    }
  }

  function usageForLedger(usage) {
    if (!usage) return null
    return {
      promptTokens: usage.inputTokens,
      completionTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
    }
  }

  async function handleRun(args = {}, actor) {
    const bookId = assertSafeId(String(args.bookId || ''), 'bookId')
    const chapterId = assertSafeId(String(args.chapterId || ''), 'chapterId')
    const task = isNonEmptyString(args.task) ? args.task.trim() : ''
    if (!ASSIST_TASKS.includes(task)) {
      throw new DomainError('INVALID', `task must be one of ${ASSIST_TASKS.join(' | ')}`)
    }
    let instruction = ''
    if (args.instruction !== undefined && args.instruction !== null) {
      if (typeof args.instruction !== 'string') throw new DomainError('INVALID', 'instruction must be a string')
      instruction = clip(args.instruction.trim(), MAX_INSTRUCTION_CHARS)
      checkSecrets(instruction, 'SECRET')
    }
    await requireBookExists(bookId)

    // 1. Read & validate outside the write lock (model calls must not hold it).
    const chapter = await store.readChapter(bookId, chapterId)
    if (!chapter || chapter.deletedAt) throw new DomainError('NOT_FOUND', `Active chapter not found: ${chapterId}`)
    const text = typeof chapter.text === 'string' ? chapter.text : ''
    const readOnlyTask = task === 'review'
    if (!readOnlyTask && chapter.locked) {
      throw new DomainError('LOCKED', `Chapter ${chapterId} is locked`, { chapterId, locked: true })
    }
    const selection = normalizeSelection(args.selection, text)
    if ((task === 'expand' || task === 'polish') && !selection && task === 'expand') {
      throw new DomainError('INVALID', '扩写需要先在正文中选中要扩写的片段')
    }
    if (task === 'polish' && !selection && !text.trim()) {
      throw new DomainError('EMPTY', '章节为空，无可润色内容')
    }
    if (task === 'continue' && !text.trim() && !instruction) {
      throw new DomainError('EMPTY', '章节为空，请先写开头或在要求中说明想续写的内容')
    }
    const baseRevision = chapter.revision ?? 1
    let mode = 'append'
    let span
    let target = ''
    if (task === 'continue') {
      mode = 'append'
    } else if (selection) {
      mode = 'range'
      span = [selection.start, selection.end]
      target = selection.text
    } else {
      mode = 'replace'
      target = text
    }
    if (!readOnlyTask && Array.isArray(chapter.protectedSpans) && chapter.protectedSpans.length > 0 && task !== 'continue') {
      const overlap = checkProtectedSpanOverlap(text, chapter.protectedSpans, { text: '__candidate__', mode, span })
      if (overlap) {
        throw new DomainError('PROTECTED_SPAN', `选区与手写保护区间 [${overlap.start}, ${overlap.end}] 重叠，请避开保护区间后再试`, { chapterId, span: overlap })
      }
    }

    // 2. Build context (chapter-aware context pack) and prompt.
    let contextText = ''
    try {
      const pack = await buildContext({ bookId, chapterId, task: task === 'review' ? 'check' : task === 'continue' ? 'continue' : task })
      contextText = clip(pack?.prompt || '', 6000)
    } catch {
      contextText = ''
    }
    const tail = Array.from(text).slice(-MAX_CHAPTER_CONTEXT).join('')
    const parts = []
    if (contextText) parts.push(`【作品资料与写作约束】\n${contextText}`)
    parts.push(`【章节：${chapter.title || chapterId}】`)
    if (task === 'continue') {
      parts.push(`【已有正文结尾】\n${tail || '（本章暂无正文）'}`)
    } else {
      parts.push(`【${task === 'review' ? '待审文本' : '需要处理的文本'}】\n${clip(target, MAX_SELECTION_CHARS)}`)
      if (selection) {
        const before = Array.from(text).slice(Math.max(0, selection.start - 400), selection.start).join('')
        const after = Array.from(text).slice(selection.end, selection.end + 400).join('')
        if (before) parts.push(`【选区之前的上文（仅供参考，不要输出）】\n${before}`)
        if (after) parts.push(`【选区之后的下文（仅供参考，不要输出）】\n${after}`)
      }
    }
    if (instruction) parts.push(`【作者本次要求】\n${instruction}`)
    const maxTokens = task === 'review' ? 1800 : task === 'continue' ? 2200 : 3000

    // 3. Model call (outside any book lock). Optionally append an author-managed prompt template.
    let system = SYSTEM_PROMPTS[task]
    let templateMeta = null
    if (typeof resolveTemplate === 'function') {
      try {
        const template = await resolveTemplate({
          task,
          role: task === 'review' ? '审稿' : '写作',
          vars: {
            task,
            role: task === 'review' ? '审稿' : '写作',
            instruction,
            chapterTitle: chapter.title || '',
            bookTitle: contextText ? (contextText.match(/作品：《([^》]*)》/)?.[1] || '') : '',
            selection: target,
            context: contextText,
          },
        })
        if (template && template.text) {
          system = `${system}\n\n【作者提示词模板：${template.name} v${template.version}】\n${template.text}`
          templateMeta = { id: template.id, name: template.name, version: template.version }
        }
      } catch {
        templateMeta = null
      }
    }
    const llm = await callModel({ system, prompt: parts.join('\n\n'), maxTokens })
    const output = cleanModelOutput(llm.text)
    if (!output) throw new DomainError('MODEL_EMPTY', 'AI 没有返回有效内容，已丢弃，请重试。')
    checkSecrets(output, 'SECRET')

    if (task === 'polish' && countWords(output) < Math.max(4, Math.floor(countWords(target) * 0.4))) {
      throw new DomainError('SHORT_RESULT', 'AI 润色结果明显短于原文，疑似丢失内容，已丢弃，请重试或缩小选区。')
    }

    // 4. Short write transaction: revalidate baseline, record usage, create candidate draft.
    return store.withBookLock(bookId, async () => {
      const fresh = await store.readChapter(bookId, chapterId)
      if (!fresh || fresh.deletedAt) throw new DomainError('NOT_FOUND', `Active chapter not found: ${chapterId}`)
      if ((fresh.revision ?? 1) !== baseRevision) {
        throw new DomainError('STALE_CHAPTER', '章节在 AI 生成期间已被修改，结果已丢弃，请重新发起。', {
          expectedRevision: baseRevision, currentRevision: fresh.revision ?? 1,
        })
      }
      const usageEntry = await appendUsageEntryLocked(bookId, {
        taskId: null,
        chapterId,
        role: task === 'review' ? '审稿' : '写作',
        step: null,
        kind: task === 'review' ? 'review' : 'step',
        model: llm.model || null,
        usage: usageForLedger(llm.usage),
      })
      const meta = {
        task,
        provider: llm.provider,
        model: llm.model,
        usageId: usageEntry.id,
        usage: llm.usage || null,
        ...(templateMeta ? { templateId: templateMeta.id, templateName: templateMeta.name, templateVersion: templateMeta.version } : {}),
      }
      if (task === 'review') {
        return { task, chapterId, baseRevision, report: output, meta }
      }
      const label = { continue: 'AI 续写', expand: 'AI 扩写', polish: 'AI 润色' }[task]
      const change = {
        targetType: 'chapter',
        chapterId,
        op: 'update',
        text: output,
        mode,
        ...(span ? { span } : {}),
      }
      const draft = await createDraftLocked(bookId, {
        title: `${label}：${chapter.title || chapterId}`,
        summary: instruction ? `作者要求：${clip(instruction, 200)}` : `${label}候选稿（需作者批准后写入正文）`,
        changes: [change],
      }, { kind: 'agent' })
      return { task, chapterId, baseRevision, draft, meta }
    })
  }

  return { 'assist.run': handleRun }
}
