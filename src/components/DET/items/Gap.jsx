import { forwardRef } from 'react'

/** The visible start of a word followed by an input with one underscore slot per missing letter. */
export const GapField = forwardRef(function GapField({ prefix, missing, value, onChange, onFull, onBack, onEnter, label, autoFocus }, ref) {
  const n = missing.length
  return (
    <span style={{ whiteSpace: 'nowrap' }}>
      <span>{prefix}</span>
      <input
        ref={ref} type="text" className="det-gap" value={value} maxLength={n}
        style={{ width: `${n * 1.2 + 0.5}ch` }}
        onChange={e => {
          const v = e.target.value.replace(/[^a-zA-Z]/g, '').toLowerCase().slice(0, n)
          onChange(v)
          if (v.length === n) onFull?.()
        }}
        onFocus={e => e.target.select()}
        onKeyDown={e => {
          if (e.key === 'Backspace' && !value) onBack?.()
          else if (e.key === 'Enter') { e.preventDefault(); onEnter?.() }
        }}
        autoFocus={autoFocus}
        autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
        enterKeyHint="next" aria-label={label}
      />
    </span>
  )
})

/** A checked gap: green when right, otherwise the typed letters struck through and the right ones shown. */
export function GapResult({ prefix, missing, typed }) {
  const ok = typed === missing
  if (ok) return <span className="det-gap-done ok">{prefix}{missing}</span>
  return (
    <span className="det-gap-done bad">
      {prefix}<s>{typed || '·'.repeat(missing.length)}</s><span style={{ color: 'var(--greenT)' }}>{missing}</span>
    </span>
  )
}

/** Only the very first gap grabs focus, and only where there is a real keyboard (not on phones). */
export const finePointer = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches
