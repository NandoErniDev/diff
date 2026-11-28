import { useMemo, useRef, useState, type RefObject } from 'react'
import { splitLines } from '../lib/diff'
import { Icon } from './Icon'

export type EditorSide = 'original' | 'modified'

const ACCEPT =
  '.txt,.md,.markdown,.json,.jsonc,.js,.jsx,.mjs,.cjs,.ts,.tsx,.css,.scss,.html,.xml,.svg,.yml,.yaml,.csv,.log,.sql,.py,.go,.rs,.java,.kt,.rb,.php,.sh,.toml,.ini,.conf,.diff,.patch,.env'

const GUTTER_LIMIT = 20000

type Props = {
  side: EditorSide
  value: string
  onChange: (value: string) => void
  onFile: (file: File) => void
  onPaste: () => void
  onClear: () => void
  onScroll: () => void
  textareaRef: RefObject<HTMLTextAreaElement | null>
}

export function EditorPane({
  side,
  value,
  onChange,
  onFile,
  onPaste,
  onClear,
  onScroll,
  textareaRef,
}: Props) {
  const gutterRef = useRef<HTMLDivElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const lineCount = useMemo(() => Math.max(splitLines(value).length, 1), [value])

  const gutter = useMemo(() => {
    const count = Math.min(lineCount, GUTTER_LIMIT)
    const numbers: string[] = []
    for (let index = 1; index <= count; index += 1) numbers.push(String(index))
    if (lineCount > GUTTER_LIMIT) numbers.push('…')
    return numbers.join('\n')
  }, [lineCount])

  const handleScroll = () => {
    const textarea = textareaRef.current
    const gutterEl = gutterRef.current
    if (textarea && gutterEl) gutterEl.scrollTop = textarea.scrollTop
    onScroll()
  }

  const isOriginal = side === 'original'

  return (
    <section className={`editor ${side}`} aria-label={isOriginal ? 'Original' : 'Modified'}>
      <header className="editor-head">
        <div className="editor-title">
          <span className="dot" aria-hidden="true" />
          {isOriginal ? 'Original' : 'Modified'}
          <span className="count">
            {lineCount} {lineCount === 1 ? 'line' : 'lines'}
          </span>
        </div>
        <div className="editor-actions">
          <button type="button" className="mini" onClick={() => fileInput.current?.click()}>
            <Icon name="upload" size={13} />
            Upload
          </button>
          <button type="button" className="mini" onClick={onPaste}>
            <Icon name="paste" size={13} />
            Paste
          </button>
          <button type="button" className="mini" onClick={onClear} disabled={value === ''}>
            <Icon name="trash" size={13} />
            Clear
          </button>
        </div>
        <input
          ref={fileInput}
          className="sr-only"
          type="file"
          accept={ACCEPT}
          aria-label={`Upload a text file as ${side}`}
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) onFile(file)
            event.target.value = ''
          }}
        />
      </header>
      <div
        className={`editor-body ${dragging ? 'dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          const file = event.dataTransfer.files?.[0]
          if (file) onFile(file)
        }}
      >
        <div className="gutter" ref={gutterRef} aria-hidden="true">
          <pre>{gutter}</pre>
        </div>
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onScroll={handleScroll}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
          aria-label={isOriginal ? 'Original text' : 'Modified text'}
          placeholder={isOriginal ? 'Paste the original text…' : 'Paste the changed text…'}
        />
        {dragging && <div className="drop-hint">Drop a text file here</div>}
      </div>
    </section>
  )
}
