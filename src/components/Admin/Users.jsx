// Everyone who has an account: search, groups, sorting, and a download for a spreadsheet. `preset` opens it on one group (the "New" tab).
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Download, Mail, Search } from 'lucide-react'
import { callAdmin, failureText, useAdminData } from '../../lib/adminApi'
import { GROUPS, GROUP_SETS, isAudience, isGroup, usersCsv } from '../../lib/adminInsights'
import { Banner, Btn, Empty, Head, LinkBtn, Loaded, PersonChips, PersonRow, Pager, When, downloadText, fieldStyle } from './ui'

const SORT_WORDS = { joined: 'Newest first', active: 'Practised most recently', signin: 'Signed in most recently', attempts: 'Most practice', name: 'Name, A to Z', email: 'Email, A to Z' }
const SORTS = Object.keys(SORT_WORDS)
const NEW_GROUPS = ['new7', 'new30', 'notstarted', 'unconfirmed']

export default function Users({ preset = 'all', title = 'People', intro = '' }) {
  const [sp, setSp] = useSearchParams()
  const filter = isGroup(sp.get('filter')) ? sp.get('filter') : preset
  const sort = SORTS.includes(sp.get('sort')) ? sp.get('sort') : 'joined'
  const page = Math.max(1, parseInt(sp.get('page'), 10) || 1)
  const q = sp.get('q') || ''
  const [draft, setDraft] = useState(q)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const typing = useRef(null)

  const state = useAdminData('users', { q, filter, sort, page })

  const change = patch => {
    const next = new URLSearchParams(sp)
    for (const [k, v] of Object.entries(patch)) { if (v == null || v === '' || (k === 'page' && v === 1)) next.delete(k); else next.set(k, String(v)) }
    if (!('page' in patch)) next.delete('page')
    setSp(next, { replace: true })
  }
  // The search runs a moment after typing stops, so every key is not a trip to the server
  useEffect(() => { setDraft(q) }, [q])
  useEffect(() => () => clearTimeout(typing.current), [])
  const onType = v => {
    setDraft(v)
    clearTimeout(typing.current)
    typing.current = setTimeout(() => change({ q: v.trim() }), 350)
  }

  // The groups are offered in one list, under a heading for each kind (People, Practice, Exam date, ...). The "New people" screen only has its own four.
  const sets = useMemo(() => {
    const list = preset === 'new30' ? GROUPS.filter(g => NEW_GROUPS.includes(g.key)) : GROUPS
    if (preset === 'new30') return [{ key: 'new', label: 'New people', groups: list }]
    return GROUP_SETS.map(set => ({ ...set, groups: list.filter(g => g.set === set.key) })).filter(set => set.groups.length)
  }, [preset])
  const download = async () => {
    setExporting(true); setExportError('')
    const res = await callAdmin('export')
    setExporting(false)
    if (!res.ok) { setExportError(failureText(res)); return }
    downloadText(`elltpulse-people-${new Date().toISOString().slice(0, 10)}.csv`, usersCsv(res.rows))
  }

  const counts = state.data?.counts || {}
  return (
    <>
      <Head title={title} state={state} sub={intro || 'Everyone with an account. Open a person to see what they did and to act on their account.'} />

      <div role="search" style={{ position: 'relative', marginBottom: 10 }}>
        <Search size={16} aria-hidden="true" style={{ position: 'absolute', left: 13, top: 13, color: 'var(--textM)' }} />
        <input type="search" value={draft} onChange={e => onType(e.target.value)} placeholder="Search by name or email" aria-label="Search people" maxLength={80}
          style={{ ...fieldStyle, paddingLeft: 38 }} />
      </div>

      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 250px', fontSize: 12.5, fontWeight: 800, color: 'var(--textM)' }}>
          Show
          <select value={filter} onChange={e => change({ filter: e.target.value === preset ? '' : e.target.value })} aria-label="Group" style={{ ...fieldStyle, width: 'auto', flex: 1, minWidth: 0, padding: '7px 10px', fontSize: 13 }}>
            {sets.map(set => (
              <optgroup key={set.key} label={set.label}>
                {set.groups.map(g => <option key={g.key} value={g.key}>{g.label}{counts[g.key] != null ? ` (${counts[g.key]})` : ''}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 800, color: 'var(--textM)' }}>
          Sort
          <select value={sort} onChange={e => change({ sort: e.target.value === 'joined' ? '' : e.target.value })} style={{ ...fieldStyle, width: 'auto', padding: '7px 10px', fontSize: 13 }}>
            {SORTS.map(k => <option key={k} value={k}>{SORT_WORDS[k]}</option>)}
          </select>
        </label>
        {isAudience(filter) && <LinkBtn small to={`/admin/email?audience=${filter}`}><Mail size={14} aria-hidden="true" /> Email this group</LinkBtn>}
        <Btn small onClick={download} disabled={exporting}><Download size={14} aria-hidden="true" /> {exporting ? 'Preparing' : 'Download list (CSV)'}</Btn>
      </div>
      {exportError && <Banner tone="coral" title="Could not make the download">{exportError}</Banner>}

      <Loaded state={state} label="Loading people">
        {d => (
          <>
            {d.meta?.truncated && <Banner tone="amber" title="Very large site">Only the newest part of your data is read here, so some old accounts may not show.</Banner>}
            <div aria-live="polite" style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--textM)', marginBottom: 8 }}>
              {state.status === 'refreshing'
                ? 'Updating...'
                : <>{d.total === 0 ? 'Nobody matches.' : `${d.total} ${d.total === 1 ? 'person' : 'people'}`}{q ? ` matching "${q}"` : ''}</>}
            </div>
            {d.rows.length === 0
              ? <Empty title="Nobody here">Try another group or a different search.</Empty>
              : <div style={{ display: 'flex', flexDirection: 'column', gap: 8, opacity: state.status === 'refreshing' ? 0.6 : 1 }}>
                  {d.rows.map(r => <PersonRow key={r.id} p={r}><Details r={r} /></PersonRow>)}
                </div>}
            <Pager page={d.page} pages={d.pages} onPage={p => change({ page: p })} />
          </>
        )}
      </Loaded>
      <p style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.55, marginTop: 14 }}>
        The CSV holds everyone's email address. Keep it private and delete it when you are done. <Link to="/privacy" style={{ color: 'var(--blueT)' }}>Privacy page</Link>
      </p>
    </>
  )
}

/** When someone joined and practised, and the marks worth noticing. */
export function Details({ r }) {
  const started = r.practised ? <>Practised <When at={r.lastActiveAt} /></> : r.joinedDays != null && r.joinedDays < 30 ? 'Not started' : 'No practice in 30 days'
  return (
    <>
      <div style={{ flex: '1 1 190px', fontSize: 12, fontWeight: 700, color: 'var(--textM)', lineHeight: 1.55 }}>
        <div>Joined <When at={r.joinedAt} /></div>
        <div>{started}{r.attempts ? `. ${r.attempts} in 30 days` : ''}</div>
      </div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}><PersonChips p={r} /></div>
    </>
  )
}
