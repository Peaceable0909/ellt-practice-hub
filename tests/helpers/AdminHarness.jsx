// Draws Admin screens that need a signed-in admin around them (the level comes from a context the shell provides).
import { AdminCtx } from '../../src/components/Admin/ui.jsx'
import { Routes, Route } from 'react-router-dom'
import Admin from '../../src/components/Admin/index.jsx'
import { Compose } from '../../src/components/Admin/Email.jsx'
import { DigestBody, Waiting } from '../../src/components/Admin/Schedule.jsx'
import { LeagueBody } from '../../src/components/Admin/League.jsx'
import { ChatBody } from '../../src/components/Admin/ChatReports.jsx'

// The whole area, mounted where the app mounts it (/admin/*), so its sections resolve the way they do for a visitor
export function AdminInApp({ info }) {
  return <Routes><Route path="/admin/*" element={<Admin info={info} />} /></Routes>
}

export function ComposeAs({ level = 'owner', mail, audiences, queue = null }) {
  return (
    <AdminCtx.Provider value={{ level, service: true, mailer: !!mail.configured, canSend: level === 'owner' }}>
      <Compose mail={mail} audiences={audiences} queue={queue} />
    </AdminCtx.Provider>
  )
}

export function WaitingAs({ level = 'owner', d }) {
  return <AdminCtx.Provider value={{ level, service: true, mailer: true, canSend: level === 'owner' }}><Waiting d={d} /></AdminCtx.Provider>
}

export function DigestAs({ level = 'owner', d, note = null }) {
  return <AdminCtx.Provider value={{ level, service: true, mailer: true, canSend: level === 'owner' }}><DigestBody d={d} note={note} /></AdminCtx.Provider>
}

export function LeagueAs({ level = 'owner', d }) {
  return <AdminCtx.Provider value={{ level, service: true, mailer: true, canSend: level === 'owner' }}><LeagueBody d={d} /></AdminCtx.Provider>
}

export function ChatAs({ level = 'owner', d }) {
  return <AdminCtx.Provider value={{ level, service: true, mailer: true, canSend: level === 'owner' }}><ChatBody d={d} /></AdminCtx.Provider>
}
