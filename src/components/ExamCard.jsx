// "When is your exam?" The student keeps their own exam date and target here. It is saved in their
// account, and their mentor can use it to plan their last weeks.
import { useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { rememberUser, useFreshUser } from '../lib/freshUser'
import { quietCard } from './PlanBits'

// The choice is kept as plain text on the account (cut to 20 characters), so a test can be added to this list without touching the database.
const TYPES = [['ELLT', 'ELLT'], ['DET', 'Duolingo English Test (DET)'], ['IELTS', 'IELTS'], ['PTE', 'Pearson PTE'], ['TOEFL', 'TOEFL'], ['Other', 'Another English test']]
const SNOOZE_KEY = 'ellt_exam_prompt_snoozed'
const SNOOZE_DAYS = 14

const pad = n => String(n).padStart(2, '0')
const localKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const daysUntil = key => Math.round((Date.parse(`${key}T00:00:00Z`) - Date.parse(`${localKey()}T00:00:00Z`)) / 86400000)

export function readExam(user) {
  const e = user?.user_metadata?.exam
  if (!e || typeof e !== 'object' || typeof e.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return null
  return { type: typeof e.type === 'string' ? e.type.slice(0, 20) : '', date: e.date, target: typeof e.target === 'string' ? e.target.slice(0, 30) : '' }
}

function snoozed() {
  try { return Date.now() - Number(localStorage.getItem(SNOOZE_KEY) || 0) < SNOOZE_DAYS * 86400000 } catch { return false }
}

const btn = (primary, disabled) => ({
  minHeight: 38, padding: '7px 14px', borderRadius: 12, fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: 13, cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.55 : 1,
  border: `2px solid ${primary ? 'var(--green)' : 'var(--border)'}`, borderBottom: `4px solid ${primary ? 'var(--greenD)' : 'var(--borderB)'}`,
  background: primary ? 'var(--green)' : 'var(--bg)', color: primary ? '#fff' : 'var(--text)',
})
const field = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: 12, fontSize: 14, fontWeight: 600, fontFamily: 'Nunito, sans-serif', border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)', background: 'var(--bg)', color: 'var(--text)' }

export default function ExamCard({ user: sessionUser }) {
  const { user, fresh } = useFreshUser(sessionUser)
  const exam = readExam(user)
  const [editing, setEditing] = useState(false)
  const [hidden, setHidden] = useState(snoozed)
  const [type, setType] = useState('ELLT')
  const [date, setDate] = useState('')
  const [target, setTarget] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const left = exam ? daysUntil(exam.date) : null
  const oldExam = exam && left < -14   // long past: ask again instead of showing a stale date

  function openEditor() {
    setType(exam && TYPES.some(([v]) => v === exam.type) ? exam.type : 'ELLT')
    setDate(exam && left >= 0 ? exam.date : '')
    setTarget(exam?.target || '')
    setErr('')
    setEditing(true)
  }

  async function save(next) {
    setBusy(true); setErr('')
    try {
      const { data, error } = await supabase.auth.updateUser({ data: { exam: next } })
      if (error) throw error
      rememberUser(data?.user)
      setEditing(false)
    } catch {
      setErr('Could not save. Check your connection and try again.')
    }
    setBusy(false)
  }

  function submit(e) {
    e.preventDefault()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || daysUntil(date) < 0) { setErr('Choose a date that is today or later.'); return }
    save({ type, date, target: target.trim().slice(0, 30) })
  }

  function snooze() {
    try { localStorage.setItem(SNOOZE_KEY, String(Date.now())) } catch { /* private mode */ }
    setHidden(true)
  }

  const shell = { ...quietCard, padding: '12px 14px', marginTop: 12 }

  if (editing) {
    return (
      <form onSubmit={submit} style={shell} aria-label="Your exam">
        <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)', marginBottom: 10 }}>Your exam</div>
        <label htmlFor="exam-type" style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)' }}>Which exam?</label>
        <select id="exam-type" value={type} onChange={e => setType(e.target.value)} style={{ ...field, margin: '4px 0 10px' }}>
          {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <label htmlFor="exam-date" style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)' }}>Exam date</label>
        <input id="exam-date" type="date" required min={localKey()} value={date} onChange={e => { setDate(e.target.value); setErr('') }} style={{ ...field, margin: '4px 0 10px' }} />
        <label htmlFor="exam-target" style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)' }}>Score you are aiming for (optional)</label>
        <input id="exam-target" value={target} maxLength={30} placeholder="For example: Band 6.5" onChange={e => setTarget(e.target.value)} style={{ ...field, margin: '4px 0 12px' }} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="submit" disabled={busy} style={btn(true, busy)}>{busy ? 'Saving...' : 'Save'}</button>
          <button type="button" disabled={busy} onClick={() => { setEditing(false); setErr('') }} style={btn(false, busy)}>Cancel</button>
          {exam && <button type="button" disabled={busy} onClick={() => save(null)} style={{ ...btn(false, busy), color: 'var(--coralT)' }}>Remove date</button>}
        </div>
        <div role="alert" style={{ minHeight: 18, marginTop: 8, fontSize: 12.5, fontWeight: 800, color: 'var(--coralT)' }}>{err}</div>
      </form>
    )
  }

  if (!exam || oldExam) {
    if (hidden || !fresh) return null
    return (
      <div style={{ ...shell, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <CalendarClock size={22} color="var(--purple)" style={{ flexShrink: 0 }} aria-hidden="true" />
        <div style={{ flex: '1 1 180px', minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>{oldExam ? 'Planning another attempt?' : 'When is your exam?'}</div>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.45 }}>Add the date and your mentor can plan your practice around it.</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={openEditor} style={btn(true)}>Add date</button>
          <button type="button" onClick={snooze} style={{ ...btn(false), border: '2px solid transparent', borderBottom: '4px solid transparent', color: 'var(--textM)' }}>Not now</button>
        </div>
      </div>
    )
  }

  const tone = left < 0 ? 'purple' : left <= 3 ? 'coral' : left <= 7 ? 'amber' : 'blue'
  const headline = left < 0 ? 'Your exam date has passed. How did it go?' : left === 0 ? 'Your exam is today. You have got this.' : `${left} ${left === 1 ? 'day' : 'days'} to your ${exam.type || 'exam'}`
  return (
    <div style={{ ...shell, borderColor: `var(--${tone})`, background: `var(--${tone}Bg)`, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <CalendarClock size={22} color={`var(--${tone})`} style={{ flexShrink: 0 }} aria-hidden="true" />
      <div style={{ flex: '1 1 180px', minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>{headline}</div>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>
          {new Date(`${exam.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}{exam.target ? ` · aiming for ${exam.target}` : ''}
        </div>
      </div>
      <button type="button" onClick={openEditor} style={btn(false)}>{left < 0 ? 'New date' : 'Edit'}</button>
    </div>
  )
}
