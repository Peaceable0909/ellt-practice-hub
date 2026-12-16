// Every student in one list: search, filter, sort, message, export.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Flame, MessageSquare, Search, Users } from 'lucide-react'
import { suggestionsFor } from '../../lib/mentorInsights'
import { useMentor } from './context'
import { studentsCsv } from './templates'
import { Avatar, Btn, Chip, Empty, FlagChip, downloadText, fieldStyle, lastSeen, quietCard } from './ui'

const FILTERS = [
  { key: 'all', label: 'All', test: () => true },
  { key: 'attention', label: 'Needs attention', test: s => s.flags.some(f => f.kind === 'attention') },
  { key: 'active', label: 'Active this week', test: s => s.daysSinceActive != null && s.daysSinceActive <= 6 },
  { key: 'quiet', label: 'Quiet 7+ days', test: s => (s.daysSinceActive == null ? (s.joinedDays ?? 0) >= 7 : s.daysSinceActive >= 7) },
  { key: 'exam', label: 'Exam soon', test: s => s.flags.some(f => f.key === 'exam_soon') },
  { key: 'new', label: 'New', test: s => s.joinedDays != null && s.joinedDays <= 7 },
]

const SORTS = [
  { key: 'attention', label: 'Needs attention first', cmp: null },
  { key: 'name', label: 'Name (A to Z)', cmp: (a, b) => a.name.localeCompare(b.name) },
  { key: 'recent', label: 'Most recently active', cmp: (a, b) => (a.daysSinceActive ?? 9999) - (b.daysSinceActive ?? 9999) },
  { key: 'streak', label: 'Longest streak', cmp: (a, b) => b.streak - a.streak },
]

const pill = on => ({
  padding: '6px 12px', borderRadius: 99, fontSize: 12, fontWeight: 800, fontFamily: 'Nunito, sans-serif', cursor: 'pointer',
  border: `2px solid ${on ? 'var(--blue)' : 'var(--border)'}`, background: on ? 'var(--blueBg)' : 'var(--bg2)', color: on ? 'var(--blueT)' : 'var(--textM)',
})

export default function Students() {
  const { students, openComposer } = useMentor()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('attention')

  const counts = useMemo(() => Object.fromEntries(FILTERS.map(f => [f.key, students.filter(f.test).length])), [students])
  const shown = useMemo(() => {
    const test = FILTERS.find(f => f.key === filter).test
    const needle = q.trim().toLowerCase()
    const list = students.filter(s => test(s) && (!needle || s.name.toLowerCase().includes(needle) || (s.email || '').toLowerCase().includes(needle)))
    const cmp = SORTS.find(x => x.key === sort).cmp
    return cmp ? [...list].sort(cmp) : list   // the roster already arrives most-urgent first
  }, [students, q, filter, sort])

  if (!students.length) return <Empty icon={Users} title="No students yet">When people sign up and practise, they will appear here.</Empty>

  return (
    <>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 0 }}>
          <Search size={16} color="var(--textM)" aria-hidden="true" style={{ position: 'absolute', left: 12, top: 14 }} />
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name or email" aria-label="Search students"
            style={{ ...fieldStyle, paddingLeft: 36 }} />
        </div>
        <select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort students" style={{ ...fieldStyle, width: 'auto', flex: '0 1 210px' }}>
          {SORTS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
      </div>

      <div role="group" aria-label="Filter students" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        {FILTERS.map(f => (
          <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)} style={pill(filter === f.key)}>
            {f.label} <span style={{ opacity: 0.75 }}>{counts[f.key]}</span>
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <div aria-live="polite" style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)' }}>Showing {shown.length} of {students.length}</div>
        <Btn small disabled={!shown.length} onClick={() => downloadText(`students-${new Date().toISOString().slice(0, 10)}.csv`, studentsCsv(shown))}>
          <Download size={14} aria-hidden="true" /> Export CSV
        </Btn>
      </div>

      {!shown.length ? (
        <Empty title="Nobody matches">Try another filter or clear the search box.</Empty>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {shown.map(s => (
            <li key={s.id} style={{ ...quietCard, padding: '12px 14px', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <Avatar name={s.name} avatar={s.avatar} />
              <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                  <Link to={`/mentor/students/${s.id}`} style={{ fontSize: 15, fontWeight: 900, color: 'var(--text)', textDecoration: 'none' }}>{s.name}</Link>
                  {s.streak > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, fontWeight: 900, color: 'var(--amberT)' }}>
                      <Flame size={13} color="var(--streak)" fill="var(--streak)" aria-hidden="true" />{s.streak}
                    </span>
                  )}
                  {s.unlock && (
                    <Chip tone={s.unlock.provider === 'mentor' ? 'purple' : 'green'} title={s.unlock.provider === 'mentor' ? 'You opened the full course for them' : 'They paid for the full course'}>
                      Full course{s.unlock.provider === 'mentor' ? ' (gift)' : ''}
                    </Chip>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 700, marginTop: 1 }}>
                  Last active: {lastSeen(s.daysSinceActive)} · {s.activeDays7} of the last 7 days
                </div>
                {s.flags.length > 0 && (
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 6 }}>
                    {s.flags.slice(0, 2).map(f => <FlagChip key={f.key} flag={f} />)}
                    {s.flags.length > 2 && <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--textM)', alignSelf: 'center' }}>+{s.flags.length - 2}</span>}
                  </div>
                )}
              </div>
              <Btn small onClick={() => openComposer(s, suggestionsFor(s)[0]?.template || 'blank')} aria-label={`Message ${s.name}`}>
                <MessageSquare size={14} aria-hidden="true" /> Message
              </Btn>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
