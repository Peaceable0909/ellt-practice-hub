// The pieces of the weekly league screens (docs/LEAGUE.md): the tier badge, a row of the board, the report and leave messages.
import { useRef, useState } from 'react'
import { ChevronDown, ChevronUp, Flag, Trophy, Zap } from 'lucide-react'
import Avatar from '../Avatar'
import useModal from '../game/useModal'
import { REPORT_REASONS, ordinal, tierOf } from '../../lib/league'

/** A round badge in the colour of a league (Bronze, Silver ...). */
export function TierBadge({ tier = 1, small = false }) {
  const t = tierOf(tier)
  return (
    <span className={`lg-badge${small ? ' sm' : ''}`} style={{ background: t.color }} role="img" aria-label={`${t.name} league`}>
      <Trophy size={small ? 20 : 26} strokeWidth={2.4} aria-hidden="true" />
    </span>
  )
}

/** A badge for someone who has not joined: no league colour yet. */
export function PlainBadge({ small = false }) {
  return (
    <span className={`lg-badge${small ? ' sm' : ''}`} style={{ background: 'var(--purple)' }} aria-hidden="true">
      <Trophy size={small ? 20 : 26} strokeWidth={2.4} />
    </span>
  )
}

const MARKS = {
  up: { Icon: ChevronUp, color: 'var(--greenT)', word: 'moving up' },
  down: { Icon: ChevronDown, color: 'var(--coral)', word: 'moving down' },
}

/**
 * One student on the board. `onReport` is left out for the student's own row. With `onOpen` the name opens a small window about that
 * student (src/components/League/Person.jsx); `row.sub` is a second line under the name (a friend's league).
 */
export function BoardRow({ row, onReport, onOpen }) {
  const mark = MARKS[row.move]
  const Marker = mark ? mark.Icon : null
  const who = (
    <>
      <Avatar avatar={row.avatar} size={36} />
      <span className="lg-nm">
        <span className="lg-name"><span className="lg-sr">{ordinal(row.rank)}: </span>{row.nickname}{row.you && <span className="lg-you">You</span>}</span>
        {row.sub && <span className="lg-sub">{row.sub}</span>}
      </span>
    </>
  )
  return (
    <li className={`lg-row${row.move === 'up' ? ' up' : row.move === 'down' ? ' down' : ''}${row.you ? ' you' : ''}`} data-pid={row.pid} data-testid="league-row">
      <span className={`lg-rank${row.rank <= 3 ? ' top' : ''}`} aria-hidden="true">{row.rank}</span>
      {onOpen && !row.you
        ? <button type="button" className="lg-who" onClick={() => onOpen(row)} aria-haspopup="dialog">{who}</button>
        : <span className="lg-who plain">{who}</span>}
      <span className="lg-mark">
        {Marker && <><Marker size={18} strokeWidth={3} color={mark.color} aria-hidden="true" /><span className="lg-sr">{mark.word}</span></>}
      </span>
      <span className="lg-xp"><Zap size={13} fill="var(--xp)" color="var(--xp)" aria-hidden="true" />{row.xp}<span className="lg-sr"> XP</span></span>
      {onReport && !row.you && (
        <button type="button" className="lg-flag" onClick={() => onReport(row)} aria-label={`Report the name ${row.nickname}`} title="Report this name">
          <Flag size={16} aria-hidden="true" />
        </button>
      )}
    </li>
  )
}

/** "Report this name": a reason from the fixed list, then one tap. Nothing is shown to the other student. */
export function ReportDialog({ nickname, onSend, onClose }) {
  const root = useRef(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  useModal(root, onClose)

  async function send() {
    if (!reason || busy) return
    setBusy(true); setError('')
    const res = await onSend(reason)
    setBusy(false)
    if (res && res.ok) setSent(true)
    else setError(res?.message || 'Could not send the report. Please try again.')
  }

  return (
    <div className="lvlup-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }} data-testid="league-report">
      <div ref={root} role="dialog" aria-modal="true" aria-labelledby="lg-report-title" className="lg-dialog">
        {sent ? (
          <>
            <h2 id="lg-report-title">Thank you</h2>
            <p>We will look at the name {nickname}. The student is not told who reported them.</p>
            <div className="lg-actions"><button type="button" className="duo-btn duo-btn-green" data-autofocus="" onClick={onClose}>Done</button></div>
          </>
        ) : (
          <>
            <h2 id="lg-report-title">Report this name</h2>
            <p>Why should we look at {nickname}? The site owner reads every report. The student is not told who reported them.</p>
            <fieldset className="lg-options">
              <legend className="lg-sr">Reason</legend>
              {REPORT_REASONS.map((r, i) => (
                <label key={r.id} className={`lg-opt${reason === r.id ? ' on' : ''}`}>
                  <input type="radio" name="lg-reason" value={r.id} checked={reason === r.id} onChange={() => setReason(r.id)} data-autofocus={i === 0 ? '' : undefined} />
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

/** "Leave the league?": says what is deleted before it is. */
export function LeaveDialog({ onLeave, onClose }) {
  const root = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useModal(root, onClose)

  async function go() {
    if (busy) return
    setBusy(true); setError('')
    const res = await onLeave()
    setBusy(false)
    if (res && res.ok) onClose()
    else setError(res?.message || 'Could not leave the league. Please try again.')
  }

  return (
    <div className="lvlup-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }} data-testid="league-leave">
      <div ref={root} role="dialog" aria-modal="true" aria-labelledby="lg-leave-title" aria-describedby="lg-leave-text" className="lg-dialog">
        <h2 id="lg-leave-title">Leave the league?</h2>
        <p id="lg-leave-text">Your nickname, your place, this week's league XP, your friends, your chats with them, your friend requests and the students you blocked are deleted. Your lessons, results and XP stay as they are. You can join again later with a nickname.</p>
        {error && <p className="lg-hint bad" role="alert">{error}</p>}
        <div className="lg-actions">
          <button type="button" className="duo-btn duo-btn-outline" data-autofocus="" onClick={onClose}>Stay in the league</button>
          <button type="button" className="duo-btn duo-btn-green" style={{ background: 'var(--coral)', borderBottomColor: 'var(--coralBdr)' }} onClick={go} disabled={busy}>{busy ? 'Leaving...' : 'Leave'}</button>
        </div>
      </div>
    </div>
  )
}
