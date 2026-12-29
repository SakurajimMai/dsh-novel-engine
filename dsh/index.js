import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Schema from '@deepseek-ai/schemastery'
import { HarnessError } from '@deepseek-ai/dsh-error'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { ACTIONS, createNovelService } from './core/service.js'
import { createNovelStore, defaultDataDir } from './core/store.js'
import { NOVEL_HTTP_PATH, createNovelHttpRoute } from './http.js'
import { TOOL_NAMES, createNovelToolSpecs } from './tools.js'
import { NOVEL_SLASH_COMMAND_NAMES, createNovelSlashCommands } from './commands.js'

export const name = 'novel-engine'
export const inject = ['tools']

const SKILLS_DIR = fileURLToPath(new URL('../skills', import.meta.url))
const PROMPT_SECTION_NAME = 'novel-engine:active-book'
const PROMPT_SECTION_ORDER = 5200

export class NovelEngineError extends HarnessError {
  constructor(message, code, options) {
    super(message, code, options)
    this.name = 'NovelEngineError'
  }
}

export const Config = Schema.object({
  dataDir: Schema.string()
    .description('Optional absolute directory path for the Novel-Engine library (overrides NOVEL_DATA_DIR; defaults to ~/.novel-engine/library).'),
  injectPrompt: Schema.boolean()
    .default(true)
    .description('Inject concise Novel-Engine guidance and active focused book context into the system prompt.'),
})

function readLaunchEnv(ctx) {
  const snapshot = typeof ctx?.get === 'function' ? ctx.get('launchEnvironment') : undefined
  const env = { ...process.env }
  if (snapshot && typeof snapshot.get === 'function') {
    for (const key of ['NOVEL_DATA_DIR', 'HOME', 'USERPROFILE']) {
      const entry = snapshot.get(key)
      if (entry && typeof entry.value === 'string') {
        env[key] = entry.value
      }
    }
  }
  return env
}

function normalizeConfigString(value) {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function parseSkillFrontmatter(raw) {
  const normalized = String(raw || '').replace(/\r\n/g, '\n')
  if (!normalized.startsWith('---\n')) {
    return { meta: {}, content: normalized.trim() }
  }
  const endIdx = normalized.indexOf('\n---\n', 4)
  if (endIdx === -1) {
    return { meta: {}, content: normalized.trim() }
  }
  const header = normalized.slice(4, endIdx)
  const content = normalized.slice(endIdx + 5).trim()
  const meta = {}
  for (const line of header.split('\n')) {
    const colon = line.indexOf(':')
    if (colon <= 0) continue
    const key = line.slice(0, colon).trim()
    let val = line.slice(colon + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith('\'') && val.endsWith('\''))) {
      val = val.slice(1, -1)
    }
    if (key) meta[key] = val
  }
  return { meta, content }
}

export function loadBundledSkills(skillsDir = SKILLS_DIR) {
  if (!fs.existsSync(skillsDir)) return []
  const entries = fs.readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))

  const skills = []
  for (const entry of entries) {
    const dir = path.join(skillsDir, entry.name)
    const filePath = path.join(dir, 'SKILL.md')
    if (!fs.existsSync(filePath)) continue
    const raw = fs.readFileSync(filePath, 'utf8')
    const { meta, content } = parseSkillFrontmatter(raw)
    const skillName = (meta.name || entry.name).trim()
    const description = (meta.description || '').trim()
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skillName) || !description || !content) continue
    skills.push({
      name: skillName,
      description,
      source: 'bundled',
      provider: 'novel-engine',
      path: filePath,
      resourceBase: { kind: 'directory', path: dir },
      invocation: { modelInvocable: true, userInvocable: true },
      content,
    })
  }
  return skills
}

function registerConnectionRoute(scope, service) {
  if (typeof scope?.connection?.fetch?.register !== 'function') return
  const register = () => scope.connection.fetch.register({
    path: NOVEL_HTTP_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: createNovelHttpRoute(service),
  })
  if (typeof scope.effect === 'function') {
    scope.effect(register, 'novel-engine: http workbench route')
  } else {
    register()
  }
}

function registerNovelSlashCommands(scope, service) {
  const commandsService = scope?.commands
  if (!commandsService || typeof commandsService.register !== 'function') return
  const disposers = []
  for (const definition of createNovelSlashCommands({ service })) {
    try {
      const dispose = commandsService.register(definition)
      if (typeof dispose === 'function') disposers.push(dispose)
    } catch {
      // Ignore duplicate or unavailable slash command registration defensively
    }
  }
  if (typeof scope.effect === 'function' && disposers.length > 0) {
    scope.effect(() => () => {
      for (const dispose of disposers) {
        try { dispose() } catch { /* ignore */ }
      }
    }, 'novel-engine: slash commands')
  }
}

