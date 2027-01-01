// What is switched on and what is not, in plain words, and the record of what admins did. Only yes and no: never a key or a secret.
import { Link } from 'react-router-dom'
import { useAdminData } from '../../lib/adminApi'
import { LEAGUE_SQL } from '../../lib/leagueSql'
import { FRIENDS_SQL } from '../../lib/friendsSql'
import { CHAT_SQL } from '../../lib/chatSql'
import { SECURITY_CHECK_SQL } from '../../lib/securityCheckSql'
import { Card, Empty, Head, Loaded, SqlSetup, StatusRow, When, logWords } from './ui'

const RUNTIME = { cloudflare: 'Cloudflare', vercel: 'Vercel', other: 'a server' }
const TABLE_NEED = {
  results: 'Practice results',
  schedules: 'Study plans',
  profiles: 'Names',
}
const list = (items, last) => items.map((x, i) => <StatusRow key={x.label} {...x} last={last && i === items.length - 1} />)

export default function System() {
  const state = useAdminData('system')
  const history = useAdminData('history')
  return (
    <>
      <Head title="System" state={{ ...state, reload: () => { state.reload(); history.reload() } }} sub="What is switched on, what is missing, and what the admins did." />
      <Loaded state={state} label="Checking everything">{s => <SystemBody s={s} />}</Loaded>
      {setupLater(state.data) && <div style={{ marginTop: 22 }}><SqlSetup title="Turn on sending later and the visit counter (one step, once)" intro="Some tables the Admin area uses are not created yet. This text creates them. It leaves what you already have alone." /></div>}
      {state.data?.database.tables.league === 'missing' && <div style={{ marginTop: 22 }}><SqlSetup sql={LEAGUE_SQL} title="Turn on the weekly league (one step, once)" intro="The league keeps its members, the week and the reports in a few small tables. This text creates them. It leaves what you already have alone." /></div>}
      {state.data?.database.tables.league === 'ok' && state.data?.database.tables.friends === 'missing' && <div style={{ marginTop: 22 }}><SqlSetup sql={FRIENDS_SQL} title="Turn on friends in the league (one step, once)" intro="Friends keep who is friends with whom, the requests waiting for an answer and the students someone blocked, as account numbers only. This text creates the tables. It leaves what you already have alone." /></div>}
      {state.data?.database.tables.league === 'ok' && state.data?.database.tables.friends === 'ok' && state.data?.database.tables.chat === 'missing' && <div style={{ marginTop: 22 }}><SqlSetup sql={CHAT_SQL} title="Turn on chat between friends (one step, once)" intro="Chat keeps the messages between friends (the newest 100 for each pair), who has switched it on, and the reports. This text creates the tables. It leaves what you already have alone." /></div>}
      <HistoryCard state={history} missing={state.data?.database.tables.adminLog === 'missing'} />
      <div style={{ marginTop: 22 }}><SqlSetup sql={SECURITY_CHECK_SQL} title="Check the database locks (read-only, safe any time)" intro="This asks your database whether each table is locked the way the site expects: one student cannot read or change another student's rows, the tables only the server uses are closed to browsers, and nothing is left open by mistake. It only reads. Whatever it tries in order to test a lock is undone at once." steps={SECURITY_CHECK_STEPS} /></div>
    </>
  )
}

const SECURITY_CHECK_STEPS = [
  'Press Copy.',
  'Open your project in Supabase and choose SQL Editor, then New query.',
  'Paste and press Run. You can run it as often as you like.',
  'Read the table that appears: the first row is a summary, and the rows marked PROBLEM come first, then WARNING. Keep a copy of the table to show whoever helps you.',
]

// The history box shows the setup text when the history table is missing. When only the newer tables are missing, this shows it instead.
const setupLater = s => !!s && s.database.tables.adminLog !== 'missing' && (s.database.tables.scheduled === 'missing' || s.database.tables.visits === 'missing')

