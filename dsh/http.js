export const NOVEL_HTTP_PATH = '/api/novel-engine'
export const MAX_REQUEST_BYTES = 2 * 1024 * 1024

function failure(code, message, details) {
  return {
    ok: false,
    code,
    message,
    ...(details !== undefined ? { details } : {}),
  }
}

function reply(value, status = 200) {
  return Response.json(value, {
    status,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  })
}

export function hasDuplicateJsonKeys(text) {
  let i = 0
  const n = text.length
  const stack = []
  const skipWs = () => {
    while (i < n && (text[i] === ' ' || text[i] === '\t' || text[i] === '\r' || text[i] === '\n')) i += 1
  }
  const readString = () => {
    const start = i
    i += 1
    while (i < n) {
      const ch = text[i]
      i += 1
      if (ch === '\\') {
        i += 1
        continue
      }
      if (ch === '"') return JSON.parse(text.slice(start, i))
    }
    return ''
  }
  while (i < n) {
    skipWs()
    if (i >= n) break
    const ch = text[i]
    const top = stack[stack.length - 1]
    if (ch === '{') {
      if (top?.type === 'object' && top.expect === 'value') top.expect = 'comma'
      stack.push({ type: 'object', keys: new Set(), expect: 'key' })
      i += 1
    } else if (ch === '}') {
      stack.pop()
      i += 1
    } else if (ch === '[') {
      if (top?.type === 'object' && top.expect === 'value') top.expect = 'comma'
      stack.push({ type: 'array' })
      i += 1
    } else if (ch === ']') {
      stack.pop()
      i += 1
    } else if (ch === ':') {
      if (top?.type === 'object') top.expect = 'value'
      i += 1
    } else if (ch === ',') {
      if (top?.type === 'object') top.expect = 'key'
      i += 1
    } else if (ch === '"') {
      const str = readString()
      if (top?.type === 'object') {
        if (top.expect === 'key') {
          if (top.keys.has(str)) return true
          top.keys.add(str)
          top.expect = 'colon'
        } else if (top.expect === 'value') {
          top.expect = 'comma'
        }
      }
    } else {
      while (i < n && !' \t\r\n{}[]:,"'.includes(text[i])) i += 1
      if (top?.type === 'object' && top.expect === 'value') top.expect = 'comma'
    }
  }
  return false
}

/** Expose the unified pure-Node Novel-Engine service inside Connection's authenticated fetch fence. */
export function createNovelHttpRoute(service) {
  return async (request) => {
    try {
      const bytes = new Uint8Array(await request.arrayBuffer())
      if (bytes.length > MAX_REQUEST_BYTES) {
        return reply(failure('TOO_LARGE', 'Request exceeds 2 MiB'), 413)
      }
      let payload
      try {
        const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
        payload = JSON.parse(text)
        if (hasDuplicateJsonKeys(text)) {
          return reply(failure('INVALID', 'Duplicate JSON key'), 400)
        }
      } catch {
        return reply(failure('INVALID', 'Invalid JSON request'), 400)
      }

      if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
        return reply(failure('INVALID', 'Request body must be a JSON object'), 400)
      }
      if (typeof payload.action !== 'string' || !payload.action.trim()) {
        return reply(failure('INVALID', 'action must be a non-empty string'), 400)
      }
      if (payload.args !== undefined && (payload.args === null || typeof payload.args !== 'object' || Array.isArray(payload.args))) {
        return reply(failure('INVALID', 'args must be a JSON object when provided'), 400)
      }
      if (payload.sessionId !== undefined && typeof payload.sessionId !== 'string') {
        return reply(failure('INVALID', 'sessionId must be a string when provided'), 400)
      }

      const sessionId = payload.sessionId?.trim() || undefined
      const result = await service.dispatch(
        { action: payload.action.trim(), args: payload.args ?? {}, ...(sessionId ? { sessionId } : {}) },
        { kind: 'human', confirm: true, ...(sessionId ? { sessionId } : {}) },
      )
      return reply(result, 200)
    } catch (error) {
      if (error?.name === 'AbortError') {
        return reply(failure('ABORTED', 'Novel-Engine request aborted'), 408)
      }
      return reply(failure('INTERNAL', 'Internal server error'), 500)
    }
  }
}
