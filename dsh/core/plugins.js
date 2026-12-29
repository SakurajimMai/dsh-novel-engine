import { spawn } from 'node:child_process'
import {
  CUSTOM_TYPE_ALLOWED_ROLES,
  DomainError,
  RECORD_TYPE_SET,
  assertAuthorConfirm,
  assertSafeId,
  checkSecrets,
  isNonEmptyString,
  isPlainObject,
  sortChapters,
} from './domain.js'

export const PLUGIN_ACTIONS = Object.freeze([
  'typePlugin.list',
  'typePlugin.register',
  'typePlugin.toggle',
  'plugin.list',
  'plugin.install',
  'plugin.toggle',
  'plugin.run',
])

const CUSTOM_TYPE_RE = /^[a-z][a-z0-9_-]{1,31}$/
const ALLOWED_ROLE_SET = new Set(CUSTOM_TYPE_ALLOWED_ROLES)
const ALLOWED_FIELD_TYPES = new Set(['string', 'number', 'boolean', 'array', 'object'])
const ALLOWED_PLUGIN_KINDS = new Set(['reviewer', 'retriever', 'exporter'])
const ALLOWED_CAPABILITIES = new Set(['read_official', 'read_chapters', 'read_records', 'read_memory'])
const MAX_PLUGIN_OUTPUT_BYTES = 1024 * 1024

function nowIso() {
  return new Date().toISOString()
}

function normalizeSchemaFields(rawFields) {
  if (rawFields === undefined || rawFields === null) return {}
  const out = {}
  if (Array.isArray(rawFields)) {
    for (let i = 0; i < rawFields.length; i += 1) {
      const item = rawFields[i]
      if (!isPlainObject(item) || !isNonEmptyString(item.name)) {
        throw new DomainError('INVALID', `fields[${i}] must be an object with non-empty name`)
      }
      const name = item.name.trim()
      const fieldType = isNonEmptyString(item.type) ? item.type.trim() : 'string'
      if (!ALLOWED_FIELD_TYPES.has(fieldType)) {
        throw new DomainError('INVALID', `Unsupported field type for ${name}: ${fieldType}`)
      }
      out[name] = {
        type: fieldType,
        required: Boolean(item.required),
        ...(isNonEmptyString(item.label) ? { label: item.label.trim() } : {}),
      }
    }
    return out
  }
  if (isPlainObject(rawFields)) {
    for (const [name, spec] of Object.entries(rawFields)) {
      if (!isNonEmptyString(name)) throw new DomainError('INVALID', 'Field name must be non-empty')
      if (typeof spec === 'string') {
        if (!ALLOWED_FIELD_TYPES.has(spec)) {
          throw new DomainError('INVALID', `Unsupported field type for ${name}: ${spec}`)
        }
        out[name] = { type: spec, required: false }
      } else if (isPlainObject(spec)) {
        const fieldType = isNonEmptyString(spec.type) ? spec.type.trim() : 'string'
        if (!ALLOWED_FIELD_TYPES.has(fieldType)) {
          throw new DomainError('INVALID', `Unsupported field type for ${name}: ${fieldType}`)
        }
        out[name] = {
          type: fieldType,
          required: Boolean(spec.required),
          ...(isNonEmptyString(spec.label) ? { label: spec.label.trim() } : {}),
        }
      } else {
        throw new DomainError('INVALID', `Invalid field schema for ${name}`)
      }
    }
    return out
  }
  throw new DomainError('INVALID', 'fields must be an object or array of field definitions')
}

export function validateCustomRecordFields(plugin, fields) {
  const schema = isPlainObject(plugin?.fields) ? plugin.fields : {}
  const data = isPlainObject(fields) ? fields : {}
  for (const [key, spec] of Object.entries(schema)) {
    const val = data[key]
    if (val === undefined || val === null || val === '') {
      if (spec.required) {
        throw new DomainError('SCHEMA_INVALID', `Missing required field "${key}" for custom type "${plugin.type}"`, {
          type: plugin.type,
          field: key,
        })
      }
      continue
    }
    if (spec.type === 'string' && typeof val !== 'string') {
      throw new DomainError('SCHEMA_INVALID', `Field "${key}" must be a string for custom type "${plugin.type}"`)
    }
    if (spec.type === 'number' && (typeof val !== 'number' || !Number.isFinite(val))) {
      throw new DomainError('SCHEMA_INVALID', `Field "${key}" must be a finite number for custom type "${plugin.type}"`)
    }
    if (spec.type === 'boolean' && typeof val !== 'boolean') {
      throw new DomainError('SCHEMA_INVALID', `Field "${key}" must be a boolean for custom type "${plugin.type}"`)
    }
    if (spec.type === 'array' && !Array.isArray(val)) {
      throw new DomainError('SCHEMA_INVALID', `Field "${key}" must be an array for custom type "${plugin.type}"`)
    }
    if (spec.type === 'object' && !isPlainObject(val)) {
      throw new DomainError('SCHEMA_INVALID', `Field "${key}" must be an object for custom type "${plugin.type}"`)
    }
  }
}

