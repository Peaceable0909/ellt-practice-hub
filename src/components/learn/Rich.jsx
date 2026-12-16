import { richParts } from '../../lib/learn/engine'

/** Text with **highlights**. Only the highlight markers are understood: the rest is shown exactly as written. */
export default function Rich({ text, color = 'var(--greenT)' }) {
  return (
    <>
      {richParts(text).map((p, i) => (p.em
        ? <strong key={i} style={{ color, fontWeight: 900 }}>{p.text}</strong>
        : <span key={i}>{p.text}</span>))}
    </>
  )
}
