import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowRight, Check, Gift, LoaderCircle, LockKeyhole, PartyPopper, ShieldCheck, Info } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { callUnlock, rememberPending, readPending, clearPending } from '../../lib/unlockApi'
import { quietCard } from '../PlanBits'

// /learn/unlock: the one-time payment that opens every unit after the free one (docs/PAYMENTS.md).
//
// The student pays on the provider's own page. When they come back, this page asks OUR server whether the payment went
// through (the address says which payment, but nothing in it is believed), and the server asks the provider. The page never
// decides that anyone has paid: it only shows what the server answered.

const Page = ({ children }) => <div className="app-container fade-up" style={{ maxWidth: 560 }}>{children}</div>
const btn = { textDecoration: 'none', minHeight: 52 }

const PROVIDER = { stripe: 'Stripe', paystack: 'Paystack', flutterwave: 'Flutterwave' }

const INCLUDED = [
  'Every unit and every unit challenge, including the ones we add later',
  'Quick reviews and weak-spot practice for all of it',
  'One payment, no subscription. It stays on your account, on every device',
]

function Shell({ icon: Icon, tone = 'var(--green)', title, children, headRef, live, spin }) {
  return (
    <Page>
      <section aria-live={live ? 'polite' : undefined} style={{ ...quietCard, padding: 22 }}>
        <div style={{ textAlign: 'center' }}>
          {Icon && <Icon size={38} color={tone} aria-hidden="true" className={spin ? 'det-spin' : undefined} style={{ display: 'block', margin: '0 auto 10px' }} />}
          <h1 ref={headRef} tabIndex={-1} style={{ fontSize: 23, fontWeight: 900, color: 'var(--text)', margin: '0 0 8px', lineHeight: 1.25, outline: 'none' }}>{title}</h1>
        </div>
        {children}
      </section>
    </Page>
  )
}

const Note = ({ children }) => <p style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700, lineHeight: 1.55, color: 'var(--textM)', textAlign: 'center' }}>{children}</p>
const Actions = ({ children }) => <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>{children}</div>
const BackLink = ({ primary, children = 'Back to the path' }) => <Link className={`duo-btn ${primary ? 'duo-btn-green' : 'duo-btn-outline'}`} to="/learn" style={{ ...btn, flex: '1 1 200px' }}>{children}</Link>

