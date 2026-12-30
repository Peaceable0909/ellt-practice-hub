// The Chat tab of the weekly league (docs/CHAT.md): turn chat on, pick a friend, write to them, report their messages.
//
// Chat is between two friends who have BOTH turned it on, and it is off for everybody until they choose. What is drawn here comes from the
// server's answer (src/lib/chatServer.js): a student only ever sees their own chats, and of a friend a league name and a buddy picture.
// The words a student may write are checked here as they send (src/lib/chat.js) and again, for real, on the server.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, Flag, MessageCircle, Send, UserPlus } from 'lucide-react'
import Avatar from '../Avatar'
import useModal from '../game/useModal'
import { callChat, useThread } from '../../lib/chatApi'
import { CHAT, CHAT_REPORT_REASONS, CHAT_RULES, cleanMessage, withDays } from '../../lib/chat'
import { tierOf } from '../../lib/league'

const clockOf = at => {
  const t = Date.parse(at)
  return Number.isFinite(t) ? new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : ''
}

/** One run of an action at a time, with the sentence to show afterwards. `onSet(on)` resolves with the server's answer. */
function useSwitch(onSet) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null)
  const working = useRef(false)
  const run = useCallback(async on => {
    if (working.current) return null
    working.current = true
    setBusy(true); setNote(null)
    let res
    try { res = await onSet(on) } finally { working.current = false; setBusy(false) }
    if (res && res.ok && res.ready === false) setNote({ tone: 'bad', text: 'Chat is not open right now. Please try again later.' })
    else if (res && res.ok) setNote({ tone: 'good', text: on ? 'Chat is on.' : 'Chat is off.' })
    else setNote({ tone: 'bad', text: res?.message || 'That did not work. Please try again.' })
    return res
  }, [onSet])
  return { busy, note, run }
}

function Note({ note }) {
  if (!note) return null
  return <p className={`lg-hint ${note.tone === 'good' ? 'good' : 'bad'}`} role={note.tone === 'good' ? 'status' : 'alert'}>{note.text}</p>
}

/** The rules a student agrees to, in the words the Terms page uses. */
export function ChatRules({ id = 'lg-rules' }) {
  return (
    <section className="lg-card" aria-labelledby={id} data-testid="chat-rules">
      <h2 className="lg-h2" id={id}>Chat rules</h2>
      <ul className="lg-list">{CHAT_RULES.map(r => <li key={r}>{r}</li>)}</ul>
      <p className="lg-hint">Break the rules and the ELLTPulse team can turn chat off for your account.</p>
    </section>
  )
}

// ── before chat is on ─────────────────────────────────────────────────────────────────────────

/** Chat is off for this student: what it is, what the rules are, and the button that turns it on. */
export function ChatIntro({ onSet }) {
  const { busy, note, run } = useSwitch(onSet)
  return (
    <section className="lg-card" aria-labelledby="lg-chat-intro" data-testid="chat-intro">
      <h2 className="lg-h2" id="lg-chat-intro"><MessageCircle size={16} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />Chat with your friends</h2>
      <p className="lg-p">Send short messages to the friends you have added in the weekly league, and practise your English together. Chat is off until you turn it on. It only works between two friends who have both turned it on.</p>
      <ul className="lg-list">
        <li>Only your friends can write to you. You can block or report a friend at any time.</li>
        <li>A message is text only, up to {CHAT.maxLength} characters. No pictures, files or links.</li>
        <li>We keep the newest {CHAT.keep} messages for each friend. They are deleted when you remove the friend, leave the league or delete your account.</li>
        <li>The ELLTPulse team does not read your chats. If you report a friend, we get a copy of the last {CHAT.reportMessages} messages in that chat so we can check. Chats are not end-to-end encrypted.</li>
      </ul>
      <Note note={note} />
      <div className="lg-actions">
        <button type="button" className="duo-btn duo-btn-green" disabled={busy} onClick={() => run(true)}>{busy ? 'Turning on...' : 'Turn on chat'}</button>
      </div>
      <p className="lg-hint">By turning on chat you agree to the chat rules.</p>
    </section>
  )
}

/** The team turned chat off for this account. */
export function ChatBanned() {
  return (
    <section className="lg-card lg-quiet" role="status" data-testid="chat-banned">
      <h2>Chat is turned off for your account</h2>
      <p style={{ margin: 0 }}>The ELLTPulse team turned chat off for your account. Your friends and your league place are not affected. If you think this is a mistake, write to us from the Help page.</p>
    </section>
  )
}

// ── the list of friends ─────────────────────────────────────────────────────────────────────────