function registerBundledSkills(scope) {
  const skillsService = scope?.skills
  if (!skillsService || typeof skillsService.register !== 'function') return
  const skills = loadBundledSkills()
  for (const skill of skills) {
    try {
      skillsService.register(skill)
    } catch {
      // Ignore duplicate or stub skill registry errors defensively
    }
  }
}

function attachDiscussionLlm(scope, service) {
  if (typeof service?.setLlmRunner !== 'function') return
  const llm = scope?.llm
  const defaultModel = scope?.agentDefaultModel
  if (!llm || typeof llm.stream !== 'function' || !defaultModel || typeof defaultModel.currentSelection !== 'function') return
  service.setLlmRunner(async ({ system, messages, maxTokens, signal }) => {
    let selection
    try {
      selection = defaultModel.currentSelection()
    } catch {
      throw new Error('DSH 默认模型尚未配置')
    }
    if (!selection || !selection.provider || !selection.model) {
      throw new Error('DSH 默认模型尚未配置')
    }
    const options = {
      provider: selection.provider,
      model: selection.model,
      messages: Array.isArray(messages) ? messages : [],
      ...(typeof system === 'string' && system.trim() ? { system } : {}),
      ...(Number.isInteger(maxTokens) && maxTokens > 0 ? { maxTokens } : {}),
      ...(signal ? { signal } : {}),
    }
    let text = ''
    let usage = null
    let finishKind = ''
    let failureMessage = ''
    for await (const chunk of llm.stream(options)) {
      if (!chunk) continue
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
        text += chunk.text
      } else if (chunk.type === 'usage' && chunk.usage && typeof chunk.usage === 'object') {
        usage = chunk.usage
      } else if (chunk.type === 'finish') {
        finishKind = chunk.reason?.kind || ''
        if (finishKind === 'error' || finishKind === 'aborted') {
          failureMessage = chunk.reason?.failure?.message || chunk.reason?.failure?.code || '模型调用失败'
        }
      }
    }
    if (finishKind === 'error' || finishKind === 'aborted') {
      throw new Error(failureMessage || '模型调用失败')
    }
    if (!text.trim()) throw new Error('模型返回了空回复')
    return { text: text.trim(), provider: selection.provider, model: selection.model, usage }
  })
  if (typeof scope.effect === 'function') {
    scope.effect(() => () => {
      service.setLlmRunner(null)
    }, 'novel-engine: discussion llm runner')
  }
}

function attachImageRuntime(scope, service) {
  if (typeof service?.setImageRuntime !== 'function') return
  const env = readLaunchEnv(scope)
  const getCredentials = () => {
    if (scope?.credentials && typeof scope.credentials.resolve === 'function') return scope.credentials
    if (typeof scope?.get === 'function') {
      const candidate = scope.get('credentials')
      if (candidate && typeof candidate.resolve === 'function') return candidate
    }
    return null
  }
  const envValue = (ref) => {
    const fromLaunch = env && typeof env[ref] === 'string' ? env[ref].trim() : ''
    if (fromLaunch) return fromLaunch
    return typeof process !== 'undefined' && typeof process.env?.[ref] === 'string' ? process.env[ref].trim() : ''
  }
  service.setImageRuntime({
    resolveCredential: async (ref) => {
      const credentials = getCredentials()
      if (credentials) {
        try {
          const hit = await credentials.resolve(ref)
          if (hit && typeof hit.value === 'string' && hit.value.trim()) return hit.value.trim()
        } catch {
          // fall back to launch/process environment
        }
      }
      return envValue(ref)
    },
    describeCredential: async (ref) => {
      const credentials = getCredentials()
      if (credentials && typeof credentials.describe === 'function') {
        try {
          const info = await credentials.describe(ref)
          if (info && info.configured) {
            return { configured: true, source: info.source || 'store', writable: info.writable === true }
          }
        } catch {
          // fall through to environment check
        }
      }
      const present = Boolean(envValue(ref))
      return { configured: present, source: present ? 'env' : null, writable: false }
    },
    setCredential: async (ref, value) => {
      const credentials = getCredentials()
      if (!credentials || typeof credentials.set !== 'function') {
        throw new Error('DSH 凭据服务不可用，请在 DSH 设置或环境变量中配置 ' + ref)
      }
      await credentials.set(ref, value)
    },
    unsetCredential: async (ref) => {
      const credentials = getCredentials()
      if (!credentials || typeof credentials.unset !== 'function') {
        throw new Error('DSH 凭据服务不可用，无法清除 ' + ref)
      }
      await credentials.unset(ref)
    },
  })
}

