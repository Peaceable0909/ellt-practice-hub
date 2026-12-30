// The weekly league page (/league, docs/LEAGUE.md): join with a nickname, see the board, see where you stand, rename, leave, report a name.
//
// The server decides everything (src/lib/leagueServer.js). This page only draws the answer. What other students ever see of someone is a
// nickname, a buddy picture and this week's XP: no real name, no address, no scores.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowDownRight, ArrowUpRight, Clock, History, Minus, Moon, Shuffle } from 'lucide-react'
import Avatar from '../Avatar'
import { REFRESH_MS, isMember, isRemoved, useLeague } from '../../lib/leagueApi'
import { LEAGUE, cleanNickname, nameKey, ordinal, suggestName, tierOf, timeLeftText, validPid } from '../../lib/league'
import { chatReady, friendsReady, readTarget } from '../../lib/friends'
import { BoardRow, LeaveDialog, PlainBadge, ReportDialog, TierBadge } from './parts'
import { FriendsMain, FriendsRail } from './Friends'
import { ChatMain, ChatRail } from './Chat'
import PersonSheet from './Person'

const when = (ms, options) => new Date(ms).toLocaleString(undefined, options)

/** How someone's place is put in one short line: { tone: 'up' | 'down' | 'stay' | 'rest', text }. */
export function placeLine(me, open = 1) {
  if (me.resting) return { tone: 'rest', text: 'Resting. Earn some XP this week to take your place on a board again.' }
  if (me.move === 'up') return { tone: 'up', text: `Moving up to ${tierOf(me.tier + 1).name} on Monday` }
  if (me.need > 0) return { tone: 'up', text: `Earn ${me.need} more XP to move up` }
  if (me.move === 'down') return { tone: 'down', text: 'In the group that moves down. Earn some XP to climb out.' }
  return { tone: 'stay', text: me.tier >= open ? 'Staying in this league for now' : 'Staying in this league for now. Earn XP to climb.' }
}

const TONE_ICON = { up: ArrowUpRight, down: ArrowDownRight, stay: Minus, rest: Moon }

export default function League({ user, avatar }) {
  const league = useLeague(user?.id, avatar, { friends: true })
  const member = isMember(league.data)
  // The tab (and the friend whose chat is open) is part of the address, so Back works and the Today card can open the Friends or Chat tab.
  // A friend's shared link (/league?friend=<code>) opens the Friends tab with the code ready to send; nothing is kept on the device.
  const [params, setParams] = useSearchParams()
  const shared = (params.get('friend') || '').slice(0, 40)
  const asked = params.get('tab')
  const tab = shared || asked === 'friends' ? 'friends' : asked === 'chat' ? 'chat' : 'league'
  const chatPid = validPid(params.get('chat') || '') ? params.get('chat') : ''
  const onTab = useCallback(next => setParams(prev => {
    const out = new URLSearchParams(prev)
    out.delete('chat')
    if (next === 'friends') { out.set('tab', 'friends') } else if (next === 'chat') { out.set('tab', 'chat'); out.delete('friend') } else { out.delete('tab'); out.delete('friend') }
    return out
  }, { replace: true }), [setParams])
  // opening a chat adds a step to the history (Back returns to the list); leaving one does not
  const onChatOpen = useCallback(pid => setParams(prev => { const out = new URLSearchParams(prev); out.set('tab', 'chat'); out.set('chat', pid); out.delete('friend'); return out }), [setParams])
  const onChatBack = useCallback(() => setParams(prev => { const out = new URLSearchParams(prev); out.delete('chat'); return out }, { replace: true }), [setParams])
  const chat = useMemo(() => ({ pid: chatPid, open: onChatOpen, back: onChatBack, set: on => league.act('chat_set', { on }), seen: league.markRead }), [chatPid, onChatOpen, onChatBack, league.act, league.markRead])
  const [, setTick] = useState(0)
  // the countdown moves on without asking the server
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 30000); return () => clearInterval(t) }, [])
  // while the page stays open and in view, the board is looked at again now and then
  useEffect(() => {
    if (league.status !== 'ready' || !member) return undefined
    const t = setInterval(() => { if (document.visibilityState === 'visible') league.refresh() }, REFRESH_MS)
    return () => clearInterval(t)
  }, [league.status, member, league.refresh])

  return (
    <LeagueScreen
      // the server's clock, so a phone with the wrong time still counts down to the real end of the week
      status={league.status} data={league.data} avatar={avatar} now={Date.now() + league.skew} onRetry={league.reload}
      onJoin={nickname => league.act('join', { nickname })}
      onRename={nickname => league.act('rename', { nickname })}
      onLeave={() => league.act('leave')}
      onReport={(pid, reason) => league.act('report', { pid, reason })}
      tab={tab} onTab={onTab} prefill={shared && readTarget(shared).ok ? shared : ''}
      onFriend={(op, extra) => league.act('friend', { op, ...extra })}
      chat={chat}
    />
  )
}