function normalizeCommand(command, args) {
  if (Array.isArray(command)) {
    if (command.length === 0 || !command.every(isNonEmptyString)) {
      throw new DomainError('INVALID', 'command array must contain non-empty strings')
    }
    return { bin: command[0].trim(), args: command.slice(1).map((a) => a.trim()) }
  }
  if (isNonEmptyString(command)) {
    const cmdArgs = Array.isArray(args) ? args.map((a) => String(a)) : []
    return { bin: command.trim(), args: cmdArgs }
  }
  throw new DomainError('INVALID', 'command must be a non-empty string or string array')
}

function runIsolatedProcess({ bin, args, stdinPayload, timeoutMs }) {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now()
    let settled = false
    let timedOut = false
    let stdoutBytes = 0
    let stderrBytes = 0
    const stdoutChunks = []
    const stderrChunks = []

    let child
    try {
      child = spawn(bin, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        shell: false,
        env: {
          PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
          NODE_ENV: 'plugin',
        },
      })
    } catch (error) {
      reject(new DomainError('PLUGIN_CRASH', `Failed to spawn plugin process: ${error.message}`))
      return
    }

    const timer = setTimeout(() => {
      timedOut = true
      try {
        child.kill('SIGKILL')
      } catch {
        // ignore
      }
    }, timeoutMs)

    child.stdout.on('data', (chunk) => {
      stdoutBytes += chunk.length
      if (stdoutBytes <= MAX_PLUGIN_OUTPUT_BYTES) {
        stdoutChunks.push(chunk)
      } else {
        try {
          child.kill('SIGKILL')
        } catch {
          // ignore
        }
      }
    })

    child.stderr.on('data', (chunk) => {
      stderrBytes += chunk.length
      if (stderrBytes <= 64 * 1024) {
        stderrChunks.push(chunk)
      }
    })

    child.on('error', (error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      reject(new DomainError('PLUGIN_CRASH', `Plugin process error: ${error.message}`, {
        durationMs: Date.now() - startedAt,
      }))
    })

    child.on('close', (code, signal) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      const durationMs = Date.now() - startedAt
      const stdout = Buffer.concat(stdoutChunks).toString('utf8')
      const stderr = Buffer.concat(stderrChunks).toString('utf8')
      if (timedOut) {
        reject(new DomainError('PLUGIN_TIMEOUT', `Plugin timed out after ${timeoutMs}ms`, {
          timeoutMs,
          durationMs,
          stderr: stderr.slice(0, 1000),
        }))
        return
      }
      if (stdoutBytes > MAX_PLUGIN_OUTPUT_BYTES) {
        reject(new DomainError('PLUGIN_OVERFLOW', 'Plugin output exceeded 1 MiB limit', { durationMs }))
        return
      }
      if (code !== 0) {
        reject(new DomainError('PLUGIN_CRASH', `Plugin exited with code ${code ?? signal}`, {
          exitCode: code,
          signal,
          durationMs,
          stderr: stderr.slice(0, 1000),
        }))
        return
      }
      resolve({ stdout, stderr, exitCode: 0, durationMs })
    })

    try {
      child.stdin.end(JSON.stringify(stdinPayload))
    } catch {
      // process may have exited immediately
    }
  })
}

