export type JsonFlattenResult = { ok: true; lines: string[] } | { ok: false; error: string }

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/

function childPath(base: string, key: string): string {
  return IDENTIFIER.test(key) ? `${base}.${key}` : `${base}[${JSON.stringify(key)}]`
}

function walk(value: unknown, path: string, out: string[], depth: number): void {
  if (depth > 512) {
    out.push(`${path} = … (nesting too deep)`)
    return
  }

  if (Array.isArray(value)) {
    if (value.length === 0) {
      out.push(`${path} = []`)
      return
    }
    value.forEach((item, index) => walk(item, `${path}[${index}]`, out, depth + 1))
    return
  }

  if (value !== null && typeof value === 'object') {
    const keys = Object.keys(value as Record<string, unknown>).sort()
    if (keys.length === 0) {
      out.push(`${path} = {}`)
      return
    }
    for (const key of keys) {
      walk((value as Record<string, unknown>)[key], childPath(path, key), out, depth + 1)
    }
    return
  }

  out.push(`${path} = ${JSON.stringify(value)}`)
}

/**
 * Turns a JSON document into a canonical list of `path = value` lines.
 * Object keys are sorted so key order never shows up as a difference and
 * arrays are addressed by index, which makes a structural comparison possible.
 */
export function flattenJson(text: string): JsonFlattenResult {
  if (text.trim() === '') return { ok: true, lines: [] }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid JSON' }
  }
  const lines: string[] = []
  walk(parsed, '$', lines, 0)
  return { ok: true, lines }
}
