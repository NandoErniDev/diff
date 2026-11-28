import { describe, expect, it } from 'vitest'
import { compareLines, compareText, refineSegments, splitLines, type CompareOptions } from './diff'

const base: CompareOptions = { ignoreWhitespace: false, ignoreCase: false, granularity: 'word' }

describe('splitLines', () => {
  it('returns no lines for empty text', () => {
    expect(splitLines('')).toEqual([])
  })

  it('normalises CRLF and ignores a single trailing newline', () => {
    expect(splitLines('a\r\nb\r\n')).toEqual(['a', 'b'])
    expect(splitLines('a\nb')).toEqual(['a', 'b'])
  })

  it('keeps intentional blank lines', () => {
    expect(splitLines('a\n\nb')).toEqual(['a', '', 'b'])
  })
})

describe('compareText', () => {
  it('marks identical texts as identical', () => {
    const result = compareText('alpha\nbeta\ngamma', 'alpha\nbeta\ngamma')
    expect(result.stats.identical).toBe(true)
    expect(result.stats.unchanged).toBe(3)
    expect(result.rows.every((row) => row.kind === 'equal')).toBe(true)
  })

  it('counts added and removed lines', () => {
    const result = compareText('a\nb\nc\n', 'a\nc\nd\n')
    expect(result.stats.identical).toBe(false)
    expect(result.stats.removed).toBe(1)
    expect(result.stats.added).toBe(1)
    expect(result.stats.unchanged).toBe(2)
    expect(result.stats.oldLineCount).toBe(3)
    expect(result.stats.newLineCount).toBe(3)
  })

  it('pairs a changed line as modified with word level segments', () => {
    const result = compareText('const total = 1', 'const total = 2')
    expect(result.rows).toHaveLength(1)
    const row = result.rows[0]
    expect(row.kind).toBe('modified')
    expect(row.left?.text).toBe('const total = 1')
    expect(row.right?.text).toBe('const total = 2')
    expect(row.left?.segments.some((segment) => segment.type === 'del' && segment.text === '1')).toBe(true)
    expect(row.right?.segments.some((segment) => segment.type === 'add' && segment.text === '2')).toBe(true)
    expect(result.stats.modified).toBe(1)
  })

  it('keeps line numbers for both sides', () => {
    const result = compareText('one\ntwo', 'one\nTWO\nthree')
    expect(result.rows[0]).toMatchObject({ kind: 'equal' })
    expect(result.rows[0].left?.line).toBe(1)
    expect(result.rows[0].right?.line).toBe(1)
    expect(result.rows[1].kind).toBe('modified')
    expect(result.rows[1].left?.line).toBe(2)
    expect(result.rows[1].right?.line).toBe(2)
    expect(result.rows[2].kind).toBe('added')
    expect(result.rows[2].right?.line).toBe(3)
  })

  it('pairs a block of several removed and added lines in order', () => {
    const result = compareText('a\nb\nc\nd', 'a\nB\nC\nD')
    expect(result.stats.modified).toBe(3)
    expect(result.rows.map((row) => row.kind)).toEqual(['equal', 'modified', 'modified', 'modified'])
  })

  it('reports only one side of a pure insertion', () => {
    const result = compareText('a\nc', 'a\nb\nc')
    const inserted = result.rows[1]
    expect(inserted.kind).toBe('added')
    expect(inserted.left).toBeUndefined()
    expect(inserted.right?.text).toBe('b')
    expect(inserted.right?.line).toBe(2)
  })

  it('ignores whitespace differences when enabled', () => {
    const options: CompareOptions = { ...base, ignoreWhitespace: true }
    const result = compareText('if (x) {\n    return 1\n}', 'if (x) {\n  return 1\n}', options)
    expect(result.stats.identical).toBe(true)
    expect(result.rows[1].left?.text).toBe('    return 1')
    expect(result.rows[1].right?.text).toBe('  return 1')
  })

  it('ignores case differences when enabled', () => {
    const options: CompareOptions = { ...base, ignoreCase: true }
    const result = compareText('Hello World', 'hello world', options)
    expect(result.stats.identical).toBe(true)
    expect(result.rows[0].left?.text).toBe('Hello World')
  })

  it('detects whitespace and case differences when disabled', () => {
    expect(compareText('a b', 'a  b').stats.identical).toBe(false)
    expect(compareText('Hello', 'hello').stats.identical).toBe(false)
  })

  it('compares very large inputs without losing alignment', () => {
    const oldLines = Array.from({ length: 4000 }, (_, index) => `line ${index}`)
    const newLines = [...oldLines]
    newLines[1999] = 'line 1999 changed'
    newLines.splice(3000, 1)
    const result = compareLines(oldLines, newLines, base)
    expect(result.stats.modified).toBe(1)
    expect(result.stats.removed).toBe(1)
    expect(result.stats.added).toBe(0)
    expect(result.stats.oldLineCount).toBe(4000)
    expect(result.stats.newLineCount).toBe(3999)
    expect(result.rows.filter((row) => row.kind === 'equal')).toHaveLength(3998)
    expect(result.rows[1999].kind).toBe('modified')
  })
})

describe('refineSegments', () => {
  it('produces character segments', () => {
    const result = refineSegments('abc', 'abd', { ...base, granularity: 'char' })
    expect(result.left).toEqual([
      { text: 'ab', type: 'equal' },
      { text: 'c', type: 'del' },
    ])
    expect(result.right).toEqual([
      { text: 'ab', type: 'equal' },
      { text: 'd', type: 'add' },
    ])
  })

  it('produces word segments', () => {
    const result = refineSegments('the quick fox', 'the slow fox', base)
    expect(result.left.some((segment) => segment.type === 'del' && segment.text.trim() === 'quick')).toBe(true)
    expect(result.right.some((segment) => segment.type === 'add' && segment.text.trim() === 'slow')).toBe(true)
    expect(result.left.every((segment) => segment.text !== '')).toBe(true)
  })

  it('collapses case-only changes to equal segments', () => {
    const result = refineSegments('Foo bar', 'foo bar', { ...base, ignoreCase: true })
    expect(result.left.every((segment) => segment.type === 'equal')).toBe(true)
    expect(result.right.every((segment) => segment.type === 'equal')).toBe(true)
    expect(result.left.map((segment) => segment.text).join('')).toBe('Foo bar')
    expect(result.right.map((segment) => segment.text).join('')).toBe('foo bar')
  })

  it('collapses whitespace-only changes to equal segments', () => {
    const result = refineSegments('a  b', 'a b', { ...base, ignoreWhitespace: true })
    expect(result.left.some((segment) => segment.type === 'del')).toBe(false)
    expect(result.right.some((segment) => segment.type === 'add')).toBe(false)
  })

  it('always accounts for the full text on both sides', () => {
    const result = refineSegments('alpha beta gamma', 'alpha delta gamma', base)
    expect(result.left.map((segment) => segment.text).join('')).toBe('alpha beta gamma')
    expect(result.right.map((segment) => segment.text).join('')).toBe('alpha delta gamma')
  })
})
