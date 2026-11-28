import type { DiffResult, DiffRow } from './diff'

export type UnifiedOptions = {
  context?: number
  oldName?: string
  newName?: string
}

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

export function toUnifiedDiff(result: DiffResult, options: UnifiedOptions = {}): string {
  const context = options.context ?? 3
  const oldName = options.oldName ?? 'original'
  const newName = options.newName ?? 'modified'
  const rows = result.rows
  const header = `--- ${oldName}\n+++ ${newName}\n`

  if (result.stats.identical || rows.length === 0) return header

  const ranges: Array<[number, number]> = []
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].kind === 'equal') continue
    const start = Math.max(0, i - context)
    const end = Math.min(rows.length - 1, i + context)
    const last = ranges[ranges.length - 1]
    if (last && start <= last[1] + 1) last[1] = end
    else ranges.push([start, end])
  }

  const lines: string[] = [header]

  for (const [start, end] of ranges) {
    let prevOld = 0
    let prevNew = 0
    for (let i = 0; i < start; i += 1) {
      if (rows[i].left) prevOld = rows[i].left!.line
      if (rows[i].right) prevNew = rows[i].right!.line
    }
    const slice = rows.slice(start, end + 1)
    const oldLines = slice.filter((row) => row.left)
    const newLines = slice.filter((row) => row.right)
    const oldStart = oldLines.length > 0 ? oldLines[0].left!.line : prevOld
    const newStart = newLines.length > 0 ? newLines[0].right!.line : prevNew
    lines.push(`@@ -${oldStart},${oldLines.length} +${newStart},${newLines.length} @@\n`)

    for (const row of slice) {
      if (row.kind === 'equal') lines.push(` ${row.left?.text ?? row.right?.text ?? ''}\n`)
      else if (row.kind === 'removed') lines.push(`-${row.left?.text ?? ''}\n`)
      else if (row.kind === 'added') lines.push(`+${row.right?.text ?? ''}\n`)
      else lines.push(`-${row.left?.text ?? ''}\n+${row.right?.text ?? ''}\n`)
    }
  }

  return lines.join('')
}

export function toChangedText(result: DiffResult): string {
  const lines: string[] = [
    `DIFF report — ${result.stats.added} added, ${result.stats.removed} removed, ${result.stats.modified} modified`,
    '',
  ]
  if (result.stats.identical) {
    lines.push('No differences.')
    return `${lines.join('\n')}\n`
  }
  for (const row of result.rows) {
    if (row.kind === 'equal') continue
    if (row.kind === 'removed') lines.push(`- ${String(row.left?.line ?? '').padStart(5)}  ${row.left?.text ?? ''}`)
    else if (row.kind === 'added') lines.push(`+ ${String(row.right?.line ?? '').padStart(5)}  ${row.right?.text ?? ''}`)
    else {
      lines.push(`- ${String(row.left?.line ?? '').padStart(5)}  ${row.left?.text ?? ''}`)
      lines.push(`+ ${String(row.right?.line ?? '').padStart(5)}  ${row.right?.text ?? ''}`)
    }
  }
  return `${lines.join('\n')}\n`
}

function cellClass(row: DiffRow, side: 'left' | 'right'): string {
  const present = side === 'left' ? row.left : row.right
  if (!present) return 'cell empty'
  if (row.kind === 'modified') return 'cell mod'
  if (side === 'left' && row.kind === 'removed') return 'cell del'
  if (side === 'right' && row.kind === 'added') return 'cell add'
  return 'cell'
}

function renderSegments(row: DiffRow, side: 'left' | 'right'): string {
  const data = side === 'left' ? row.left : row.right
  if (!data) return '&nbsp;'
  if (row.kind !== 'modified') return escapeHtml(data.text) || '&nbsp;'
  if (data.segments.length === 0) return '&nbsp;'
  return data.segments
    .map((segment) =>
      segment.type === 'equal'
        ? escapeHtml(segment.text)
        : `<span class="hl ${segment.type}">${escapeHtml(segment.text)}</span>`,
    )
    .join('')
}

export function toHtmlReport(
  result: DiffResult,
  meta: { originalName?: string; modifiedName?: string; generatedAt?: string } = {},
): string {
  const generatedAt = meta.generatedAt ?? new Date().toISOString()
  const originalName = meta.originalName ?? 'Original'
  const modifiedName = meta.modifiedName ?? 'Modified'
  const rows = result.rows
    .map(
      (row) => `<tr>
  <td class="ln">${row.left?.line ?? ''}</td>
  <td class="${cellClass(row, 'left')}"><code>${renderSegments(row, 'left')}</code></td>
  <td class="ln">${row.right?.line ?? ''}</td>
  <td class="${cellClass(row, 'right')}"><code>${renderSegments(row, 'right')}</code></td>
</tr>`,
    )
    .join('\n')

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DIFF report</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; padding: 32px 24px 64px; background: #f6f7f9; color: #101521; font: 14px/1.5 ui-sans-serif, -apple-system, "Segoe UI", Roboto, sans-serif; }
  .wrap { max-width: 1200px; margin: 0 auto; }
  h1 { font-size: 20px; margin: 0 0 6px; }
  .meta { color: #5a6474; font-size: 13px; margin: 0 0 20px; }
  .summary { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 20px; font-size: 12.5px; }
  .chip { border: 1px solid #e1e5ec; background: #fff; border-radius: 99px; padding: 4px 10px; }
  .add strong { color: #1a7f37; } .del strong { color: #cf222e; } .mod strong { color: #9a6700; }
  table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #e1e5ec; border-radius: 10px; overflow: hidden; table-layout: fixed; }
  td { vertical-align: top; border-top: 1px solid #eef1f5; }
  td.ln { width: 52px; text-align: right; padding: 2px 8px 2px 0; color: #8b95a5; font: 11.5px/20px ui-monospace, Menlo, monospace; user-select: none; }
  td.cell { padding: 2px 10px; }
  td.cell + td.cell, td.ln:nth-child(3) { border-left: 1px solid #eef1f5; }
  code { font: 12.5px/20px ui-monospace, Menlo, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
  .cell.add { background: rgba(26,127,55,.09); }
  .cell.del { background: rgba(207,34,46,.07); }
  .cell.mod { background: rgba(154,103,0,.08); }
  .cell.empty { background: repeating-linear-gradient(135deg, transparent 0 6px, #eef1f5 6px 7px); }
  .hl { border-radius: 2px; }
  .hl.add { background: rgba(26,127,55,.22); }
  .hl.del { background: rgba(207,34,46,.2); }
  footer { margin-top: 20px; color: #8b95a5; font-size: 12px; }
</style>
</head>
<body>
<div class="wrap">
  <h1>Difference report</h1>
  <p class="meta">${escapeHtml(originalName)} → ${escapeHtml(modifiedName)} · generated ${escapeHtml(generatedAt)}</p>
  <div class="summary">
    <span class="chip add"><strong>+${result.stats.added}</strong> added</span>
    <span class="chip del"><strong>−${result.stats.removed}</strong> removed</span>
    <span class="chip mod"><strong>~${result.stats.modified}</strong> modified</span>
    <span class="chip"><strong>${result.stats.unchanged}</strong> unchanged</span>
  </div>
  <table>
    <tbody>
${rows}
    </tbody>
  </table>
  <footer>Generated with DIFF — diff.naerdev.ch</footer>
</div>
</body>
</html>
`
}
