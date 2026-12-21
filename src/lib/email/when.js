// Dates and counts in plain words, for emails. Pure, and always in UTC so a message reads the same wherever the server runs.
// Day keys are 'YYYY-MM-DD', the same form src/lib/mentorInsights.js uses.

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const parts = key => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''))
  if (!m) return null
  const t = Date.parse(`${key}T00:00:00Z`)
  if (!Number.isFinite(t)) return null
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]), wd: new Date(t).getUTCDay() }
}

/** 'Monday 14 December', or '' when the key is not a day. */
export function longDay(key) {
  const p = parts(key)
  return p ? `${WEEKDAYS[p.wd]} ${p.d} ${MONTHS[p.m - 1]}` : ''
}

/** '14 to 20 December', or '28 December to 3 January' when the range crosses a month. '' when either end is not a day. */
export function rangeLabel(from, to) {
  const a = parts(from), b = parts(to)
  if (!a || !b) return ''
  return a.m === b.m && a.y === b.y ? `${a.d} to ${b.d} ${MONTHS[b.m - 1]}` : `${a.d} ${MONTHS[a.m - 1]} to ${b.d} ${MONTHS[b.m - 1]}`
}

/** '1 day', '2 days'. */
export const countOf = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** 3 -> 'three', up to twelve; larger numbers stay as digits. Reads better than a digit inside a sentence. */
export const numberWord = n => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] ?? String(n)
