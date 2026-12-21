import { useMemo, useState } from 'react'
import { CalendarDays, Check } from 'lucide-react'
import { WEEK_GOAL_CHOICES, WEEK_GOAL_LABELS, weekGoal } from '../../lib/game'
import { readWeekGoal, writeWeekGoal } from '../../lib/weekGoalChoice'
import { deviceStorage } from './parts'

// "This week": seven dots, one for each day of the week (Monday first), filled when the student practised that day, and a goal of
// 3, 5 or 7 days. The days are worked out from the results the student already has (weekGoal in src/lib/game.js); only the size
// of the goal is kept, on the device (src/lib/weekGoalChoice.js).

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

function sentence(w) {
  if (w.done) return `${plural(w.active, 'day', 'days')} so far. You reached your goal. Any more days are a bonus.`
  if (!w.reachable) return `${plural(w.active, 'day', 'days')} so far. There are not enough days left for this goal. A new week starts on Monday.`
  return `${plural(w.active, 'day', 'days')} so far. ${plural(w.need, 'more day', 'more days')} to reach your goal.`
}

export default function WeekGoal({ results = [], todayKey }) {
  const [target, setTarget] = useState(() => readWeekGoal(deviceStorage()))
  const tz = -new Date().getTimezoneOffset()      // minutes east of UTC, the same convention the rules use
  const w = useMemo(() => weekGoal(results, todayKey, tz, target), [results, todayKey, tz, target])
  if (!w) return null

  function pick(n) {
    setTarget(n)
    writeWeekGoal(deviceStorage(), n)          // when the browser will not keep it, the choice just lasts until the page is closed
  }

  return (
    <div className="week-goal" data-testid="week-goal">
      <div className="week-goal-head">
        <div className="week-goal-title">
          {w.done ? <Check size={15} color="var(--green)" strokeWidth={3} aria-hidden="true" /> : <CalendarDays size={15} color="var(--textM)" aria-hidden="true" />}
          {w.done ? 'Weekly goal reached' : 'This week'}
        </div>
        <div role="group" aria-label="Weekly goal size" className="week-goal-choices">
          {WEEK_GOAL_CHOICES.map(n => (
            <button key={n} type="button" onClick={() => pick(n)} aria-pressed={n === w.goal} title={`${WEEK_GOAL_LABELS[n]}: ${n} days a week`}
              className={`week-goal-chip${n === w.goal ? ' on' : ''}`}>
              {n} days
            </button>
          ))}
        </div>
      </div>

      <ol className="week-days" aria-label={`This week: ${w.active} of ${w.goal} days practised`}>
        {w.days.map(d => (
          <li key={d.key} className={`${d.active ? 'on' : ''}${d.today ? ' today' : ''}${d.future ? ' future' : ''}`.trim()}
            aria-label={`${d.name}${d.today ? ', today' : ''}: ${d.active ? 'practised' : d.future ? 'still to come' : 'no practice'}`}>
            <span aria-hidden="true">{d.active ? <Check size={16} strokeWidth={4} /> : d.letter}</span>
          </li>
        ))}
      </ol>

      <div className="week-goal-text" data-testid="week-goal-text">{sentence(w)}</div>
    </div>
  )
}