export function createPluginHandlers({ store, requireBookExists }) {
  async function handleTypePluginList() {
    const map = await store.readTypePlugins()
    const plugins = Object.values(map).sort((a, b) => String(a.type).localeCompare(String(b.type)))
    return { plugins }
  }

  async function handleTypePluginRegister(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to register a declarative type plugin')
    if (!isNonEmptyString(args.type) || !CUSTOM_TYPE_RE.test(args.type.trim())) {
      throw new DomainError('INVALID', 'type must match ^[a-z][a-z0-9_-]{1,31}$')
    }
    const type = args.type.trim()
    if (RECORD_TYPE_SET.has(type)) {
      throw new DomainError('DUPLICATE_TYPE', `Cannot register built-in record type: ${type}`)
    }
    if (!isNonEmptyString(args.label)) {
      throw new DomainError('INVALID', 'label must be a non-empty string')
    }
    if (!Array.isArray(args.roles) || args.roles.length === 0) {
      throw new DomainError('INVALID', 'roles must be a non-empty array of allowed assistant roles')
    }
    const roles = []
    for (const r of args.roles) {
      if (!isNonEmptyString(r) || !ALLOWED_ROLE_SET.has(r.trim())) {
        throw new DomainError('DENIED', `Role "${String(r)}" is not permitted for declarative type plugins (allowed: ${CUSTOM_TYPE_ALLOWED_ROLES.join(', ')})`)
      }
      const trimmed = r.trim()
      if (!roles.includes(trimmed)) roles.push(trimmed)
    }
    const fields = normalizeSchemaFields(args.fields)
    checkSecrets({ type, label: args.label, fields }, 'SECRET')

    return store.withLibraryLock(async () => {
      const map = await store.readTypePlugins()
      if (map[type]) {
        throw new DomainError('DUPLICATE_TYPE', `Custom type plugin already registered: ${type}`)
      }
      const now = nowIso()
      const plugin = {
        type,
        label: args.label.trim(),
        fields,
        roles,
        enabled: args.enabled !== false,
        createdAt: now,
        updatedAt: now,
      }
      map[type] = plugin
      await store.writeTypePlugins(map)
      const plugins = Object.values(map).sort((a, b) => String(a.type).localeCompare(String(b.type)))
      return { plugin, plugins }
    })
  }

  async function handleTypePluginToggle(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to toggle a declarative type plugin')
    if (!isNonEmptyString(args.type)) {
      throw new DomainError('INVALID', 'type must be a non-empty string')
    }
    if (typeof args.enabled !== 'boolean') {
      throw new DomainError('INVALID', 'enabled must be a boolean')
    }
    const type = args.type.trim()
    return store.withLibraryLock(async () => {
      const map = await store.readTypePlugins()
      if (!map[type]) {
        throw new DomainError('NOT_FOUND', `Type plugin not found: ${type}`)
      }
      map[type] = {
        ...map[type],
        enabled: args.enabled,
        updatedAt: nowIso(),
      }
      await store.writeTypePlugins(map)
      const plugins = Object.values(map).sort((a, b) => String(a.type).localeCompare(String(b.type)))
      return { plugin: map[type], plugins }
    })
  }

  async function handlePluginList() {
    const map = await store.readExecPlugins()
    const plugins = Object.values(map).sort((a, b) => String(a.id).localeCompare(String(b.id)))
    return { plugins }
  }

  async function handlePluginInstall(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to install an executable plugin')
    const id = assertSafeId(args.id, 'id')
    if (!isNonEmptyString(args.version)) {
      throw new DomainError('INVALID', 'version must be a non-empty string')
    }
    const kind = isNonEmptyString(args.kind) ? args.kind.trim() : ''
    if (!ALLOWED_PLUGIN_KINDS.has(kind)) {
      throw new DomainError('INVALID', `kind must be one of reviewer, retriever, exporter (got ${String(args.kind)})`)
    }
    const { bin, args: cmdArgs } = normalizeCommand(args.command, args.args)
    const rawCaps = args.capabilities === undefined ? ['read_official'] : args.capabilities
    if (!Array.isArray(rawCaps) || rawCaps.length === 0) {
      throw new DomainError('INVALID', 'capabilities must be a non-empty array')
    }
    const capabilities = []
    for (const cap of rawCaps) {
      if (!isNonEmptyString(cap) || !ALLOWED_CAPABILITIES.has(cap.trim())) {
        throw new DomainError('DENIED', `Forbidden executable plugin capability: ${String(cap)}`)
      }
      const trimmed = cap.trim()
      if (!capabilities.includes(trimmed)) capabilities.push(trimmed)
    }
    const books = args.books === undefined ? [] : args.books
    if (!Array.isArray(books) || !books.every(isNonEmptyString)) {
      throw new DomainError('INVALID', 'books must be an array of book IDs')
    }
    const timeoutMs = args.timeoutMs === undefined ? 3000 : Number(args.timeoutMs)
    if (!Number.isInteger(timeoutMs) || timeoutMs < 50 || timeoutMs > 30000) {
      throw new DomainError('INVALID', 'timeoutMs must be an integer between 50 and 30000')
    }
    checkSecrets({ id, version: args.version, bin, cmdArgs }, 'SECRET')

    return store.withLibraryLock(async () => {
      const map = await store.readExecPlugins()
      const now = nowIso()
      const plugin = {
        id,
        version: args.version.trim(),
        kind,
        command: bin,
        args: cmdArgs,
        capabilities,
        books: books.map((b) => b.trim()),
        timeoutMs,
        enabled: args.enabled === true,
        installedAt: map[id]?.installedAt || now,
        updatedAt: now,
      }
      map[id] = plugin
      await store.writeExecPlugins(map)
      const plugins = Object.values(map).sort((a, b) => String(a.id).localeCompare(String(b.id)))
      return { plugin, plugins }
    })
  }

  async function handlePluginToggle(args, actor) {
    assertAuthorConfirm(actor, 'Author confirmation required to toggle an executable plugin')
    const id = assertSafeId(args.id, 'id')
    if (typeof args.enabled !== 'boolean') {
      throw new DomainError('INVALID', 'enabled must be a boolean')
    }
    return store.withLibraryLock(async () => {
      const map = await store.readExecPlugins()
      if (!map[id]) {
        throw new DomainError('NOT_FOUND', `Executable plugin not found: ${id}`)
      }
      map[id] = {
        ...map[id],
        enabled: args.enabled,
        updatedAt: nowIso(),
      }
      await store.writeExecPlugins(map)
      const plugins = Object.values(map).sort((a, b) => String(a.id).localeCompare(String(b.id)))
      return { plugin: map[id], plugins }
    })
  }

  async function handlePluginRun(args) {
    const bookId = assertSafeId(args.bookId, 'bookId')
    const pluginId = assertSafeId(args.pluginId ?? args.id, 'pluginId')
    const { state } = await requireBookExists(bookId)
    const map = await store.readExecPlugins()
    const plugin = map[pluginId]
    if (!plugin) {
      throw new DomainError('NOT_FOUND', `Executable plugin not found: ${pluginId}`)
    }
    if (!plugin.enabled) {
      throw new DomainError('PLUGIN_DISABLED', `Executable plugin is disabled: ${pluginId}`)
    }
    if (Array.isArray(plugin.books) && plugin.books.length > 0 && !plugin.books.includes(bookId)) {
      throw new DomainError('DENIED', `Executable plugin "${pluginId}" is not authorized for book "${bookId}"`)
    }

    // Build strictly read-only official snapshot (no pending drafts, no secrets)
    const [allChapters, recordsMap, memoryMd] = await Promise.all([
      store.readAllChapters(bookId),
      store.readRecords(bookId),
      store.readMemoryMd(bookId),
    ])
    const activeChapters = sortChapters(allChapters.filter((ch) => !ch.deletedAt)).map((ch) => ({
      id: ch.id,
      title: ch.title,
      volume: ch.volume,
      order: ch.order,
      text: ch.text,
      summary: ch.summary ?? '',
      revision: ch.revision,
    }))
    const records = Object.values(recordsMap).sort((a, b) => String(a.id).localeCompare(String(b.id)))

    const snapshot = {
      protocol: 'novel-engine-plugin-v1',
      pluginId: plugin.id,
      kind: plugin.kind,
      readOnly: true,
      book: {
        id: bookId,
        revision: state.revision ?? 0,
        meta: state.meta,
        chapters: activeChapters,
        records,
        memoryMd,
      },
      input: args.input ?? {},
    }

    const res = await runIsolatedProcess({
      bin: plugin.command,
      args: plugin.args || [],
      stdinPayload: snapshot,
      timeoutMs: plugin.timeoutMs || 3000,
    })

    let parsed
    try {
      parsed = JSON.parse(res.stdout.trim() || '{}')
    } catch {
      throw new DomainError('PLUGIN_INVALID_OUTPUT', 'Plugin stdout must be valid JSON', {
        stdout: res.stdout.slice(0, 500),
        durationMs: res.durationMs,
      })
    }
    if (!isPlainObject(parsed)) {
      throw new DomainError('PLUGIN_INVALID_OUTPUT', 'Plugin output must be a JSON object')
    }
    if (parsed.directWrite === true || parsed.approve === true || parsed.mutateOfficial === true) {
      throw new DomainError('PLUGIN_DENIED', 'Executable plugin attempted unauthorized official write or approval')
    }

    return {
      pluginId: plugin.id,
      version: plugin.version,
      kind: plugin.kind,
      bookId,
      readOnly: true,
      output: parsed,
      diagnostics: {
        exitCode: res.exitCode,
        durationMs: res.durationMs,
        ...(res.stderr ? { stderr: res.stderr.slice(0, 500) } : {}),
      },
    }
  }

  return {
    'typePlugin.list': handleTypePluginList,
    'typePlugin.register': handleTypePluginRegister,
    'typePlugin.toggle': handleTypePluginToggle,
    'plugin.list': handlePluginList,
    'plugin.install': handlePluginInstall,
    'plugin.toggle': handlePluginToggle,
    'plugin.run': handlePluginRun,
  }
}
