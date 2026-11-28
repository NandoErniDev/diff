import { diffArrays, diffChars, diffWordsWithSpace } from 'diff'

export type Granularity = 'word' | 'char'

export type CompareOptions = {
  ignoreWhitespace: boolean
  ignoreCase: boolean
  granularity: Granularity
}

export const defaultCompareOptions: CompareOptions = {
  ignoreWhitespace: false,
  ignoreCase: false,
  granularity: 'word',
}

export type SegmentType = 'equal' | 'add' | 'del'

export type Segment = {
  text: string
  type: SegmentType
}

export type RowKind = 'equal' | 'added' | 'removed' | 'modified'

export type DiffSide = {
  /** 1-based line number in that document */
  line: number
  text: string
  segments: Segment[]
}

export type DiffRow = {
  kind: RowKind
  left?: DiffSide
  right?: DiffSide
}

export type DiffStats = {
  added: number
  removed: number
  modified: number
  unchanged: number
  oldLineCount: number
  newLineCount: number
  identical: boolean
}

export type DiffResult = {
  rows: DiffRow[]
  stats: DiffStats
}

/**
 * Splits text into lines. CRLF/CR are normalised and a single trailing newline
 * does not create an extra empty line, so "a" and "a\n" compare as identical.
 */
export function splitLines(text: string): string[] {
  if (text === '') return []
  const normalized = text.replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  return lines
}

export function normalizeLine(line: string, options: CompareOptions): string {
  let result = line
  if (options.ignoreWhitespace) result = result.replace(/\s+/g, ' ').trim()
  if (options.ignoreCase) result = result.toLowerCase()
  return result
}

function equivalent(a: string, b: string, options: CompareOptions): boolean {
  if (a === b) return true
  let left = a
  let right = b
  if (options.ignoreWhitespace) {
    left = left.replace(/\s+/g, '')
    right = right.replace(/\s+/g, '')
  }
  if (options.ignoreCase) {
    left = left.toLowerCase()
    right = right.toLowerCase()
  }
  return left === right
}

function mergeAdjacent(segments: Segment[]): Segment[] {
  const merged: Segment[] = []
  for (const segment of segments) {
    if (segment.text === '') continue
    const last = merged[merged.length - 1]
    if (last && last.type === segment.type) last.text += segment.text
    else merged.push({ ...segment })
  }
  return merged
}

/**
 * Refines one changed line pair into word- or character-level segments.
 * Whitespace-only or case-only differences are collapsed to equal segments
 * when the corresponding ignore option is active.
 */
export function refineSegments(
  oldText: string,
  newText: string,
  options: CompareOptions,
): { left: Segment[]; right: Segment[] } {
  const parts =
    options.granularity === 'char'
      ? diffChars(oldText, newText)
      : diffWordsWithSpace(oldText, newText)

  const left: Segment[] = []
  const right: Segment[] = []
  let pendingDel = ''
  let pendingAdd = ''

  const flush = () => {
    if (pendingDel === '' && pendingAdd === '') return
    if (pendingDel !== '' && pendingAdd !== '' && equivalent(pendingDel, pendingAdd, options)) {
      left.push({ text: pendingDel, type: 'equal' })
      right.push({ text: pendingAdd, type: 'equal' })
    } else {
      if (pendingDel !== '') left.push({ text: pendingDel, type: 'del' })
      if (pendingAdd !== '') right.push({ text: pendingAdd, type: 'add' })
    }
    pendingDel = ''
    pendingAdd = ''
  }

  for (const part of parts) {
    if (part.removed) pendingDel += part.value
    else if (part.added) pendingAdd += part.value
    else {
      flush()
      left.push({ text: part.value, type: 'equal' })
      right.push({ text: part.value, type: 'equal' })
    }
  }
  flush()

  return { left: mergeAdjacent(left), right: mergeAdjacent(right) }
}

function side(line: number, text: string, segments: Segment[]): DiffSide {
  return { line, text, segments }
}

export function compareLines(
  oldLines: string[],
  newLines: string[],
  options: CompareOptions = defaultCompareOptions,
): DiffResult {
  const oldKeys = oldLines.map((line) => normalizeLine(line, options))
  const newKeys = newLines.map((line) => normalizeLine(line, options))
  const parts = diffArrays(oldKeys, newKeys)

  const rows: DiffRow[] = []
  let oldIndex = 0
  let newIndex = 0
  let removed: Array<{ line: number; text: string }> = []
  let added: Array<{ line: number; text: string }> = []

  const flush = () => {
    const count = Math.max(removed.length, added.length)
    for (let i = 0; i < count; i += 1) {
      const leftLine = removed[i]
      const rightLine = added[i]
      if (leftLine && rightLine) {
        const refined = refineSegments(leftLine.text, rightLine.text, options)
        rows.push({
          kind: 'modified',
          left: side(leftLine.line, leftLine.text, refined.left),
          right: side(rightLine.line, rightLine.text, refined.right),
        })
      } else if (leftLine) {
        rows.push({
          kind: 'removed',
          left: side(leftLine.line, leftLine.text, [{ text: leftLine.text, type: 'del' }]),
        })
      } else if (rightLine) {
        rows.push({
          kind: 'added',
          right: side(rightLine.line, rightLine.text, [{ text: rightLine.text, type: 'add' }]),
        })
      }
    }
    removed = []
    added = []
  }

  for (const part of parts) {
    const count = part.value.length
    if (part.removed) {
      for (let i = 0; i < count; i += 1) {
        removed.push({ line: oldIndex + 1, text: oldLines[oldIndex] ?? '' })
        oldIndex += 1
      }
    } else if (part.added) {
      for (let i = 0; i < count; i += 1) {
        added.push({ line: newIndex + 1, text: newLines[newIndex] ?? '' })
        newIndex += 1
      }
    } else {
      flush()
      for (let i = 0; i < count; i += 1) {
        const text = oldLines[oldIndex] ?? ''
        rows.push({
          kind: 'equal',
          left: side(oldIndex + 1, text, [{ text, type: 'equal' }]),
          right: side(newIndex + 1, newLines[newIndex] ?? '', [{ text: newLines[newIndex] ?? '', type: 'equal' }]),
        })
        oldIndex += 1
        newIndex += 1
      }
    }
  }
  flush()

  let addedCount = 0
  let removedCount = 0
  let modifiedCount = 0
  let unchanged = 0
  for (const row of rows) {
    if (row.kind === 'added') addedCount += 1
    else if (row.kind === 'removed') removedCount += 1
    else if (row.kind === 'modified') modifiedCount += 1
    else unchanged += 1
  }

  return {
    rows,
    stats: {
      added: addedCount,
      removed: removedCount,
      modified: modifiedCount,
      unchanged,
      oldLineCount: oldLines.length,
      newLineCount: newLines.length,
      identical: addedCount === 0 && removedCount === 0 && modifiedCount === 0,
    },
  }
}

export function compareText(
  oldText: string,
  newText: string,
  options: CompareOptions = defaultCompareOptions,
): DiffResult {
  return compareLines(splitLines(oldText), splitLines(newText), options)
}
