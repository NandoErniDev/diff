# DIFF — diff.naerdev.ch

A text, source-code and JSON comparison tool that runs entirely in the browser. Two editors, line-accurate
side-by-side and inline diffing, word and character highlighting, structural JSON comparison, and export to
unified diff, HTML or plain text.

**Live:** https://diff.naerdev.ch

## Features

- **Two editors** with line numbers, upload, paste, drag-and-drop and clear per side.
- **Side-by-side and inline** views with synchronised editor scrolling.
- **Line diffing** with paired "modified" rows, plus **word-level** or **character-level** highlighting inside
  every changed line.
- **Ignore whitespace** and **ignore case** matching options.
- **Structural JSON comparison** — both documents are parsed and flattened to sorted `path = value` lines, so
  key order does not matter and array entries are matched by index.
- **Summary** of added, removed, modified and unchanged lines, with a change-density bar.
- **Copy** the unified diff or any individual line; **export** `.diff`, `.html` or `.txt`.
- **Light and dark theme**, remembered locally, responsive down to phone widths.
- **Keyboard shortcuts** (`?` opens the reference).
- **Large inputs**: comparison is debounced and the diff table renders at most 1,200 rows until you ask for all.

Everything is local: no account, no backend, no upload.

## Stack

- TypeScript, React 19, Vite
- [`jsdiff`](https://github.com/kpdecker/jsdiff) for the sequence diffing (`diffArrays`, `diffWordsWithSpace`,
  `diffChars`); the line pairing, JSON flattening and exports are implemented in `src/lib`.
- Vitest for the comparison tests.

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm run test       # comparison accuracy tests
npm run build      # typecheck + production build into dist/
npm run preview
```

## Project layout

```
src/
  lib/diff.ts        line diff, modified-line pairing, word/char segments, stats
  lib/json.ts        structural JSON flattening
  lib/export.ts      unified diff, changed-lines text, standalone HTML report
  lib/diff.test.ts   accuracy tests for the comparison engine
  components/        EditorPane, DiffView, HelpDialog, Icon
  App.tsx            application state, toolbar, shortcuts, exports
  styles.css         themes and layout
```

## Behaviour details

- CRLF and CR are normalised to LF; a single trailing newline does not create an extra empty line.
- With **ignore whitespace**, runs of whitespace collapse and leading/trailing whitespace is ignored when
  matching lines and words. With **ignore case**, matching is case-insensitive. The editors always show the
  original text.
- Removing one line and adding another inside the same change block pairs them into one modified row before the
  word/character pass.
- Invalid JSON falls back to a plain-text comparison and says so.

## Deployment

Static Vite build hosted on Vercel, `diff.naerdev.ch` pointed at `cname.vercel-dns.com` via Cloudflare DNS.
