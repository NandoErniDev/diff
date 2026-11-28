import { useEffect, useMemo, useState } from 'react'
import type { DiffResult, DiffRow, Segment } from '../lib/diff'
import { Icon } from './Icon'

const RENDER_LIMIT = 1200

export type View = 'side' | 'inline'

type Props = {
  result: DiffResult
  view: View
  onCopy: (text: string, label: string) => void
}

function renderedSegments(segments: Segment[], highlight: boolean) {
  const plain = segments.map((segment) => segment.text).join('')
  if (!highlight) return plain === '' ? '\u00a0' : plain
  if (!segments.some((segment) => segment.type !== 'equal')) return plain === '' ? '\u00a0' : plain
  return segments.map((segment, index) =>
    segment.type === 'equal' ? (
      <span key={index}>{segment.text}</span>
    ) : (
      <span key={index} className={`hl ${segment.type}`}>
        {segment.text}
      </span>
    ),
  )
}

function SideRow({ row, onCopy }: { row: DiffRow; onCopy: Props['onCopy'] }) {
  const leftTone = !row.left ? 'empty' : row.kind === 'modified' ? 'mod' : row.kind === 'removed' ? 'del' : 'eq'
  const rightTone = !row.right ? 'empty' : row.kind === 'modified' ? 'mod' : row.kind === 'added' ? 'add' : 'eq'
  const highlight = row.kind === 'modified'

  return (
    <div className={`drow ${row.kind}`}>
      <div className={`cell ${leftTone}`}>
        <span className="ln">{row.left?.line ?? ''}</span>
        <code className="code">{row.left ? renderedSegments(row.left.segments, highlight) : ''}</code>
        {row.left && (
          <button
            type="button"
            className="row-copy"
            title={`Copy original line ${row.left.line}`}
            aria-label={`Copy original line ${row.left.line}`}
            onClick={() => onCopy(row.left!.text, `Original line ${row.left!.line}`)}
          >
            <Icon name="copy" size={13} />
          </button>
        )}
      </div>
      <div className={`cell ${rightTone}`}>
        <span className="ln">{row.right?.line ?? ''}</span>
        <code className="code">{row.right ? renderedSegments(row.right.segments, highlight) : ''}</code>
        {row.right && (
          <button
            type="button"
            className="row-copy"
            title={`Copy modified line ${row.right.line}`}
            aria-label={`Copy modified line ${row.right.line}`}
            onClick={() => onCopy(row.right!.text, `Modified line ${row.right!.line}`)}
          >
            <Icon name="copy" size={13} />
          </button>
        )}
      </div>
    </div>
  )
}

type InlineEntry = {
  key: string
  kind: 'equal' | 'added' | 'removed'
  oldLine: number | null
  newLine: number | null
  marker: string
  segments: Segment[]
  text: string
  highlight: boolean
}

function buildInline(rows: DiffRow[]): InlineEntry[] {
  const entries: InlineEntry[] = []
  rows.forEach((row, index) => {
    if (row.kind === 'equal' && row.left && row.right) {
      entries.push({
        key: `${index}-same`,
        kind: 'equal',
        oldLine: row.left.line,
        newLine: row.right.line,
        marker: '',
        segments: row.left.segments,
        text: row.left.text,
        highlight: false,
      })
    } else if (row.kind === 'modified' && row.left && row.right) {
      entries.push({
        key: `${index}-old`,
        kind: 'removed',
        oldLine: row.left.line,
        newLine: null,
        marker: '−',
        segments: row.left.segments,
        text: row.left.text,
        highlight: true,
      })
      entries.push({
        key: `${index}-new`,
        kind: 'added',
        oldLine: null,
        newLine: row.right.line,
        marker: '+',
        segments: row.right.segments,
        text: row.right.text,
        highlight: true,
      })
    } else if (row.left) {
      entries.push({
        key: `${index}-del`,
        kind: 'removed',
        oldLine: row.left.line,
        newLine: null,
        marker: '−',
        segments: row.left.segments,
        text: row.left.text,
        highlight: false,
      })
    } else if (row.right) {
      entries.push({
        key: `${index}-add`,
        kind: 'added',
        oldLine: null,
        newLine: row.right.line,
        marker: '+',
        segments: row.right.segments,
        text: row.right.text,
        highlight: false,
      })
    }
  })
  return entries
}

function InlineRow({ entry, onCopy }: { entry: InlineEntry; onCopy: Props['onCopy'] }) {
  return (
    <div className={`drow inline ${entry.kind}`}>
      <span className="ln">{entry.oldLine ?? ''}</span>
      <span className="ln">{entry.newLine ?? ''}</span>
      <span className="marker">{entry.marker}</span>
      <div className="code-wrap">
        <code className="code">{renderedSegments(entry.segments, entry.highlight)}</code>
        <button
          type="button"
          className="row-copy"
          title="Copy line"
          aria-label="Copy line"
          onClick={() => onCopy(entry.text, 'Line')}
        >
          <Icon name="copy" size={13} />
        </button>
      </div>
    </div>
  )
}

export function DiffView({ result, view, onCopy }: Props) {
  const [showAll, setShowAll] = useState(false)

  useEffect(() => {
    setShowAll(false)
  }, [result])

  const rows = result.rows
  const visibleRows = useMemo(
    () => (!showAll && rows.length > RENDER_LIMIT ? rows.slice(0, RENDER_LIMIT) : rows),
    [rows, showAll],
  )
  const inlineEntries = useMemo(() => (view === 'inline' ? buildInline(visibleRows) : []), [view, visibleRows])

  if (rows.length === 0 && result.stats.oldLineCount === 0 && result.stats.newLineCount === 0) {
    return (
      <div className="diff-empty">
        <strong>Nothing to compare yet.</strong>
        <span>Paste text, upload a file, or drop one onto an editor above.</span>
      </div>
    )
  }

  return (
    <div className={`diff-scroll ${view}`} tabIndex={0} role="region" aria-label="Comparison result">
      {view === 'side' ? (
        <>
          <div className="diff-head">
            <div className="diff-head-cell">
              Original <span>{result.stats.oldLineCount} lines</span>
            </div>
            <div className="diff-head-cell">
              Modified <span>{result.stats.newLineCount} lines</span>
            </div>
          </div>
          <div className="diff-body">
            {visibleRows.map((row, index) => (
              <SideRow key={index} row={row} onCopy={onCopy} />
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="diff-head inline-head">
            <span>Old</span>
            <span>New</span>
            <span />
            <span>Content</span>
          </div>
          <div className="diff-body">
            {inlineEntries.map((entry) => (
              <InlineRow key={entry.key} entry={entry} onCopy={onCopy} />
            ))}
          </div>
        </>
      )}
      {rows.length > RENDER_LIMIT && !showAll && (
        <div className="diff-more">
          <span>
            Showing the first {RENDER_LIMIT.toLocaleString('en')} of {rows.length.toLocaleString('en')} rows to keep
            rendering fast.
          </span>
          <button type="button" className="btn ghost" onClick={() => setShowAll(true)}>
            Show all rows
          </button>
        </div>
      )}
    </div>
  )
}