/** What the page shows for one answer of the server. Every state has its own text; none of them is an error code. */
export function LeagueScreen({ status, data, avatar, now = Date.now(), onRetry, onJoin, onRename, onLeave, onReport, initialName, onFriend, tab = 'league', onTab, prefill = '', chat = null }) {
  if (status === 'loading' || status === 'idle') {
    return <Shell><Quiet title="Loading the league...">One moment.</Quiet></Shell>
  }
  if (status === 'failed') {
    return (
      <Shell>
        <Quiet title="Could not load the league" action={<button type="button" className="duo-btn duo-btn-outline" onClick={onRetry}>Try again</button>}>
          Check your connection and try again. Your practice is not affected.
        </Quiet>
      </Shell>
    )
  }
  if (status === 'off') {
    return (
      <Shell>
        <Quiet title="The weekly league is not open yet" action={<Link to="/today" className="duo-btn duo-btn-outline" style={{ textDecoration: 'none' }}>Back to Today</Link>}>
          It will open soon. Keep practising: the XP you earn now counts when it does.
        </Quiet>
      </Shell>
    )
  }
  if (isRemoved(data)) {
    return (
      <Shell>
        <Quiet title="You are not in the league" action={<Link to="/help" className="duo-btn duo-btn-outline" style={{ textDecoration: 'none' }}>Open Help</Link>}>
          Your league name was taken off the boards. If you think this is a mistake, write to us from the Help page.
        </Quiet>
      </Shell>
    )
  }
  if (!isMember(data)) return <Join avatar={avatar} open={data?.open} onJoin={onJoin} initialName={initialName} />
  return <Board data={data} now={now} onRename={onRename} onLeave={onLeave} onReport={onReport} onFriend={onFriend} tab={tab} onTab={onTab} prefill={prefill} chat={chat} />
}

function Shell({ children, head, rail, panel }) {
  if (!head) return <div className="app-container app-narrow fade-up"><div className="lg-stack">{children}</div></div>
  return (
    <div className="app-container app-narrow dt-wide fade-up">
      <div className="dt-split">
        <div className="dt-top">{head}</div>
        <div className="dt-main"><div className="lg-stack" {...(panel ? { id: 'lg-main', role: 'tabpanel', 'aria-labelledby': panel } : {})}>{children}</div></div>
        <div className="dt-rail"><div className="lg-stack">{rail}</div></div>
      </div>
    </div>
  )
}

function Header({ badge, title, sub }) {
  return <header className="lg-head">{badge}<div style={{ minWidth: 0 }}><h1>{title}</h1>{sub && <p>{sub}</p>}</div></header>
}

function Quiet({ title, children, action }) {
  return (
    <div className="lg-card lg-quiet" role="status">
      <div style={{ display: 'flex', justifyContent: 'center' }}><PlainBadge /></div>
      <h2>{title}</h2>
      <p style={{ margin: 0 }}>{children}</p>
      {action && <div className="lg-actions" style={{ justifyContent: 'center' }}>{action}</div>}
    </div>
  )
}

// ── before joining ─────────────────────────────────────────────────────────────────────────────────────────────