function registerManagedSkills(scope, service) {
  const skillsService = scope?.skills
  if (!skillsService || typeof skillsService.register !== 'function') return
  const disposers = new Map()
  let syncing = Promise.resolve()
  const sync = async () => {
    let skills = []
    try {
      skills = await service.getManagedSkillsForDsh()
    } catch {
      skills = []
    }
    const nextNames = new Set(skills.map((s) => s.name))
    for (const [name, dispose] of disposers) {
      if (!nextNames.has(name)) {
        try { dispose() } catch { /* ignore */ }
        disposers.delete(name)
      }
    }
    for (const skill of skills) {
      if (disposers.has(skill.name)) continue
      try {
        const dispose = skillsService.register({
          name: skill.name,
          description: skill.description,
          content: skill.content,
          ...(skill.path ? { path: skill.path } : {}),
          ...(skill.resourceBase ? { resourceBase: skill.resourceBase } : {}),
          source: 'custom',
          provider: 'novel-engine',
          invocation: skill.invocation || { modelInvocable: true, userInvocable: true },
        })
        if (typeof dispose === 'function') disposers.set(skill.name, dispose)
      } catch {
        // ignore malformed skill registration defensively
      }
    }
  }
  const scheduleSync = () => {
    syncing = syncing.then(sync, sync)
    return syncing
  }
  void scheduleSync()
  const unsubscribe = service.onManagedSkillsChanged(scheduleSync)
  const cleanup = () => {
    unsubscribe()
    for (const dispose of disposers.values()) {
      try { dispose() } catch { /* ignore */ }
    }
    disposers.clear()
  }
  if (typeof scope.effect === 'function') {
    scope.effect(() => cleanup, 'novel-engine: managed skills')
  }
}

export function apply(ctx, config = {}) {
  const env = readLaunchEnv(ctx)
  const dataDir = normalizeConfigString(config.dataDir)
  const injectPrompt = config.injectPrompt !== false

  if (dataDir !== undefined && !path.isAbsolute(dataDir)) {
    throw new NovelEngineError(
      `Invalid novel-engine config: dataDir must be an absolute path (got ${JSON.stringify(dataDir)})`,
      'NOVEL_CONFIG',
    )
  }

  let service
  try {
    service = createNovelService({
      env,
      ...(dataDir !== undefined ? { dataDir } : {}),
    })
  } catch (error) {
    throw new NovelEngineError(error.message, error.code ?? 'NOVEL_CONFIG', { cause: error })
  }

  // 1. Register 9 native DSH agent tools
  const specs = createNovelToolSpecs(service)
  for (const spec of specs) {
    ctx.tools.register(defineTool(spec))
  }

  // 2. Register authenticated HTTP workbench route (/api/novel-engine)
  if (typeof ctx.inject === 'function') {
    ctx.inject(['connection'], (scope) => {
      registerConnectionRoute(scope, service)
    })
  } else {
    registerConnectionRoute(ctx, service)
  }

  // 2b. Connect AI ideation / outline discussion to DSH's configured default model
  if (typeof ctx.inject === 'function') {
    ctx.inject(['llm', 'agentDefaultModel'], (scope) => {
      attachDiscussionLlm(scope, service)
    })
  } else {
    attachDiscussionLlm(ctx, service)
  }

  // 2b2. Image generation runtime: resolve/store API keys through DSH credentials and launch env
  attachImageRuntime(ctx, service)

  // 2c. Register slash commands for DSH's `/` menu (novel-discuss, novel-outline, ...)
  if (typeof ctx.inject === 'function') {
    ctx.inject(['commands'], (scope) => {
      registerNovelSlashCommands(scope, service)
    })
  } else {
    registerNovelSlashCommands(ctx, service)
  }

  // 3. Hook system-prompt/assemble defensively to inject concise active book context
  if (injectPrompt && typeof ctx.on === 'function') {
    ctx.on('system-prompt/assemble', async (assembly, context, next) => {
      const result = typeof next === 'function' ? await next() : assembly
      if (!result || typeof result !== 'object') return result
      try {
        const sessionId = context?.agent?.id ?? context?.session?.id
        const promptText = await service.buildPromptSection(sessionId)
        if (!promptText) return result
        const sections = Array.isArray(result.sections) ? [...result.sections] : []
        const entry = {
          name: PROMPT_SECTION_NAME,
          order: PROMPT_SECTION_ORDER,
          text: promptText,
          interpolate: false,
        }
        const idx = sections.findIndex((s) => s && s.name === PROMPT_SECTION_NAME)
        if (idx >= 0) sections[idx] = entry
        else sections.push(entry)
        result.sections = sections
      } catch {
        // Never fail system-prompt assembly if reading library state transiently fails
      }
      return result
    })
  }

  // 4. Register bundled skills defensively
  if (typeof ctx.inject === 'function') {
    ctx.inject(['skills'], (scope) => {
      registerBundledSkills(scope)
      registerManagedSkills(scope, service)
    })
  } else {
    registerBundledSkills(ctx)
    registerManagedSkills(ctx, service)
  }
}

export {
  ACTIONS,
  NOVEL_HTTP_PATH,
  TOOL_NAMES,
  NOVEL_SLASH_COMMAND_NAMES,
  createNovelSlashCommands,
  createNovelHttpRoute,
  createNovelService,
  createNovelStore,
  createNovelToolSpecs,
  defaultDataDir,
}
