import { describe, expect, it } from 'vitest'
import { compareText, type CompareOptions } from './diff'
import { toChangedText, toHtmlReport, toUnifiedDiff } from './export'

const base: CompareOptions = { ignoreWhitespace: false, ignoreCase: false, granularity: 'word' }

describe('toUnifiedDiff', () => {
  it('produces a standard header and hunk', () => {
    const diff = toUnifiedDiff(compareText('a\nb\nc', 'a\nB\nc'))
    expect(diff.startsWith('--- original\n+++ modified\n')).toBe(true)
    expect(diff).toContain('@@ -1,3 +1,3 @@')
    expect(diff).toContain('\n-b\n+B\n')
  })

  it('splits distant changes into separate hunks', () => {
    const oldText = Array.from({ length: 30 }, (_, index) => `line ${index}`).join('\n')
    const lines = oldText.split('\n')
    lines[1] = 'changed 1'
    lines[27] = 'changed 27'
    const diff = toUnifiedDiff(compareText(oldText, lines.join('\n')))
    expect(diff.match(/@@ /g)).toHaveLength(2)
  })

  it('renders only the header when there are no differences', () => {
    const diff = toUnifiedDiff(compareText('same\ntext', 'same\ntext'))
    expect(diff).toBe('--- original\n+++ modified\n')
  })

  it('honours the ignore options used for the comparison', () => {
    const options: CompareOptions = { ...base, ignoreCase: true }
    const diff = toUnifiedDiff(compareText('Hello', 'hello', options))
    expect(diff.match(/@@ /g)).toBeNull()
  })
})

describe('toChangedText', () => {
  it('lists removed and added lines with numbers', () => {
    const text = toChangedText(compareText('a\nb\nc', 'a\nB\nc'))
    expect(text).toContain('-     2  b')
    expect(text).toContain('+     2  B')
  })

  it('reports identical input', () => {
    expect(toChangedText(compareText('x', 'x'))).toContain('No differences.')
  })
})

describe('toHtmlReport', () => {
  it('escapes markup from the compared text', () => {
    const html = toHtmlReport(compareText('a\n<script>alert(1)</script>', 'a\n<b>bold</b>'))
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<b>')
    expect(html).toContain('alert(1)')
    expect(html).toContain('&lt;')
    expect(html).toContain('&gt;')
  })

  it('includes the summary counts', () => {
    const html = toHtmlReport(compareText('a\nb', 'a\nc'))
    expect(html).toContain('+0</strong> added')
    expect(html).toContain('~1</strong> modified')
  })
})
