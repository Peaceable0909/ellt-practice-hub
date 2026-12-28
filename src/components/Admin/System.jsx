// What is switched on and what is not, in plain words, and the record of what admins did. Only yes and no: never a key or a secret.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Copy } from 'lucide-react'
import { useAdminData } from '../../lib/adminApi'
import { ADMIN_SQL } from '../../lib/adminSql'
import { Banner, Btn, Card, Empty, Head, Loaded, StatusRow, When, logWords } from './ui'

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
      <HistoryCard state={history} missing={state.data?.database.tables.adminLog === 'missing'} />
    </>
  )
}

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
  const services = [
    s.cron.enabled && s.cron.secret
      ? { tone: 'good', label: 'Daily job', word: 'On', detail: 'The morning run that sends come-back and weekly emails is switched on.' }
      : { tone: 'warn', label: 'Daily job', word: s.cron.enabled ? 'No secret' : 'Off', detail: s.cron.enabled ? 'CRON_SECRET is not set.' : 'CRON_ENABLED is not "true", so the morning run does nothing.' },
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
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(ADMIN_SQL); setCopied(true); setTimeout(() => setCopied(false), 2500) } catch { setCopied(false) }
  }
  return (
    <section style={{ marginTop: 22 }}>
      <h3 style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.6px', margin: '0 0 8px' }}>What admins did</h3>
      <Loaded state={state} label="Loading the record">
        {d => (d.missing || missing)
          ? (
            <Card title="Turn on notes and history (one step, once)">
              <ol style={{ margin: '4px 0 10px', paddingLeft: 20, fontSize: 13, fontWeight: 600, color: 'var(--text)', lineHeight: 1.7 }}>
                <li>Press Copy.</li>
                <li>Open your project in Supabase and choose SQL Editor.</li>
                <li>Paste, then press Run. It is safe to run twice.</li>
                <li>Come back and press Refresh.</li>
              </ol>
              <pre style={{ margin: 0, padding: 12, borderRadius: 12, background: 'var(--bg3)', color: 'var(--text)', fontSize: 12, lineHeight: 1.55, overflowX: 'auto', whiteSpace: 'pre', tabSize: 2 }}><code>{ADMIN_SQL}</code></pre>
              <div style={{ marginTop: 10 }}><Btn small tone="blue" onClick={copy}><Copy size={14} aria-hidden="true" /> {copied ? 'Copied' : 'Copy'}</Btn></div>
            </Card>
          )
          : d.rows.length === 0
            ? <Empty title="Nothing yet">When you send an email or change an account, it is written here.</Empty>
            : (
              <Card>
                {d.rows.map((r, i) => (
                  <div key={`${r.at}${i}`} style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap', padding: '8px 0', borderTop: i ? '1px solid var(--border)' : 'none' }}>
                    <span style={{ flex: '1 1 220px', fontSize: 13, fontWeight: 800, color: 'var(--text)', overflowWrap: 'anywhere' }}>
                      {logWords(r.kind)}{r.kind === 'email' && r.detail?.subject ? `: ${r.detail.subject}` : ''}
                      {r.target && r.kind !== 'delete' && <> <Link to={`/admin/users/${r.target}`} style={{ fontWeight: 700, color: 'var(--blueT)' }}>see person</Link></>}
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
