// Draws Admin screens that need a signed-in admin around them (the level comes from a context the shell provides).
import { AdminCtx } from '../../src/components/Admin/ui.jsx'
import { Routes, Route } from 'react-router-dom'
import Admin from '../../src/components/Admin/index.jsx'
import { Compose } from '../../src/components/Admin/Email.jsx'

// The whole area, mounted where the app mounts it (/admin/*), so its sections resolve the way they do for a visitor
export function AdminInApp({ info }) {
  return <Routes><Route path="/admin/*" element={<Admin info={info} />} /></Routes>
}

export function ComposeAs({ level = 'owner', mail, audiences }) {
  return (
    <AdminCtx.Provider value={{ level, service: true, mailer: !!mail.configured, canSend: level === 'owner' }}>
      <Compose mail={mail} audiences={audiences} />
    </AdminCtx.Provider>
  )
}
