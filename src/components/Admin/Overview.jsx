// The first Admin screen: how the site is doing, who joined, who is practising, and what needs a look.
import { Link } from 'react-router-dom'
import { useAdminData } from '../../lib/adminApi'
import { Banner, Card, Chip, DayBars, Empty, Head, Kpi, Loaded, Meter, PersonRow, When, sectionLabel } from './ui'

const TILES = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }
const TWO = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14, alignItems: 'start' }
const more = { fontSize: 12.5, fontWeight: 800, color: 'var(--blueT)', textDecoration: 'none' }
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

export default function Overview() {
  const state = useAdminData('overview')
  return <Loaded state={state} label="Counting everyone">{o => <OverviewBody o={o} state={state} />}</Loaded>
}

export function OverviewBody({ o, state = null }) {
  const k = o.kpi
  const started = k.activation == null ? '-' : `${k.activation}%`
  const maxKind = Math.max(1, ...o.kinds.map(x => x.attempts))
  const clock = new Date(o.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return (
    <>
      <Head title="Overview" state={state} sub={`Updated ${clock}. Counts people who signed up, and what they did in the last ${o.windowDays} days. Staff are left out.`} />
      {o.meta?.truncated && (
        <Banner tone="amber" title="Very large site">There is more data than one page of the Admin area reads, so the newest {o.windowDays} days are counted and the oldest accounts may be missing.</Banner>
      )}

      <div style={TILES}>
        <Kpi value={k.learners} label="People" sub={`${k.confirmed} confirmed. ${plural(k.staff, 'staff account', 'staff accounts')} not counted`} to="/admin/users" />
        <Kpi value={k.new.week} label="New this week" sub={`today ${k.new.today}, this month ${k.new.month}`} tone={k.new.week ? 'good' : undefined} to="/admin/new" />
        <Kpi value={k.active.week} label="Practised this week" sub={`today ${k.active.today}, this month ${k.active.month}`} to="/admin/users?filter=active7&sort=active" />
        <Kpi value={k.attempts.week} label="Practice done this week" sub={`today ${k.attempts.today}, this month ${k.attempts.month}`} />
        <Kpi value={started} label="Started practising" sub="of the people who joined this month" />
        <Kpi value={k.course.paid + k.course.gift} label="Full course" sub={`paid ${k.course.paid}, gifted ${k.course.gift}`} to="/admin/users?filter=course" />
        <Kpi value={k.ai.week} label="Writing and speaking" sub={`this week. This month ${k.ai.month}`} />
        <Kpi value={k.withPlan} label="Study plans" sub={`${k.remindersOn} with reminder emails on`} />
      </div>

      <h3 style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.6px', margin: '20px 0 8px' }}>Worth a look</h3>
      <div style={TILES}>
        <Kpi value={k.notStarted} label="Never practised" sub="joined at least a day ago" tone={k.notStarted ? 'bad' : 'good'} to="/admin/users?filter=notstarted" />
        <Kpi value={k.quiet} label="Gone quiet" sub="a week or more without practice" tone={k.quiet ? 'bad' : 'good'} to="/admin/users?filter=quiet" />
        <Kpi value={k.unconfirmed} label="Not confirmed" sub="never opened the confirmation email" tone={k.unconfirmed ? 'bad' : 'good'} to="/admin/users?filter=unconfirmed" />
        <Kpi value={k.blocked} label="Blocked" sub="cannot sign in" to="/admin/users?filter=blocked" />
        <Kpi value={k.emailOff} label="Emails off" sub="turned off progress emails and news" to="/admin/users?filter=emailoff" />
        <Kpi value={k.examWeek} label="Exam this week" sub="a short good-luck note fits well" to="/admin/users?filter=exam7" />
      </div>

      <div style={{ ...TWO, marginTop: 20 }}>
        <DayBars days={o.series} field="signups" title="New people each day" />
        <DayBars days={o.series} field="active" title="People practising each day" color="var(--blue)" />
        <DayBars days={o.series} field="attempts" title="Practice done each day" color="var(--purple)" />
      </div>

      <div style={{ ...TWO, marginTop: 20 }}>
        <Card title="What people practise" hint={`Last ${o.windowDays} days`}>
          {o.kinds.length === 0
            ? <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--textM)', padding: '8px 0' }}>Nobody has practised yet in this window.</div>
            : <div style={{ display: 'flex', flexDirection: 'column', gap: 9, paddingTop: 6 }}>
                {o.kinds.map(x => <Meter key={x.kind} label={x.label} value={x.attempts} max={maxKind} text={`${x.attempts}, ${plural(x.users, 'person', 'people')}`} />)}
              </div>}
        </Card>

        <section>
          <h3 style={{ ...sectionLabel, margin: '0 0 8px' }}>Newest people</h3>
          {o.newest.length === 0
            ? <Empty title="Nobody has signed up yet">When someone does, they will show here.</Empty>
            : <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {o.newest.map(p => (
                  <PersonRow key={p.id} p={p}>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap', fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>
                      {!p.confirmed && <Chip tone="amber">Not confirmed</Chip>}
                      {p.practised ? <Chip tone="green">Practised</Chip> : <Chip>No practice yet</Chip>}
                      <When at={p.joinedAt} />
                    </div>
                  </PersonRow>
                ))}
                <Link to="/admin/new" style={more}>See everyone who joined recently</Link>
              </div>}
        </section>
      </div>

      <Card title="Latest practice" hint="The newest things people did, staff left out." style={{ marginTop: 20 }}>
        {o.latest.length === 0
          ? <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--textM)', padding: '8px 0' }}>Nothing yet.</div>
          : o.latest.map((r, i) => (
              <div key={`${r.userId}${r.at}${i}`} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', padding: '8px 0', borderBottom: i < o.latest.length - 1 ? '1px solid var(--border)' : 'none' }}>
                <Link to={`/admin/users/${r.userId}`} style={{ fontSize: 13.5, fontWeight: 900, color: 'var(--text)', textDecoration: 'none' }}>{r.name}</Link>
                <span style={{ flex: '1 1 180px', fontSize: 13, fontWeight: 600, color: 'var(--textM)', overflowWrap: 'anywhere' }}>did {r.what}{r.title ? `: ${r.title}` : ''}</span>
                {r.score && <Chip tone="blue">{r.score}</Chip>}
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}><When at={r.at} /></span>
              </div>
            ))}
        <div style={{ paddingTop: 8 }}><Link to="/admin/activity" style={more}>Open the full activity feed</Link></div>
      </Card>
    </>
  )
}