function Join({ avatar, open, onJoin, initialName }) {
  const [name, setName] = useState(() => initialName ?? suggestName())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const check = cleanNickname(name)
  const typed = name.trim() !== ''

  async function submit(e) {
    e.preventDefault()
    if (!check.ok || busy) return
    setBusy(true); setError('')
    const res = await onJoin(check.name)
    setBusy(false)
    if (!res || !res.ok) setError(res?.message || 'Could not join the league. Please try again.')
  }

  return (
    <Shell
      head={<Header badge={<PlainBadge />} title="Weekly league" sub="Earn XP with other students and climb the board. A new week starts every Monday." />}
      rail={<How rules={null} open={open} />}
    >
      <form className="lg-card" onSubmit={submit} noValidate>
        <h2 className="lg-h2">Pick your league name</h2>
        <p className="lg-p">Other students see this name and your buddy on the board. Do not use your real name.</p>
        <div className="lg-me" style={{ marginTop: 14 }}>
          <Avatar avatar={avatar} size={56} />
          <div className="lg-me-text">
            <label className="lg-field" htmlFor="lg-name" style={{ margin: 0 }}>League name</label>
            <input
              id="lg-name" type="text" value={name} onChange={e => setName(e.target.value)} maxLength={40}
              autoComplete="off" autoCapitalize="words" spellCheck="false" aria-invalid={typed && !check.ok ? 'true' : undefined} aria-describedby="lg-name-hint"
            />
          </div>
        </div>
        <p id="lg-name-hint" className={`lg-hint${typed ? (check.ok ? ' good' : ' bad') : ''}`}>
          {!typed ? `Use ${LEAGUE.nameMin} to ${LEAGUE.nameMax} letters, numbers, spaces, - or _.` : check.ok ? `Looks good. Other students will see "${check.name}".` : check.message}
        </p>
        {error && <p className="lg-hint bad" role="alert">{error}</p>}
        <div className="lg-actions">
          <button type="button" className="duo-btn duo-btn-outline" onClick={() => { setName(suggestName()); setError('') }}><Shuffle size={16} aria-hidden="true" /> Suggest a name</button>
          <button type="submit" className="duo-btn duo-btn-green" disabled={!check.ok || busy}>{busy ? 'Joining...' : 'Join the league'}</button>
        </div>
      </form>

      <section className="lg-card" aria-labelledby="lg-see">
        <h2 className="lg-h2" id="lg-see">What other students can see</h2>
        <ul className="lg-list">
          <li>Your league name and your buddy picture</li>
          <li>The XP you earn this week and your place on the board</li>
        </ul>
        <p className="lg-p" style={{ marginTop: 10 }}>
          They never see your real name, your email, your scores or your answers. You can leave at any time and your league name is deleted.
          {' '}<Link to="/privacy" style={{ color: 'var(--blueT)', fontWeight: 800 }}>Read the privacy page</Link>.
        </p>
      </section>
    </Shell>
  )
}

/** How the league works, in the numbers the server uses (`rules` is the server's; before joining the defaults are the same ones). */
function How({ rules, open }) {
  const r = rules || { size: LEAGUE.groupSize, promoteMax: LEAGUE.promoteMax, demoteMax: LEAGUE.demoteMax, minToMove: LEAGUE.minToMove, perTier: LEAGUE.perTier }
  return (
    <section className="lg-card" aria-labelledby="lg-how">
      <h2 className="lg-h2" id="lg-how">How it works</h2>
      <ul className="lg-list">
        <li>You earn league XP from lessons and practice tests, the same XP as your level.</li>
        <li>Every board has up to {r.size} students. Everyone starts in Bronze.</li>
        <li>The week ends on Monday. The top of each board moves up (at most {r.promoteMax}, with at least {r.minToMove} XP each) and the bottom {r.demoteMax} move down.</li>
        <li>A new league opens each time {r.perTier} more students join{open > 1 ? `. ${open} leagues are open now.` : '.'}</li>
        <li>After {LEAGUE.restAfter} weeks with no XP you rest: you are off the boards until you earn some XP again.</li>
      </ul>
    </section>
  )
}

// ── on a board ─────────────────────────────────────────────────────────────────────────────────────────────────

