// How often the site was opened, and from where: the owner's view of the visit counter (api/visit.js, docs/VISITS.md).
// Only counts. Nothing here is about one person, because nothing about one person is ever kept.
import { useState } from 'react'
import { useAdminData } from '../../lib/adminApi'
import { PAGES } from '../../lib/seo'
import { Banner, Card, DayBars, Empty, Head, Kpi, Loaded, Meter, SqlSetup, pill } from './ui'

const PAGE_NAMES = {
  '/': 'Home page', '/today': 'Today', '/today/plan': 'Study plan', '/today/session': 'Study session', '/learn': 'Learn', '/profile': 'Profile',
  '/practice': 'Practice', '/practice/listening': 'Listening practice', '/practice/reading': 'Reading practice', '/practice/writing': 'Writing practice',
  '/practice/speaking': 'Speaking practice', '/mock': 'Mock tests', '/det': 'Duolingo (DET) practice', '/progress': 'Progress', '/plan': 'Plan',
  '/play': 'Daily 5', '/library': 'Learning Library', '/library/article': 'Library articles', other: 'Other pages',
}
// The app's own sections are named above; every public page (privacy, cookies, the guides and so on) is named by the page's own title.
const PUBLIC_NAMES = Object.fromEntries(PAGES.map(p => [p.path.toLowerCase(), p.label]))
const pageName = v => PAGE_NAMES[v] || PUBLIC_NAMES[v] || v
const deviceName = v => ({ phone: 'Phone', tablet: 'Tablet', computer: 'Computer', unknown: 'Not known' })[v] || v
const whoName = v => ({ 'signed in': 'Signed in', visitor: 'Not signed in' })[v] || v
const appName = v => ({ app: 'Installed app', browser: 'In a browser' })[v] || v
const countryName = code => {
  if (code === 'unknown') return 'Not known'
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code } catch { return code }
}
const count = n => n.toLocaleString('en')

export default function Visits() {
  const [range, setRange] = useState(30)
  const state = useAdminData('visits', { range })
  return (
    <>
      <Head title="Visits" state={state} sub="How often the site was opened, and from where. Only counts: nothing here is about one person."
        right={(
          <div role="group" aria-label="How far back" style={{ display: 'flex', gap: 6 }}>
            {[7, 30].map(n => <button key={n} type="button" aria-pressed={range === n} onClick={() => setRange(n)} style={pill(range === n)}>Last {n} days</button>)}
          </div>
        )} />
      <Loaded state={state} label="Counting visits">{d => <VisitsBody d={d} />}</Loaded>
    </>
  )
}

const share = (n, total) => (total > 0 ? ` (${Math.round((n / total) * 100)}%)` : '')

/** One list: a name and a bar for each group, biggest first. `field` says whether to count visits (loads) or page views. */
function Breakdown({ title, hint, rows, name = v => v, field = 'loads', empty = 'Nothing counted yet.' }) {
  const total = rows.reduce((n, r) => n + r[field], 0)
  const max = Math.max(1, ...rows.map(r => r[field]))
  return (
    <Card title={title} hint={hint}>
      {rows.length === 0
        ? <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--textM)', padding: '6px 0' }}>{empty}</div>
        : <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
            {rows.map(r => <Meter key={r.value} label={name(r.value)} value={r[field]} max={max} text={`${count(r[field])}${share(r[field], total)}`} />)}
          </div>}
    </Card>
  )
}

export function VisitsBody({ d }) {
  if (d.missing) {
    return (
      <>
        <Banner tone="amber" title="The visit counter is not turned on yet">It keeps whole numbers per day in one small table, and that table is not created yet. One step, once, and it starts counting.</Banner>
        <SqlSetup title="Turn on the visit counter (one step, once)" />
      </>
    )
  }
  const quiet = d.month.loads === 0 && d.month.views === 0
  const t = d.tops
  return (
    <>
      {!d.enabled && <Banner tone="amber" title="The counter is switched off">VISITS is set to "off" in your hosting settings, so nothing new is counted. Remove it (or set it to "on") and deploy again to count again.</Banner>}
      {d.truncated && <Banner tone="amber" title="Some counts are left out">There were more rows than one screen reads, so the lists may miss a few small groups. The totals above are right.</Banner>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 14 }}>
        <Kpi value={count(d.today.loads)} label="Visits today so far" sub={`${count(d.today.views)} pages opened`} />
        <Kpi value={count(d.yesterday.loads)} label="Visits yesterday" sub={`${count(d.yesterday.views)} pages opened`} />
        <Kpi value={count(d.week.loads)} label="Visits, last 7 days" sub={`${count(d.week.views)} pages opened`} />
        <Kpi value={count(d.month.loads)} label="Visits, last 30 days" sub={`${count(d.month.views)} pages opened`} />
      </div>

      {quiet
        ? <Empty title="Nothing counted yet">The first visit appears here as soon as someone opens the site. Open it in another tab and press Refresh to see it. Visits from people who turned on Do Not Track, from robots, and to the Admin and Mentor pages are never counted.</Empty>
        : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12, marginBottom: 14 }}>
              <DayBars days={d.days} field="loads" title="Visits each day" />
              <DayBars days={d.days} field="views" title="Pages opened each day" color="var(--blue)" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12, alignItems: 'start' }}>
              <Breakdown title="Most opened pages" rows={t.page} name={pageName} field="views" hint={`Pages opened in the last ${d.range} days.`} />
              <Breakdown title="Where visits came from" rows={t.from} hint="The site someone clicked from. Direct means they typed the address, used a bookmark or an app that does not say." />
              <Breakdown title="Links you labelled" rows={t.tag} hint="Put ?src=name at the end of a link to the site (for example elltpulse.com/?src=fb-post-3) and the visits it brings are counted under that name." empty="No labelled links used yet." />
              <Breakdown title="Countries" rows={t.country} name={countryName} hint="From the network the visit came through. The address itself is not kept." />
              <Breakdown title="Phone or computer" rows={t.device} name={deviceName} />
              <Breakdown title="Signed in or not" rows={t.who} name={whoName} hint="Whether the person was signed in when they opened the site." />
              <Breakdown title="App or browser" rows={t.app} name={appName} hint="The installed app (from the home screen or Google Play), or a normal browser tab." />
            </div>
          </>
        )}

      <Card title="What these numbers mean" style={{ marginTop: 14 }}>
        <ul style={{ margin: '4px 0 0', paddingLeft: 18, fontSize: 12.5, fontWeight: 600, color: 'var(--text)', lineHeight: 1.7 }}>
          <li>A visit is counted each time the site or the app is opened. Opening it again counts again, so these are not different people.</li>
          <li>Pages opened counts every page, including the ones someone moves through after opening the site.</li>
          <li>People who turned on Do Not Track, robots, and some ad blockers are not counted, so the real numbers are a little higher.</li>
          <li>Your own visits to the Admin and Mentor pages are never counted.</li>
          <li>Days start at midnight UTC. In Nigeria that is 1 am.{d.first ? ` The first day with a count is ${d.first}.` : ''}</li>
        </ul>
      </Card>
    </>
  )
}
