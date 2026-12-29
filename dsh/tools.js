import { MEMORY_TYPES, OUTLINE_TYPES, WORLD_TYPES, normalizeThreadStatus } from './core/domain.js'

export const TOOL_NAMES = Object.freeze([
  'novel_books',
  'novel_chapters',
  'novel_outline',
  'novel_world',
  'novel_memory',
  'novel_review',
  'novel_drafts',
  'novel_workflow',
  'novel_studio',
])

export const NOVEL_RESULT_OUTPUT_SCHEMA = Object.freeze({
  type: 'object',
  additionalProperties: true,
  properties: {
    ok: { type: 'boolean', required: true },
    data: { type: 'json' },
    code: { type: 'string' },
    message: { type: 'string' },
    details: { type: 'json' },
  },
})

const OUTLINE_TYPE_SET = new Set(OUTLINE_TYPES)
const WORLD_TYPE_SET = new Set(WORLD_TYPES)
const MEMORY_TYPE_SET = new Set(MEMORY_TYPES)

function renderToolResult(_args, value) {
  return [{ type: 'text', text: JSON.stringify(value, null, 2) }]
}

function getSessionId(exec) {
  const id = exec?.agent?.id ?? exec?.agent?.session?.id
  return typeof id === 'string' && id.trim() ? id.trim() : undefined
}

function getActor(exec) {
  const sessionId = getSessionId(exec)
  const requestId = typeof exec?.callId === 'string' && exec.callId.trim() ? exec.callId.trim() : undefined
  return {
    kind: 'agent',
    confirm: false,
    ...(sessionId ? { sessionId } : {}),
    ...(requestId ? { requestId } : {}),
  }
}

async function resolveBookId(service, params, exec) {
  const explicit = params.args?.bookId ?? params.bookId
  if (typeof explicit === 'string' && explicit.trim()) {
    return explicit.trim()
  }
  const sessionId = getSessionId(exec)
  const focused = await service.resolveSessionBookId(sessionId)
  return focused || null
}

function noBookFocusedError() {
  return {
    ok: false,
    code: 'NO_BOOK_FOCUSED',
    message: 'No bookId provided and no focused book is set for this session. Call novel_books({ action: "list" }) or novel_books({ action: "focus", args: { bookId } }) first.',
  }
}

function invalidRecordTypeError(toolName, allowed, got) {
  return {
    ok: false,
    code: 'INVALID',
    message: `${toolName} only supports record types: ${allowed.join(', ')} (got ${JSON.stringify(got)})`,
  }
}

function mergeArgs(params) {
  return params.args && typeof params.args === 'object' && !Array.isArray(params.args)
    ? { ...params.args }
    : {}
}