function Board({ data, now, onRename, onLeave, onReport, onFriend, tab, onTab, prefill, chat }) {
  const { me, board, week } = data
  const [reporting, setReporting] = useState(null)
  const [person, setPerson] = useState(null)
  const [leaving, setLeaving] = useState(false)
  // when the window closes, focus goes back to the name that opened it; if that name has left the page (a friend was removed
  // or blocked from it), focus goes to the tab instead of falling to the top of the page
  const sheetWas = useRef(false)
  useEffect(() => {
    if (person) { sheetWas.current = true; return }
    if (!sheetWas.current) return
    sheetWas.current = false
    const at = document.activeElement
    if (!at || at === document.body) document.querySelector('.lg-tab.on')?.focus()
  }, [person])
  // Friends are there only when the server says so (docs/sql/friends.sql has been run) and the page can act on them
  // (an answer that only counts the waiting requests, the short one the Today card asks for, has no board to draw)
  const friends = onFriend && friendsReady(data) && Array.isArray(data.friends.board) ? data.friends : null
  // Chat is there only when the server says so as well (docs/sql/chat.sql has been run and the owner has not paused it)
  const withChat = !!friends && !!chat && chatReady(data)
  const onChat = withChat && tab === 'chat'
  const onFriends = !!friends && tab === 'friends'
  // a league board row has no league of its own to show (it is yours); a blocked student's has been left out on purpose
  const open = friends ? p => setPerson('tier' in p ? p : { ...p, tier: me.tier }) : undefined
  const left = Math.max(0, week.endsAt - now)
  const line = placeLine(me, data.open)
  const ToneIcon = TONE_ICON[line.tone]
  const firstUp = board.findIndex(r => r.move === 'up')
  const firstDown = board.findIndex(r => r.move === 'down')

  return (
    <Shell
      panel={friends ? `lg-tab-${onChat ? 'chat' : onFriends ? 'friends' : 'league'}` : undefined}
      head={(
        <>
          <Header badge={<TierBadge tier={me.tier} />} title={`${me.tierName} league`} sub={me.resting ? 'You are resting this week' : `${me.of} ${me.of === 1 ? 'student' : 'students'} on your board`} />
          {friends && <Tabs tab={onChat ? 'chat' : onFriends ? 'friends' : 'league'} onTab={onTab} waiting={friends.requests} chat={withChat ? friends.chat.unread : null} />}
        </>
      )}
      rail={onChat ? <ChatRail view={friends} onSet={chat.set} /> : onFriends ? <FriendsRail view={friends} onFriend={onFriend} onOpen={open} prefill={prefill} /> : (
        <>
          <How rules={data.rules} open={data.open} />
          <NameCard me={me} now={now} onRename={onRename} />
          <button type="button" className="lg-link bad" onClick={() => setLeaving(true)} style={{ alignSelf: 'flex-start' }}>Leave the league</button>
        </>
      )}
    >
      {onChat ? <ChatMain view={friends} pid={chat.pid} onOpen={chat.open} onBack={chat.back} onSet={chat.set} onTab={onTab} onPerson={p => setPerson(p)} onSeen={chat.seen} />
        : onFriends ? <FriendsMain view={friends} onFriend={onFriend} onOpen={open} /> : (
        <>
          <section className="lg-card" aria-label="Your place" data-testid="league-me">
            <div className="lg-me">
              <Avatar avatar={me.avatar} size={56} />
              <div className="lg-me-text">
                <div className="lg-me-rank">{me.resting ? 'Resting' : <>{ordinal(me.rank)} <span>of {me.of}</span></>}</div>
                <div className="lg-p" style={{ fontWeight: 800 }}>{me.nickname}, {me.xp} XP this week</div>
                <span className={`lg-pill ${line.tone}`} data-testid="league-line"><ToneIcon size={14} strokeWidth={3} aria-hidden="true" />{line.text}</span>
              </div>
            </div>
            <p className="lg-clock" style={{ margin: '12px 0 0' }}><Clock size={15} aria-hidden="true" />{timeLeftText(left)} left this week. The week ends on {when(week.endsAt, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}.</p>
            {data.open <= me.tier && !me.resting && <p className="lg-hint">This is the highest league open for now. More leagues open as more students join.</p>}
            {me.lastWeek?.text && <p className="lg-recap" style={{ margin: '10px 0 0' }} data-testid="league-recap"><History size={15} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />{me.lastWeek.text}</p>}
          </section>

          <section className="lg-card" aria-labelledby="lg-board">
            <h2 className="lg-h2" id="lg-board">This week's board</h2>
            {board.length === 0 ? (
              <p className="lg-p">{me.resting ? 'Earn some XP and you will be put on a board.' : 'Nobody is on this board yet.'}</p>
            ) : (
              <ol className="lg-board" data-testid="league-board">
                {board.map((row, i) => (
                  <WithCaption key={row.pid} i={i} firstUp={firstUp} firstDown={firstDown}>
                    <BoardRow row={row} onReport={onReport ? r => setReporting(r) : undefined} onOpen={open} />
                  </WithCaption>
                ))}
              </ol>
            )}
            {board.length > 1 && <p className="lg-hint">{friends ? 'Tap a name to add a friend, block or report. ' : ''}See a rude name, a name that looks like staff, or personal details? Tap the flag next to it to report it.</p>}
          </section>
        </>
      )}

      {person && friends && (
        <PersonSheet
          person={person} view={friends} onFriend={onFriend} onClose={() => setPerson(null)}
          onReport={onReport ? p => { setPerson(null); setReporting(p) } : undefined}
          onMessage={withChat ? p => { setPerson(null); chat.open(p.pid) } : undefined}
        />
      )}
      {reporting && <ReportDialog nickname={reporting.nickname} onClose={() => setReporting(null)} onSend={reason => onReport(reporting.pid, reason)} />}
      {leaving && <LeaveDialog onClose={() => setLeaving(false)} onLeave={onLeave} />}
    </Shell>
  )
}

/** League | Friends | Chat. The count on Friends is how many requests are waiting for an answer, and the count on Chat how many friends wrote to you (`chat` is null when there is no Chat tab). */
function Tabs({ tab, onTab, waiting = 0, chat = null }) {
  const keys = chat === null ? ['league', 'friends'] : ['league', 'friends', 'chat']
  const label = { league: 'League', friends: 'Friends', chat: 'Chat' }
  function onKey(e) {
    const at = keys.indexOf(tab)
    const to = e.key === 'ArrowRight' || e.key === 'ArrowLeft' ? (at + 1) % keys.length : e.key === 'Home' ? 0 : e.key === 'End' ? keys.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    onTab?.(keys[to])
    document.getElementById(`lg-tab-${keys[to]}`)?.focus()
  }
  return (
    <div className="lg-tabs" role="tablist" aria-label="League sections" onKeyDown={onKey}>
      {keys.map(k => (
        <button key={k} type="button" role="tab" id={`lg-tab-${k}`} aria-selected={tab === k} aria-controls="lg-main" tabIndex={tab === k ? 0 : -1} className={`lg-tab${tab === k ? ' on' : ''}`} onClick={() => onTab?.(k)}>
          {label[k]}
          {k === 'friends' && waiting > 0 && <span className="lg-count" aria-label={`, ${waiting} ${waiting === 1 ? 'request' : 'requests'} waiting`}>{waiting}</span>}
          {k === 'chat' && chat > 0 && <span className="lg-count" aria-label={`, ${chat} ${chat === 1 ? 'friend has' : 'friends have'} written to you`}>{chat}</span>}
        </button>
      ))}
    </div>
  )
}

/** A row, with a small caption above the first row of each moving group. */
function WithCaption({ children, i, firstUp, firstDown }) {
  return (
    <>
      {i === firstUp && <li className="lg-zone up" aria-hidden="true"><ArrowUpRight size={13} strokeWidth={3} />Moving up on Monday</li>}
      {i === firstDown && <li className="lg-zone down" aria-hidden="true"><ArrowDownRight size={13} strokeWidth={3} />Moving down on Monday</li>}
      {children}
    </>
  )
}

/** The nickname, and a way to change it once a week. */
function NameCard({ me, now, onRename }) {
  const [name, setName] = useState(me.nickname)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const check = cleanNickname(name)
  const wait = me.renameAt > now
  const free = nameKey(name) === nameKey(me.nickname)             // only capitals or spaces changed: always allowed
  const same = name.trim() === me.nickname

  async function submit(e) {
    e.preventDefault()
    if (!check.ok || busy || same || (wait && !free)) return
    setBusy(true); setError(''); setSaved(false)
    const res = await onRename(check.name)
    setBusy(false)
    if (res && res.ok) setSaved(true)
    else setError(res?.message || 'Could not change the name. Please try again.')
  }

  return (
    <form className="lg-card" onSubmit={submit} noValidate>
      <h2 className="lg-h2">Your league name</h2>
      <label className="lg-sr" htmlFor="lg-rename">League name</label>
      <input id="lg-rename" type="text" value={name} onChange={e => { setName(e.target.value); setSaved(false); setError('') }} maxLength={40}
        autoComplete="off" autoCapitalize="words" spellCheck="false" aria-describedby="lg-rename-hint" />
      <p id="lg-rename-hint" className={`lg-hint${!same && !check.ok ? ' bad' : saved ? ' good' : ''}`}>
        {saved ? 'Saved.'
          : !same && !check.ok ? check.message
          : wait ? `You can pick a different name again on ${when(me.renameAt, { weekday: 'long', day: 'numeric', month: 'long' })}.`
          : `You can change it once a week.`}
      </p>
      {error && <p className="lg-hint bad" role="alert">{error}</p>}
      <div className="lg-actions">
        <button type="submit" className="duo-btn duo-btn-outline" disabled={!check.ok || busy || same || (wait && !free)}>{busy ? 'Saving...' : 'Save name'}</button>
      </div>
    </form>
  )
}
