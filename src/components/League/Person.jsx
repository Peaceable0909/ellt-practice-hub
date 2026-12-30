// A student on the board, in a small window (docs/FRIENDS.md): who they are to you, and what you can do about it. Tapping a name opens it.
// Everything shown here is what any league member can see of someone: a league name, a buddy picture, their league and this week's XP.
import { useEffect, useRef, useState } from 'react'
import { Ban, Check, Flag, MessageCircle, UserMinus, UserPlus, X } from 'lucide-react'
import Avatar from '../Avatar'
import useModal from '../game/useModal'
import useFriendAction from './useFriendAction'
import { relationOf } from '../../lib/friends'
import { tierOf } from '../../lib/league'

const LINES = {
  none: name => `Add ${name} as a friend to see each other on a private friends board.`,
  friend: name => `You and ${name} are friends. You see each other on your friends board.`,
  incoming: name => `${name} sent you a friend request.`,
  outgoing: name => `You sent ${name} a friend request. There is no answer yet.`,
  blocked: name => `You blocked ${name}. They cannot send you requests.`,
}

export default function PersonSheet({ person, view, onFriend, onReport, onMessage, onClose }) {
  const root = useRef(null)
  useModal(root, onClose)
  const { busy, note, run, clear } = useFriendAction(onFriend)
  const [confirm, setConfirm] = useState('')
  const relation = relationOf(view, person.pid)
  const name = person.nickname
  const league = person.tier ? `${tierOf(person.tier).name} league` : ''   // a blocked student's league is not kept
  const pid = person.pid

  // when the buttons change (a request was sent, a friend was removed ...) the keyboard goes to the new first button, not to nowhere
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    root.current?.querySelector('[data-autofocus]')?.focus()
  }, [relation, confirm])

  async function go(key, op, params, after) {
    const res = await run(key, op, params)
    if (res && res.ok && after) after()
  }

  return (
    <div className="lvlup-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }} data-testid="league-person">
      <div ref={root} role="dialog" aria-modal="true" aria-labelledby="lg-person-title" className="lg-dialog">
        <div className="lg-person">
          <Avatar avatar={person.avatar} size={64} />
          <div style={{ minWidth: 0 }}>
            <h2 id="lg-person-title" style={{ overflowWrap: 'anywhere' }}>{name}</h2>
            <p className="lg-sub" style={{ margin: '2px 0 0' }}>{[league, Number.isFinite(person.xp) ? `${person.xp} XP this week` : ''].filter(Boolean).join(', ')}</p>
          </div>
        </div>
        {!confirm && <p data-testid="person-line">{(LINES[relation] || LINES.none)(name)}</p>}

        {confirm === 'remove' && (
          <div role="group" aria-label="Remove this friend">
            <p style={{ marginTop: 0 }}><b>Remove {name} from your friends?</b> You can send a new request later.</p>
            <div className="lg-actions">
              <button type="button" className="duo-btn duo-btn-outline" data-autofocus="" onClick={() => setConfirm('')}>Keep as friend</button>
              <button type="button" className="duo-btn duo-btn-green" style={{ background: 'var(--coral)', borderBottomColor: 'var(--coralBdr)' }} disabled={!!busy} onClick={() => go('remove', 'remove', { pid }, () => setConfirm(''))}>{busy === 'remove' ? 'Removing...' : 'Remove'}</button>
            </div>
          </div>
        )}
        {confirm === 'block' && (
          <div role="group" aria-label="Block this student">
            <p style={{ marginTop: 0 }}><b>Block {name}?</b> They are taken off your friends, any request between you is deleted, and they cannot send you new ones. They are not told. You can unblock them later.</p>
            <div className="lg-actions">
              <button type="button" className="duo-btn duo-btn-outline" data-autofocus="" onClick={() => setConfirm('')}>Cancel</button>
              <button type="button" className="duo-btn duo-btn-green" style={{ background: 'var(--coral)', borderBottomColor: 'var(--coralBdr)' }} disabled={!!busy} onClick={() => go('block', 'block', { pid }, () => setConfirm(''))}>{busy === 'block' ? 'Blocking...' : 'Block'}</button>
            </div>
          </div>
        )}

        {!confirm && (
          <div className="lg-actions">
            {relation === 'none' && <button type="button" className="duo-btn duo-btn-green" data-autofocus="" disabled={!!busy} onClick={() => go('add', 'add', { target: pid })}><UserPlus size={16} aria-hidden="true" />{busy === 'add' ? 'Sending...' : 'Add friend'}</button>}
            {relation === 'outgoing' && <button type="button" className="duo-btn duo-btn-outline" data-autofocus="" disabled={!!busy} onClick={() => go('cancel', 'cancel', { pid })}>{busy === 'cancel' ? 'Working...' : 'Take back request'}</button>}
            {relation === 'incoming' && (
              <>
                <button type="button" className="duo-btn duo-btn-green" data-autofocus="" disabled={!!busy} onClick={() => go('accept', 'accept', { pid })}><Check size={16} aria-hidden="true" />{busy === 'accept' ? 'Working...' : 'Accept'}</button>
                <button type="button" className="duo-btn duo-btn-outline" disabled={!!busy} onClick={() => go('decline', 'decline', { pid })}><X size={16} aria-hidden="true" />{busy === 'decline' ? 'Working...' : 'Decline'}</button>
              </>
            )}
            {relation === 'friend' && onMessage && <button type="button" className="duo-btn duo-btn-green" data-autofocus="" disabled={!!busy} onClick={() => onMessage(person)}><MessageCircle size={16} aria-hidden="true" />Message</button>}
            {relation === 'friend' && <button type="button" className="duo-btn duo-btn-outline" data-autofocus={onMessage ? undefined : ''} disabled={!!busy} onClick={() => { clear(); setConfirm('remove') }}><UserMinus size={16} aria-hidden="true" />Remove friend</button>}
            {relation === 'blocked' && <button type="button" className="duo-btn duo-btn-outline" data-autofocus="" disabled={!!busy} onClick={() => go('unblock', 'unblock', { pid })}>{busy === 'unblock' ? 'Working...' : 'Unblock'}</button>}
          </div>
        )}

        {note && <p className={`lg-hint ${note.tone === 'good' ? 'good' : 'bad'}`} role={note.tone === 'good' ? 'status' : 'alert'} data-testid="person-note">{note.text}</p>}

        {!confirm && (
          <div className="lg-more">
            {relation !== 'blocked' && <button type="button" className="lg-link bad" onClick={() => { clear(); setConfirm('block') }}><Ban size={14} aria-hidden="true" />Block</button>}
            {onReport && <button type="button" className="lg-link" onClick={() => onReport(person)}><Flag size={14} aria-hidden="true" />Report name</button>}
            <button type="button" className="lg-link" style={{ marginLeft: 'auto' }} onClick={onClose}>Close</button>
          </div>
        )}
      </div>
    </div>
  )
}