export function SystemBody({ s }) {
  const db = s.database
  const em = s.email
  const pay = s.payments
  const ads = s.ads
  const tableTone = v => (v === 'ok' ? 'good' : 'bad')
  const tableWord = v => (v === 'ok' ? 'OK' : v === 'missing' ? 'Missing' : 'Problem')

  const access = [
    s.access.level === 'owner'
      ? { tone: 'good', label: 'Your access', word: 'Owner', detail: 'You are on the ADMIN_EMAILS list, so you can send emails and change accounts.' }
      : { tone: 'warn', label: 'Your access', word: 'View only', detail: 'ADMIN_EMAILS is not set. Until it is, any mentor can look around here and nobody can change anything. In your hosting settings add ADMIN_EMAILS as Text with your own sign-in email, then deploy again.' },
    { tone: s.access.admins ? 'good' : 'warn', label: 'Who can open the Admin area', word: s.access.admins ? `${s.access.admins} listed` : 'Mentors', detail: `Taken from ${s.access.source}. ${s.access.mentors} ${s.access.mentors === 1 ? 'address is' : 'addresses are'} on the mentor list (admins are always mentors too).` },
    { tone: 'good', label: 'Hosting', word: RUNTIME[s.runtime] || 'Server', detail: `This answer was made ${new Date(s.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.` },
  ]
  const database = [
    db.serviceKey === 'ok'
      ? { tone: 'good', label: 'Supabase service key', detail: 'Works. The Admin area and the mentor tools can read everyone\'s accounts.' }
      : db.serviceKey === 'rejected'
        ? { tone: 'bad', label: 'Supabase service key', word: 'Rejected', detail: 'Supabase did not accept SUPABASE_SERVICE_ROLE_KEY. In Supabase open Project Settings, then API, copy the service_role key again, and paste it in your hosting settings as a Secret.' }
        : { tone: 'bad', label: 'Supabase service key', word: 'Cannot check', detail: 'Supabase could not be reached just now. Try again in a minute.' },
    ...Object.entries(TABLE_NEED).map(([key, name]) => ({
      tone: tableTone(db.tables[key]), label: `${name} table`, word: tableWord(db.tables[key]),
      detail: db.tables[key] === 'ok' ? undefined : 'The app needs this table. Check the setup steps in docs/CLOUDFLARE.md.',
    })),
    db.tables.library === 'ok'
      ? { tone: 'good', label: 'Learning Library table' }
      : { tone: 'warn', label: 'Learning Library table', word: db.tables.library === 'missing' ? 'Not created' : 'Problem', detail: 'Only needed for the Learning Library. docs/sql/library.sql creates it.' },
    db.tables.adminLog === 'ok'
      ? { tone: 'good', label: 'Admin history table', detail: 'Private notes and the record of what admins did are kept.' }
      : { tone: 'warn', label: 'Admin history table', word: db.tables.adminLog === 'missing' ? 'Not created' : 'Problem', detail: 'Optional. Without it there are no private notes and no list of sent emails. The box at the bottom shows what to run.' },
    ...(db.tables.scheduled === undefined ? [] : [db.tables.scheduled === 'ok'
      ? { tone: 'good', label: 'Emails for later table', detail: 'Emails written for a set time are kept here until they go out.' }
      : { tone: 'warn', label: 'Emails for later table', word: db.tables.scheduled === 'missing' ? 'Not created' : 'Problem', detail: 'Optional. Without it the Email screen cannot send at a set time. The box below shows what to run.' }]),
    ...(db.tables.league === undefined ? [] : [db.tables.league === 'ok'
      ? { tone: 'good', label: 'Weekly league tables', detail: 'Members, the week and the reports are kept here. A league name, a buddy and weekly XP: nothing else about a student.' }
      : { tone: 'warn', label: 'Weekly league tables', word: db.tables.league === 'missing' ? 'Not created' : 'Problem', detail: 'Optional. Without them the weekly league stays closed. The box below shows what to run.' }]),
    ...(db.tables.friends === undefined ? [] : [db.tables.friends === 'ok'
      ? { tone: 'good', label: 'Friends tables', detail: 'Who is friends with whom, waiting requests and blocks are kept here as account numbers only: no names and no messages.' }
      : { tone: 'warn', label: 'Friends tables', word: db.tables.friends === 'missing' ? 'Not created' : 'Problem', detail: db.tables.league === 'ok' ? 'Optional. Without them the league has no Friends tab. The box below shows what to run.' : 'Optional. They need the weekly league tables first.' }]),
    ...(db.tables.chat === undefined ? [] : [db.tables.chat === 'ok'
      ? { tone: 'good', label: 'Chat tables', detail: 'The newest 100 messages of each friendship, who switched chat on, and the reports are kept here. Messages are not end-to-end encrypted, and you do not read them unless a student reports them.' }
      : { tone: 'warn', label: 'Chat tables', word: db.tables.chat === 'missing' ? 'Not created' : 'Problem', detail: db.tables.friends === 'ok' ? 'Optional. Without them the league has no Chat tab. The box below shows what to run.' : 'Optional. They need the friends tables first.' }]),
    ...(db.tables.visits === undefined ? [] : [db.tables.visits === 'ok'
      ? { tone: 'good', label: 'Visit counter table', detail: 'Whole numbers per day. Nothing about any one person.' }
      : { tone: 'warn', label: 'Visit counter table', word: db.tables.visits === 'missing' ? 'Not created' : 'Problem', detail: 'Optional. Without it visits are not counted. The box below shows what to run.' }]),
  ]
  const email = [
    em.configured
      ? { tone: 'good', label: 'Email sender', detail: 'Your Google Apps Script mailer is connected.' }
      : { tone: 'warn', label: 'Email sender', detail: 'APPS_SCRIPT_URL and APPS_SCRIPT_SECRET are not both set, so no email leaves the site: welcome, come-back, weekly, mentor and admin emails are all off.' },
    em.replyTo
      ? { tone: 'good', label: 'Reply address', detail: 'Replies to emails reach you.' }
      : { tone: 'warn', label: 'Reply address', detail: 'EMAIL_REPLY_TO is not set, so emails tell people not to reply.' },
    em.siteSet
      ? { tone: 'good', label: 'Site address', detail: 'SITE_URL is set, so links in emails always point to your site.' }
      : { tone: 'warn', label: 'Site address', detail: 'SITE_URL is not set, so links in emails use the address each request came from.' },
    em.linkSecret
      ? { tone: 'good', label: '"Stop these emails" links', detail: em.ownLinkSecret ? 'Signed with EMAIL_LINK_SECRET.' : 'Signed with the service key. Add EMAIL_LINK_SECRET (any long random text) to sign them separately.' }
      : { tone: 'bad', label: '"Stop these emails" links', word: 'Cannot sign', detail: 'Without a secret to sign them with, the automatic emails stay off.' },
    em.lifecycle.length
      ? { tone: 'good', label: 'Automatic emails', word: 'On', detail: `Switched on: ${em.lifecycle.join(', ')}.` }
      : { tone: 'warn', label: 'Automatic emails', word: 'Off', detail: 'Welcome, come-back and weekly emails are not switched on.' },
    { tone: 'good', label: 'Daily sending', word: typeof em.allowance === 'number' ? `${em.allowance} left` : 'Limit', detail: `Admin emails stop at ${em.dailyCap} a day. Google's own limit is lower for a free Gmail address (about 100 a day) than for Workspace (about 1,500).` },
  ]
  const timed = s.cron.enabled && s.cron.secret
  const hour = s.timed ? new Date(Date.UTC(2026, 5, 15, s.timed.digestHour, 0)).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''
  const services = [
    timed
      ? { tone: 'good', label: 'Daily job', word: 'On', detail: 'The morning run that sends come-back and weekly emails is switched on.' }
      : { tone: 'warn', label: 'Daily job', word: s.cron.enabled ? 'No secret' : 'Off', detail: s.cron.enabled ? 'CRON_SECRET is not set.' : 'CRON_ENABLED is not "true", so the morning run does nothing.' },
    ...(s.timed ? [
      !timed
        ? { tone: 'warn', label: 'Emails for later', word: 'Waiting', detail: 'They are kept, but nothing sends them until the daily job above is on (the same two settings switch it on).' }
        : s.runtime === 'cloudflare'
          ? { tone: 'good', label: 'Emails for later', word: 'On', detail: `Looked for every ${s.timed.tickMinutes} minutes, ${s.timed.batch} people at a time.` }
          : { tone: 'warn', label: 'Emails for later', word: 'Not here', detail: 'Only the Cloudflare Worker checks every few minutes. On Vercel an email written for later is kept but not sent.' },
      !timed || !em.configured || !s.access.admins || s.runtime !== 'cloudflare'
        ? { tone: 'warn', label: 'Morning summary', word: 'Off', detail: !s.access.admins ? 'ADMIN_EMAILS is not set, so there is nobody to send it to.' : !em.configured ? 'Email is not set up.' : s.runtime !== 'cloudflare' ? 'Only the Cloudflare Worker sends it.' : 'The daily job above is off.' }
        : { tone: 'good', label: 'Morning summary', word: 'On', detail: `Sent about ${hour} your time to ${s.access.admins} ${s.access.admins === 1 ? 'address' : 'addresses'} on the ADMIN_EMAILS list. Each can turn theirs off on the Email screen.` },
    ] : []),
    ...(s.visits ? [
      !s.visits.enabled
        ? { tone: 'warn', label: 'Visit counter', word: 'Off', detail: 'VISITS is set to "off", so nothing is counted.' }
        : { tone: db.tables.visits === 'ok' ? 'good' : 'warn', label: 'Visit counter', word: db.tables.visits === 'ok' ? 'On' : 'Waiting', detail: db.tables.visits === 'ok' ? 'Counting visits without cookies or anything kept on the device. See the Visits screen.' : 'It needs its table first. The box below shows what to run.' },
    ] : []),
    ...(s.league ? [
      !s.league.enabled
        ? { tone: 'warn', label: 'Weekly league', word: 'Off', detail: 'LEAGUE is set to "off", so students do not see the league. Remove that setting to open it.' }
        : { tone: db.tables.league === 'ok' ? 'good' : 'warn', label: 'Weekly league', word: db.tables.league === 'ok' ? 'On' : 'Waiting', detail: db.tables.league === 'ok' ? 'Students can join from the Today screen. See the League screen for members and reports.' : 'It needs its tables first. The box below shows what to run.' },
    ] : []),
    ...(s.league && db.tables.friends !== undefined && s.league.enabled ? [
      db.tables.friends === 'ok'
        ? { tone: 'good', label: 'Friends in the league', word: 'On', detail: 'Students in the league can add friends from the League screen: a request, then an answer. They can block and report.' }
        : { tone: 'warn', label: 'Friends in the league', word: 'Waiting', detail: db.tables.league === 'ok' ? 'It needs its tables first. The box below shows what to run.' : 'It needs the weekly league first, then its own tables.' },
    ] : []),
    ...(s.chat && db.tables.chat !== undefined && s.league?.enabled ? [
      !s.chat.enabled
        ? { tone: 'warn', label: 'Chat between friends', word: 'Off', detail: 'CHAT is set to "off", so nobody can send or read messages. Nothing is deleted. Remove that setting to open it.' }
        : db.tables.chat === 'ok'
          ? { tone: 'good', label: 'Chat between friends', word: 'On', detail: 'Friends in the league can chat once each of them has switched it on. They can block and report, and you see a report on the League screen.' }
          : { tone: 'warn', label: 'Chat between friends', word: 'Waiting', detail: db.tables.friends === 'ok' ? 'It needs its tables first. The box below shows what to run.' : 'It needs the friends step first, then its own tables.' },
    ] : []),
    s.ai.key
      ? { tone: 'good', label: 'Writing and speaking feedback', detail: `On. Each person can ask for ${s.ai.dailyLimit} a day.` }
      : { tone: 'warn', label: 'Writing and speaking feedback', detail: 'GEMINI_API_KEY is not set, so students get no feedback on essays and speaking.' },
    !pay.enabled
      ? { tone: 'warn', label: 'Payments', word: 'Off', detail: 'The full course is not for sale.' }
      : pay.ready
        ? { tone: 'good', label: 'Payments', word: pay.test ? 'Test mode' : 'On', detail: `${pay.provider}${pay.price ? `, ${pay.price.label}` : ''}.${pay.webhook ? '' : ' The payment notice secret is not set, so a payment will not open the course by itself.'}` }
        : { tone: 'bad', label: 'Payments', word: 'Not ready', detail: pay.problems?.length ? pay.problems.join(' ') : 'Something is missing.' },
    !ads.enabled
      ? { tone: 'warn', label: 'Ad before each unit', word: 'Off', detail: 'No ad is shown. This is how it starts.' }
      : { tone: ads.problems?.length ? 'bad' : 'good', label: 'Ad before each unit', word: ads.problems?.length ? 'Problem' : 'On', detail: ads.problems?.length ? ads.problems.join(' ') : `${ads.sponsor || 'Your ad'}, ${ads.seconds} seconds.` },
  ]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14, alignItems: 'start' }}>
      <Card title="Access">{list(access, true)}</Card>
      <Card title="Database">{list(database, true)}</Card>
      <Card title="Email">{list(email, true)}</Card>
      <Card title="Other services">{list(services, true)}</Card>
    </div>
  )
}

