// The owner's Admin area: /admin. Everything here is read through /api/admin, which checks on the server that the signed-in person
// is on the ADMIN_EMAILS list. This screen only decides what to show.
import { useMemo } from 'react'
import { Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { Gauge } from 'lucide-react'
import { AdminCtx, Banner, Btn, quietCard } from './ui'
import Overview from './Overview'
import Users from './Users'
import UserPage from './UserPage'
import Activity from './Activity'
import Email from './Email'
import Visits from './Visits'
import League from './League'
import System from './System'

const TABS = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/new', label: 'New people' },
  { to: '/admin/users', label: 'People' },
  { to: '/admin/activity', label: 'Activity' },
  { to: '/admin/visits', label: 'Visits' },
  { to: '/admin/league', label: 'League' },
  { to: '/admin/email', label: 'Email' },
  { to: '/admin/system', label: 'System' },
]

/** `info` is the answer to "whoami" from /api/admin: { level, name, service, mailer, canSend, source, siteSet }. */
export default function Admin({ info }) {
  const ctx = useMemo(() => ({ level: info.level, service: info.service, mailer: info.mailer, canSend: info.canSend, source: info.source, siteSet: info.siteSet }), [info])
  return (
    <AdminCtx.Provider value={ctx}>
      <div className="app-container fade-up" style={{ maxWidth: 1040 }}>
        <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
          <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--blueBg)', border: '2px solid var(--blue)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Gauge size={20} color="var(--blue)" aria-hidden="true" />
          </div>
          <div style={{ flex: 1, minWidth: 160 }}>
            <h1 style={{ fontSize: 22, fontWeight: 900, color: 'var(--text)', lineHeight: 1.2 }}>Admin</h1>
            <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 700 }}>Everything going on at ELLTPulse{info.level === 'viewer' ? ', view only' : ''}</div>
          </div>
          <Link to="/mentor" style={{ fontSize: 13, fontWeight: 800, color: 'var(--blueT)', textDecoration: 'none' }}>Mentor tools</Link>
        </div>

        {info.level === 'viewer' && (
          <Banner tone="amber" title="View only" action={<Link to="/admin/system" style={{ fontSize: 13, fontWeight: 800, color: 'var(--blueT)' }}>See how to become the owner</Link>}>
            ADMIN_EMAILS is not set yet, so any mentor can look around here, and nobody can send emails or change accounts.
          </Banner>
        )}

        {!info.service
          ? <Setup />
          : (
            <>
              <nav aria-label="Admin sections" className="no-print" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingBottom: 4, marginBottom: 16 }}>
                {TABS.map(t => (
                  <NavLink key={t.label} to={t.to} end={t.end}
                    style={({ isActive }) => ({ padding: '8px 12px', borderRadius: 12, flexShrink: 0, fontWeight: 900, fontSize: 13, textDecoration: 'none', fontFamily: 'Nunito, sans-serif',
                      border: `2px solid ${isActive ? 'var(--blue)' : 'var(--border)'}`, borderBottom: `3px solid ${isActive ? 'var(--blueD)' : 'var(--borderB)'}`,
                      background: isActive ? 'var(--blueBg)' : 'var(--bg2)', color: isActive ? 'var(--blueT)' : 'var(--textM)' })}>
                    {t.label}
                  </NavLink>
                ))}
              </nav>
              <Routes>
                <Route index element={<Overview />} />
                <Route path="new" element={<Users preset="new30" title="New people" intro="Everyone who joined in the last 30 days, and whether they confirmed their address and started practising." />} />
                <Route path="users" element={<Users />} />
                <Route path="users/:id" element={<UserPage />} />
                <Route path="activity" element={<Activity />} />
                <Route path="visits" element={<Visits />} />
                <Route path="league" element={<League />} />
                <Route path="email" element={<Email />} />
                <Route path="system" element={<System />} />
                <Route path="*" element={<Navigate to="/admin" replace />} />
              </Routes>
            </>
          )}
      </div>
    </AdminCtx.Provider>
  )
}

// Shown when the server cannot read other people's accounts yet: the one setting that is missing, and where it goes.
export function Setup() {
  return (
    <div style={{ ...quietCard, padding: '18px 18px' }}>
      <h2 style={{ fontSize: 17, fontWeight: 900, color: 'var(--text)', margin: '0 0 6px' }}>One setting is missing</h2>
      <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.6, margin: '0 0 10px' }}>
        The Admin area reads everyone's accounts, and that needs the Supabase service key. Add it once and this page fills in.
      </p>
      <ol style={{ margin: '0 0 12px', paddingLeft: 20, fontSize: 13.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.8 }}>
        <li>In Supabase open Project Settings, then API, and copy the <strong>service_role</strong> key.</li>
        <li>In your hosting settings add a <strong>Secret</strong> named SUPABASE_SERVICE_ROLE_KEY and paste it.</li>
        <li>Deploy again, then reload this page.</li>
      </ol>
      <Btn small onClick={() => window.location.reload()}>Reload this page</Btn>
    </div>
  )
}