export default function Unlock({ unlock }) {
  const [params] = useSearchParams()
  const { gate } = unlock
  const label = unlock.price?.label || ''
  const providerName = PROVIDER[unlock.provider] || 'Stripe'

  const [phase, setPhase] = useState('idle')          // idle | starting | checking | pending | done | problem
  const [message, setMessage] = useState('')
  const refInUse = useRef('')
  const started = useRef(false)
  const head = useRef(null)

  const finish = useCallback(async () => {
    clearPending()
    await supabase.auth.refreshSession().catch(() => { /* the unlock is on the server; the token catches up next time it refreshes */ })
    unlock.apply({ ok: true, enabled: true, unlocked: true, exempt: false, gift: false, price: unlock.price, provider: unlock.provider, test: unlock.test })
    setPhase('done')
  }, [unlock])

  /** Ask the server about a payment. `quiet`: a check made on the student's behalf, so a payment that never happened says nothing. */
  const confirm = useCallback(async (ref, { quiet = false, backedOut = false, transactionId = '' } = {}) => {
    refInUse.current = ref
    setPhase('checking'); setMessage('')
    const res = await callUnlock('confirm', transactionId ? { ref, transactionId } : { ref })
    if (res.ok && res.unlocked) return finish()
    if (res.ok && res.pending) { setPhase('pending'); return }
    clearPending()
    if (res.ok && res.reason === 'unpaid') {
      if (backedOut) { setPhase('idle'); setMessage('No payment was taken.'); return }
      setPhase(quiet ? 'idle' : 'problem')
      setMessage(quiet ? '' : 'We cannot see a finished payment yet. If you were charged, wait a minute and press Check again, or tell your mentor.')
      return
    }
    if (res.error === 'not_yours') { setPhase('problem'); setMessage('That payment belongs to a different account. Sign in with the account that paid.'); return }
    if (res.status === 404 || res.error === 'bad_ref') { setPhase(quiet ? 'idle' : 'problem'); setMessage(quiet ? '' : 'We could not find that payment.'); return }
    setPhase(quiet ? 'idle' : 'problem')
    setMessage(quiet ? '' : (res.message || 'We could not check the payment just now. Please try again in a minute.'))
  }, [finish])

  // On arrival: get a fresh answer about payments, then settle what the address (or an earlier visit) says.
  useEffect(() => {
    if (started.current) return
    started.current = true
    unlock.refresh()
    // Stripe sends the student back with session_id, Paystack with reference and trxref, Flutterwave with tx_ref (and its own number
    // for the try, transaction_id, plus a status that says whether they paid or backed out; the status only chooses the wording here)
    const fromAddress = params.get('session_id') || params.get('reference') || params.get('trxref') || params.get('tx_ref')
    if (fromAddress) {
      const backedOut = /^(cancel|fail)/i.test(params.get('status') || '')
      confirm(fromAddress, { backedOut, transactionId: params.get('transaction_id') || '' })
      return
    }
    if (params.get('cancelled')) setMessage('No payment was taken.')
    const earlier = readPending()
    if (earlier) confirm(earlier.ref, { quiet: true })
  }, [])      // eslint-disable-line react-hooks/exhaustive-deps

  // Coming back with the Back button restores the page as it was when the student left it, button still busy
  useEffect(() => {
    const onShow = e => { if (e.persisted) setPhase(p => (p === 'starting' ? 'idle' : p)) }
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  useEffect(() => { if (phase === 'done' || phase === 'pending') head.current?.focus({ preventScroll: true }) }, [phase])

  async function start() {
    setPhase('starting'); setMessage('')
    const res = await callUnlock('checkout')
    if (res.ok && res.unlocked) return finish()
    if (res.ok && typeof res.url === 'string' && /^https:\/\//.test(res.url)) {
      rememberPending({ ref: res.ref, provider: res.provider })
      window.location.assign(res.url)           // the page stays "busy" while the browser leaves
      return
    }
    setPhase('problem')
    setMessage(res.message || 'We could not start the payment. Please try again in a minute.')
  }

  // ── what to show ──
  if (phase === 'checking') {
    return (
      <Shell icon={LoaderCircle} tone="var(--blue)" title="Checking your payment…" live spin>
        <Note>This takes a few seconds. Please do not close this page.</Note>
      </Shell>
    )
  }
  if (phase === 'done') {
    return (
      <Shell icon={PartyPopper} tone="var(--amber)" title="You are in. Everything is open!" headRef={head} live>
        <Note>Thank you. Every unit is open now, on every device you sign in on.</Note>
        <Actions><BackLink primary>Continue learning <ArrowRight size={17} aria-hidden="true" /></BackLink></Actions>
      </Shell>
    )
  }
  if (gate.loading) {
    return <Page><div role="status" style={{ padding: '48px 20px', textAlign: 'center', fontSize: 14, fontWeight: 700, color: 'var(--textM)' }}>One moment…</div></Page>
  }
  if (gate.exempt) {
    return (
      <Shell icon={ShieldCheck} title="You are a mentor, so everything is open">
        <Note>Students see this page when they reach Unit 2. To try the payment, sign in with a different email address.</Note>
        <Actions><BackLink primary /></Actions>
      </Shell>
    )
  }
  if (gate.unlocked) {
    return (
      <Shell icon={unlock.gift ? Gift : Check} title={unlock.gift ? 'Your mentor opened the full course for you' : 'You already have the full course'}>
        <Note>{unlock.gift ? 'Every unit is open. Enjoy it, and tell your mentor how it goes.' : 'Every unit is open on your account. Nothing more to pay.'}</Note>
        <Actions><BackLink primary /></Actions>
      </Shell>
    )
  }
  if (!gate.enabled) {
    return (
      <Shell icon={Info} tone="var(--blue)" title="There is nothing to pay right now">
        <Note>Every unit is open for you at the moment.</Note>
        <Actions><BackLink primary /></Actions>
      </Shell>
    )
  }
  if (phase === 'pending') {
    return (
      <Shell icon={LoaderCircle} tone="var(--amber)" title="Your payment is still on its way" headRef={head} live>
        <Note>Some payments take a little while to arrive. Nothing more to do: the course opens by itself once it does. You can press the button to check again.</Note>
        <Actions>
          <button type="button" className="duo-btn duo-btn-green" style={{ ...btn, flex: '1 1 200px' }} onClick={() => confirm(refInUse.current)}>Check again</button>
          <BackLink>Back to the path</BackLink>
        </Actions>
      </Shell>
    )
  }

  const busy = phase === 'starting'
  return (
    <Page>
      <section aria-labelledby="unlock-title" style={{ ...quietCard, padding: 22 }}>
        <div style={{ textAlign: 'center' }}>
          <span aria-hidden="true" style={{ width: 56, height: 56, borderRadius: 16, margin: '0 auto 10px', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--greenD)', borderBottom: '4px solid #2f6d00', color: '#fff' }}>
            <LockKeyhole size={28} />
          </span>
          <h1 id="unlock-title" ref={head} tabIndex={-1} style={{ fontSize: 24, fontWeight: 900, color: 'var(--text)', margin: '0 0 4px', lineHeight: 1.2, outline: 'none' }}>Unlock the full course</h1>
          <p style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 800, color: 'var(--textM)', lineHeight: 1.45 }}>
            Unit 1 is free. {label ? <>One payment of <span style={{ color: 'var(--text)' }}>{label}</span></> : 'One payment'} opens everything after it.
          </p>
        </div>

        <ul style={{ listStyle: 'none', margin: '0 0 18px', padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {INCLUDED.map(t => (
            <li key={t} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, fontWeight: 700, lineHeight: 1.45, color: 'var(--text)' }}>
              <Check size={18} strokeWidth={3.5} color="var(--green)" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} /> {t}
            </li>
          ))}
        </ul>

        <div role="status" aria-live="polite" style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.45, color: 'var(--text)',
          ...(message ? { margin: '0 0 14px', padding: '10px 12px', borderRadius: 12, ...(phase === 'problem' ? { border: '2px solid var(--coral)', background: 'var(--coralBg)' } : { border: '2px solid var(--border)', background: 'var(--bg3)' }) } : {}) }}>
          {phase === 'problem' && message && <AlertTriangle size={15} color="var(--coral)" aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />}
          {message}
        </div>

        <button type="button" className="duo-btn duo-btn-green" onClick={start} disabled={busy} data-unlock="start" style={{ ...btn, width: '100%' }}>
          {busy ? <><LoaderCircle size={18} className="det-spin" aria-hidden="true" /> Opening the payment page…</> : <>Unlock{label ? ` for ${label}` : ''}</>}
        </button>

        <p style={{ margin: '12px 0 0', fontSize: 12, fontWeight: 700, lineHeight: 1.55, color: 'var(--textM)', textAlign: 'center' }}>
          You pay on {providerName}&apos;s secure page. We never see or keep your card details.
          {unlock.test && <> <b style={{ color: 'var(--amberT)' }}>Test mode: no real money is taken.</b></>}
        </p>
        <p style={{ margin: '10px 0 0', textAlign: 'center' }}>
          <Link to="/learn" style={{ fontSize: 13, fontWeight: 800, color: 'var(--blueT)', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Maybe later</Link>
        </p>
        <p style={{ margin: '4px 0 0', fontSize: 12, fontWeight: 700, lineHeight: 1.5, color: 'var(--textM)', textAlign: 'center' }}>
          Problem with a payment? Tell your mentor.
        </p>
      </section>
    </Page>
  )
}