/** The record of what admins did, or what to copy so there is one. */
export function HistoryCard({ state, missing = false }) {
  return (
    <section style={{ marginTop: 22 }}>
      <h3 style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.6px', margin: '0 0 8px' }}>What admins did</h3>
      <Loaded state={state} label="Loading the record">
        {d => (d.missing || missing)
          ? <SqlSetup title="Turn on notes and history, sending later and the visit counter (one step, once)" />
          : d.rows.length === 0
            ? <Empty title="Nothing yet">When you send an email or change an account, it is written here.</Empty>
            : (
              <Card>
                {d.rows.map((r, i) => (
                  <div key={`${r.at}${i}`} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', padding: '8px 0', borderTop: i ? '1px solid var(--border)' : 'none' }}>
                    <span style={{ flex: '1 1 220px', fontSize: 13, fontWeight: 800, color: 'var(--text)', overflowWrap: 'anywhere' }}>
                      {logWords(r.kind)}{(r.kind === 'email' || r.kind === 'schedule') && r.detail?.subject ? `: ${r.detail.subject}` : ''}{/^(league|chat)_/.test(String(r.kind)) && r.detail?.nickname ? `: ${r.detail.nickname}` : ''}
                      {r.target && r.kind !== 'delete' && r.kind !== 'schedule' && r.kind !== 'unschedule' && <> <Link to={`/admin/users/${r.target}`} style={{ fontWeight: 700, color: 'var(--blueT)' }}>see person</Link></>}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>{r.admin}, <When at={r.at} /></span>
                  </div>
                ))}
              </Card>
            )}
      </Loaded>
    </section>
  )
}
