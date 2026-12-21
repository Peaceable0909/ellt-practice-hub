import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { levelFor, totalXp } from '../../lib/game'
import { decideLevelUp, readSeen, writeSeen } from '../../lib/levelUp'
import { deviceStorage } from './parts'

// The message itself is only needed on the day a level is reached, so it is fetched then and not with the rest of the app.
const LevelUpDialog = lazy(() => import('./LevelUpDialog'))

const DELAY_MS = 900     // lets the result screen that earned the XP land before the message comes up over it

/**
 * Watches the signed-in student's level and, when it goes up, says so once (src/lib/levelUp.js has the rules).
 * `ready` is true when the first load of their results has finished: before that the level is not known, and a half-loaded list must
 * never be mistaken for "level 1" or for a level-up. Draws nothing until there is something to say.
 */
export default function LevelUp({ userId, results, ready, avatar }) {
  const level = useMemo(() => levelFor(totalXp(results)).level, [results])
  const [shown, setShown] = useState(null)             // { from, to } while the message is on screen
  const open = shown !== null

  useEffect(() => {
    if (!ready || !userId || open) return undefined
    const storage = deviceStorage()
    const seen = readSeen(storage, userId)
    const d = decideLevelUp(seen, level)
    if (!d.celebrate) {
      if (d.seen !== seen) writeSeen(storage, userId, d.seen)       // the first look on this device: remember where the student is
      return undefined
    }
    const timer = setTimeout(() => { writeSeen(storage, userId, d.seen); setShown(d.celebrate) }, DELAY_MS)
    return () => clearTimeout(timer)
  }, [ready, userId, level, open])

  if (!shown) return null
  return (
    <Suspense fallback={null}>
      <LevelUpDialog from={shown.from} to={shown.to} avatar={avatar} onClose={() => setShown(null)} />
    </Suspense>
  )
}
