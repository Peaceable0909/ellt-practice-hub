import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { levelFor, totalXp, weekGoal } from '../../lib/game'
import { decideLevelUp, readSeen, writeSeen } from '../../lib/levelUp'
import { cheerSnapshot, cheersBetween } from '../../lib/cheers'
import { readWeekGoal } from '../../lib/weekGoalChoice'
import { deviceStorage } from './parts'

// The messages are only needed on the day something happens, so they are fetched then and not with the rest of the app.
const LevelUpDialog = lazy(() => import('./LevelUpDialog'))
const BadgeDialog = lazy(() => import('./BadgeDialog'))
const WeekDialog = lazy(() => import('./WeekDialog'))

const DELAY_MS = 900     // lets the result screen that earned it land before the message comes up over it

/**
 * Watches the signed-in student's results and says so when something worth a cheer happens: the level goes up, an achievement is
 * earned, or the weekly goal is reached. One message at a time, in that order, so two things at once never sit on top of each other.
 *
 * `ready` is true when the first load of their results has finished. Before that nothing is known, so a half-loaded list must never
 * be mistaken for "level 1" or for a first achievement; and what the student already has when it finishes is not news.
 *  - The level is remembered on the device, one number per account (src/lib/levelUp.js), so it is said once even after a reload.
 *  - Achievements and the weekly goal are compared with what the student had a moment ago (src/lib/cheers.js): nothing is stored.
 * Draws nothing until there is something to say.
 */
export default function Celebrate({ userId, results, ready, avatar, todayKey }) {
  const tz = -new Date().getTimezoneOffset()      // minutes east of UTC, the same convention the rules use
  const level = useMemo(() => levelFor(totalXp(results)).level, [results])
  const snapshot = useMemo(() => cheerSnapshot(results, { todayKey, tz, target: readWeekGoal(deviceStorage()) }), [results, todayKey, tz])
  const [queue, setQueue] = useState([])               // what is waiting to be said
  const [shown, setShown] = useState(null)             // what is on screen
  const before = useRef(null)                          // { userId, snapshot }: what the student had when we last looked

  // The level goes first. A level cheered once is never cheered again on this device, even after a reload.
  useEffect(() => {
    if (!ready || !userId) return
    const storage = deviceStorage()
    const seen = readSeen(storage, userId)
    const d = decideLevelUp(seen, level)
    if (d.seen !== seen) writeSeen(storage, userId, d.seen)       // the first look on this device: remember where the student is
    if (d.celebrate) setQueue(q => [...q, { kind: 'level', ...d.celebrate }])
  }, [ready, userId, level])

  // Then what is new since the last look: achievements, and the weekly goal.
  useEffect(() => {
    if (!ready || !userId) { before.current = null; return }
    const prev = before.current
    before.current = { userId, snapshot }
    if (!prev || prev.userId !== userId) return                    // the first look: what the student already has is not news
    const c = cheersBetween(prev.snapshot, snapshot)
    const items = []
    if (c.badges.length) items.push({ kind: 'badges', ids: c.badges })
    if (c.week) {
      const w = weekGoal(results, todayKey, tz, readWeekGoal(deviceStorage()))
      items.push({ kind: 'week', ...c.week, days: w ? w.days : [] })
    }
    if (items.length) setQueue(q => [...q, ...items])
  }, [ready, userId, snapshot])

  // One message at a time, a moment after whatever earned it.
  useEffect(() => {
    if (shown || queue.length === 0) return undefined
    const timer = setTimeout(() => { setShown(queue[0]); setQueue(q => q.slice(1)) }, DELAY_MS)
    return () => clearTimeout(timer)
  }, [queue, shown])

  const close = useCallback(() => setShown(null), [])
  if (!shown) return null
  return (
    <Suspense fallback={null}>
      {shown.kind === 'level' && <LevelUpDialog from={shown.from} to={shown.to} avatar={avatar} onClose={close} />}
      {shown.kind === 'badges' && <BadgeDialog ids={shown.ids} onClose={close} />}
      {shown.kind === 'week' && <WeekDialog week={shown} onClose={close} />}
    </Suspense>
  )
}