export function createNovelToolSpecs(service) {
  const novelBooks = {
    name: 'novel_books',
    description: 'Manage Novel-Engine books on the shelf: list, create, update, focus, export, import official book packages, inspect book-level snapshots, or list library backups.',
    host: 'independent',
    parameters: {
      action: {
        type: 'string',
        enum: ['list', 'create', 'update', 'focus', 'export', 'import', 'snapshots', 'backup_list'],
        required: true,
        description: 'Operation: list | create | update | focus | export | import | snapshots | backup_list.',
      },
      bookId: {
        type: 'string',
        description: 'Optional book ID (auto-resolved from session focus for update/export/snapshots if omitted).',
      },
      args: {
        type: 'object',
        additionalProperties: true,
        description: 'Action parameters: create({ title, genre?, summary?, focus? }), update({ bookId?, title?, genre?, summary? }), focus({ bookId }), export({ bookId? }), import({ package, checksum? }), snapshots({ bookId? }), backup_list({}).',
      },
    },
    output: { schema: NOVEL_RESULT_OUTPUT_SCHEMA, render: renderToolResult },
    isConcurrencySafe: (params) => ['list', 'export', 'snapshots', 'backup_list'].includes(params?.action),
    async execute(params, exec) {
      const actor = getActor(exec)
      const sessionId = actor.sessionId
      const args = mergeArgs(params)

      if (params.action === 'list') {
        const res = await service.dispatch(
          { action: 'workbench.view', args: { bookId: null, ...(sessionId ? { sessionId } : {}) }, sessionId },
          actor,
        )
        if (!res.ok) return res
        return { ok: true, data: { books: res.data.books, focusedBookId: res.data.focusedBookId } }
      }
      if (params.action === 'create') {
        return service.dispatch(
          { action: 'book.create', args: { ...args, ...(sessionId ? { sessionId } : {}) }, sessionId },
          actor,
        )
      }
      if (params.action === 'focus') {
        const targetId = args.bookId !== undefined ? args.bookId : params.bookId
        return service.dispatch(
          { action: 'book.focus', args: { bookId: targetId, ...(sessionId ? { sessionId } : {}) }, sessionId },
          actor,
        )
      }
      if (params.action === 'import') {
        return service.dispatch({ action: 'book.import', args, sessionId }, actor)
      }
      if (params.action === 'backup_list') {
        return service.dispatch({ action: 'backup.list', args: {}, sessionId }, actor)
      }
      const bookId = await resolveBookId(service, params, exec)
      if (!bookId) return noBookFocusedError()
      if (params.action === 'update') {
        return service.dispatch({ action: 'book.update', args: { ...args, bookId }, sessionId }, actor)
      }
      if (params.action === 'export') {
        return service.dispatch({ action: 'book.export', args: { bookId }, sessionId }, actor)
      }
      if (params.action === 'snapshots') {
        return service.dispatch({ action: 'book.snapshots', args: { bookId }, sessionId }, actor)
      }
      return { ok: false, code: 'UNKNOWN_ACTION', message: `Unsupported action: ${params.action}` }
    },
  }

  const novelChapters = {
    name: 'novel_chapters',
    description: 'Read, write, reorder, delete, restore, inspect history, or roll back chapters directly (every edit automatically snapshots previous history). Omit bookId to use the focused book.',
    host: 'independent',
    parameters: {
      action: {
        type: 'string',
        enum: ['list', 'get', 'save', 'reorder', 'delete', 'restore', 'history', 'rollback'],
        required: true,
        description: 'Operation: list | get | save | reorder | delete | restore | history | rollback.',
      },
      bookId: {
        type: 'string',
        description: 'Optional book ID; defaults to the focused book for this session.',
      },
      args: {
        type: 'object',
        additionalProperties: true,
        description: 'Action parameters: get({ chapterId }), save({ chapterId?, title?, volume?, order?, text?, mode?, span?, summary?, notes?, expectedRevision?, force? }), reorder({ order }), delete/restore/history({ chapterId }), rollback({ chapterId, revId }).',
      },
    },
    output: { schema: NOVEL_RESULT_OUTPUT_SCHEMA, render: renderToolResult },
    isConcurrencySafe: (params) => ['list', 'get', 'history'].includes(params?.action),
    async execute(params, exec) {
      const actor = getActor(exec)
      const sessionId = actor.sessionId
      const bookId = await resolveBookId(service, params, exec)
      if (!bookId) return noBookFocusedError()
      const args = { ...mergeArgs(params), bookId }

      if (params.action === 'list') {
        const res = await service.dispatch({ action: 'workbench.view', args: { bookId }, sessionId }, actor)
        if (!res.ok) return res
        return {
          ok: true,
          data: {
            bookId,
            chapters: res.data.book.chapters,
            deletedChapters: res.data.book.deletedChapters,
            stats: res.data.book.stats,
          },
        }
      }
      const actionMap = {
        get: 'chapter.get',
        save: 'chapter.save',
        reorder: 'chapter.reorder',
        delete: 'chapter.delete',
        restore: 'chapter.restore',
        history: 'chapter.history',
        rollback: 'chapter.rollback',
      }
      const mapped = actionMap[params.action]
      if (!mapped) return { ok: false, code: 'UNKNOWN_ACTION', message: `Unsupported action: ${params.action}` }
      return service.dispatch({ action: mapped, args, sessionId }, actor)
    },
  }

  const novelOutline = {
    name: 'novel_outline',
    description: 'Manage volume outlines, chapter outlines, scenes, plans, pacing beats, and timeline events, or inspect the pacing beats board, 4-stage foreshadowing kanban board, and chronological timeline board. Omit bookId to use the focused book.',
    host: 'independent',
    parameters: {
      action: {
        type: 'string',
        enum: ['list', 'save', 'delete', 'beats', 'foreshadow_board', 'timeline_board'],
        required: true,
        description: 'Operation: list | save | delete | beats | foreshadow_board | timeline_board.',
      },
      bookId: {
        type: 'string',
        description: 'Optional book ID; defaults to the focused book for this session.',
      },
      args: {
        type: 'object',
        additionalProperties: true,
        description: 'Action parameters: list({ type?, volume? }), save({ id?, type: volume|outline|scene|plan|beat|timeline, title?, text?, volume?, order?, source?, setup?, goal?, actual?, refs?, fields? ({ era?, year?, dateLabel?, location?, participants?, dependsOn?, flashback? }), expectedRevision? }), delete({ id }), beats({ volume? }), foreshadow_board({}), timeline_board({}).',
      },
    },
    output: { schema: NOVEL_RESULT_OUTPUT_SCHEMA, render: renderToolResult },
    isConcurrencySafe: (params) => ['list', 'beats', 'foreshadow_board', 'timeline_board'].includes(params?.action),
    async execute(params, exec) {
      const actor = getActor(exec)
      const sessionId = actor.sessionId
      const bookId = await resolveBookId(service, params, exec)
      if (!bookId) return noBookFocusedError()
      const args = { ...mergeArgs(params), bookId }

      if (params.action === 'list') {
        if (args.type !== undefined && !OUTLINE_TYPE_SET.has(args.type)) {
          return invalidRecordTypeError('novel_outline', OUTLINE_TYPES, args.type)
        }
        const res = await service.dispatch({ action: 'workbench.view', args: { bookId }, sessionId }, actor)
        if (!res.ok) return res
        const records = res.data.book.records.filter((r) => {
          if (!OUTLINE_TYPE_SET.has(r.type)) return false
          if (args.type && r.type !== args.type) return false
          if (args.volume !== undefined && r.volume !== args.volume) return false
          return true
        })
        return { ok: true, data: { bookId, records } }
      }
      if (params.action === 'save') {
        const type = args.type ?? (args.id ? undefined : 'outline')
        if (type !== undefined && !OUTLINE_TYPE_SET.has(type)) {
          return invalidRecordTypeError('novel_outline', OUTLINE_TYPES, type)
        }
        return service.dispatch({ action: 'record.save', args: { ...args, ...(type ? { type } : {}) }, sessionId }, actor)
      }
      if (params.action === 'delete') {
        return service.dispatch({ action: 'record.delete', args, sessionId }, actor)
      }
      if (params.action === 'beats') {
        return service.dispatch({ action: 'beats.board', args, sessionId }, actor)
      }
      if (params.action === 'foreshadow_board') {
        return service.dispatch({ action: 'foreshadow.board', args: { bookId }, sessionId }, actor)
      }
      if (params.action === 'timeline_board') {
        return service.dispatch({ action: 'timeline.board', args: { bookId }, sessionId }, actor)
      }
      return { ok: false, code: 'UNKNOWN_ACTION', message: `Unsupported action: ${params.action}` }
    },
  }

  const novelWorld = {
    name: 'novel_world',
    description: 'Manage worldbuilding and character records (rule, place, faction, ability, history, culture, character, relation), inspect the character relationship graph, inspect the cross-record logic/relationship graph, and browse/rollback history. Omit bookId to use the focused book.',
    host: 'independent',
    parameters: {
      action: {
        type: 'string',
        enum: ['list', 'save', 'delete', 'history', 'rollback', 'character_graph', 'logic_graph'],
        required: true,
        description: 'Operation: list | save | delete | history | rollback | character_graph | logic_graph.',
      },
      bookId: {
        type: 'string',
        description: 'Optional book ID; defaults to the focused book for this session.',
      },
      args: {
        type: 'object',
        additionalProperties: true,
        description: 'Action parameters: list({ type? }), save({ id?, type: rule|place|faction|ability|history|culture|character|relation, title?, text?, refs?, fields? (character: { alias?, role?, age?, birthYear?, appearance?, personality?, backstory?, motivation?, growth?, tags? }; relation: { endpoint1?, endpoint2?, label?, category?, affinity? }; world: { era?, region?, scope?, ban?, contradictions? }), enabled?, expectedRevision? }), delete/history({ id }), rollback({ id, revId }), character_graph({}), logic_graph({}).',
      },
    },
    output: { schema: NOVEL_RESULT_OUTPUT_SCHEMA, render: renderToolResult },
    isConcurrencySafe: (params) => ['list', 'history', 'character_graph', 'logic_graph'].includes(params?.action),
    async execute(params, exec) {
      const actor = getActor(exec)
      const sessionId = actor.sessionId
      const bookId = await resolveBookId(service, params, exec)
      if (!bookId) return noBookFocusedError()
      const args = { ...mergeArgs(params), bookId }

      if (params.action === 'list') {
        if (args.type !== undefined && !WORLD_TYPE_SET.has(args.type)) {
          return invalidRecordTypeError('novel_world', WORLD_TYPES, args.type)
        }
        const res = await service.dispatch({ action: 'workbench.view', args: { bookId }, sessionId }, actor)
        if (!res.ok) return res
        const records = res.data.book.records.filter((r) => (
          WORLD_TYPE_SET.has(r.type) && (!args.type || r.type === args.type)
        ))
        return { ok: true, data: { bookId, records } }
      }
      if (params.action === 'save') {
        if (args.type !== undefined && !WORLD_TYPE_SET.has(args.type)) {
          return invalidRecordTypeError('novel_world', WORLD_TYPES, args.type)
        }
        return service.dispatch({ action: 'record.save', args, sessionId }, actor)
      }
      if (params.action === 'character_graph') {
        return service.dispatch({ action: 'character.graph', args: { bookId }, sessionId }, actor)
      }
      if (params.action === 'logic_graph') {
        return service.dispatch({ action: 'logic.graph', args: { bookId }, sessionId }, actor)
      }
      const actionMap = {
        delete: 'record.delete',
        history: 'record.history',
        rollback: 'record.rollback',
      }
      const mapped = actionMap[params.action]
      if (!mapped) return { ok: false, code: 'UNKNOWN_ACTION', message: `Unsupported action: ${params.action}` }
      return service.dispatch({ action: mapped, args, sessionId }, actor)
    },
  }

  const novelMemory = {
    name: 'novel_memory',
    description: 'Manage creative memory (memory.md), project briefs/ideas, style rules, chapter summaries, story events/facts/states, 4-stage foreshadowing threads, and notes. Omit bookId to use the focused book.',
    host: 'independent',
    parameters: {
      action: {
        type: 'string',
        enum: ['list', 'save', 'delete', 'get_md', 'save_md'],
        required: true,
        description: 'Operation: list | save | delete | get_md | save_md.',
      },
      bookId: {
        type: 'string',
        description: 'Optional book ID; defaults to the focused book for this session.',
      },
      args: {
        type: 'object',
        additionalProperties: true,
        description: 'Action parameters: list({ type?, unresolvedOnly? }), save({ id?, type: brief|idea|style|summary|event|fact|state|thread|note, title?, text?, source?, quote?, refs?, fields? (thread: { status?: planted|developing|hinted|resolved, importance?, targetChapter?, revealChapter? }), enabled?, resolved?, expectedRevision? }), delete({ id }), get_md({}), save_md({ text, expectedRevision? }).',
      },
    },
    output: { schema: NOVEL_RESULT_OUTPUT_SCHEMA, render: renderToolResult },
    isConcurrencySafe: (params) => params?.action === 'list' || params?.action === 'get_md',
    async execute(params, exec) {
      const actor = getActor(exec)
      const sessionId = actor.sessionId
      const bookId = await resolveBookId(service, params, exec)
      if (!bookId) return noBookFocusedError()
      const args = { ...mergeArgs(params), bookId }

      if (params.action === 'list') {
        if (args.type !== undefined && !MEMORY_TYPE_SET.has(args.type)) {
          return invalidRecordTypeError('novel_memory', MEMORY_TYPES, args.type)
        }
        const res = await service.dispatch({ action: 'workbench.view', args: { bookId }, sessionId }, actor)
        if (!res.ok) return res
        const records = res.data.book.records.filter((r) => {
          if (!MEMORY_TYPE_SET.has(r.type)) return false
          if (args.type && r.type !== args.type) return false
          if (args.unresolvedOnly && (r.type !== 'thread' || normalizeThreadStatus(r) === 'resolved')) return false
          return true
        })
        return {
          ok: true,
          data: {
            bookId,
            records,
            unresolvedThreads: res.data.book.stats.unresolvedThreads,
          },
        }
      }
      if (params.action === 'save') {
        if (args.type !== undefined && !MEMORY_TYPE_SET.has(args.type)) {
          return invalidRecordTypeError('novel_memory', MEMORY_TYPES, args.type)
        }
        return service.dispatch({ action: 'record.save', args, sessionId }, actor)
      }
      if (params.action === 'delete') {
        return service.dispatch({ action: 'record.delete', args, sessionId }, actor)
      }
      if (params.action === 'get_md') {
        const res = await service.dispatch({ action: 'workbench.view', args: { bookId }, sessionId }, actor)
        if (!res.ok) return res
        return {
          ok: true,
          data: {
            bookId,
            memoryMd: res.data.book.memoryMd,
            revision: res.data.book.memoryRevision,
          },
        }
      }
      if (params.action === 'save_md') {
        return service.dispatch({ action: 'memory.saveMd', args, sessionId }, actor)
      }
      return { ok: false, code: 'UNKNOWN_ACTION', message: `Unsupported action: ${params.action}` }
    },
  }

  const novelReview = {
    name: 'novel_review',
    description: 'Search chapters/records, run multi-category consistency checks (world/character/timeline/plot/style), assemble AI writing/review context packs, persist/resolve structured AI findings, or render TXT/Markdown exports. Omit bookId to use the focused book.',
    host: 'independent',
    parameters: {
      action: {
        type: 'string',
        enum: ['search', 'review', 'render', 'context_pack', 'save_findings', 'resolve_finding', 'list_findings'],
        required: true,
        description: 'Operation: search | review | render | context_pack | save_findings | resolve_finding | list_findings.',
      },
      bookId: {
        type: 'string',
        description: 'Optional book ID; defaults to the focused book for this session.',
      },
      args: {
        type: 'object',
        additionalProperties: true,
        description: 'Action parameters: search({ keyword?, id?, type? }), review({ chapterId? }), render({ volume?, start?, end?, format?: "txt"|"md", notes?: boolean }), context_pack({ chapterId?, task?: "continue"|"expand"|"polish"|"draft"|"check", selection? }), save_findings({ findings: [...], replaceOpen?: boolean }), resolve_finding({ findingId, resolved?: boolean }), list_findings({ chapterId?, category?, openOnly?: boolean }).',
      },
    },
    output: { schema: NOVEL_RESULT_OUTPUT_SCHEMA, render: renderToolResult },
    isConcurrencySafe: (params) => ['search', 'review', 'render', 'context_pack', 'list_findings'].includes(params?.action),
    async execute(params, exec) {
      const actor = getActor(exec)
      const sessionId = actor.sessionId
      const bookId = await resolveBookId(service, params, exec)
      if (!bookId) return noBookFocusedError()
      const args = { ...mergeArgs(params), bookId }

      const actionMap = {
        search: 'search.query',
        review: 'review.run',
        render: 'render.export',
        context_pack: 'context.pack',
        save_findings: 'review.saveFindings',
        resolve_finding: 'review.resolveFinding',
        list_findings: 'review.listFindings',
      }
      const mapped = actionMap[params.action]
      if (!mapped) return { ok: false, code: 'UNKNOWN_ACTION', message: `Unsupported action: ${params.action}` }
      return service.dispatch({ action: mapped, args, sessionId }, actor)
    },
  }

  const novelDrafts = {
    name: 'novel_drafts',
    description: 'Propose candidate drafts (chapters/records/memory diffs with consistency review), list or inspect drafts, and compare multi-branch trial drafts. Approval/rejection/rewrite/rebase remain strictly author-only.',
    host: 'independent',
    parameters: {
      action: {
        type: 'string',
        enum: ['propose', 'list', 'get', 'compare'],
        required: true,
        description: 'Operation: propose | list | get | compare.',
      },
      bookId: {
        type: 'string',
        description: 'Optional book ID; defaults to the focused book for this session.',
      },
      args: {
        type: 'object',
        additionalProperties: true,
        description: 'Action parameters: propose({ changes: [...], title?, summary?, parentDraftId?, branchLabel?, sourceTaskId?, dependencies? }), list({ status?, branchLabel? }), get({ draftId }), compare({ draftIds: [...] }).',
      },
    },
    output: { schema: NOVEL_RESULT_OUTPUT_SCHEMA, render: renderToolResult },
    isConcurrencySafe: (params) => ['list', 'get', 'compare'].includes(params?.action),
    async execute(params, exec) {
      const actor = getActor(exec)
      const sessionId = actor.sessionId
      const bookId = await resolveBookId(service, params, exec)
      if (!bookId) return noBookFocusedError()
      const args = { ...mergeArgs(params), bookId }
      const actionMap = {
        propose: 'draft.propose',
        list: 'draft.list',
        get: 'draft.get',
        compare: 'draft.compare',
      }
      const mapped = actionMap[params.action]
      if (!mapped) return { ok: false, code: 'UNKNOWN_ACTION', message: `Unsupported action: ${params.action}` }
      return service.dispatch({ action: mapped, args, sessionId }, actor)
    },
  }

  const novelWorkflow = {
    name: 'novel_workflow',
    description: 'Inspect 8-role assistant staff and allowlisted skills, run multi-bot and multi-chapter director tasks with one-time tickets and checkpoints, query usage/budget ledger, and compute delete/edit impact previews.',
    host: 'independent',
    parameters: {
      action: {
        type: 'string',
        enum: [
          'staff_get',
          'skills_list',
          'task_start',
          'task_list',
          'task_checkpoint',
          'task_submit',
          'task_pause',
          'task_resume',
          'task_cancel',
          'task_retry',
          'task_fail',
          'usage_query',
          'impact_preview',
        ],
        required: true,
        description: 'Operation: staff_get | skills_list | task_start | task_list | task_checkpoint | task_submit | task_pause | task_resume | task_cancel | task_retry | task_fail | usage_query | impact_preview.',
      },
      bookId: {
        type: 'string',
        description: 'Optional book ID; defaults to the focused book for this session.',
      },
      args: {
        type: 'object',
        additionalProperties: true,
        description: 'Action parameters for staff, skills, task director lifecycle, usage ledger, or impact_preview({ ids: [...] }).',
      },
    },
    output: { schema: NOVEL_RESULT_OUTPUT_SCHEMA, render: renderToolResult },
    isConcurrencySafe: (params) => ['staff_get', 'skills_list', 'task_list', 'task_checkpoint', 'usage_query', 'impact_preview'].includes(params?.action),
    async execute(params, exec) {
      const actor = getActor(exec)
      const sessionId = actor.sessionId
      const bookId = await resolveBookId(service, params, exec)
      if (!bookId) return noBookFocusedError()
      const args = { ...mergeArgs(params), bookId }
      const actionMap = {
        staff_get: 'staff.get',
        skills_list: 'skills.list',
        task_start: 'task.start',
        task_list: 'task.list',
        task_checkpoint: 'task.checkpoint',
        task_submit: 'task.submit',
        task_pause: 'task.pause',
        task_resume: 'task.resume',
        task_cancel: 'task.cancel',
        task_retry: 'task.retry',
        task_fail: 'task.fail',
        usage_query: 'usage.query',
        impact_preview: 'impact.preview',
      }
      const mapped = actionMap[params.action]
      if (!mapped) return { ok: false, code: 'UNKNOWN_ACTION', message: `Unsupported action: ${params.action}` }
      return service.dispatch({ action: mapped, args, sessionId }, actor)
    },
  }

  const novelStudio = {
    name: 'novel_studio',
    description: 'Run author studio tools: style scenario tester, read-only reference book comparison, opening wizard pitch generation, legacy manuscript preview/extraction, short story planning/review/export, timepoint-gated character interviews, and plugin registry inspection.',
    host: 'independent',
    parameters: {
      action: {
        type: 'string',
        enum: [
          'style_test',
          'reference_list',
          'reference_compare',
          'wizard_get',
          'wizard_generate',
          'legacy_preview',
          'legacy_extract',
          'short_plan',
          'short_review',
          'short_export',
          'interview_ask',
          'interview_list',
          'type_plugins',
          'plugins_list',
        ],
        required: true,
        description: 'Operation: style_test | reference_list | reference_compare | wizard_get | wizard_generate | legacy_preview | legacy_extract | short_plan | short_review | short_export | interview_ask | interview_list | type_plugins | plugins_list.',
      },
      bookId: {
        type: 'string',
        description: 'Optional book ID; defaults to the focused book when required.',
      },
      args: {
        type: 'object',
        additionalProperties: true,
        description: 'Action parameters for style_test, reference, wizard, legacy, short story, interview, or plugin inspection.',
      },
    },
    output: { schema: NOVEL_RESULT_OUTPUT_SCHEMA, render: renderToolResult },
    isConcurrencySafe: (params) => [
      'style_test',
      'reference_list',
      'wizard_get',
      'legacy_preview',
      'legacy_extract',
      'short_review',
      'short_export',
      'interview_list',
      'type_plugins',
      'plugins_list',
    ].includes(params?.action),
    async execute(params, exec) {
      const actor = getActor(exec)
      const sessionId = actor.sessionId
      const rawArgs = mergeArgs(params)

      const libraryScoped = new Set(['reference_list', 'legacy_preview', 'type_plugins', 'plugins_list'])
      const actionMap = {
        style_test: 'style.test',
        reference_list: 'reference.list',
        reference_compare: 'reference.compare',
        wizard_get: 'wizard.get',
        wizard_generate: 'wizard.generate',
        legacy_preview: 'legacy.preview',
        legacy_extract: 'legacy.extract',
        short_plan: 'short.plan',
        short_review: 'short.review',
        short_export: 'short.export',
        interview_ask: 'interview.ask',
        interview_list: 'interview.list',
        type_plugins: 'typePlugin.list',
        plugins_list: 'plugin.list',
      }
      const mapped = actionMap[params.action]
      if (!mapped) return { ok: false, code: 'UNKNOWN_ACTION', message: `Unsupported action: ${params.action}` }

      if (libraryScoped.has(params.action)) {
        const bookId = await resolveBookId(service, params, exec)
        const args = bookId && params.action === 'reference_list' ? { ...rawArgs, bookId } : rawArgs
        return service.dispatch({ action: mapped, args, sessionId }, actor)
      }
      if (params.action === 'wizard_generate') {
        const bookId = await resolveBookId(service, params, exec)
        const args = bookId ? { ...rawArgs, bookId } : rawArgs
        return service.dispatch({ action: mapped, args, sessionId }, actor)
      }

      const bookId = await resolveBookId(service, params, exec)
      if (!bookId) return noBookFocusedError()
      return service.dispatch({ action: mapped, args: { ...rawArgs, bookId }, sessionId }, actor)
    },
  }

  return [
    novelBooks,
    novelChapters,
    novelOutline,
    novelWorld,
    novelMemory,
    novelReview,
    novelDrafts,
    novelWorkflow,
    novelStudio,
  ]
}
