/**
 * Novel-Engine slash commands for DSH's `/` menu.
 *
 * Host command names must match ^[a-z][a-z0-9_-]*$, so all commands use the
 * `novel-` prefix. Descriptions carry both Chinese and English labels so the
 * menu is readable regardless of the UI language. Commands never approve
 * drafts, apply proposals or overwrite official prose: AI discussions and
 * proposals stay discussion-only and are applied by the author in the sidebar.
 */

export const NOVEL_SLASH_COMMAND_NAMES = Object.freeze([
  'novel',
  'novel-books',
  'novel-discuss',
  'novel-outline',
  'novel-propose',
  'novel-roundtable',
  'novel-characters',
  'novel-world',
  'novel-timeline',
  'novel-foreshadow',
  'novel-logic',
  'novel-canvas',
  'novel-variables',
  'novel-write',
  'novel-review',
  'novel-context',
  'novel-search',
  'novel-templates',
  'novel-samples',
  'novel-market',
  'novel-illustrate',
])

const MAX_RESULT_CHARS = 7000
const MAX_LIST = 40

function clip(value, max = MAX_RESULT_CHARS) {
  const text = String(value ?? '')
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function actorFor(sessionId) {
  // confirm:false guarantees slash commands can never perform author-confirmed writes.
  return { kind: 'human', confirm: false, ...(sessionId ? { sessionId } : {}) }
}

function failText(res) {
  const code = res?.code ? `[${res.code}] ` : ''
  return `${code}${res?.message || '操作失败'}`
}

async function call(service, action, args, sessionId) {
  const request = { action, args: args || {}, ...(sessionId ? { sessionId } : {}) }
  return service.dispatch(request, actorFor(sessionId))
}

async function must(service, action, args, sessionId) {
  const res = await call(service, action, args, sessionId)
  if (!res?.ok) throw new Error(failText(res))
  return res.data
}

async function mustAsAuthor(service, action, args, sessionId) {
  // Explicit author-typed slash commands may trigger author-confirmed generation or favorites,
  // but never approve drafts or apply discussion proposals.
  const res = await service.dispatch({ action, args: args || {}, ...(sessionId ? { sessionId } : {}) }, { kind: 'human', confirm: true, ...(sessionId ? { sessionId } : {}) })
  if (!res?.ok) throw new Error(failText(res))
  return res.data
}

async function loadView(service, sessionId) {
  return must(service, 'workbench.view', {}, sessionId)
}

function requireBook(view) {
  if (!view?.book || !view.focusedBookId) {
    throw new Error('当前对话尚未聚焦作品。请先运行 /novel-books 查看作品，并用 /novel-books focus <序号|书名|书ID> 聚焦，或在侧栏工作台打开作品。')
  }
  return { book: view.book, bookId: view.focusedBookId }
}

function bookHeader(book) {
  const stats = book.stats || {}
  const parts = [book.meta?.genre ? `题材：${book.meta.genre}` : '', `${stats.chapters ?? 0} 章`, `${stats.words ?? 0} 字`]
    .filter(Boolean)
  return `《${book.meta?.title || book.id}》 · ${parts.join(' · ')}`
}

function sortChapters(chapters) {
  return [...(Array.isArray(chapters) ? chapters : [])].filter((c) => c && !c.deletedAt).sort((a, b) => (
    (a.volume ?? 1) - (b.volume ?? 1) || (a.order ?? 0) - (b.order ?? 0) || String(a.id).localeCompare(String(b.id))
  ))
}

function chapterLabel(ch) {
  return `卷${ch.volume ?? 1} 第${ch.order ?? 1}章 · ${ch.title || ch.id}`
}

function findChapter(book, query) {
  const chapters = sortChapters(book.chapters)
  if (!query) return chapters[chapters.length - 1] || null
  const q = String(query).trim()
  if (!q) return chapters[chapters.length - 1] || null
  return chapters.find((ch) => ch.id === q)
    || chapters.find((ch) => (ch.title || '') === q)
    || chapters.find((ch) => (ch.title || '').includes(q))
    || null
}

function formatHelp(view) {
  const focused = view?.book && view?.focusedBookId ? `当前聚焦：${bookHeader(view.book)}` : '当前对话尚未聚焦作品（可用 /novel-books focus <序号|书名|书ID> 聚焦）'
  return [
    '📚 Novel-Engine 斜杠命令',
    focused,
    '',
    '剧情与大纲',
    '/novel-discuss [想法] — 剧情讨论（与 AI 讨论故事构思；加 new 开头新建讨论）',
    '/novel-outline — 查看小说大纲 / 分卷分章；/novel-outline <要求> — 与 AI 讨论或规划大纲',
    '/novel-propose [ideation|outline] — 根据最近讨论生成结构化候选方案（需在侧栏确认后应用）',
    '/novel-roundtable [构思|大纲] <问题> — 2–4 位助手多视角圆桌讨论',
    '',
    '设定与结构',
    '/novel-books [list] / /novel-books focus <序号|书名|书ID> — 作品列表与聚焦切换',
    '/novel-characters [姓名或ID] — 人物列表或详情',
    '/novel-world [标题或ID] — 世界观记录（规则/地点/势力/能力/历史/文化）',
    '/novel-timeline [年份] — 时间线事件与纪年警告',
    '/novel-foreshadow — 未回收伏笔看板',
    '/novel-logic — 逻辑关系图统计与缺失端点',
    '/novel-canvas — 故事画布页面与卡片概况',
    '/novel-variables [章节ID] [start|end] — 剧情变量状态与待核对快照',
    '',
    '写作与检查',
    '/novel-write [章节ID] — 章节写作向导进度与待审批候选稿',
    '/novel-review [章节ID] — 运行一致性检查并列出未解决审稿问题',
    '/novel-context [章节ID] — 写作上下文包摘要',
    '/novel-search <关键词> — 全书搜索',
    '',
    '模板与样本',
    '/novel-templates — 提示词模板与题材模板概况',
    '/novel-samples [角色|势力|地点|规则|能力|历史|文化] — 跨书样本库',
    '',
    '选题与绘图',
    '/novel-market [status|scan|trends|analyze|saved|brief] — 热门题材雷达：扫公开榜单、AI 提炼市场信号、查看趋势与收藏、生成开书建议',
    '/novel-illustrate [character|scene|cover|custom|list] — 插画工坊：用已配置的图像模型生成人物立绘/场景/封面，或列出画廊',
    '',
    '提示：斜杠菜单命令名使用英文前缀 novel-；AI 方案与候选稿都只生成候选，正式写入请在侧栏工作台由作者确认。',
  ].join('\n')
}

function parseNewPrefix(text) {
  const match = String(text || '').match(/^(?:new|新建)(?:\s+([\s\S]*))?$/i)
  if (!match) return { isNew: false, rest: String(text || '').trim() }
  return { isNew: true, rest: (match[1] || '').trim() }
}

async function scopedThreads(service, sessionId, bookId, kind) {
  const data = await must(service, 'discussion.threads', bookId ? { bookId } : {}, sessionId)
  return (data.threads || []).filter((t) => t && t.kind === kind && (bookId ? t.bookId === bookId : !t.bookId))
}

async function latestThread(service, sessionId, bookId, kind, { create = false, title = '' } = {}) {
  const threads = await scopedThreads(service, sessionId, bookId, kind)
  if (threads.length > 0) return { thread: threads[0], created: false }
  if (!create) return { thread: null, created: false }
  const thread = await must(service, 'discussion.create', {
    kind,
    ...(bookId ? { bookId } : {}),
    ...(title ? { title } : {}),
  }, sessionId)
  return { thread: thread.thread, created: true }
}

function formatReply({ book, thread, reply, mode = '讨论' }) {
  const meta = reply?.meta || {}
  const parts = [
    `💬 ${mode}（${book ? book.meta?.title || book.id : '未聚焦作品'}）`,
    `线程：${thread.title || '未命名讨论'}（${thread.id}）`,
  ]
  if (meta.provider || meta.model) {
    parts.push(`模型：${[meta.provider, meta.model].filter(Boolean).join(' / ')}${meta.templateName ? ` · 模板：${meta.templateName} v${meta.templateVersion ?? ''}` : ''}`)
  }
  parts.push('────────', String(reply?.content || '（AI 返回了空内容）').trim(), '────────')
  return clip(parts.join('\n'))
}

function formatIdeationProposal(data, thread) {
  const lines = ['📋 构思候选方案（尚未应用，需要作者在侧栏确认）', `线程：${thread.title || '未命名讨论'}`]
  if (data.chosenTitle) lines.push(`书名：${data.chosenTitle}${data.genre ? `（${data.genre}）` : ''}`)
  if (data.audience || data.targetAudience) lines.push(`读者：${data.audience || data.targetAudience}`)
  if (data.coreConflict) lines.push(`核心冲突：${data.coreConflict}`)
  if (data.premise) lines.push(`故事前提：${clip(data.premise, 600)}`)
  if (Array.isArray(data.titleCandidates) && data.titleCandidates.length > 1) lines.push(`备选书名：${data.titleCandidates.join(' / ')}`)
  if (Array.isArray(data.characters) && data.characters.length) lines.push(`人物：${data.characters.map((c) => `${c.name}${c.role ? `（${c.role}）` : ''}`).join('、')}`)
  if (Array.isArray(data.world) && data.world.length) lines.push(`设定：${data.world.map((w) => `${w.title || w.type}${w.type ? `[${w.type}]` : ''}`).join('、')}`)
  if (Array.isArray(data.volumes) && data.volumes.length) lines.push(`分卷：${data.volumes.map((v) => v.title).join(' / ')}`)
  if (Array.isArray(data.foreshadowing) && data.foreshadowing.length) lines.push(`伏笔：${data.foreshadowing.map((f) => f.title).join('、')}`)
  lines.push('', '应用方式：在侧栏「构思与大纲」或「开书向导」打开该线程 → 生成/查看方案 → 由作者点击应用（或新建作品）。斜杠命令不会自动写入正式设定。')
  return lines.join('\n')
}

function formatOutlineProposal(data, thread) {
  const lines = ['📋 大纲候选方案（尚未应用，需要作者在侧栏确认）', `线程：${thread.title || '未命名讨论'}`]
  if (data.summary) lines.push(`摘要：${clip(data.summary, 800)}`)
  const changes = Array.isArray(data.changes) ? data.changes : []
  lines.push(`变更项：${changes.length} 条`)
  for (const [i, c] of changes.slice(0, 30).entries()) {
    const label = c.title || c.id || '(新记录)'
    lines.push(`${i + 1}. ${c.action || 'update'} · ${c.type || 'record'} · ${label}${c.text ? ` — ${clip(c.text, 80)}` : ''}`)
  }
  if (changes.length > 30) lines.push(`…另有 ${changes.length - 30} 条未列出`)
  lines.push('', '应用方式：在侧栏「构思与大纲」打开该大纲线程 → 查看方案差异 → 由作者点击应用。斜杠命令不会自动改动章纲或正文。')
  return lines.join('\n')
}

export function createNovelSlashCommands({ service } = {}) {
  if (!service || typeof service.dispatch !== 'function') {
    throw new TypeError('createNovelSlashCommands requires the novel service')
  }

  function wrap(name, handler) {
    return {
      name,
      description: COMMAND_DESCRIPTIONS[name],
      ...(COMMAND_INPUTS[name] ? { input: { hint: COMMAND_INPUTS[name] } } : {}),
      handler: async (invocation) => {
        const sessionId = invocation?.agent?.id || invocation?.session?.id || undefined
        const raw = String(invocation?.rawInput || '').trim()
        try {
          const text = await handler({ sessionId, raw, service })
          return { kind: 'success', text: clip(text) }
        } catch (error) {
          return { kind: 'error', text: clip(error instanceof Error ? error.message : String(error)) }
        }
      },
    }
  }

  const handlers = {
    async novel({ sessionId }) {
      const view = await loadView(service, sessionId)
      return formatHelp(view)
    },

    async 'novel-books'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const books = Array.isArray(view.books) ? view.books : []
      const [cmd, ...restParts] = raw.split(/\s+/).filter(Boolean)
      const query = restParts.join(' ').trim()
      if (cmd && /^(focus|切换)$/i.test(cmd)) {
        if (!query) throw new Error('用法：/novel-books focus <序号|书名|书ID>')
        let target = null
        const idx = Number(query)
        if (Number.isInteger(idx) && idx >= 1 && idx <= books.length) target = books[idx - 1]
        if (!target) target = books.find((b) => b.id === query) || books.find((b) => (b.title || '') === query)
        if (!target) target = books.find((b) => (b.title || '').includes(query))
        if (!target) throw new Error(`没有找到匹配「${query}」的作品；先运行 /novel-books 查看列表。`)
        await must(service, 'book.focus', { bookId: target.id }, sessionId)
        const detail = await loadView(service, sessionId)
        return `🎯 已聚焦作品：《${target.title || target.id}》（${target.id}）\n${detail.book ? bookHeader(detail.book) : ''}`
      }
      if (!books.length) return '书架还是空的。请先在侧栏工作台创建作品，再回到对话使用 /novel-books。'
      const lines = ['📚 作品列表（按最近更新排序）']
      books.forEach((b, i) => {
        const focused = b.id === view.focusedBookId ? ' ← 当前聚焦' : ''
        lines.push(`${i + 1}. 《${b.title || b.id}》 · ${b.genre || '未设题材'} · ${b.chapters ?? 0}章/${b.words ?? 0}字 · ID: ${b.id}${focused}`)
      })
      lines.push('', '切换作品：/novel-books focus <序号|书名|书ID>')
      return lines.join('\n')
    },

    async 'novel-discuss'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const bookId = view.book && view.focusedBookId ? view.focusedBookId : null
      const book = view.book || null
      const parsed = parseNewPrefix(raw)
      if (!parsed.rest) {
        if (parsed.isNew) {
          const created = await must(service, 'discussion.create', { kind: 'ideation', ...(bookId ? { bookId } : {}) }, sessionId)
          return `🆕 已新建构思讨论线程：${created.thread.title || '未命名讨论'}（${created.thread.id}）。\n继续输入 /novel-discuss <想法> 即可发言。`
        }
        const threads = (await scopedThreads(service, sessionId, bookId, 'ideation')).slice(0, 5)
        return [
          bookId ? `当前作品：${bookHeader(book)}` : '当前未聚焦作品：可以直接在未选作品状态下进行构思讨论。',
          threads.length ? '最近的剧情讨论：' : '还没有构思讨论线程。',
          ...threads.map((t, i) => `${i + 1}. ${t.title || '未命名讨论'}（${t.messageCount ?? 0} 条${t.hasProposal ? ' · 已有方案' : ''}）${t.lastSnippet ? `\n   ${clip(t.lastSnippet, 100)}` : ''}`),
          '',
          '用法：/novel-discuss <你的想法> 开始或继续讨论；/novel-discuss new <想法> 新建线程。',
        ].join('\n')
      }
      let thread
      if (parsed.isNew) {
        thread = (await must(service, 'discussion.create', { kind: 'ideation', ...(bookId ? { bookId } : {}), title: clip(parsed.rest, 60) }, sessionId)).thread
      } else {
        const found = await latestThread(service, sessionId, bookId, 'ideation')
        if (found.thread) thread = found.thread
        else thread = (await must(service, 'discussion.create', { kind: 'ideation', ...(bookId ? { bookId } : {}), title: clip(parsed.rest, 60) }, sessionId)).thread
      }
      const sent = await must(service, 'discussion.send', { threadId: thread.id, message: parsed.rest, ...(bookId ? { bookId } : {}) }, sessionId)
      return formatReply({ book, thread: sent.thread, reply: sent.reply, mode: '剧情讨论' }) + '\n\n下一步：继续 /novel-discuss <想法>；或 /novel-propose ideation 生成结构化候选方案。'
    },

    async 'novel-outline'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      const parsed = parseNewPrefix(raw)
      const wantsList = !raw.trim() || /^(list|列表|查看)$/i.test(raw.trim())
      if (wantsList) {
        const records = Array.isArray(book.records) ? book.records : []
        const outlineRecords = records.filter((r) => ['volume', 'outline', 'scene', 'plan', 'beat'].includes(r.type))
        const chapters = sortChapters(book.chapters)
        if (outlineRecords.length === 0 && chapters.length === 0) {
          return `《${book.meta?.title || bookId}》还没有大纲和章节。\n发送 /novel-outline <你的要求>，与 AI 讨论并规划小说大纲。`
        }
        const lines = [`📝 小说大纲 · ${bookHeader(book)}`]
        if (outlineRecords.length > 0) {
          lines.push('', `大纲记录（${outlineRecords.length} 条）：`)
          for (const r of outlineRecords.slice(0, MAX_LIST)) {
            const nums = [r.volume ? `卷${r.volume}` : '', r.order ? `序${r.order}` : ''].filter(Boolean).join(' ')
            lines.push(`- [${r.type}${nums ? ` ${nums}` : ''}] ${r.title || r.id}${r.text ? `：${clip(r.text.replace(/\s+/g, ' '), 70)}` : ''}`)
          }
          if (outlineRecords.length > MAX_LIST) lines.push(`…另有 ${outlineRecords.length - MAX_LIST} 条记录未列出`)
        }
        lines.push('', `章节（${chapters.length} 章）：`)
        if (chapters.length === 0) lines.push('- 暂无章节')
        for (const ch of chapters.slice(0, MAX_LIST)) {
          lines.push(`- ${chapterLabel(ch)} · ${ch.words ?? 0} 字${ch.locked ? ' · 已锁定' : ''}`)
        }
        if (chapters.length > MAX_LIST) lines.push(`…另有 ${chapters.length - MAX_LIST} 章未列出`)
        lines.push('', '用 /novel-outline <要求> 与 AI 讨论或规划大纲；用 /novel-propose outline 基于最近讨论生成候选方案（需在侧栏确认应用）。')
        return lines.join('\n')
      }
      const text = parsed.rest
      if (!text) {
        if (parsed.isNew) {
          const created = await must(service, 'discussion.create', { kind: 'outline', bookId }, sessionId)
          return `🆕 已新建大纲讨论线程：${created.thread.title || '未命名讨论'}（${created.thread.id}）。\n继续输入 /novel-outline <要求> 即可发言。`
        }
        return `用法：/novel-outline <你的大纲要求>（例如：/novel-outline 帮我规划三卷结构和前十章章纲）`
      }
      let thread
      if (parsed.isNew) {
        thread = (await must(service, 'discussion.create', { kind: 'outline', bookId, title: clip(text, 60) }, sessionId)).thread
      } else {
        const found = await latestThread(service, sessionId, bookId, 'outline')
        if (found.thread) thread = found.thread
        else thread = (await must(service, 'discussion.create', { kind: 'outline', bookId, title: clip(text, 60) }, sessionId)).thread
      }
      const sent = await must(service, 'discussion.send', { threadId: thread.id, message: text, bookId }, sessionId)
      return formatReply({ book, thread: sent.thread, reply: sent.reply, mode: '大纲讨论' }) + '\n\n下一步：继续 /novel-outline <要求>；或 /novel-propose outline 生成可应用候选方案（在侧栏确认）。'
    },

    async 'novel-propose'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const focusedId = view.book && view.focusedBookId ? view.focusedBookId : null
      const arg = raw.trim().toLowerCase()
      let kind = null
      if (/^(outline|大纲)$/.test(arg)) kind = 'outline'
      else if (/^(ideation|构思|讨论)$/.test(arg)) kind = 'ideation'
      else if (arg) throw new Error('用法：/novel-propose [ideation|outline]')
      const bookId = focusedId
      if (kind === 'outline' && !focusedId) throw new Error('生成大纲方案需要先聚焦作品：/novel-books focus <序号|书名|书ID>')
      const candidates = []
      for (const k of (kind ? [kind] : ['outline', 'ideation'])) {
        if (k === 'outline' && !focusedId) continue
        const threads = await scopedThreads(service, sessionId, focusedId, k)
        for (const t of threads) if ((t.messageCount ?? 0) > 0) candidates.push({ kind: k, thread: t })
      }
      if (candidates.length === 0) {
        throw new Error('还没有可用的讨论内容。先运行 /novel-discuss <想法> 或 /novel-outline <要求>，再进行 /novel-propose。')
      }
      candidates.sort((a, b) => String(b.thread.updatedAt || '').localeCompare(String(a.thread.updatedAt || '')))
      const chosen = candidates[0]
      const actualBookId = focusedId
      const data = await must(service, 'discussion.proposal', { threadId: chosen.thread.id, ...(actualBookId ? { bookId: actualBookId } : {}) }, sessionId)
      const thread = data.thread
      const proposal = data.proposal
      if (!proposal || !proposal.data) throw new Error('AI 没有返回可应用的方案，请补充讨论后重试。')
      return chosen.kind === 'outline'
        ? formatOutlineProposal(proposal.data, thread)
        : formatIdeationProposal(proposal.data, thread)
    },

    async 'novel-roundtable'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const focusedId = view.book && view.focusedBookId ? view.focusedBookId : null
      let text = raw.trim()
      let kind = 'ideation'
      const prefix = text.match(/^(outline|大纲|ideation|构思)\s+([\s\S]+)$/i)
      if (prefix) {
        kind = /^(outline|大纲)$/i.test(prefix[1]) ? 'outline' : 'ideation'
        text = prefix[2].trim()
      }
      if (!text) throw new Error('用法：/novel-roundtable [构思|大纲] <你的问题>')
      if (kind === 'outline' && !focusedId) throw new Error('大纲圆桌需要先聚焦作品：/novel-books focus <序号|书名|书ID>')
      const bookId = focusedId
      let thread
      const found = await latestThread(service, sessionId, bookId, kind)
      if (found.thread) thread = found.thread
      else thread = (await must(service, 'discussion.create', { kind, ...(bookId ? { bookId } : {}), title: clip(text, 60) }, sessionId)).thread
      const data = await must(service, 'discussion.roundtable', { threadId: thread.id, message: text, ...(bookId ? { bookId } : {}) }, sessionId)
      const lines = [`🗣 多智能体圆桌 · ${kind === 'outline' ? '大纲' : '构思'}（${view.book?.meta?.title || '未聚焦作品'}）`, `线程：${data.thread.title || '未命名讨论'}（${data.thread.id}）`]
      for (const reply of data.replies || []) {
        lines.push('', `【${reply.agentName || reply.role}】${reply.role ? `（${reply.role}）` : ''}`, String(reply.content || '').trim())
      }
      lines.push('', '圆桌只讨论、不改正式稿。需要结构化方案时运行 /novel-propose 生成候选，并在侧栏确认应用。')
      return lines.join('\n')
    },

    async 'novel-characters'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      const chars = (book.records || []).filter((r) => r.type === 'character')
      const q = raw.trim()
      if (!chars.length) return `《${book.meta?.title || bookId}》还没有人物记录。可在侧栏「世界与人物」或八助手任务中创建。`
      const match = (r) => r.id === q || (r.title || '') === q || (r.title || '').includes(q)
      const found = q ? chars.filter(match) : []
      if (q && found.length === 1) {
        const r = found[0]
        const fields = r.fields || {}
        return clip([
          `👤 人物：${r.title || r.id}（ID: ${r.id}）`,
          fields.role ? `身份：${fields.role}` : '',
          fields.alias ? `别名：${fields.alias}` : '',
          fields.personality ? `性格：${fields.personality}` : '',
          fields.motivation ? `动机：${fields.motivation}` : '',
          fields.growth ? `成长：${fields.growth}` : '',
          fields.backstory ? `背景：${fields.backstory}` : '',
          fields.birthYear !== undefined && fields.birthYear !== null ? `生年：${fields.birthYear}` : '',
          r.text ? `\n${r.text}` : '',
          `\n关联关系与图谱可在侧栏「人物」/「逻辑关系」查看；继续讨论用 /novel-discuss。`,
        ].filter(Boolean).join('\n'))
      }
      const text = [`👥 人物（${chars.length} 位）· ${bookHeader(book)}`]
      if (q && found.length > 1) text.push(`匹配「${q}」的人物：`)
      for (const r of (q ? found : chars).slice(0, MAX_LIST)) {
        const role = r.fields?.role ? ` · ${r.fields.role}` : ''
        text.push(`- ${r.title || r.id}（${r.id}）${role}${r.text ? `：${clip(r.text.replace(/\s+/g, ' '), 70)}` : ''}`)
      }
      if (!q && chars.length > MAX_LIST) text.push(`…另有 ${chars.length - MAX_LIST} 位未列出`)
      if (q && found.length === 0) text.push(`没有找到匹配「${q}」的人物。`)
      text.push('', '查看单人详情：/novel-characters <姓名或ID>')
      return text.join('\n')
    },

    async 'novel-world'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      const types = ['rule', 'place', 'faction', 'ability', 'history', 'culture']
      const world = (book.records || []).filter((r) => types.includes(r.type))
      if (!world.length) return `《${book.meta?.title || bookId}》还没有世界观记录（规则/地点/势力/能力/历史/文化）。可在侧栏「世界与人物」中维护。`
      const q = raw.trim()
      const match = (r) => r.id === q || (r.title || '') === q || (r.title || '').includes(q)
      const found = q ? world.filter(match) : []
      if (q && found.length === 1) {
        const r = found[0]
        const fields = r.fields || {}
        return clip([
          `🌍 [${r.type}] ${r.title || r.id}（${r.id}）`,
          fields.era ? `纪元：${fields.era}` : '',
          fields.region ? `区域：${fields.region}` : '',
          fields.scope ? `范围：${fields.scope}` : '',
          fields.ban ? `禁区/禁忌：${Array.isArray(fields.ban) ? fields.ban.join('、') : fields.ban}` : '',
          r.text ? `\n${r.text}` : '',
        ].filter(Boolean).join('\n'))
      }
      const labels = { rule: '规则', place: '地点', faction: '势力', ability: '能力', history: '历史', culture: '文化' }
      const lines = [`🌍 世界观（${world.length} 条）· ${bookHeader(book)}`]
      for (const type of types) {
        const group = world.filter((r) => r.type === type)
        if (group.length === 0) continue
        lines.push(`- ${labels[type]}（${group.length}）：${group.slice(0, 12).map((r) => r.title || r.id).join('、')}${group.length > 12 ? `…另有 ${group.length - 12} 条` : ''}`)
      }
      if (q) lines.push(found.length ? `匹配「${q}」：${found.map((r) => r.title || r.id).join('、')}` : `没有找到匹配「${q}」的记录。`)
      lines.push('', '查看详情：/novel-world <标题或ID>；逻辑关系：/novel-logic。')
      return lines.join('\n')
    },

    async 'novel-timeline'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      const data = await must(service, 'timeline.board', { bookId }, sessionId)
      const yearFilter = raw.trim() ? Number(raw.trim()) : NaN
      let events = Array.isArray(data.events) ? data.events : []
      if (Number.isFinite(yearFilter)) events = events.filter((ev) => ev.year === yearFilter)
      if (!events.length) {
        return `🕰 ${bookHeader(book)} 的时间线暂无${Number.isFinite(yearFilter) ? ` ${yearFilter} 年` : ''}事件。可在侧栏「时间线」或人物/世界记录中添加事件。`
      }
      const lines = [`🕰 时间线 · ${bookHeader(book)}${Number.isFinite(yearFilter) ? ` · ${yearFilter} 年` : ''}`]
      for (const ev of events.slice(0, MAX_LIST)) {
        const when = [ev.era || '未分纪元', ev.year !== null && ev.year !== undefined ? `${ev.year}年` : '', ev.dateLabel || ''].filter(Boolean).join(' ')
        const extra = [ev.location ? `地点：${ev.location}` : '', ev.sourceTitle ? `来源：${ev.sourceTitle}` : '', ev.flashback ? '回忆/倒叙' : ''].filter(Boolean).join(' · ')
        lines.push(`- [${when}] ${ev.title || ev.id}${extra ? `（${extra}）` : ''}`)
      }
      if (events.length > MAX_LIST) lines.push(`…另有 ${events.length - MAX_LIST} 条未列出`)
      if (Array.isArray(data.warnings) && data.warnings.length) {
        lines.push('', `⚠ 时间线警告 ${data.warnings.length} 条：`)
        for (const w of data.warnings.slice(0, 8)) lines.push(`- ${w.message || w.code}`)
      }
      lines.push('', '按年份筛选：/novel-timeline <年份>；完整编辑在侧栏「时间线」。')
      return lines.join('\n')
    },

    async 'novel-foreshadow'({ sessionId }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      const data = await must(service, 'foreshadow.board', { bookId }, sessionId)
      const stats = data.stats || {}
      const unresolved = (data.items || []).filter((item) => item.status !== 'resolved')
      const lines = [`🪝 伏笔看板 · ${bookHeader(book)}`, `共 ${stats.total ?? 0} 条：已埋设 ${stats.planted ?? 0} / 发展中 ${stats.developing ?? 0} / 暗示 ${stats.hinted ?? 0} / 已回收 ${stats.resolved ?? 0}，逾期 ${stats.overdue ?? 0}`]
      if (!unresolved.length) lines.push('所有伏笔都已回收。')
      else {
        lines.push('', `未回收（${unresolved.length}）：`)
        for (const item of unresolved.slice(0, MAX_LIST)) {
          const target = item.targetTitle || item.targetChapter ? `目标：${item.targetTitle || item.targetChapter}` : ''
          const reveal = item.revealTitle || item.revealChapter ? `揭示：${item.revealTitle || item.revealChapter}` : ''
          lines.push(`- [${item.status}${item.overdue ? '/逾期' : ''}] ${item.title || item.id}${target ? ` · ${target}` : ''}${reveal ? ` · ${reveal}` : ''}`)
        }
      }
      if (Array.isArray(data.warnings) && data.warnings.length) {
        lines.push('', `⚠ 伏笔警告 ${data.warnings.length} 条：`)
        for (const w of data.warnings.slice(0, 6)) lines.push(`- ${w.message || w.code}`)
      }
      lines.push('', '完整看板在侧栏「伏笔与节奏」。')
      return lines.join('\n')
    },

    async 'novel-logic'({ sessionId }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      const graph = await must(service, 'logic.graph', { bookId }, sessionId)
      const stats = graph.stats || {}
      const nodeById = new Map((graph.nodes || []).map((n) => [n.id, n]))
      const edges = Array.isArray(graph.edges) ? graph.edges : []
      const missing = edges.filter((e) => e.missing)
      const lines = [
        `🕸 逻辑关系图 · ${bookHeader(book)}`,
        `节点 ${stats.nodes ?? 0} 个 · 连线 ${stats.edges ?? 0} 条 · 显式关系 ${stats.relationCount ?? 0} 条 · 缺失端点 ${stats.missingEndpoints ?? 0}`,
      ]
      if (edges.length) {
        lines.push('', '连线示例：')
        for (const e of edges.slice(0, 16)) {
          const from = nodeById.get(e.from)?.title || e.from
          const to = nodeById.get(e.to)?.title || e.to
          lines.push(`- ${from} -[${e.label || e.kind}]-> ${to}${e.missing ? '（端点缺失）' : ''}`)
        }
      }
      if (missing.length) {
        lines.push('', `⚠ 缺失端点 ${missing.length} 条：`)
        for (const e of missing.slice(0, 8)) lines.push(`- ${e.from || '?'} → ${e.to || '?'}（${e.label || e.kind}）`)
      }
      lines.push('', '完整图谱在侧栏「逻辑关系」；关系摘要会进入写作上下文与 AI 讨论。')
      return lines.join('\n')
    },

    async 'novel-canvas'({ sessionId }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      const data = await must(service, 'canvas.get', { bookId }, sessionId)
      const page = data.page || {}
      const nodes = Array.isArray(page.nodes) ? page.nodes : []
      const links = Array.isArray(page.links) ? page.links : []
      const frames = Array.isArray(page.frames) ? page.frames : []
      const lines = [
        `🎨 故事画布 · ${bookHeader(book)}`,
        `页面 ${Array.isArray(data.pages) ? data.pages.length : 1} 个 · 当前页「${page.title || page.id}」：${nodes.length} 卡片 / ${links.length} 连线 / ${frames.length} 区域`,
      ]
      if (nodes.length) {
        lines.push('', '卡片：')
        for (const n of nodes.slice(0, 20)) lines.push(`- [${n.kind || 'idea'}] ${n.title || n.id}${n.text ? `：${clip(n.text.replace(/\s+/g, ' '), 60)}` : ''}`)
        if (nodes.length > 20) lines.push(`…另有 ${nodes.length - 20} 张卡片未列出`)
      } else {
        lines.push('当前页还没有卡片。可在侧栏「故事画布」中手动添加，或从作品结构导入。')
      }
      lines.push('', '完整编辑在侧栏「故事画布」；画布摘要会自动进入上下文包与 AI 讨论。')
      return lines.join('\n')
    },

    async 'novel-variables'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      const tokens = raw.split(/\s+/).filter(Boolean)
      let chapterId = null
      let position = 'end'
      for (const token of tokens) {
        if (token === 'start' || token === '章首') position = 'start'
        else if (token === 'end' || token === '章末') position = 'end'
        else if (!chapterId) chapterId = token
      }
      const args = { bookId, ...(chapterId ? { chapterId, position } : {}) }
      const data = await must(service, 'variables.get', args, sessionId)
      const lines = [`📊 剧情变量 · ${bookHeader(book)}`, `状态：${data.enabled ? '已启用' : '未启用（需在侧栏「状态变量」中启用后才会写入变化快照）'}`]
      if (chapterId) lines.push(`读取位置：${chapterId} · ${position === 'start' ? '章首' : '章末'}`)
      else lines.push('读取位置：最新状态')
      lines.push(`快照 ${data.snapshots?.length ?? 0} 个 · 待核对 ${data.needsReviewCount ?? 0} 个`)
      if (Object.keys(data.state || {}).length === 0) {
        lines.push('当前状态为空。')
      } else {
        lines.push('', '当前状态：', clip(JSON.stringify(data.state, null, 2), 1800))
      }
      if (data.snapshotId) lines.push(`当前快照：${data.snapshotId}`)
      lines.push('', '提示：变量默认关闭。启用后在侧栏「状态变量」中预览并确认变更；写前文时只读取该章开始前的值；快照与恢复需要作者在侧栏确认。')
      return lines.join('\n')
    },

    async 'novel-write'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      const chapter = findChapter(book, raw.trim())
      if (!chapter) throw new Error(`没有找到章节「${raw.trim()}」。先运行 /novel-write 查看最近章节，或在侧栏「章节」中选择。`)
      const guide = await call(service, 'guide.get', { bookId, chapterId: chapter.id }, sessionId)
      const draftsRes = await call(service, 'draft.list', { bookId, status: 'pending' }, sessionId)
      const lines = [`✍️ 写作状态 · ${bookHeader(book)}`, `章节：${chapterLabel(chapter)}（${chapter.id}） · ${chapter.words ?? 0} 字${chapter.locked ? ' · 已锁定' : ''}`]
      if (guide.ok && guide.data) {
        const done = (guide.data.steps || []).filter((s) => s.done).map((s) => s.label)
        const pending = (guide.data.steps || []).filter((s) => !s.done).map((s) => s.label)
        const current = (guide.data.steps || []).find((s) => s.id === guide.data.currentStep)
        lines.push(`写作向导：当前步骤「${current?.label || guide.data.currentStep}」；已完成：${done.length ? done.join(' → ') : '暂无'}`)
        if (pending.length) lines.push(`待完成：${pending.join(' → ')}`)
        if ((guide.data.steps || []).find((s) => s.id === 'outline')?.done === false) lines.push('提示：本章尚未关联卷章/场景大纲，先在侧栏「大纲」补齐。')
        if (guide.data.outline?.unresolvedThreads > 0) lines.push(`提示：还有 ${guide.data.outline.unresolvedThreads} 条未回收伏笔。`)
      } else {
        lines.push(`写作向导：${failText(guide)}`)
      }
      const drafts = draftsRes.ok ? (draftsRes.data?.drafts || []) : []
      lines.push(drafts.length ? `待审批候选稿 ${drafts.length} 份：${drafts.slice(0, 8).map((d) => d.title || d.id).join('、')}` : '当前没有待审批候选稿。')
      lines.push('', '继续：在侧栏「章节」打开正文，使用 AI 写作辅助/写作向导；/novel-context 查看上下文包；/novel-review 运行一致性检查。')
      return lines.join('\n')
    },

    async 'novel-review'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      let chapterId = raw.trim() || null
      if (chapterId) {
        const ch = findChapter(book, chapterId)
        if (!ch || ch.id !== chapterId) {
          if (!ch) throw new Error(`没有找到章节「${chapterId}」。先运行 /novel-review 检查整本书。`)
          chapterId = ch.id
        }
      }
      const result = await must(service, 'review.run', { bookId, ...(chapterId ? { chapterId } : {}) }, sessionId)
      const summary = result.summary || {}
      const byCategory = summary.byCategory || {}
      const lines = [
        `🔍 一致性审稿 · ${bookHeader(book)}${chapterId ? ` · 章节 ${chapterId}` : ' · 全书'}`,
        `检查 ${result.stats?.chaptersChecked ?? 0} 章 / ${result.stats?.totalWords ?? 0} 字：问题 ${summary.total ?? 0} 条（错误 ${summary.bySeverity?.error ?? 0} / 警告 ${summary.bySeverity?.warning ?? 0} / 提示 ${summary.bySeverity?.info ?? 0}）`,
        `分类：世界观 ${byCategory.world ?? 0} · 人物 ${byCategory.character ?? 0} · 时间线 ${byCategory.timeline ?? 0} · 情节 ${byCategory.plot ?? 0} · 文风 ${byCategory.style ?? 0}；待处理 AI 审稿发现 ${summary.aiOpen ?? 0} 条`,
      ]
      const warnings = Array.isArray(result.warnings) ? result.warnings : []
      if (warnings.length) {
        lines.push('', '主要问题：')
        for (const w of warnings.slice(0, 14)) lines.push(`- [${w.severity}/${w.category}] ${w.message || w.code}${w.chapterTitle ? `（${w.chapterTitle}）` : ''}${w.suggestion ? `\n  建议：${clip(w.suggestion, 100)}` : ''}`)
        if (warnings.length > 14) lines.push(`…另有 ${warnings.length - 14} 条未列出`)
      } else {
        lines.push('', '未发现规则级一致性问题。')
      }
      const openFindings = (result.aiFindings || []).filter((f) => !f.resolved)
      if (openFindings.length) {
        lines.push('', `未解决 AI 审稿发现（${openFindings.length}）：`)
        for (const f of openFindings.slice(0, 8)) lines.push(`- [${f.category || 'review'}] ${clip(f.message || '', 120)}`)
      }
      lines.push('', '完整审稿与 AI 审稿在侧栏「审稿」。')
      return lines.join('\n')
    },

    async 'novel-context'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      let chapter = findChapter(book, raw.trim())
      const args = { bookId, task: 'continue' }
      if (chapter) args.chapterId = chapter.id
      const pack = await must(service, 'context.pack', args, sessionId)
      const sources = Array.isArray(pack.sources) ? pack.sources : []
      const omitted = Array.isArray(pack.omitted) ? pack.omitted : []
      const prompt = String(pack.prompt || '')
      const lines = [
        `📦 写作上下文包 · ${bookHeader(book)}${chapter ? ` · ${chapterLabel(chapter)}` : ''}`,
        `来源 ${sources.length} 项 · 省略 ${omitted.length} 项 · 预算 ${pack.budget ?? '默认'} · 提示词 ${prompt.length} 字`,
      ]
      if (sources.length) lines.push('', '来源：', ...sources.slice(0, 12).map((s) => `- ${typeof s === 'string' ? s : s.title || s.id || JSON.stringify(s)}`))
      if (omitted.length) lines.push('', `省略项：${omitted.slice(0, 12).join('、')}${omitted.length > 12 ? '…' : ''}`)
      if (/### 剧情变量/.test(prompt)) lines.push('包含：剧情变量（本章开始前状态）')
      if (/### 故事画布摘要/.test(prompt)) lines.push('包含：故事画布摘要')
      lines.push('', '提示词预览：', clip(prompt, 2200))
      lines.push('', '完整上下文包与复制功能在侧栏「章节」→「生成上下文包」。')
      return lines.join('\n')
    },

    async 'novel-search'({ sessionId, raw }) {
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      const keyword = raw.trim()
      if (!keyword) throw new Error('用法：/novel-search <关键词>')
      const data = await must(service, 'search.query', { bookId, keyword }, sessionId)
      const results = data.results || []
      const lines = [`🔎 搜索“${keyword}” · ${bookHeader(book)}`, `命中 ${results.length} 项${data.omitted?.length ? `，因预算省略 ${data.omitted.length} 项` : ''}`]
      for (const r of results.slice(0, 15)) {
        lines.push(`- [${r.kind || r.type}] ${r.title || r.id}${r.snippet ? `：${r.snippet}` : ''}`)
      }
      if (results.length > 15) lines.push(`…另有 ${results.length - 15} 项未列出`)
      lines.push('', '替换请用侧栏「章节」→「整书查找替换」（先预览再确认）。')
      return lines.join('\n')
    },

    async 'novel-templates'({ sessionId }) {
      const prompts = await must(service, 'prompts.list', {}, sessionId)
      const genres = await must(service, 'genres.list', {}, sessionId)
      const lines = ['🧩 模板与题材库']
      lines.push('', `提示词模板（${prompts.templates?.length ?? 0}）：`)
      if (!prompts.templates?.length) lines.push('- 暂无（可在侧栏「开书与工坊 → 模板与样本库」创建）')
      for (const t of (prompts.templates || []).slice(0, 20)) lines.push(`- ${t.enabled === false ? '○' : '●'} ${t.name} · ${t.task}${t.role ? ` · 角色:${t.role}` : ''}${t.genre ? ` · 题材:${t.genre}` : ''} · v${t.currentVersion}`)
      lines.push('', `题材模板（${genres.templates?.length ?? 0}）：`)
      for (const g of (genres.templates || []).slice(0, 20)) lines.push(`- ${g.builtIn ? '内置' : '自定义'} · ${g.name}${g.genre ? `（${g.genre}）` : ''}${g.summary ? `：${clip(g.summary, 50)}` : ''}`)
      lines.push('', '管理入口：侧栏「开书与工坊 → 模板与样本库」。')
      return lines.join('\n')
    },

    async 'novel-samples'({ sessionId, raw }) {
      const kindMap = { 角色: 'character', 人物: 'character', character: 'character', 势力: 'faction', faction: 'faction', 地点: 'place', place: 'place', 规则: 'rule', rule: 'rule', 能力: 'ability', ability: 'ability', 历史: 'history', history: 'history', 文化: 'culture', culture: 'culture' }
      const arg = raw.trim()
      let kind = null
      if (arg) {
        kind = kindMap[arg] || kindMap[arg.toLowerCase()]
        if (!kind) throw new Error('用法：/novel-samples [角色|势力|地点|规则|能力|历史|文化]')
      }
      const data = await must(service, 'samples.list', kind ? { kind } : {}, sessionId)
      const samples = data.samples || []
      if (!samples.length) return '跨书样本库目前为空。可在侧栏「开书与工坊 → 模板与样本库 → 跨书样本」从当前作品记录保存，或 /novel-samples 查看。'
      const lines = [`📦 跨书样本（${samples.length}）`]
      for (const s of samples.slice(0, 25)) lines.push(`- [${s.kind}] ${s.title || s.id}${s.text ? `：${clip(s.text.replace(/\s+/g, ' '), 60)}` : ''}${s.sourceBookId ? `（来源 ${s.sourceBookId}）` : ''}`)
      if (samples.length > 25) lines.push(`…另有 ${samples.length - 25} 条未列出`)
      lines.push('', '复制到当前作品请在侧栏「模板与样本库」中确认执行。')
      return lines.join('\n')
    },

    async 'novel-market'({ sessionId, raw }) {
      const tokens = raw.trim().split(/\s+/).filter(Boolean)
      const cmd = (tokens.shift() || 'status').toLowerCase()
      const platformAliases = { 番茄: 'fanqie', fanqie: 'fanqie', 起点: 'qidian', qidian: 'qidian', 晋江: 'jinjiang', jinjiang: 'jinjiang' }
      if (cmd === 'scan' || cmd === '扫榜' || cmd === '刷新') {
        const platforms = tokens.map((t) => platformAliases[t] || platformAliases[t.toLowerCase()] || null).filter(Boolean)
        const args = { force: true, ...(platforms.length ? { platforms } : {}) }
        const data = await must(service, 'market.scan', args, sessionId)
        const scan = data.scan
        const lines = [`📡 热门题材雷达 · 扫榜完成（${String(scan.createdAt || '').replace('T', ' ').slice(0, 19)}）${data.cached ? ' · 30 分钟内复用' : ''}`]
        for (const source of scan.sources || []) {
          lines.push(`- ${source.platformLabel} · ${source.listLabel}：${source.status === 'ok' ? `${source.itemsCount ?? (source.items || []).length} 条` : `读取失败（${source.error || '未知错误'}）`}`)
        }
        if (scan.partial) lines.push('', '⚠ 部分榜单读取失败，已保留成功来源。')
        const state = await must(service, 'market.get', {}, sessionId)
        lines.push('', `共识别 ${scan.totalItems ?? 0} 条（每榜最多 30 条，非完整榜单）。默认已选 ${state.defaultSelectedIds?.length ?? 0} 部新书优先作品。`)
        lines.push('下一步：/novel-market analyze 开始 AI 分析；/novel-market trends 查看趋势。')
        return lines.join('\n')
      }
      if (cmd === 'analyze' || cmd === '分析') {
        const state = await must(service, 'market.get', {}, sessionId)
        const scan = state.latestScan
        if (!scan) throw new Error('还没有榜单快照，请先运行 /novel-market scan')
        const selectedIds = tokens.length ? tokens : (state.defaultSelectedIds || [])
        if (!selectedIds.length) throw new Error('没有可分析的作品，请先 /novel-market scan')
        const data = await must(service, 'market.analyze', { scanId: scan.id, selectedIds }, sessionId)
        const report = data.report
        const lines = [`🧭 热门题材分析 · 已选 ${report.selectedCount} 部作品${report.model ? ` · ${report.model}` : ''}`]
        if (report.summary) lines.push('', report.summary)
        lines.push('')
        const typeLabels = { genre: '热门题材', protagonist: '主角身份', advantage: '金手指/核心优势', opening: '开局爆点', relationship: '关系卖点', title: '标题句式', differentiation: '差异化机会', crowded: '拥挤套路' }
        for (const [i, signal] of (report.signals || []).entries()) {
          lines.push(`${i + 1}. [${signal.typeLabel || typeLabels[signal.type] || signal.type}] ${signal.name} — ${signal.summary}`)
          lines.push(`   热度:${signal.heat} 拥挤度:${signal.crowding}${signal.evidence?.length ? ` 证据:${signal.evidence.join('、')}` : ' 证据:待核实'}${signal.trend ? ` 趋势:${signal.trend}` : ''}`)
        }
        if (report.productionFoundation) {
          const pf = report.productionFoundation
          lines.push('', `开书基础建议：${[pf.genre && `题材 ${pf.genre}`, pf.progression && `推进 ${pf.progression}`, pf.notes].filter(Boolean).join('；')}`)
        }
        lines.push('', '保存收藏：/novel-market save <序号...>；生成开书建议：/novel-market brief <序号...>（需已聚焦作品）')
        return lines.join('\n')
      }
      if (cmd === 'save' || cmd === '收藏') {
        const state = await must(service, 'market.get', {}, sessionId)
        const report = state.latestReport
        if (!report) throw new Error('还没有 AI 分析报告，请先运行 /novel-market analyze')
        const indexes = tokens.map((t) => Number(t) - 1).filter((n) => Number.isInteger(n) && n >= 0)
        if (!indexes.length) throw new Error('用法：/novel-market save <信号序号...>')
        const data = await mustAsAuthor(service, 'market.saveTopics', { reportId: report.id, signalIndexes: indexes }, sessionId)
        return `⭐ 已收藏 ${data.savedCount} 条市场信号。查看：/novel-market saved`
      }
      if (cmd === 'brief' || cmd === '开书' || cmd === '建议') {
        const view = await loadView(service, sessionId)
        const { bookId } = requireBook(view)
        const state = await must(service, 'market.get', {}, sessionId)
        const report = state.latestReport
        if (!report) throw new Error('还没有 AI 分析报告，请先运行 /novel-market analyze')
        const indexes = tokens.map((t) => Number(t) - 1).filter((n) => Number.isInteger(n) && n >= 0)
        if (!indexes.length) throw new Error('用法：/novel-market brief <信号序号...>')
        const data = await mustAsAuthor(service, 'market.createBrief', { bookId, reportId: report.id, signalIndexes: indexes }, sessionId)
        const rec = data.record
        return [
          `📝 已生成市场选题建议（建议标记，需作者确认后进入默认约束）`,
          `记录：${rec.title}（${rec.id}）`,
          rec.fields?.premise ? `起始想法：${rec.fields.premise}` : '',
          rec.fields?.goldenFinger ? `核心优势：${rec.fields.goldenFinger}` : '',
          rec.fields?.first30Promise ? `前30章承诺：${rec.fields.first30Promise}` : '',
          '在侧栏「世界与人物」或「开书与工坊」中查看并确认该立项记录。',
        ].filter(Boolean).join('\n')
      }
      if (cmd === 'trends' || cmd === '趋势') {
        const state = await must(service, 'market.get', {}, sessionId)
        if (!state.latestScan) throw new Error('还没有榜单快照，请先运行 /novel-market scan')
        const lines = [`📈 题材趋势跟踪（${state.trends?.hasHistory ? '已与上一次扫榜比较' : '首次扫榜，仅显示当前高频'}）`]
        for (const t of state.trends?.items || []) lines.push(`- [${t.trend}] ${t.kind}：${t.name}（${t.count} 本${t.previousCount ? `，上次 ${t.previousCount} 本` : ''}）`)
        if (!(state.trends?.items || []).length) lines.push('暂无分类/标签频次数据。')
        return lines.join('\n')
      }
      if (cmd === 'saved' || cmd === '收藏列表') {
        const state = await must(service, 'market.get', {}, sessionId)
        const topics = state.savedTopics || []
        if (!topics.length) return '还没有收藏的市场信号。先用 /novel-market analyze 分析，再 /novel-market save <序号...> 收藏。'
        return [`⭐ 已收藏的热门题材（${topics.length}）`, ...topics.slice(0, 30).map((t) => `- [${t.typeLabel || t.type}] ${t.name} — ${clip(t.summary, 80)}（热度:${t.heat} 拥挤度:${t.crowding}${t.trend ? ` ${t.trend}` : ''}）`)].join('\n')
      }
      if (cmd === 'status' || cmd === '状态' || cmd === '概况') {
        const state = await must(service, 'market.get', {}, sessionId)
        const lines = ['📡 热门题材雷达状态']
        if (!state.latestScan) {
          lines.push('还没有榜单快照。运行 /novel-market scan 扫榜。')
          return lines.join('\n')
        }
        lines.push(`最近扫榜：${String(state.latestScan.createdAt || '').replace('T', ' ').slice(0, 19)} · ${state.latestScan.totalItems ?? 0} 条${state.latestScan.partial ? '（部分失败）' : ''}`)
        lines.push(`趋势：${state.trends?.hasHistory ? '有历史可比' : '首次扫榜，仅当前高频'}`)
        lines.push(`最新报告：${state.latestReport ? `${state.latestReport.signals?.length ?? 0} 条信号 · ${String(state.latestReport.createdAt || '').replace('T', ' ').slice(0, 19)}` : '暂无（/novel-market analyze）'}`)
        lines.push(`收藏：${(state.savedTopics || []).length} 条`)
        lines.push('', '命令：scan | trends | analyze | save <序号> | brief <序号> | saved')
        return lines.join('\n')
      }
      throw new Error('用法：/novel-market [status|scan|trends|analyze|save <序号...>|brief <序号...>|saved]')
    },

    async 'novel-illustrate'({ sessionId, raw }) {
      const tokens = raw.trim().split(/\s+/).filter(Boolean)
      const cmd = (tokens.shift() || 'help').toLowerCase()
      if (cmd === 'list' || cmd === '列表' || cmd === '画廊') {
        const view = await loadView(service, sessionId)
        const { book } = requireBook(view)
        const data = await must(service, 'image.list', { bookId: book.id }, sessionId)
        if (!data.images?.length) return '当前作品还没有插画。可用 /novel-illustrate character <人物> 生成人物立绘。'
        const recName = (id) => (book.records || []).find((r) => r.id === id)?.title || id
        const chName = (id) => findChapter(book, id)?.title || id
        return [`🖼 插画画廊（${data.images.length}）`, ...data.images.slice(0, 20).map((img) => `- [${img.kind}] ${img.title || img.id} · ${img.providerId}/${img.model}${img.targetId ? ` · 人物:${recName(img.targetId)}` : ''}${img.chapterId ? ` · 章节:${chName(img.chapterId)}` : ''}`)].join('\n')
      }
      if (cmd === 'providers' || cmd === '模型') {
        const data = await must(service, 'image.profiles', {}, sessionId)
        return ['🎨 图像模型 Provider', ...(data.providers || []).map((p) => `- ${p.id === data.defaultProviderId ? '★' : ' '} ${p.name}（${p.id}）· ${p.kind} · ${p.model} · Key:${p.keyConfigured ? '已配置' : '未配置'}（${p.apiKeyEnv}）`)].join('\n')
      }
      const view = await loadView(service, sessionId)
      const { book, bookId } = requireBook(view)
      if (!['character', 'scene', 'cover', 'custom', '人物', '场景', '封面', '自由'].includes(cmd)) {
        return [
          '🖼 插画工坊命令',
          '用法：/novel-illustrate character <人物名或ID> [画风] [补充要求]',
          '      /novel-illustrate scene <章节ID或标题> [补充要求]',
          '      /novel-illustrate cover [补充要求]',
          '      /novel-illustrate custom <画面描述>',
          '      /novel-illustrate list / providers',
          '画风：painted（彩绘厚涂）、watercolor（水彩）、chinese（国风工笔）、anime（日系动漫）、realistic（写实电影）、ink（水墨）、none',
          '说明：生成需要作者在插画工坊已保存图像模型 API Key；结果会保存到当前作品画廊。',
        ].join('\n')
      }
      let kind = { 人物: 'character', 场景: 'scene', 封面: 'cover', 自由: 'custom' }[cmd] || cmd
      let targetId = null
      let chapterId = null
      let style = 'painted'
      const styles = ['painted', 'watercolor', 'chinese', 'anime', 'realistic', 'ink', 'none']
      if (kind === 'character') {
        const name = tokens.shift()
        if (!name) throw new Error('用法：/novel-illustrate character <人物名或ID> [画风] [补充要求]')
        const chars = (book.records || []).filter((r) => r.type === 'character')
        const found = chars.find((c) => c.id === name) || chars.find((c) => (c.title || '') === name) || chars.find((c) => (c.title || '').includes(name))
        if (!found) throw new Error(`没有找到人物「${name}」`)
        targetId = found.id
      } else if (kind === 'scene') {
        const chArg = tokens.shift()
        if (chArg) {
          const chapter = findChapter(book, chArg)
          if (!chapter) throw new Error(`没有找到章节「${chArg}」`)
          chapterId = chapter.id
        }
      }
      if (tokens.length && styles.includes(tokens[0].toLowerCase())) style = tokens.shift().toLowerCase()
      const prompt = tokens.join(' ').trim()
      if (kind === 'custom' && !prompt) throw new Error('用法：/novel-illustrate custom <画面描述>')
      const args = { bookId, kind, style, providerId: undefined, wait: true, ...(targetId ? { targetId } : {}), ...(chapterId ? { chapterId } : {}), ...(prompt ? { prompt } : {}) }
      // Prefer default provider configured in the sidebar; providerId omitted lets the service resolve the default.
      delete args.providerId
      const data = await mustAsAuthor(service, 'image.generate', args, sessionId)
      const img = data.image
      return [
        `🖼 插画已生成并保存到当前作品`,
        `标题：${img.title || img.id}`,
        `类型：${img.kind}${img.targetId ? ` · 人物 ${img.targetId}` : ''}${img.chapterId ? ` · 章节 ${img.chapterId}` : ''}`,
        `模型：${img.providerId} / ${img.model}${img.width && img.height ? ` · ${img.width}×${img.height}` : ''}`,
        `图片 ID：${img.id}`,
        '在侧栏「插画工坊」画廊查看、下载或删除。',
      ].join('\n')
    },
  }

  return NOVEL_SLASH_COMMAND_NAMES.map((name) => wrap(name, handlers[name]))
}

