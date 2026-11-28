import { useEffect } from 'react'
import { Icon } from './Icon'

const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)

const MOD = isMac ? '⌘' : 'Ctrl'

const SHORTCUTS: Array<{ keys: string[]; action: string }> = [
  { keys: [MOD, 'Shift', 'S'], action: 'Swap the original and modified side' },
  { keys: [MOD, 'Shift', 'K'], action: 'Clear both editors' },
  { keys: [MOD, 'Shift', 'E'], action: 'Export the unified diff' },
  { keys: [MOD, 'Shift', 'M'], action: 'Switch between side-by-side and inline' },
  { keys: [MOD, 'Shift', 'J'], action: 'Toggle text and structural JSON mode' },
  { keys: ['?'], action: 'Open this shortcut reference' },
  { keys: ['Esc'], action: 'Close this dialog' },
]

type Props = {
  open: boolean
  onClose: () => void
}

export function HelpDialog({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="help-title">
        <div className="dialog-head">
          <h2 id="help-title">Shortcuts and behaviour</h2>
          <button type="button" className="btn ghost" onClick={onClose} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className="shortcuts">
          {SHORTCUTS.map((shortcut) => (
            <div className="shortcut" key={shortcut.action}>
              <span className="keys">
                {shortcut.keys.map((key) => (
                  <kbd key={key}>{key}</kbd>
                ))}
              </span>
              <span>{shortcut.action}</span>
            </div>
          ))}
        </div>

        <h3>How differences are computed</h3>
        <ul className="help-list">
          <li>
            Lines are matched first, then removed and added lines inside the same change block are paired and compared
            again at word or character level.
          </li>
          <li>
            <strong>Ignore whitespace</strong> collapses runs of whitespace and ignores indentation.{' '}
            <strong>Ignore case</strong> compares without letter case. Both only affect matching — the editors always
            show your text unchanged.
          </li>
          <li>
            <strong>JSON mode</strong> parses both documents and compares them as sorted paths and values, so key order
            is irrelevant and array entries are matched by index.
          </li>
          <li>Everything runs in this tab. No text is uploaded, logged or stored on a server.</li>
        </ul>
      </div>
    </div>
  )
}
