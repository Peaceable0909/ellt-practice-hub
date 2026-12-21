import { useMemo, useState } from 'react'
import Badge from './Badge'
import { achievements, stillToEarn } from '../../lib/achievements'
import { quietCard, sectionLabel } from '../PlanBits'

// "Achievements" on the Progress screen: what the student has earned, then what is closest to earn. Everything is worked out from the
// results they already have (src/lib/achievements.js). It is for fun: an achievement never opens, skips or costs anything.

const FIRST_SHOWN = 6        // how many of the ones still to earn show before "Show all"

function Row({ b }) {
  return (
    <li data-testid={`ach-${b.id}`} data-earned={b.earned ? 'true' : 'false'}>
      <Badge icon={b.icon} tone={b.tone} earned={b.earned} size={46} />
      <div className="ach-text">
        <b>{b.title}</b>
        <span>{b.earned ? b.done : b.text}</span>
        {b.earned
          ? <span className="ach-state">Earned</span>
          : b.need > 1 && (
            <div className="ach-meter">
              <div className="xp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={b.need} aria-valuenow={b.have} aria-label={`${b.title}: ${b.have} of ${b.need}`}>
                <div className="xp-bar-fill" style={{ width: `${Math.round((b.have / b.need) * 100)}%`, background: 'var(--purple)' }} />
              </div>
              <small>{b.have} of {b.need}</small>
            </div>
          )}
      </div>
    </li>
  )
}

export default function Achievements({ results = [] }) {
  const tz = -new Date().getTimezoneOffset()      // minutes east of UTC, the same convention the rules use
  const a = useMemo(() => achievements(results, { tz }), [results, tz])
  const [all, setAll] = useState(false)
  const earned = a.list.filter(b => b.earned)
  const next = useMemo(() => stillToEarn(a.list), [a])
  const shown = all ? next : next.slice(0, FIRST_SHOWN)
  const pct = Math.round((a.earned / a.total) * 100)

  return (
    <section aria-label="Achievements" style={{ ...quietCard, padding: '14px 16px' }} data-testid="achievements">
      <div className="ach-head">
        <div style={sectionLabel}>Achievements</div>
        <div className="ach-count" data-testid="ach-count">{a.earned} of {a.total}</div>
      </div>
      <div className="xp-bar ach-bar" role="progressbar" aria-valuemin={0} aria-valuemax={a.total} aria-valuenow={a.earned} aria-label={`${a.earned} of ${a.total} achievements earned`}>
        <div className="xp-bar-fill" style={{ width: `${pct}%`, background: 'var(--amber)' }} />
      </div>

      {earned.length === 0 ? (
        <p style={{ margin: '8px 0 0', fontSize: 13, fontWeight: 700, color: 'var(--textM)', lineHeight: 1.5 }}>
          Finish a lesson, a practice or the Daily 5 to earn your first one.
        </p>
      ) : (
        <>
          <h3 className="ach-sub">Earned</h3>
          <ul className="ach-list" data-testid="ach-earned">{earned.map(b => <Row key={b.id} b={b} />)}</ul>
        </>
      )}

      {next.length > 0 && (
        <>
          <h3 className="ach-sub">Still to earn</h3>
          <ul className="ach-list" data-testid="ach-next">{shown.map(b => <Row key={b.id} b={b} />)}</ul>
          {next.length > FIRST_SHOWN && (
            <button type="button" className="ach-more" onClick={() => setAll(v => !v)} aria-expanded={all}>
              {all ? 'Show fewer' : `Show all ${next.length}`}
            </button>
          )}
        </>
      )}
    </section>
  )
}