/** Friends with chat on come first (the ones who wrote to you before the rest), then the friends who have not turned it on. */
export function ChatList({ view, onOpen, onTab }) {
  const friends = view.board.filter(r => !r.you)
  const ready = friends.filter(r => r.chat === 'on').sort((a, b) => Number(!!b.unread) - Number(!!a.unread))
  const waiting = friends.filter(r => r.chat !== 'on')
  if (friends.length === 0) {
    return (
      <section className="lg-card" aria-labelledby="lg-chat-none" data-testid="chat-empty">
        <h2 className="lg-h2" id="lg-chat-none">Your chats</h2>
        <p className="lg-p">You have no friends to chat with yet. Add a friend first, and when they turn on chat too you can write to each other here.</p>
        <div className="lg-actions"><button type="button" className="duo-btn duo-btn-green" onClick={() => onTab?.('friends')}><UserPlus size={16} aria-hidden="true" />Add a friend</button></div>
      </section>
    )
  }
  return (
    <>
      <section className="lg-card" aria-labelledby="lg-chat-list" data-testid="chat-list">
        <h2 className="lg-h2" id="lg-chat-list">Your chats</h2>
        {ready.length === 0 ? (
          <p className="lg-p" data-testid="chat-nobody">None of your friends has turned on chat yet. Ask a friend to open this tab and turn it on.</p>
        ) : (
          <ul className="lg-people">
            {ready.map(r => (
              <li key={r.pid} className="lg-pr" data-pid={r.pid}>
                <button type="button" className="lg-who" onClick={() => onOpen(r.pid)} aria-label={`Open the chat with ${r.nickname}${r.unread ? ', new message' : ''}`}>
                  <Avatar avatar={r.avatar} size={40} />
                  <span className="lg-nm">
                    <span className="lg-name">{r.nickname}</span>
                    <span className={`lg-sub${r.unread ? ' new' : ''}`}>{r.unread ? 'New message' : `${tierOf(r.tier).name} league`}</span>
                  </span>
                  {r.unread && <span className="lg-dot" aria-hidden="true" />}
                  <ChevronRight size={18} color="var(--textM)" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {waiting.length > 0 && (
        <section className="lg-card" aria-labelledby="lg-chat-wait" data-testid="chat-waiting">
          <h2 className="lg-h2" id="lg-chat-wait">Friends who have not turned on chat</h2>
          <ul className="lg-people">
            {waiting.map(r => (
              <li key={r.pid} className="lg-pr" data-pid={r.pid}>
                <span className="lg-who plain">
                  <Avatar avatar={r.avatar} size={40} />
                  <span className="lg-nm"><span className="lg-name">{r.nickname}</span><span className="lg-sub">Has not turned on chat</span></span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

// ── one conversation ──────────────────────────────────────────────────────────────────────────

/** "Report messages": a reason from the fixed list, then one tap. The team gets a copy of the last messages. The other student is not told. */
export function ReportChatDialog({ nickname, onSend, onClose }) {
  const root = useRef(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(null)       // { already }
  useModal(root, onClose)

  async function send() {
    if (!reason || busy) return
    setBusy(true); setError('')
    const res = await onSend(reason)
    setBusy(false)
    if (res && res.ok) setSent({ already: res.already === true })
    else setError(res?.message || 'Could not send the report. Please try again.')
  }

  return (
    <div className="lvlup-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }} data-testid="chat-report">
      <div ref={root} role="dialog" aria-modal="true" aria-labelledby="lg-creport-title" className="lg-dialog">
        {sent ? (
          <>
            <h2 id="lg-creport-title">Thank you</h2>
            <p>{sent.already
              ? `You already have a report about ${nickname} waiting. We will look at it.`
              : `We will read a copy of the last messages in this chat. ${nickname} is not told who reported them.`}</p>
            <p>You can also block {nickname} from their name at the top of the chat.</p>
            <div className="lg-actions"><button type="button" className="duo-btn duo-btn-green" data-autofocus="" onClick={onClose}>Done</button></div>
          </>
        ) : (
          <>
            <h2 id="lg-creport-title">Report this chat</h2>
            <p>Why should we look at the messages from {nickname}? We get a copy of the last {CHAT.reportMessages} messages in this chat. {nickname} is not told who reported them.</p>
            <fieldset className="lg-options">
              <legend className="lg-sr">Reason</legend>
              {CHAT_REPORT_REASONS.map((r, i) => (
                <label key={r.id} className={`lg-opt${reason === r.id ? ' on' : ''}`}>
                  <input type="radio" name="lg-creason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} data-autofocus={i === 0 ? '' : undefined} />
                  {r.label}
                </label>
              ))}
            </fieldset>
            {error && <p className="lg-hint bad" role="alert">{error}</p>}
            <div className="lg-actions">
              <button type="button" className="duo-btn duo-btn-outline" onClick={onClose}>Cancel</button>
              <button type="button" className="duo-btn duo-btn-green" onClick={send} disabled={!reason || busy}>{busy ? 'Sending...' : 'Send report'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/**
 * The conversation itself, from what useThread knows. `friend` is the friend's row of the Friends view (it may be missing when the friendship
 * has ended); `thread` is the state of useThread; `onReport(reason)` sends a report about the friend's messages.
 */
export function Conversation({ friend, thread, onBack, onPerson, onReport, now = Date.now() }) {
  const name = friend?.nickname || thread.who?.nickname || 'your friend'
  const avatar = friend?.avatar || thread.who?.avatar
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [reporting, setReporting] = useState(false)
  const log = useRef(null)
  const input = useRef(null)
  const stick = useRef(true)         // the newest message stays in view, unless the student scrolled up to read older ones
  const rows = useMemo(() => withDays(thread.messages, now), [thread.messages, now])
  const theirs = thread.messages.some(m => !m.mine)
  const typed = [...text].length

  useEffect(() => {
    const el = log.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [thread.messages.length, thread.status, thread.can])

  function onScroll() {
    const el = log.current
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
  }

  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const check = cleanMessage(text)
    if (!check.ok) { setNote(check.message); return }
    setBusy(true); setNote('')
    const res = await thread.send(check.text)
    setBusy(false)
    if (res && res.ok && res.message) { setText(''); stick.current = true; input.current?.focus() }
    else if (res && res.ok && res.ready === false) setNote('Chat is not open right now. Please try again later.')
    else setNote(res?.message || 'Could not send the message. Please try again.')
  }

  return (
    <section className="lg-card lg-chat" aria-label={`Chat with ${name}`} data-testid="chat-conversation">
      <div className="lg-chat-head">
        <button type="button" className="lg-ic" onClick={onBack} aria-label="Back to your chats" title="Back to your chats"><ArrowLeft size={20} strokeWidth={2.6} aria-hidden="true" /></button>
        {friend && onPerson
          ? (
            <button type="button" className="lg-who" onClick={() => onPerson(friend)} aria-haspopup="dialog">
              <Avatar avatar={avatar} size={36} />
              <span className="lg-nm"><span className="lg-name">{name}</span><span className="lg-sub">{`${tierOf(friend.tier).name} league`}</span></span>
            </button>
          )
          : (
            <span className="lg-who plain">
              <Avatar avatar={avatar} size={36} />
              <span className="lg-nm"><span className="lg-name">{name}</span></span>
            </span>
          )}
        {theirs && thread.can && <button type="button" className="lg-ic" onClick={() => setReporting(true)} aria-label={`Report messages from ${name}`} title="Report messages"><Flag size={18} aria-hidden="true" /></button>}
      </div>

      {thread.status === 'loading' && <p className="lg-chat-state" role="status">Opening your chat...</p>}
      {thread.status === 'failed' && (
        <div className="lg-chat-state" role="alert">
          <p style={{ margin: 0 }}>Could not open the chat. Check your connection and try again.</p>
          <div className="lg-actions" style={{ justifyContent: 'center' }}><button type="button" className="duo-btn duo-btn-outline" onClick={thread.retry}>Try again</button></div>
        </div>
      )}
      {thread.status === 'off' && <p className="lg-chat-state" role="status">Chat is not open right now. Please try again later.</p>}

      {thread.status === 'ready' && (
        <>
          {rows.length === 0 && thread.can
            ? <p className="lg-chat-state" data-testid="chat-hello">No messages yet. Say hello to {name}.</p>
            : (
              <ul ref={log} className="lg-chat-log" role="log" aria-label={`Messages with ${name}`} aria-live="polite" aria-relevant="additions" tabIndex={0} onScroll={onScroll} data-testid="chat-log">
                {rows.map(r => r.kind === 'day'
                  ? <li key={`d${r.key}`} className="lg-day"><span>{r.label}</span></li>
                  : (
                    <li key={r.id} className={`lg-msg ${r.mine ? 'mine' : 'theirs'}`} data-testid="chat-message">
                      <span className="lg-sr">{r.mine ? 'You' : name}: </span>
                      <span className="lg-msg-text">{r.text}</span>
                      <time dateTime={r.at}>{clockOf(r.at)}</time>
                    </li>
                  ))}
              </ul>
            )}
          {!thread.can
            ? (
              <div className="lg-chat-gate" role="status" data-testid="chat-gate">
                <p style={{ margin: 0 }}>{thread.text || 'You cannot chat right now.'}</p>
                {thread.why === 'they_off' && <p className="lg-hint" style={{ margin: '6px 0 0' }}>When they turn it on, your messages appear here again.</p>}
              </div>
            )
            : (
              <form className="lg-chat-form" onSubmit={submit} noValidate data-testid="chat-form">
                <label className="lg-sr" htmlFor="lg-msg">Message to {name}</label>
                <input
                  id="lg-msg" ref={input} type="text" value={text} onChange={e => { setText(e.target.value); if (note) setNote('') }} maxLength={CHAT.maxLength}
                  placeholder="Write a message" autoComplete="off" autoCapitalize="sentences" enterKeyHint="send" aria-describedby="lg-msg-hint" aria-invalid={note ? 'true' : undefined}
                />
                <button type="submit" className="duo-btn duo-btn-green lg-send" disabled={busy || !text.trim()} aria-label={busy ? 'Sending' : 'Send message'} title="Send"><Send size={18} strokeWidth={2.6} aria-hidden="true" /></button>
                <p id="lg-msg-hint" className={`lg-chat-hint${note ? ' bad' : ''}`} role={note ? 'alert' : undefined}>
                  {note || (typed > CHAT.maxLength - 60 ? `${typed} of ${CHAT.maxLength} characters` : 'Text only. No links, phone numbers or email addresses.')}
                </p>
              </form>
            )}
        </>
      )}
      {reporting && <ReportChatDialog nickname={name} onClose={() => setReporting(false)} onSend={onReport} />}
    </section>
  )
}

/** The friend left (removed or blocked from another window) while their chat was open. */
function Gone({ onBack }) {
  return (
    <section className="lg-card lg-quiet" role="status" data-testid="chat-gone">
      <h2>You are not friends any more</h2>
      <p style={{ margin: 0 }}>This chat is closed. Chats are deleted with the friendship.</p>
      <div className="lg-actions" style={{ justifyContent: 'center' }}><button type="button" className="duo-btn duo-btn-outline" onClick={onBack}>Back to your chats</button></div>
    </section>
  )
}

/** One chat that is open: asks the server, keeps itself fresh, and draws the conversation. */
export function Chat({ view, pid, onBack, onPerson, onSeen }) {
  const friend = view.board.find(r => r.pid === pid && !r.you) || null
  const thread = useThread(friend ? pid : '', { onSeen })
  const report = useCallback(reason => callChat('report', { pid, reason }), [pid])
  if (!friend) return <Gone onBack={onBack} />
  return <Conversation friend={friend} thread={thread} onBack={onBack} onPerson={onPerson} onReport={report} />
}

// ── the tab ───────────────────────────────────────────────────────────────────────────────────

/**
 * The left and middle of the tab. `view` is the Friends view (it carries the chat facts); `pid` is the friend whose chat is open, if any;
 * `onSet(on)` turns this student's chat on or off; `onOpen(pid)` and `onBack()` move between the list and a chat.
 */
export function ChatMain({ view, pid = '', onOpen, onBack, onSet, onTab, onPerson, onSeen }) {
  if (view.chat.banned) return <ChatBanned />
  if (!view.chat.on) return <ChatIntro onSet={onSet} />
  if (pid) return <Chat view={view} pid={pid} onBack={onBack} onPerson={onPerson} onSeen={onSeen} />
  return <ChatList view={view} onOpen={onOpen} onTab={onTab} />
}

/** The right side of the tab: the rules, and the switch that turns chat off again. */
export function ChatRail({ view, onSet }) {
  return (
    <>
      <ChatRules />
      {view.chat.on && !view.chat.banned && <ChatSetting onSet={onSet} />}
    </>
  )
}

function ChatSetting({ onSet }) {
  const { busy, note, run } = useSwitch(onSet)
  return (
    <section className="lg-card" aria-labelledby="lg-chat-set" data-testid="chat-setting">
      <h2 className="lg-h2" id="lg-chat-set">Your chat</h2>
      <label className="lg-switch">
        <input type="checkbox" role="switch" checked disabled={busy} onChange={() => run(false)} />
        <span>Chat is on</span>
      </label>
      <p className="lg-hint">Turn it off and nobody can write to you or see your chats. They come back when you and your friend both turn chat on again.</p>
      <Note note={note} />
    </section>
  )
}
