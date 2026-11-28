import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DiffView, type View } from './components/DiffView'
import { EditorPane, type EditorSide } from './components/EditorPane'
import { HelpDialog } from './components/HelpDialog'
import { Icon } from './components/Icon'
import { useDebouncedValue } from './hooks/useDebouncedValue'
import { useTheme } from './hooks/useTheme'
import { compareLines, splitLines, type CompareOptions, type DiffResult, type Granularity } from './lib/diff'
import { downloadText, timestamp } from './lib/download'
import { toChangedText, toHtmlReport, toUnifiedDiff } from './lib/export'
import { flattenJson } from './lib/json'
import { SAMPLE_JSON_MODIFIED, SAMPLE_JSON_ORIGINAL, SAMPLE_MODIFIED, SAMPLE_ORIGINAL } from './lib/samples'

type Mode = 'text' | 'json'

type CompareState = {
  original: string
  modified: string
  mode: Mode
  granularity: Granularity
  ignoreWhitespace: boolean
  ignoreCase: boolean
}

export default function App() {
  const { theme, toggle: toggleTheme } = useTheme()

  const [texts, setTexts] = useState({ original: SAMPLE_ORIGINAL, modified: SAMPLE_MODIFIED })
  const [mode, setMode] = useState<Mode>('text')
  const [view, setView] = useState<View>(() => (window.innerWidth < 760 ? 'inline' : 'side'))
  const [granularity, setGranularity] = useState<Granularity>('word')
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false)
  const [ignoreCase, setIgnoreCase] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const originalRef = useRef<HTMLTextAreaElement>(null)
  const modifiedRef = useRef<HTMLTextAreaElement>(null)
  const syncLock = useRef(false)
  const toastTimer = useRef<number | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2200)
  }, [])

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current)
    },
    [],
  )

  const snapshot: CompareState = useMemo(
    () => ({
      original: texts.original,
      modified: texts.modified,
      mode,
      granularity,
      ignoreWhitespace,
      ignoreCase,
    }),
    [texts, mode, granularity, ignoreWhitespace, ignoreCase],
  )
  const debounced = useDebouncedValue(snapshot, 160)
  const pending = debounced !== snapshot

  const { result, jsonErrors, jsonDetail } = useMemo(() => {
    const options: CompareOptions = {
      granularity: debounced.granularity,
      ignoreWhitespace: debounced.ignoreWhitespace,
      ignoreCase: debounced.ignoreCase,
    }
    if (debounced.mode === 'json') {
      const left = flattenJson(debounced.original)
      const right = flattenJson(debounced.modified)
      const errors: EditorSide[] = []
      const details: string[] = []
      if (!left.ok) {
        errors.push('original')
        details.push(left.error)
      }
      if (!right.ok) {
        errors.push('modified')
        details.push(right.error)
      }
      if (left.ok && right.ok) {
        return {
          result: compareLines(left.lines, right.lines, options),
          jsonErrors: errors,
          jsonDetail: details.join(' · '),
        }
      }
      return {
        result: compareLines(splitLines(debounced.original), splitLines(debounced.modified), options),
        jsonErrors: errors,
        jsonDetail: details.join(' · '),
      }
    }
    return {
      result: compareLines(splitLines(debounced.original), splitLines(debounced.modified), options),
      jsonErrors: [] as EditorSide[],
      jsonDetail: '',
    }
  }, [debounced])

  const resultRef = useRef<DiffResult>(result)
  resultRef.current = result

  const setSide = useCallback((side: EditorSide, value: string) => {
    setTexts((current) => ({ ...current, [side]: value }))
  }, [])

  const swap = useCallback(() => {
    setTexts((current) => ({ original: current.modified, modified: current.original }))
  }, [])

  const clearAll = useCallback(() => {
    setTexts({ original: '', modified: '' })
    showToast('Both sides cleared')
  }, [showToast])

  const copy = useCallback(
    async (text: string, label: string) => {
      try {
        if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
        await navigator.clipboard.writeText(text)
        showToast(`${label} copied`)
      } catch {
        try {
          const area = document.createElement('textarea')
          area.value = text
          area.setAttribute('readonly', '')
          area.style.position = 'fixed'
          area.style.top = '-1000px'
          document.body.appendChild(area)
          area.select()
          const copied = document.execCommand('copy')
          area.remove()
          showToast(copied ? `${label} copied` : 'Copy failed — select the text manually')
        } catch {
          showToast('Copy failed — select the text manually')
        }
      }
    },
    [showToast],
  )

  const syncScroll = useCallback((side: EditorSide) => {
    if (syncLock.current) return
    const from = side === 'original' ? originalRef.current : modifiedRef.current
    const to = side === 'original' ? modifiedRef.current : originalRef.current
    if (!from || !to) return
    syncLock.current = true
    to.scrollTop = from.scrollTop
    to.scrollLeft = from.scrollLeft
    window.requestAnimationFrame(() => {
      syncLock.current = false
    })
  }, [])

  const loadFile = useCallback(
    (side: EditorSide, file: File) => {
      if (file.size > 8 * 1024 * 1024) {
        showToast('That file is larger than 8 MB — split it first')
        return
      }
      const reader = new FileReader()
      reader.onload = () => {
        const content = typeof reader.result === 'string' ? reader.result : ''
        setSide(side, content.replace(/\r\n?/g, '\n'))
        showToast(`${file.name} loaded into ${side}`)
      }
      reader.onerror = () => showToast('Could not read that file')
      reader.readAsText(file)
    },
    [setSide, showToast],
  )

  const pasteInto = useCallback(
    async (side: EditorSide) => {
      try {
        if (!navigator.clipboard?.readText) throw new Error('clipboard unavailable')
        const content = await navigator.clipboard.readText()
        if (content === '') {
          showToast('The clipboard is empty')
          return
        }
        setSide(side, content.replace(/\r\n?/g, '\n'))
        showToast(`Pasted into ${side}`)
      } catch {
        showToast('Clipboard blocked — paste with ⌘/Ctrl+V in the editor')
      }
    },
    [setSide, showToast],
  )

  const loadJsonSample = useCallback(() => {
    setTexts({ original: SAMPLE_JSON_ORIGINAL, modified: SAMPLE_JSON_MODIFIED })
    setMode('json')
    showToast('JSON example loaded')
  }, [showToast])

  const exportUnified = useCallback(() => {
    setExportOpen(false)
    downloadText(`diff-${timestamp()}.diff`, toUnifiedDiff(resultRef.current), 'text/x-diff;charset=utf-8')
    showToast('Unified diff exported')
  }, [showToast])

  const exportHtml = useCallback(() => {
    setExportOpen(false)
    downloadText(`diff-${timestamp()}.html`, toHtmlReport(resultRef.current), 'text/html;charset=utf-8')
    showToast('HTML report exported')
  }, [showToast])

  const exportText = useCallback(() => {
    setExportOpen(false)
    downloadText(`diff-${timestamp()}.txt`, toChangedText(resultRef.current), 'text/plain;charset=utf-8')
    showToast('Changed lines exported')
  }, [showToast])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target?.tagName === 'TEXTAREA' || target?.tagName === 'INPUT' || target?.isContentEditable === true
      if ((event.metaKey || event.ctrlKey) && event.shiftKey) {
        const key = event.key.toLowerCase()
        if (key === 's') {
          event.preventDefault()
          setTexts((current) => ({ original: current.modified, modified: current.original }))
        } else if (key === 'k') {
          event.preventDefault()
          setTexts({ original: '', modified: '' })
          showToast('Both sides cleared')
        } else if (key === 'e') {
          event.preventDefault()
          exportUnified()
        } else if (key === 'm') {
          event.preventDefault()
          setView((current) => (current === 'side' ? 'inline' : 'side'))
        } else if (key === 'j') {
          event.preventDefault()
          setMode((current) => (current === 'text' ? 'json' : 'text'))
        }
        return
      }
      if (event.key === '?' && !typing) {
        event.preventDefault()
        setHelpOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [exportUnified, showToast])

  useEffect(() => {
    if (!exportOpen) return
    const onPointerDown = (event: MouseEvent) => {
      if (event.target instanceof Element && !event.target.closest('.menu-wrap')) setExportOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [exportOpen])

  const stats = result.stats
  const rowTotal = stats.added + stats.removed + stats.modified + stats.unchanged
  const sameChip = stats.identical && (stats.oldLineCount > 0 || stats.newLineCount > 0)

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="/" aria-label="DIFF home">
            <span className="brand-mark" aria-hidden="true">
              ≠
            </span>
            <span className="brand-name">DIFF</span>
          </a>
          <span className="brand-path">diff.naerdev.ch</span>
          <span className="topbar-spacer" />
          <button type="button" className="topbar-btn" onClick={() => setHelpOpen(true)}>
            <Icon name="help" />
            <span className="topbar-label">Shortcuts</span>
          </button>
          <button
            type="button"
            className="topbar-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
            title={theme === 'dark' ? 'Use light theme' : 'Use dark theme'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <a
            className="topbar-btn"
            href="https://github.com/NandoErniDev/diff"
            target="_blank"
            rel="noreferrer"
          >
            <Icon name="github" />
            <span className="topbar-label">Source</span>
          </a>
        </div>
      </header>

      <main className="shell">
        <div className="intro">
          <div>
            <h1>Compare text, code and JSON</h1>
            <p>Line, word and character differences — computed entirely in your browser.</p>
          </div>
          <div className="pills">
            <span className="pill">No upload · no account</span>
            <span className="pill">Word &amp; character level</span>
            <span className="pill">Structural JSON</span>
          </div>
        </div>

        <div className="panel toolbar" role="toolbar" aria-label="Comparison options">
          <div className="segmented" role="group" aria-label="Comparison mode">
            <button type="button" aria-pressed={mode === 'text'} onClick={() => setMode('text')}>
              <Icon name="rows" size={14} />
              Text &amp; code
            </button>
            <button type="button" aria-pressed={mode === 'json'} onClick={() => setMode('json')}>
              <Icon name="code" size={14} />
              JSON
            </button>
          </div>
          <span className="toolbar-sep" />
          <label className="field">
            <span>Highlight</span>
            <select
              className="select"
              value={granularity}
              onChange={(event) => setGranularity(event.target.value as Granularity)}
            >
              <option value="word">Words</option>
              <option value="char">Characters</option>
            </select>
          </label>
          <div className="toggles">
            <label className="switch">
              <input
                type="checkbox"
                checked={ignoreWhitespace}
                onChange={(event) => setIgnoreWhitespace(event.target.checked)}
              />
              <span>Ignore whitespace</span>
            </label>
            <label className="switch">
              <input type="checkbox" checked={ignoreCase} onChange={(event) => setIgnoreCase(event.target.checked)} />
              <span>Ignore case</span>
            </label>
          </div>
          <span className="toolbar-spacer" />
          <button type="button" className="btn" onClick={swap} title="Swap sides">
            <Icon name="swap" />
            Swap
          </button>
          <button type="button" className="btn ghost" onClick={clearAll} title="Clear both sides">
            <Icon name="trash" />
            Clear
          </button>
        </div>

        {mode === 'json' && jsonErrors.length > 0 && (
          <div className="notice" role="status">
            <Icon name="warning" />
            <div>
              <strong>Not valid JSON.</strong>{' '}
              {jsonErrors.length === 2
                ? 'Both sides'
                : jsonErrors[0] === 'original'
                  ? 'The original'
                  : 'The modified'}{' '}
              could not be parsed{jsonDetail ? ` (${jsonDetail})` : ''} — comparing as plain text instead.
              <button type="button" className="link" onClick={loadJsonSample}>
                Load a JSON example
              </button>
            </div>
          </div>
        )}

        <section className="editor-grid" aria-label="Text inputs">
          <EditorPane
            side="original"
            value={texts.original}
            onChange={(value) => setSide('original', value)}
            onFile={(file) => loadFile('original', file)}
            onPaste={() => void pasteInto('original')}
            onClear={() => setSide('original', '')}
            onScroll={() => syncScroll('original')}
            textareaRef={originalRef}
          />
          <EditorPane
            side="modified"
            value={texts.modified}
            onChange={(value) => setSide('modified', value)}
            onFile={(file) => loadFile('modified', file)}
            onPaste={() => void pasteInto('modified')}
            onClear={() => setSide('modified', '')}
            onScroll={() => syncScroll('modified')}
            textareaRef={modifiedRef}
          />
        </section>

        <section className="result" aria-label="Differences">
          <div className="result-head">
            <div className="result-title">
              <Icon name="columns" size={15} />
              <span>Differences</span>
              {pending && <span className="pending">comparing…</span>}
              {mode === 'json' && jsonErrors.length === 0 && <span className="hint">structural · key order ignored</span>}
            </div>
            <div className="chips">
              {sameChip ? (
                <span className="chip same">
                  <Icon name="check" size={13} />
                  No differences
                </span>
              ) : (
                <>
                  <span className="chip add">
                    <strong>+{stats.added}</strong> added
                  </span>
                  <span className="chip del">
                    <strong>−{stats.removed}</strong> removed
                  </span>
                  <span className="chip mod">
                    <strong>~{stats.modified}</strong> modified
                  </span>
                  <span className="chip">
                    <strong>{stats.unchanged}</strong> unchanged
                  </span>
                </>
              )}
            </div>
            <span className="toolbar-spacer" />
            <div className="segmented" role="group" aria-label="Diff layout">
              <button type="button" aria-pressed={view === 'side'} onClick={() => setView('side')}>
                <Icon name="columns" size={14} />
                Side by side
              </button>
              <button type="button" aria-pressed={view === 'inline'} onClick={() => setView('inline')}>
                <Icon name="rows" size={14} />
                Inline
              </button>
            </div>
            <button
              type="button"
              className="btn ghost"
              onClick={() => void copy(toUnifiedDiff(result), 'Unified diff')}
            >
              <Icon name="copy" />
              Copy diff
            </button>
            <div className="menu-wrap">
              <button
                type="button"
                className="btn"
                onClick={() => setExportOpen((open) => !open)}
                aria-haspopup="menu"
                aria-expanded={exportOpen}
              >
                <Icon name="download" />
                Export
                <Icon name="chevron" size={14} />
              </button>
              {exportOpen && (
                <div className="menu" role="menu">
                  <button type="button" role="menuitem" onClick={exportUnified}>
                    <Icon name="download" size={14} />
                    <span>Unified diff</span>
                    <span className="desc">.diff</span>
                  </button>
                  <button type="button" role="menuitem" onClick={exportHtml}>
                    <Icon name="code" size={14} />
                    <span>HTML report</span>
                    <span className="desc">.html</span>
                  </button>
                  <button type="button" role="menuitem" onClick={exportText}>
                    <Icon name="rows" size={14} />
                    <span>Changed lines</span>
                    <span className="desc">.txt</span>
                  </button>
                </div>
              )}
            </div>
          </div>
          {rowTotal > 0 && (
            <div className="density" aria-hidden="true">
              <span className="d-add" style={{ width: `${(stats.added / rowTotal) * 100}%` }} />
              <span className="d-del" style={{ width: `${(stats.removed / rowTotal) * 100}%` }} />
              <span className="d-mod" style={{ width: `${(stats.modified / rowTotal) * 100}%` }} />
              <span className="d-eq" />
            </div>
          )}
          <DiffView result={result} view={view} onCopy={copy} />
        </section>

        <footer className="foot">
          <span>DIFF — everything stays in this tab.</span>
          <span className="foot-links">
            <a href="https://index.naerdev.ch">Index</a>
            <a href="https://naerdev.ch">naerdev.ch</a>
            <a href="https://github.com/NandoErniDev/diff">GitHub</a>
          </span>
        </footer>
      </main>

      <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
      <div className={`toast ${toast ? 'show' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  )
}