const COMMAND_INPUTS = {
  'novel-books': '[list | focus <序号|书名|书ID>]',
  'novel-discuss': '[new] [<你的想法>]',
  'novel-outline': '[list | new] [<大纲要求>]',
  'novel-propose': '[ideation|outline]',
  'novel-roundtable': '[构思|大纲] <你的问题>',
  'novel-characters': '[<姓名或ID>]',
  'novel-world': '[<标题或ID>]',
  'novel-timeline': '[<年份>]',
  'novel-variables': '[<章节ID>] [start|end]',
  'novel-write': '[<章节ID或标题>]',
  'novel-review': '[<章节ID>]',
  'novel-context': '[<章节ID或标题>]',
  'novel-search': '<关键词>',
  'novel-samples': '[角色|势力|地点|规则|能力|历史|文化]',
  'novel-market': '[status|scan|trends|analyze|save <序号...>|brief <序号...>|saved]',
  'novel-illustrate': '[character <人物>|scene <章节>|cover|custom <描述>|list|providers] [画风] [补充要求]',
}

const COMMAND_DESCRIPTIONS = {
  novel: '创作命令总览 / Novel-Engine command help and current book overview',
  'novel-books': '作品列表与聚焦切换 / List books and focus one (/novel-books focus <id|title|index>)',
  'novel-discuss': '剧情讨论：与 AI 讨论故事构思 / AI story ideation discussion',
  'novel-outline': '小说大纲：查看大纲或与 AI 讨论规划 / View or discuss the novel outline with AI',
  'novel-propose': '生成结构化候选方案（构思/大纲，需在侧栏确认应用） / Generate a structured proposal (candidate only)',
  'novel-roundtable': '多智能体圆桌讨论（构思/大纲） / Multi-agent roundtable discussion',
  'novel-characters': '人物设定：列表或详情 / Characters: list or show one',
  'novel-world': '世界观：规则、地点、势力、能力、历史、文化 / Worldbuilding records',
  'novel-timeline': '时间线与纪年警告 / Timeline events and chronology warnings',
  'novel-foreshadow': '伏笔看板：未回收伏笔与逾期 / Foreshadow board: unresolved threads',
  'novel-logic': '逻辑关系图谱统计与缺失端点 / Logic graph summary and missing endpoints',
  'novel-canvas': '故事画布页面与卡片概况 / Story canvas overview',
  'novel-variables': '剧情变量状态、快照与待核对 / Plot variables state, snapshots and review flags',
  'novel-write': '章节写作向导进度与待审批候选稿 / Chapter writing wizard status and pending drafts',
  'novel-review': '运行一致性审稿并列出未解决问题 / Run consistency review and list open issues',
  'novel-context': '查看写作上下文包摘要 / Preview the writing context pack',
  'novel-search': '全书搜索 / Search the whole book',
  'novel-templates': '提示词模板与题材模板概况 / Prompt and genre template overview',
  'novel-samples': '跨书角色与世界样本库 / Cross-book character and world sample library',
  'novel-market': '热门题材雷达：扫公开榜单、AI 市场信号、趋势与开书建议 / Market radar: public rankings, AI signals and trends',
  'novel-illustrate': '插画工坊：生成人物立绘、彩绘场景或封面 / Illustration studio: character portraits, scenes and covers',
}
