// What is switched on, what is not, and exactly what to do about it. Shown on the Today tab until
// everything is on, then tucked away.
import { Link } from 'react-router-dom'
import { CheckCircle, Circle } from 'lucide-react'
import { INDEX } from '../../lib/learn/engine'
import { FREE_UNITS } from '../../lib/learn/access'
import { quietCard, sectionLabel } from './ui'

const PROVIDER = { stripe: 'Stripe', paystack: 'Paystack', flutterwave: 'Flutterwave' }
const WEBHOOK_SETTING = { stripe: 'STRIPE_WEBHOOK_SECRET', flutterwave: 'FLUTTERWAVE_SECRET_HASH' }      // the one setting a provider's notifications need (Paystack needs none)

/** What the payments line says once it is on: the price, the provider, and anything still to do. */
function paymentsNote(pay) {
  if (!pay?.enabled) return ''
  const parts = [`${pay.price?.label || 'A price'} through ${PROVIDER[pay.provider] || 'your provider'}.`]
  if (pay.test) parts.push('Test mode: no real money is taken. Swap in the live key when you are ready.')
  if (!pay.webhook) parts.push(`Not finished: add ${WEBHOOK_SETTING[pay.provider] || 'the webhook setting'} and the webhook, so a payment still counts if a student closes the page too early.`)
  return parts.join(' ')
}

/** What the ad line says once ads are on: how long, what students see, and where it leads. */
function adsNote(ads) {
  if (!ads?.enabled) return ''
  const parts = [`Students watch it for ${ads.seconds} seconds before each new unit (never Unit 1).`]
  parts.push(ads.custom ? `They see your ${ads.media}${ads.sponsor ? `, from ${ads.sponsor}` : ''}${ads.link ? ', which links to your page' : ''}.` : 'They see the built-in ELLTPulse message. Add your own picture, video or words to replace it.')
  return parts.join(' ')
}

// A unit that is not free: the one a mentor previews the ad for
const PREVIEW_UNIT = INDEX.units.find(u => !FREE_UNITS.includes(u.id))?.id

export default function Setup({ meta }) {
  const full = meta.mode === 'full'
  const pay = meta.payments
  const ads = meta.ads
  const items = [
    { on: full, title: 'See every student, with names and emails', env: 'SUPABASE_SERVICE_ROLE_KEY',
      how: 'In Supabase open Project Settings, then API, and copy the service_role key. In your hosting dashboard add it with that name (Vercel: Settings, Environment Variables. Cloudflare: Settings, Variables and Secrets), then redeploy. Keep it secret: never paste it in chat or in code.' },
    { on: full, title: "Pin notes on a student's Today screen", env: 'SUPABASE_SERVICE_ROLE_KEY', how: 'Switches on with the same key.' },
    { on: meta.canBroadcast, title: 'Send email from ELLTPulse', env: 'APPS_SCRIPT_URL and APPS_SCRIPT_SECRET',
      how: 'Use the ELLTPulse mailer script (apps-script/Code.gs in the project, with a step-by-step guide in docs/EMAIL.md): run setup() in the script to get the secret, deploy it as a web app, then add the web-app address as APPS_SCRIPT_URL and the secret as APPS_SCRIPT_SECRET in your hosting dashboard. Gmail limits how many emails one account can send each day.' },
    { optional: true, on: !!meta.siteSet, title: 'Point email links and the logo at a different address (optional)', env: 'SITE_URL',
      how: 'Emails already link to https://elltpulse.com and load the logo from it, so you only need this if the site moves to another address. Give the full address, for example https://practice.yourdomain.com. Until then, links in messages use the address the mentor is on, and daily reminders use https://elltpulse.com. Add it in your hosting dashboard, as a runtime variable and as a build variable.' },
    { on: true, title: 'Add more mentors (optional)', env: 'MENTOR_EMAILS', how: 'A comma-separated list of confirmed email addresses, for example ada@example.com, kofi@example.com. Until you set it, only the original admin address has access.' },
    { optional: true, on: !!pay?.enabled, title: 'Charge for the full course (optional)',
      env: pay?.ready ? 'UNLOCK_ENABLED' : 'UNLOCK_ENABLED, and STRIPE_SECRET_KEY, PAYSTACK_SECRET_KEY or FLUTTERWAVE_SECRET_KEY',
      how: pay?.ready
        ? 'A payment key is saved, but payments are switched off, so every unit is open to everyone. To switch them on, add UNLOCK_ENABLED with the value true in your hosting dashboard, then redeploy.'
        : 'Unit 1 is free; the other units need a one-time payment. Until this is on, every unit is open to everyone. Add the secret key of your payment provider (start with a test key, where no real money moves) in your hosting dashboard, together with SUPABASE_SERVICE_ROLE_KEY and UNLOCK_ENABLED with the value true, then redeploy. The price is UNLOCK_PRICE (default 1) in UNLOCK_CURRENCY (default USD). Step by step: docs/PAYMENTS.md.',
      note: paymentsNote(pay), problems: pay?.problems || [] },
    { optional: true, on: !!ads?.enabled, title: 'Show a short ad before each new unit (optional)',
      env: 'ADS_ENABLED',
      how: 'Students watch one short ad, about 8 seconds, before they start each new unit (never Unit 1). Add ADS_ENABLED with the value true in your hosting dashboard, then redeploy. It starts with a built-in ELLTPulse message; add your own picture, video or words with AD_IMAGE_URL, AD_VIDEO_URL, AD_TITLE and AD_TEXT, and a link with AD_LINK_URL. Step by step: docs/ADS.md.',
      note: adsNote(ads), problems: ads?.problems || [], preview: !!ads?.enabled },
  ]
  const required = items.filter(i => !i.optional)          // an optional line never stops the setup from being "complete"
  const allOn = required.every(i => i.on)
  return (
    <details open={!allOn} style={{ ...quietCard, padding: '12px 14px', marginBottom: 16 }}>
      <summary style={{ ...sectionLabel, cursor: 'pointer', listStyle: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
        {allOn ? <CheckCircle size={16} color="var(--green)" aria-hidden="true" /> : <Circle size={16} color="var(--amber)" aria-hidden="true" />}
        Setup {allOn ? 'complete' : `(${required.filter(i => i.on).length} of ${required.length} on)`}
      </summary>
      <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {items.map((i, k) => (
          <li key={k} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            {i.on ? <CheckCircle size={18} color="var(--green)" style={{ flexShrink: 0, marginTop: 1 }} aria-label="On" /> : <Circle size={18} color="var(--textM)" style={{ flexShrink: 0, marginTop: 1 }} aria-label="Off" />}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>{i.title}</div>
              {i.on && i.note && <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600, lineHeight: 1.55, marginTop: 2 }}>{i.note}</div>}
              {!i.on && (
                <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600, lineHeight: 1.55, marginTop: 2 }}>
                  Setting: <code style={{ fontWeight: 800, color: 'var(--text)' }}>{i.env}</code>. {i.how}
                </div>
              )}
              {i.preview && PREVIEW_UNIT && (
                <Link to={`/learn/ad/${PREVIEW_UNIT}?preview=1`} style={{ display: 'inline-block', marginTop: 4, fontSize: 12, fontWeight: 800, color: 'var(--blueT)' }}>Preview the ad</Link>
              )}
              {i.problems?.length > 0 && (
                <ul style={{ margin: '4px 0 0', paddingLeft: 16, fontSize: 12, fontWeight: 700, color: 'var(--amberT)', lineHeight: 1.5 }}>
                  {i.problems.map(p => <li key={p}>{p}</li>)}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ul>
    </details>
  )
}
