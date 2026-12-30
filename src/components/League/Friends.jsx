// The Friends tab of the weekly league (docs/FRIENDS.md): the friends board, requests, adding a friend, your friend code, and who you blocked.
//
// What is drawn here comes from the server's answer (src/lib/friendsServer.js). A student only ever sees their own friends and requests,
// and of other students a league name, a buddy picture, their league and this week's XP: no real name, no address, no scores.
import { useState } from 'react'
import { Ban, Check, Copy, Share2, Undo2, UserPlus, X } from 'lucide-react'
import Avatar from '../Avatar'
import useFriendAction from './useFriendAction'
import { BoardRow } from './parts'
import { FRIENDS, friendCode, friendsLine, readTarget } from '../../lib/friends'
import { tierOf } from '../../lib/league'

const ADD_ID = 'lg-add'
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

/** The left and middle of the tab: the friends board, the requests waiting for an answer, and the requests you sent. */
export function FriendsMain({ view, onFriend, onOpen }) {
  const rows = view.board.map(r => ({ ...r, sub: `${tierOf(r.tier).name} league${r.unread ? ', new message' : ''}` }))
  const line = friendsLine(view)
  return (
    <>
      <section className="lg-card" aria-labelledby="lg-fb" data-testid="friends-board">
        <div className="lg-card-head">
          <h2 className="lg-h2" id="lg-fb">Friends this week</h2>
          <button type="button" className="lg-link" onClick={() => document.getElementById(ADD_ID)?.focus()}><UserPlus size={15} aria-hidden="true" />Add a friend</button>
        </div>
        {view.count === 0 ? (
          <p className="lg-p" data-testid="friends-empty">
            No friends yet. Add a friend with their friend code or league name, or tap a name on the league board.
            Your friends and you are ranked here by this week's XP, and only your friends can see this board.
          </p>
        ) : (
          <ol className="lg-board" data-testid="friends-rows">
            {rows.map(r => <BoardRow key={r.pid} row={r} onOpen={onOpen} />)}
          </ol>
        )}
        {line && <p className="lg-hint" data-testid="friends-line">{line}</p>}
      </section>
      <Requests view={view} onFriend={onFriend} onOpen={onOpen} />
      <Sent view={view} onFriend={onFriend} onOpen={onOpen} />
    </>
  )
}

/** The right side of the tab: add a friend, your friend code, the switch for requests, and the students you blocked. */
export function FriendsRail({ view, onFriend, onOpen, prefill = '' }) {
  return (
    <>
      <AddFriend view={view} onFriend={onFriend} prefill={prefill} />
      <MyCode code={view.code} />
      <Setting view={view} onFriend={onFriend} />
      <Blocked view={view} onFriend={onFriend} onOpen={onOpen} />
    </>
  )
}

function Who({ person, onOpen, sub }) {
  return (
    <button type="button" className="lg-who" onClick={() => onOpen(person)} aria-haspopup="dialog">
      <Avatar avatar={person.avatar} size={36} />
      <span className="lg-nm"><span className="lg-name">{person.nickname}</span>{sub && <span className="lg-sub">{sub}</span>}</span>
    </button>
  )
}

function Note({ note }) {
  if (!note) return null
  return <p className={`lg-hint ${note.tone === 'good' ? 'good' : 'bad'}`} role={note.tone === 'good' ? 'status' : 'alert'}>{note.text}</p>
}

