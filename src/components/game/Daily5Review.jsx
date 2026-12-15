import { Check, X } from 'lucide-react'
import { CATEGORIES, questionById } from '../../lib/daily5'
import { BlankStem } from './parts'

// Every question of a finished Daily 5 again, with the right answer and the reason. `ids` and `ok` come from the saved result,
// so this works for a quiz finished earlier today, on another phone, or logged out.

export default function Daily5Review({ ids = [], ok = [] }) {
  const items = ids.map((id, i) => ({ q: questionById(id), good: !!ok[i] })).filter(x => x.q)
  if (!items.length) {
    return <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.5 }}>The questions for this day are not available to review any more. Your score is still saved.</div>
  }
  return (
    <ol style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
      {items.map(({ q, good }) => (
        <li key={q.id} style={{ padding: '12px 14px', borderRadius: 14, background: 'var(--bg3)', border: '2px solid var(--border)', borderLeft: `5px solid ${good ? 'var(--green)' : 'var(--coral)'}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.6px', color: good ? 'var(--greenT)' : 'var(--coralT)', marginBottom: 6 }}>
            {good ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : <X size={13} strokeWidth={3} aria-hidden="true" />}
            {good ? 'Correct' : 'Not correct'} · {CATEGORIES.find(c => c.key === q.cat)?.label}
          </div>
          {q.passage && <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.55, color: 'var(--textM)', marginBottom: 6 }}>{q.passage}</div>}
          <div style={{ fontSize: 15, fontWeight: 800, lineHeight: 1.5, color: 'var(--text)' }}>
            <BlankStem q={q} filled={q.options[q.answer]} />
          </div>
          {!/______/.test(q.q) && (
            <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--greenT)', marginTop: 4 }}>Answer: {q.options[q.answer]}</div>
          )}
          <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.55, color: 'var(--textM)', marginTop: 6 }}>{q.why}</div>
        </li>
      ))}
    </ol>
  )
}
