import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Zap, Target, Check } from 'lucide-react'
import Avatar from '../Avatar'
import XpGuide from './XpGuide'
import WeekGoal from './WeekGoal'
import { GOAL_CHOICES, GOAL_LABELS, DEFAULT_GOAL, gameSummary, xpToReach } from '../../lib/game'
import { nextUnlock } from '../../lib/avatar'
import { quietCard } from '../PlanBits'
import { deviceStorage } from './parts'

// Level, XP and the daily goal. Everything is worked out from the results the student already has (src/lib/game.js).

const GOAL_KEY = 'ellt-goal'

function savedGoal() {
  try {
    const n = Number(deviceStorage()?.getItem(GOAL_KEY))
    return GOAL_CHOICES.includes(n) ? n : DEFAULT_GOAL
  } catch { return DEFAULT_GOAL }
}

export default function LevelCard({ results = [], todayKey, showGoal = true, avatar }) {
  const [goal, setGoal] = useState(savedGoal)
  const tz = -new Date().getTimezoneOffset()      // minutes east of UTC, the same convention the rules use
  const g = useMemo(() => gameSummary(results, { todayKey, tz, goal }), [results, todayKey, tz, goal])
  const toNext = g.next - g.xp
  const unlock = nextUnlock(g.level)          // what the buddy gets next (every level gives something), or null once it has everything

  function pick(n) {
    setGoal(n)
    try { deviceStorage()?.setItem(GOAL_KEY, String(n)) } catch { /* the choice just will not be remembered */ }
  }

  return (
    <section aria-label="Your level" style={{ ...quietCard, padding: '14px 16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {avatar ? (
          <Link to="/profile" aria-label={`Level ${g.level}. Choose your buddy`} data-testid="level-buddy" style={{ position: 'relative', flexShrink: 0, display: 'block', width: 56, height: 56, textDecoration: 'none' }}>
            <Avatar avatar={avatar} size={56} style={{ border: '3px solid var(--purpleD)' }} />
            <span aria-hidden="true" style={{ position: 'absolute', right: -4, bottom: -4, minWidth: 22, height: 22, padding: '0 5px', borderRadius: 99, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--purple)', border: '2px solid var(--bg2)', color: '#fff', fontWeight: 900, fontSize: 12, lineHeight: 1 }}>{g.level}</span>
          </Link>
        ) : (
          <div aria-hidden="true" style={{ width: 46, height: 46, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--purple)', border: '3px solid var(--purpleD)', color: '#fff', fontWeight: 900, fontSize: 20 }}>{g.level}</div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ fontSize: 16, fontWeight: 900, color: 'var(--text)' }}>Level {g.level} · {g.name}</div>
            <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--purpleT)', display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
              <Zap size={13} fill="currentColor" aria-hidden="true" />{g.xp} XP
            </div>
          </div>
          <div className="xp-bar" style={{ height: 10, marginTop: 7 }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={g.pct} aria-label={`${g.into} of ${g.span} XP towards level ${g.level + 1}`}>
            <div className="xp-bar-fill" style={{ width: `${g.pct}%`, background: 'var(--purple)' }} />
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', marginTop: 5 }}>{toNext} XP to level {g.level + 1}</div>
        </div>
      </div>

      <div className="next-unlock" data-testid="next-unlock">
        {unlock ? (
          <>
            <Avatar avatar={{ ...avatar, [unlock.key]: unlock.id }} size={30} />
            <span><b>Next unlock: {unlock.name}</b> at level {unlock.level}{unlock.level > g.level + 1 ? ` (${xpToReach(unlock.level) - g.xp} XP to go)` : ''}</span>
          </>
        ) : (
          <>
            <Check size={20} strokeWidth={3} color="var(--greenT)" style={{ margin: '0 5px' }} aria-hidden="true" />
            <span><b>Every buddy part is unlocked.</b> Keep your streak going.</span>
          </>
        )}
      </div>

      {showGoal && g.today && (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '2px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 900, color: 'var(--text)' }}>
              {g.today.done ? <Check size={15} color="var(--green)" strokeWidth={3} aria-hidden="true" /> : <Target size={15} color="var(--textM)" aria-hidden="true" />}
              {g.today.done ? 'Daily goal reached' : "Today's goal"}
            </div>
            <div role="group" aria-label="Daily goal size" style={{ display: 'flex', gap: 5 }}>
              {GOAL_CHOICES.map(n => {
                const on = n === goal
                return (
                  <button key={n} type="button" onClick={() => pick(n)} aria-pressed={on} title={`${GOAL_LABELS[n]}: ${n} XP a day`}
                    style={{ minHeight: 40, padding: '0 10px', borderRadius: 99, fontFamily: 'Nunito, sans-serif', fontSize: 12, fontWeight: 800, cursor: 'pointer',
                      border: `2px solid ${on ? 'var(--green)' : 'var(--border)'}`, background: on ? 'var(--greenBg)' : 'var(--bg2)', color: on ? 'var(--greenT)' : 'var(--textM)' }}>
                    {GOAL_LABELS[n]} {n}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="xp-bar" style={{ height: 10 }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={g.today.pct} aria-label={`${g.today.xp} of ${g.today.goal} XP today`}>
            <div className="xp-bar-fill" style={{ width: `${g.today.pct}%`, background: g.today.done ? 'var(--green)' : 'var(--amber)' }} />
          </div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', marginTop: 5 }}>
            {g.today.done ? `${g.today.xp} XP today. Anything more is a bonus.` : `${g.today.xp} of ${g.today.goal} XP today. Every practice test and the Daily 5 add to it.`}
          </div>
        </div>
      )}

      {showGoal && <WeekGoal results={results} todayKey={todayKey} />}

      <XpGuide level={g.level} avatar={avatar} />
    </section>
  )
}
