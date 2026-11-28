import { describe, expect, it } from 'vitest'
import { compareLines, type CompareOptions } from './diff'
import { flattenJson } from './json'

const base: CompareOptions = { ignoreWhitespace: false, ignoreCase: false, granularity: 'word' }

describe('flattenJson', () => {
  it('treats empty input as an empty document', () => {
    expect(flattenJson('')).toEqual({ ok: true, lines: [] })
  })

  it('sorts object keys and expands arrays by index', () => {
    const result = flattenJson('{"b":1,"a":[true,null],"c":{"z":"x"}}')
    expect(result).toEqual({
      ok: true,
      lines: ['$.a[0] = true', '$.a[1] = null', '$.b = 1', '$.c.z = "x"'],
    })
  })

  it('marks empty objects and arrays', () => {
    expect(flattenJson('{"a":{},"b":[]}')).toEqual({ ok: true, lines: ['$.a = {}', '$.b = []'] })
  })

  it('quotes non-identifier keys', () => {
    const result = flattenJson('{"a-b":1}')
    expect(result).toEqual({ ok: true, lines: ['$["a-b"] = 1'] })
  })

  it('handles a primitive root', () => {
    expect(flattenJson('42')).toEqual({ ok: true, lines: ['$ = 42'] })
  })

  it('reports invalid JSON', () => {
    const result = flattenJson('{oops')
    expect(result.ok).toBe(false)
  })
})

describe('structural JSON comparison', () => {
  it('ignores key order', () => {
    const left = flattenJson('{"id":"a","total":10,"items":[1,2]}')
    const right = flattenJson('{"items":[1,2],"total":10,"id":"a"}')
    expect(left.ok && right.ok).toBe(true)
    if (!left.ok || !right.ok) return
    expect(compareLines(left.lines, right.lines, base).stats.identical).toBe(true)
  })

  it('reports a changed value at its path', () => {
    const left = flattenJson('{"total":1200,"paid":false}')
    const right = flattenJson('{"total":1350,"paid":false}')
    if (!left.ok || !right.ok) throw new Error('samples must parse')
    const result = compareLines(left.lines, right.lines, base)
    expect(result.stats.modified).toBe(1)
    expect(result.rows.some((row) => row.left?.text === '$.total = 1200')).toBe(true)
    expect(result.rows.some((row) => row.right?.text === '$.total = 1350')).toBe(true)
  })

  it('shows added keys as added lines', () => {
    const left = flattenJson('{"a":1}')
    const right = flattenJson('{"a":1,"b":2}')
    if (!left.ok || !right.ok) throw new Error('samples must parse')
    const result = compareLines(left.lines, right.lines, base)
    expect(result.stats.added).toBe(1)
    expect(result.rows.find((row) => row.kind === 'added')?.right?.text).toBe('$.b = 2')
  })
})
