// "From your mentor": the focus and note a mentor pinned for this student.
// It lives in the student's own account (app_metadata), written by the server only, so a student
// can read it here but never change it.
import { MessageCircle, Target } from 'lucide-react'
import { useFreshUser } from '../lib/freshUser'
import { quietCard } from './PlanBits'

const STALE_DAYS = 21          // an old note the mentor forgot about stops showing
const DAY_MS = 86400000
const clip = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '')

export function readMentorNote(user, now = Date.now()) {
  const m = user?.app_metadata?.mentor
  if (!m || typeof m !== 'object') return null
  const out = { focus: clip(m.focus, 160), note: clip(m.note, 400), at: typeof m.at === 'string' ? m.at : null }
  if (!out.focus && !out.note) return null
  if (out.at && now - Date.parse(out.at) > STALE_DAYS * DAY_MS) return null
  return out
}

function ago(iso, now = Date.now()) {
  const d = Math.floor((now - Date.parse(iso)) / DAY_MS)
  if (!Number.isFinite(d) || d < 1) return 'today'
  return d === 1 ? 'yesterday' : `${d} days ago`
}

export default function MentorNote({ user: sessionUser }) {
  const { user, fresh } = useFreshUser(sessionUser)
  const note = fresh ? readMentorNote(user) : null

  if (!note) return null
  return (
    <section aria-label="From your mentor" style={{ ...quietCard, borderColor: 'var(--blue)', borderBottomColor: 'var(--blueD)', background: 'var(--blueBg)', padding: '12px 14px', marginTop: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <MessageCircle size={16} color="var(--blue)" aria-hidden="true" />
        <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--blueT)', textTransform: 'uppercase', letterSpacing: '.5px' }}>From your mentor</div>
        {note.at && <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--textM)' }}>· {ago(note.at)}</div>}
      </div>
      {note.focus && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 15, fontWeight: 900, color: 'var(--text)', lineHeight: 1.4 }}>
          <Target size={17} color="var(--blue)" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span style={{ overflowWrap: 'anywhere' }}>{note.focus}</span>
        </div>
      )}
      {note.note && <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--textD)', lineHeight: 1.6, marginTop: note.focus ? 6 : 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{note.note}</div>}
    </section>
  )
}
