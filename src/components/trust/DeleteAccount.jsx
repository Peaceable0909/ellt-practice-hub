import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Page, H2, P, UL, A, Short, WriteToUs, linkStyle } from './Doc'
import { quietCard } from '../PlanBits'
import { sameEmail, forgetThisDevice, removeStoredSignIn, deleteFailure } from '../../lib/account'
import { deleteMyAccount, leaveThisDevice } from '../../lib/accountApi'

// Delete your account (docs/ACCOUNT.md). Anyone can read it; someone who is signed in also gets the form that does it.
// Google Play asks for exactly this: a way to delete an account inside the app, and a web page that says how and what happens to the data.
// The server (api/account.js) does the deleting. Keep this page and that file saying the same thing: a test reads both.
const UPDATED = '30 December 2026'

const field = { display: 'block', width: '100%', boxSizing: 'border-box', fontSize: 16, margin: '6px 0 14px' }
const redButton = { minHeight: 48, padding: '0 22px', borderRadius: 14, background: 'var(--coral)', color: '#fff', borderBottom: '4px solid rgba(0,0,0,0.28)' }

export default function DeleteAccount(props) {
  const { user } = props
  // After the account is deleted the page can be loaded again with ?deleted=1 (see below); someone who is signed in is never told it
  const { search } = useLocation()
  const reloaded = !user && new URLSearchParams(search).get('deleted') === '1'
  const email = user?.email || ''
  const [typed, setTyped] = useState('')
  const [stage, setStage] = useState('form')     // form, working, done
  const [problem, setProblem] = useState('')
  const ready = !!email && sameEmail(typed, email)

  async function remove(event) {
    event.preventDefault()
    if (!ready || stage === 'working') return
    setStage('working')
    setProblem('')
    const answer = await deleteMyAccount(typed)
    if (!answer.ok) {
      setProblem(deleteFailure(answer.error))
      setStage('form')
      return
    }
    // The account is gone. Tidy this device first (it needs the account's id), then leave: the page stays on this screen.
    try { forgetThisDevice(window.localStorage, user.id) } catch { /* a browser that blocks storage has nothing of ours to clear */ }
    setStage('done')
    // Normally the sign-out ends the session and the page stays as it is. If the sign-out could not be made (the connection dropped just now),
    // the old session would still be here, so remove it by hand and load the page again: it then starts signed out and says "deleted".
    if (!(await leaveThisDevice())) {
      try { removeStoredSignIn(window.localStorage) } catch { /* a browser that blocks storage keeps no sign-in either */ }
      window.location.replace('/delete-account?deleted=1')
    }
  }

  if (stage === 'done' || reloaded) {
    return (
      <Page {...props} title="Your account has been deleted">
        <P>Your account, your results and your plan have been deleted, and you are logged out on this device. Thank you for studying with ELLTPulse.</P>
        <P>If you ever want to come back, you are welcome to start again with a new account.</P>
        <p style={{ margin: '18px 0 0' }}><Link to="/" style={linkStyle}>Back to the home page</Link></p>
      </Page>
    )
  }

  return (
    <Page {...props} title="Delete your ELLTPulse account" updated={UPDATED}
      lead="You can delete your account yourself, whenever you like, without asking anyone. It takes about a minute.">

      <Short items={[
        'Log in, type your email address below and press the red button. Your account is deleted straight away.',
        'Deleting cannot be undone. Your results, plan and streak go with it.',
        'If you only want fewer emails, or a break, you do not need to delete anything (see the end of this page).',
        'If you cannot log in, write to us from the email address on your account and we will delete it for you.',
      ]} />

      {user && (
        <form id="delete" onSubmit={remove} style={{ ...quietCard, padding: '16px 16px 18px', margin: '14px 0 0' }}>
          <P>You are logged in as <b style={{ overflowWrap: 'anywhere' }}>{email}</b>. This will delete that account for good.</P>
          <label htmlFor="delete-confirm" style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)' }}>Type your email address to confirm</label>
          <input id="delete-confirm" type="email" inputMode="email" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            value={typed} onChange={event => setTyped(event.target.value)} disabled={stage === 'working'} style={field} />
          <button type="submit" className="duo-btn" disabled={!ready || stage === 'working'} style={redButton}>
            {stage === 'working' ? 'Deleting…' : 'Delete my account permanently'}
          </button>
          <p style={{ margin: '14px 0 0' }}><Link to="/today" style={linkStyle}>No, keep my account</Link></p>
          {problem && <div role="alert" style={{ marginTop: 14, padding: '12px 14px', borderRadius: 12, background: 'var(--coralBg)', border: '2px solid var(--coralBdr)', color: 'var(--text)', fontSize: 14, fontWeight: 700, lineHeight: 1.5 }}>{problem}</div>}
        </form>
      )}

      <H2>What is deleted</H2>
      <P>When you delete your account we remove all of this from our database:</P>
      <UL>
        <li>your sign-in account: your email address, your name, your buddy and your password;</li>
        <li>every result: lessons, practice tests and mock tests, with the answers you wrote and the AI feedback on them;</li>
        <li>your study plan, your reminder choices and which sessions you finished (your XP, level, streak, goals and achievements are worked out from these, so they go too);</li>
        <li>the notes your mentor or the site owner saved about you, and what the site owner's private history says about your account;</li>
        <li>your weekly league name and place, and, if you used them, your friends, your chats with them, your friend requests, the students you blocked and any chat reports;</li>
        <li>your email choices, such as having unsubscribed from progress emails;</li>
        <li>the record that you unlocked the full course, if you did. It cannot be moved to a new account.</li>
      </UL>
      <P>On the device you delete from, we also remove the lessons that were waiting to be sent and any test answers you had not finished. Settings of the device, such as light or dark theme and sounds, stay until you clear your browser's data.</P>

      <H2>What we keep</H2>
      <UL>
        <li><b>Nothing about you in our own records.</b> We do not keep a copy, and we cannot bring the account back. There is one small exception: if the site owner deleted the account for you (for example because you asked by email), their private history keeps one short line saying so, with the day the account was created and a private number, never your name or email address. Deleting your own account writes no such line.</li>
        <li><b>Backups.</b> The routine backups our database provider makes can hold a copy for a short while after you delete. We cannot edit them, and the provider replaces them on its own schedule.</li>
        <li><b>Payment records, if you ever paid.</b> The payment company (Stripe, Paystack or Flutterwave) keeps its own record, as the law requires of it. We never held your card details.</li>
        <li><b>Server logs.</b> Our hosting companies keep the usual records of visits (such as an IP address and the time) for a short time. They are not linked to your account.</li>
        <li><b>Emails already sent.</b> They stay in your inbox, and a copy may stay in the mailbox we send from.</li>
      </UL>
      <P>The <A to="/privacy">privacy page</A> says what we keep while you have an account and who can see it.</P>

      {!user && (
        <>
          <H2 id="delete">How to delete your account</H2>
          <P>To delete your account:</P>
          <ol style={{ margin: '0 0 10px', paddingLeft: 22, fontSize: 15, fontWeight: 500, lineHeight: 1.7, color: 'var(--text)' }}>
            <li><Link to="/today" style={linkStyle}>Log in</Link> to ELLTPulse.</li>
            <li>Open the account menu (your picture, top right) and choose <b>Delete my account</b>. It brings you back to this page.</li>
            <li>Type your email address and press <b>Delete my account permanently</b>.</li>
          </ol>
        </>
      )}

      <H2>If you cannot log in</H2>
      <P>Choose "Forgot password?" on the log-in screen and we will email you a link. Once you are back in, you can delete the account as above. If that does not work, <WriteToUs /> from the email address on your account, so that we know it is you. We will delete the account and tell you when it is done.</P>

      <H2>Only want less email, or a break?</H2>
      <P last>Every progress email has an Unsubscribe link at the bottom, and reminder emails can be switched off in Edit My Plan. Logging out deletes nothing, so you can come back whenever you like. More answers are in the <A to="/help">help centre</A>.</P>
    </Page>
  )
}