function Requests({ view, onFriend, onOpen }) {
  const { busy, note, run } = useFriendAction(onFriend)
  if (!view.incoming.length && !note) return null
  return (
    <section className="lg-card" aria-labelledby="lg-req" data-testid="friend-requests">
      <h2 className="lg-h2" id="lg-req">Friend requests {view.incoming.length > 0 && <span className="lg-count" aria-label={`${plural(view.incoming.length, 'request', 'requests')} waiting`}>{view.incoming.length}</span>}</h2>
      <ul className="lg-people">
        {view.incoming.map(p => (
          <li key={p.pid} className="lg-pr" data-pid={p.pid}>
            <Who person={p} onOpen={onOpen} sub={`${tierOf(p.tier).name} league`} />
            <button type="button" className="lg-ic ok" disabled={!!busy} onClick={() => run(`a${p.pid}`, 'accept', { pid: p.pid })} aria-label={`Accept ${p.nickname}`} title="Accept"><Check size={20} strokeWidth={3} aria-hidden="true" /></button>
            <button type="button" className="lg-ic" disabled={!!busy} onClick={() => run(`d${p.pid}`, 'decline', { pid: p.pid })} aria-label={`Decline ${p.nickname}`} title="Decline"><X size={20} strokeWidth={3} aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
      <Note note={note} />
    </section>
  )
}

function Sent({ view, onFriend, onOpen }) {
  const { busy, note, run } = useFriendAction(onFriend)
  if (!view.outgoing.length && !note) return null
  return (
    <section className="lg-card" aria-labelledby="lg-sent" data-testid="friend-sent">
      <h2 className="lg-h2" id="lg-sent">Waiting for an answer</h2>
      <ul className="lg-people">
        {view.outgoing.map(p => (
          <li key={p.pid} className="lg-pr" data-pid={p.pid}>
            <Who person={p} onOpen={onOpen} sub="Request sent" />
            <button type="button" className="lg-ic" disabled={!!busy} onClick={() => run(`c${p.pid}`, 'cancel', { pid: p.pid })} aria-label={`Take back the request to ${p.nickname}`} title="Take back"><Undo2 size={19} strokeWidth={2.6} aria-hidden="true" /></button>
          </li>
        ))}
      </ul>
      <Note note={note} />
    </section>
  )
}

function AddFriend({ view, onFriend, prefill }) {
  const [text, setText] = useState(prefill)
  const { busy, note, run, clear } = useFriendAction(onFriend)
  const check = readTarget(text)
  const typed = text.trim() !== ''
  const left = view.limits.outgoing - view.outgoing.length

  async function submit(e) {
    e.preventDefault()
    if (!check.ok || busy) return
    const res = await run('add', 'add', { target: text })
    if (res && res.ok) setText('')
  }

  return (
    <form className="lg-card" onSubmit={submit} noValidate data-testid="friend-add">
      <h2 className="lg-h2">Add a friend</h2>
      <p className="lg-p">Type their friend code or their exact league name. They get a request and choose whether to accept.</p>
      <label className="lg-field" htmlFor={ADD_ID}>Friend code or league name</label>
      <input
        id={ADD_ID} type="text" value={text} onChange={e => { setText(e.target.value); clear() }} maxLength={40}
        autoComplete="off" autoCapitalize="none" spellCheck="false" aria-describedby="lg-add-hint"
      />
      <p id="lg-add-hint" className={`lg-hint${typed && !check.ok ? ' bad' : ''}`}>
        {typed && !check.ok ? check.message
          : prefill && text === prefill ? 'A friend shared this code with you. Check it, then send the request.'
          : left <= 0 ? `You have ${FRIENDS.maxOutgoing} requests waiting. Wait for answers, or take some back.`
          : 'Ask your friend for the code on their Friends tab.'}
      </p>
      <Note note={note} />
      <div className="lg-actions">
        <button type="submit" className="duo-btn duo-btn-green" disabled={!check.ok || !!busy}><UserPlus size={16} aria-hidden="true" />{busy ? 'Sending...' : 'Send request'}</button>
      </div>
    </form>
  )
}

function MyCode({ code }) {
  const [copied, setCopied] = useState('')
  const shown = friendCode(code)
  const link = `${typeof window !== 'undefined' ? window.location.origin : 'https://elltpulse.com'}/league?friend=${code}`
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied('Copied. Paste it in a message to your friend.')
    } catch {
      setCopied('Could not copy. Press and hold the code to copy it.')
    }
  }
  async function share() {
    try { await navigator.share({ title: 'ELLTPulse weekly league', text: `Add me as a friend on the ELLTPulse weekly league. My friend code is ${shown}.`, url: link }) } catch { /* closed without sharing */ }
  }

  return (
    <section className="lg-card" aria-labelledby="lg-code-h" data-testid="friend-code">
      <h2 className="lg-h2" id="lg-code-h">Your friend code</h2>
      <p className="lg-p">Give this code to a friend so they can add you. It is not a password: it only lets them send you a request.</p>
      <div className="lg-code" translate="no"><span aria-hidden="true">{shown}</span><span className="lg-sr">Your friend code is {code.split('').join(' ')}</span></div>
      <div className="lg-actions">
        <button type="button" className="duo-btn duo-btn-outline" onClick={copy}><Copy size={16} aria-hidden="true" />Copy code</button>
        {canShare && <button type="button" className="duo-btn duo-btn-outline" onClick={share}><Share2 size={16} aria-hidden="true" />Share</button>}
      </div>
      {copied && <p className="lg-hint good" role="status">{copied}</p>}
    </section>
  )
}

function Setting({ view, onFriend }) {
  const { busy, note, run } = useFriendAction(onFriend)
  return (
    <section className="lg-card" aria-labelledby="lg-set" data-testid="friend-setting">
      <h2 className="lg-h2" id="lg-set">Who can add you</h2>
      <label className="lg-switch">
        <input type="checkbox" role="switch" checked={view.requestsOn} disabled={!!busy} onChange={e => run('settings', 'settings', { requests: e.target.checked })} />
        <span>Let other students send me friend requests</span>
      </label>
      <p className="lg-hint">When this is off nobody can find you to add you. Your friends stay, and you can still add other students.</p>
      <Note note={note} />
    </section>
  )
}

function Blocked({ view, onFriend, onOpen }) {
  const { busy, note, run } = useFriendAction(onFriend)
  if (!view.blocked.length && !note) return null
  return (
    <section className="lg-card" aria-labelledby="lg-blk" data-testid="friend-blocked">
      <h2 className="lg-h2" id="lg-blk"><Ban size={15} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />Blocked students</h2>
      <p className="lg-p">Blocked students cannot send you requests. They are not told.</p>
      <ul className="lg-people">
        {view.blocked.map(p => (
          <li key={p.pid} className="lg-pr" data-pid={p.pid}>
            <Who person={{ ...p, tier: null }} onOpen={onOpen} />
            <button type="button" className="lg-mini" disabled={!!busy} onClick={() => run(`u${p.pid}`, 'unblock', { pid: p.pid })} aria-label={`Unblock ${p.nickname}`}>Unblock</button>
          </li>
        ))}
      </ul>
      <Note note={note} />
    </section>
  )
}
