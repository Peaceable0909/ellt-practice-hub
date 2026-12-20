// Small pieces shared by the Daily 5 screens.

/**
 * A question's sentence, with the blank drawn as a line. Once `filled` has text the blank shows it, so the learner sees the
 * whole sentence put together. Questions that have no blank are shown as they are.
 */
export function BlankStem({ q, filled = '' }) {
  const parts = String(q.q).split('______')
  if (parts.length !== 2) return <>{q.q}</>
  return (
    <>
      {parts[0]}
      {filled
        ? <span style={{ display: 'inline-block', padding: '0 4px', margin: '0 2px', borderBottom: '3px solid var(--green)', color: 'var(--greenT)', fontWeight: 900 }}>{filled}</span>
        : <span role="img" aria-label="blank" style={{ display: 'inline-block', width: 64, margin: '0 3px', borderBottom: '3px solid var(--textM)', verticalAlign: 'baseline' }}>&nbsp;</span>}
      {parts[1]}
    </>
  )
}

/**
 * One coloured square per question of a finished Daily 5, lesson or test, ten to a row at most: the Checkpoint's twenty wrap into two rows,
 * and on a narrow phone the squares shrink to fit instead of running off the screen. `size` is the largest a square gets.
 */
export function Squares({ ok, size = 40, perRow = 10 }) {
  const columns = Math.max(1, Math.min(ok.length, perRow))
  return (
    <ol aria-label={`Your answers: ${ok.filter(Boolean).length} of ${ok.length} correct`} style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, ${size}px))`, gap: 6, listStyle: 'none', justifyContent: 'center' }}>
      {ok.map((good, i) => (
        <li key={i} aria-label={`Question ${i + 1}: ${good ? 'correct' : 'not correct'}`}
          style={{ width: '100%', aspectRatio: '1 / 1', borderRadius: Math.round(size / 4), display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 900, fontSize: Math.round(size * 0.45),
            background: good ? 'var(--green)' : 'var(--coral)', borderBottom: `4px solid ${good ? 'var(--greenD)' : '#d63a3a'}` }}>
          <span aria-hidden="true">{good ? '✓' : '✗'}</span>
        </li>
      ))}
    </ol>
  )
}

/** True when the visitor asked their device for less motion (no confetti then). */
export function prefersReducedMotion() {
  try { return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches } catch { return false }
}

/** The device's storage, or null when the browser blocks it. */
export function deviceStorage() {
  try { return window.localStorage || null } catch { return null }
}
