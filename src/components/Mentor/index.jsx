// Mentor area: /mentor. Everything here is read through /api/mentor, which checks on the server
// that the signed-in person really is a mentor. This screen only decides what to show.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { RefreshCw, ShieldCheck } from 'lucide-react'
import { callMentor } from '../../lib/mentorApi'
import { Ctx } from './context'
import Board from './Board'
import Students from './Students'
import StudentView, { Report } from './StudentView'
import Broadcast from './Broadcast'
import Reports from './Reports'
import Playbook from './Playbook'
import Library from './Library'
import Composer from './Composer'
import { Btn, Banner, Empty, Spinner } from './ui'

const TABS = [
  { to: '/mentor', label: 'Today', end: true },
  { to: '/mentor/students', label: 'Students' },
  { to: '/mentor/broadcast', label: 'Email' },
  { to: '/mentor/reports', label: 'Reports' },
  { to: '/mentor/library', label: 'Library' },
  { to: '/mentor/playbook', label: 'Guide' },
]

const NAME_KEY = 'ellt_mentor_display_name'
const readName = () => { try { return localStorage.getItem(NAME_KEY) || '' } catch { return '' } }

export default function Mentor({ user, info }) {
  const [roster, setRoster] = useState({ status: 'loading' })
  const [composer, setComposer] = useState(null)
  const [customName, setCustomName] = useState(readName)   // how messages are signed; kept in this browser only

  const load = useCallback(async () => {
    setRoster(r => (r.data ? { ...r, refreshing: true } : { status: 'loading' }))
    const res = await callMentor('roster')
    if (res.ok) setRoster({ status: 'ready', data: res })
    else setRoster({ status: res.status === 403 ? 'forbidden' : 'error', error: res })
  }, [])
  useEffect(() => { load() }, [load])

  const meta = roster.data?.meta
  const setName = useCallback(v => {
    const clean = String(v).replace(/\s+/g, ' ').slice(0, 30)
    setCustomName(clean)
    try { localStorage.setItem(NAME_KEY, clean.trim()) } catch { /* private mode: the name lasts until the page closes */ }
  }, [])

  const mentor = useMemo(() => {
    const derived = info?.name || user?.user_metadata?.full_name || (user?.email || '').split('@')[0] || 'your mentor'
    const first = w => String(w).trim().split(/\s+/)[0]
    return {
      name: customName.trim() || first(derived) || 'your mentor',
      customName,
      setName,
      signName: info?.signName || '',      // how emails to students are signed (set by the server)
      replyTo: info?.replyTo || info?.email || '',
      canNote: meta ? meta.canNote : !!info?.canNote,
      canBroadcast: meta ? meta.canBroadcast : !!info?.canBroadcast,
      mode: meta?.mode || info?.mode || 'limited',
      payments: (meta ? meta.payments : info?.payments) || null,       // whether students are asked to pay for the full course (never a key)
    }
  }, [info, meta, user, customName, setName])

  // After saving a note, show it straight away instead of waiting for a refresh
  const patchStudent = useCallback((id, patch) => {
    setRoster(r => r.data ? { ...r, data: { ...r.data, students: r.data.students.map(s => (s.id === id ? { ...s, ...patch } : s)) } } : r)
  }, [])

  const ctx = useMemo(() => ({
    students: roster.data?.students || [], cohort: roster.data?.cohort, meta, mentor,
    reload: load, refreshing: !!roster.refreshing, patchStudent,
    openComposer: (student, template) => setComposer({ student, template }),
  }), [roster, meta, mentor, load, patchStudent])

  return (
    <div className="app-container fade-up" style={{ maxWidth: 880 }}>
      <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--purpleBg)', border: '2px solid var(--purple)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ShieldCheck size={20} color="var(--purple)" aria-hidden="true" />
        </div>
        <div style={{ flex: 1, minWidth: 160 }}>
          <h1 style={{ fontSize: 22, fontWeight: 900, color: 'var(--text)', lineHeight: 1.2 }}>Mentor</h1>
          <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 700 }}>
            {roster.status === 'ready' ? `${ctx.students.length} ${ctx.students.length === 1 ? 'student' : 'students'} · updated ${new Date(meta.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Your students at a glance'}
          </div>
        </div>
        <Btn small onClick={load} disabled={roster.status === 'loading' || roster.refreshing} aria-label="Refresh">
          <RefreshCw size={14} className={roster.refreshing ? 'det-spin' : undefined} aria-hidden="true" /> Refresh
        </Btn>
      </div>

      <nav aria-label="Mentor sections" className="no-print" style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 6, marginBottom: 16 }}>
        {TABS.map(t => (
          <NavLink key={t.label} to={t.to} end={t.end}
            style={({ isActive }) => ({ padding: '8px 12px', borderRadius: 12, flexShrink: 0, fontWeight: 900, fontSize: 13, textDecoration: 'none', fontFamily: 'Nunito, sans-serif',
              border: `2px solid ${isActive ? 'var(--blue)' : 'var(--border)'}`, borderBottom: `3px solid ${isActive ? 'var(--blueD)' : 'var(--borderB)'}`,
              background: isActive ? 'var(--blueBg)' : 'var(--bg2)', color: isActive ? 'var(--blueT)' : 'var(--textM)' })}>
            {t.label}
          </NavLink>
        ))}
      </nav>

      {roster.status === 'loading' && <Spinner label="Loading your students" />}
      {roster.status === 'forbidden' && (
        <Empty title="This area is for mentors">Your account is not on the mentor list. <Link to="/today" style={{ color: 'var(--blueT)', fontWeight: 800 }}>Back to Today</Link></Empty>
      )}
      {roster.status === 'error' && (
        <Banner tone="coral" title="Could not load your students" action={<Btn small onClick={load}>Try again</Btn>}>
          {roster.error?.message || 'Something went wrong.'}
          {roster.error?.error === 'bad_service_key' && ' Open your hosting settings and re-paste the Supabase service key.'}
        </Banner>
      )}
      {roster.status === 'ready' && (
        <Ctx.Provider value={ctx}>
          <Routes>
            <Route index element={<Board />} />
            <Route path="students" element={<Students />} />
            <Route path="students/:id" element={<StudentView />} />
            <Route path="students/:id/report" element={<Report />} />
            <Route path="broadcast" element={<Broadcast />} />
            <Route path="reports" element={<Reports />} />
            <Route path="playbook" element={<Playbook />} />
            <Route path="library/*" element={<Library />} />
            <Route path="*" element={<Navigate to="/mentor" replace />} />
          </Routes>
          {composer && (
            <Composer student={composer.student} initialTemplate={composer.template} mentor={mentor}
              onClose={() => setComposer(null)} onNoteSaved={note => patchStudent(composer.student.id, { mentor: note })} />
          )}
        </Ctx.Provider>
      )}
    </div>
  )
}
