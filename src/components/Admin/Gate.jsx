// /admin is only for the site owner. The server decides who that is (api/admin.js); this waits for its answer and shows the right thing.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { callAdmin } from '../../lib/adminApi'
import Admin from './index'

const note = { textAlign: 'center', color: 'var(--textM)', fontWeight: 700, fontSize: 14, paddingTop: 60 }

export default function AdminGate({ user }) {
  const [state, setState] = useState({ status: 'checking' })
  const check = useCallback(async () => {
    setState({ status: 'checking' })
    const res = await callAdmin('whoami')
    if (res.ok && res.admin) setState({ status: 'admin', info: res })
    else if (res.ok) setState({ status: 'no' })
    else setState({ status: 'error' })
  }, [])
  useEffect(() => { check() }, [check, user?.id])

  if (state.status === 'checking') return <div className="app-container" style={note}>Checking access...</div>
  if (state.status === 'no') return (
    <div className="app-container" style={note}>
      <div style={{ color: 'var(--text)', fontWeight: 900, fontSize: 16 }}>This area is for the site owner</div>
      <div style={{ margin: '6px 0 16px' }}>Your account is not on the admin list.</div>
      <Link to="/today" className="duo-btn duo-btn-outline" style={{ maxWidth: 220, display: 'inline-flex', textDecoration: 'none' }}>Back to Today</Link>
    </div>
  )
  if (state.status === 'error') return (
    <div className="app-container" style={note}>
      <div style={{ color: 'var(--text)', fontWeight: 900, fontSize: 16 }}>Could not check your access</div>
      <div style={{ margin: '6px 0 16px' }}>Check your connection and try again.</div>
      <button type="button" className="duo-btn duo-btn-outline" style={{ maxWidth: 220 }} onClick={check}>Try again</button>
    </div>
  )
  return <Admin info={state.info} />
}
