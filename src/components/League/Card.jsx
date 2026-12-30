// The weekly league on Today (docs/LEAGUE.md): an invitation for someone who has not joined, and a short status for someone who has.
// It shows nothing while it is loading, when the league is not open yet, or when the server cannot be reached: a card that only says
// "something went wrong" would be noise on the page a student opens first.
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { CARD_TTL_MS, isMember, useLeague } from '../../lib/leagueApi'
import { ordinal, timeLeftText } from '../../lib/league'
import { waitingMessages, waitingRequests } from '../../lib/friends'
import { PlainBadge, TierBadge } from './parts'

/**
 * `engaged` is whether the student has done something worth comparing (a result or a lesson): before that the league would only be
 * a question they cannot answer yet, and the server is not asked at all.
 */
export default function LeagueCard({ userId, avatar, engaged = true }) {
  const league = useLeague(engaged ? userId : null, avatar, { compact: true, maxAge: CARD_TTL_MS })
  return <LeagueCardView status={league.status} data={league.data} now={Date.now() + league.skew} />
}

/** `now` is the time the week is counted against: the server's clock (the card passes Date.now() plus the skew the hook measured). */
export function LeagueCardView({ status, data, now = Date.now() }) {
  if (status !== 'ready' || !data) return null
  if (data.removed) return null
  if (!isMember(data)) {
    return (
      <Link to="/league" className="lg-card lg-today" data-testid="league-card">
        <PlainBadge small />
        <div className="lg-today-text">
          <div className="lg-today-title">Weekly league</div>
          <div className="lg-today-line">Join other students and climb the board with the XP you earn.</div>
        </div>
        <ChevronRight size={20} color="var(--textM)" aria-hidden="true" />
      </Link>
    )
  }
  const { me, week } = data
  const left = week ? timeLeftText(Math.max(0, week.endsAt - now)) : ''
  const line = me.resting
    ? 'Resting. Earn some XP to get back on a board.'
    : `${ordinal(me.rank)} of ${me.of}, ${me.xp} XP${left ? `, ${left} left` : ''}`
  // someone asked to be a friend, or a friend wrote to you: the card says so and opens that tab (a request first, because it is waiting for an answer)
  const waiting = waitingRequests(data)
  const wrote = waitingMessages(data)
  return (
    <Link to={waiting > 0 ? '/league?tab=friends' : wrote > 0 ? '/league?tab=chat' : '/league'} className="lg-card lg-today" data-testid="league-card">
      <TierBadge tier={me.tier} small />
      <div className="lg-today-text">
        <div className="lg-today-title">{me.tierName} league</div>
        <div className="lg-today-line">{line}</div>
        {waiting > 0 && <div className="lg-today-ask" data-testid="league-card-requests"><span className="lg-count" aria-hidden="true">{waiting}</span>{waiting === 1 ? 'friend request is waiting' : 'friend requests are waiting'}</div>}
        {wrote > 0 && <div className="lg-today-ask" data-testid="league-card-messages"><span className="lg-count" aria-hidden="true">{wrote}</span>{wrote === 1 ? 'friend has written to you' : 'friends have written to you'}</div>}
      </div>
      <ChevronRight size={20} color="var(--textM)" aria-hidden="true" />
    </Link>
  )
}
