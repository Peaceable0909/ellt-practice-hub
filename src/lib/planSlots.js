// Which sessions a plan day has, and at what time. Pure functions with no browser or network code,
// so the Today screen and the daily reminder email always show the same sessions at the same times.

const pad = n => String(n).padStart(2, '0')
const toMins = hhmm => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0) }
const fromMins = n => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`

/**
 * The sessions of one plan day in time order, with their slot label and time.
 * The afternoon session sits at 13:00 when that falls between the student's morning and
 * evening times, otherwise halfway between them, so the order shown always matches the clock.
 */
export function getDaySlots(dayData, schedule) {
  if (!dayData) return []
  const hhmm = v => (v || '').slice(0, 5)
  const morning = hhmm(schedule?.morning_time) || '09:00'
  const evening = hhmm(schedule?.evening_time) || '19:00'
  const slots = [{ which: 'morning', label: 'Morning', time: morning, session: dayData.morning }]
  if (dayData.noon) {
    const am = toMins(morning), pm = toMins(evening)
    const noon = am < 13 * 60 && 13 * 60 < pm ? 13 * 60 : Math.round((am + pm) / 10) * 5
    slots.push({ which: 'noon', label: 'Afternoon', time: Number.isFinite(noon) ? fromMins(noon) : '13:00', session: dayData.noon })
  }
  slots.push({ which: 'evening', label: 'Evening', time: evening, session: dayData.evening })
  return slots.sort((a, b) => toMins(a.time) - toMins(b.time))   // stable: equal times keep morning, noon, evening
}
