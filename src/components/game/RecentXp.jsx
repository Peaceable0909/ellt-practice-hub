import { useMemo } from 'react'
import { Zap } from 'lucide-react'
import { recentXp, dayLabel } from '../../lib/game'
import { quietCard, sectionLabel } from '../PlanBits'

/**
 * "Recent XP" on the Progress screen: the latest results that earned XP, so a student can see where their XP comes from.
 * The list and the numbers come from the same rows and rules as the XP total (recentXp in src/lib/game.js), one line per test.
 */
export default function RecentXp({ results = [], todayKey, limit = 6 }) {
  const tz = -new Date().getTimezoneOffset()
  const list = useMemo(() => recentXp(results, limit), [results, limit])
  return (
    <section aria-label="Recent XP" style={{ ...quietCard, padding: '14px 16px' }}>
      <div style={sectionLabel}>Recent XP</div>
      {list.length === 0 ? (
        <p style={{ margin: '8px 0 0', fontSize: 13, fontWeight: 700, color: 'var(--textM)', lineHeight: 1.5 }}>
          Finish a lesson or a practice and the XP you earn will show here.
        </p>
      ) : (
        <ul className="recent-xp" data-testid="recent-xp">
          {list.map(e => (
            <li key={e.key}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 800, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.title}</span>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>{dayLabel(e.at, todayKey, tz)}</span>
              </span>
              <span style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 14, fontWeight: 900, color: 'var(--purpleT)' }}>
                <Zap size={13} fill="currentColor" aria-hidden="true" />+{e.xp} XP
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
