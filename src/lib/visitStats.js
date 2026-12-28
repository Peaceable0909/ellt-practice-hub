// The numbers on the Admin "Visits" screen, worked out from the rows of site_visits (docs/VISITS.md). Pure, so a test can hold them.
//
// A row is { day: '2026-12-28', dim, value, views, loads }. "dim" is the kind of count and "value" the group inside it:
//   all      the day's total             page     which page          from     where the visit came from    tag   a label on the link
//   country  where in the world           device   phone, tablet, computer   who    signed in or visitor   app   installed app or browser
// `loads` are whole page loads (someone opening the site or the app), `views` are pages opened, including inside the app after that.
// Days are UTC dates: the counter starts a new day at midnight UTC.
import { visitDay } from './visitRules.js'

export const VISIT_WINDOW = 30
const DAY = 86400000
const num = v => Math.max(0, Math.floor(Number(v) || 0))

/** The last `n` UTC days up to and including the one `now` is in, oldest first. */
export function lastDays(now = Date.now(), n = VISIT_WINDOW) {
  const end = Date.parse(visitDay(now))
  return Array.from({ length: n }, (_, i) => visitDay(end - (n - 1 - i) * DAY))
}

const GROUPS = ['page', 'from', 'tag', 'country', 'device', 'who', 'app']
const LIMITS = { page: 12, from: 10, tag: 10, country: 12, device: 4, who: 3, app: 3 }

/** Sums rows into the screen's numbers. `range` is how many days the lists and the chart cover (7 or 30). */
export function buildVisits(rows, { now = Date.now(), range = VISIT_WINDOW } = {}) {
  const span = range === 7 ? 7 : VISIT_WINDOW
  const month = lastDays(now, VISIT_WINDOW)
  const inMonth = new Set(month)
  const inRange = new Set(month.slice(-span))
  const perDay = new Map(month.map(day => [day, { day, views: 0, loads: 0 }]))
  const groups = Object.fromEntries(GROUPS.map(g => [g, new Map()]))
  let first = ''
  for (const r of Array.isArray(rows) ? rows : []) {
    const day = typeof r?.day === 'string' ? r.day.slice(0, 10) : ''
    if (!inMonth.has(day)) continue
    const views = num(r.views), loads = num(r.loads)
    if (r.dim === 'all') {
      const d = perDay.get(day)
      d.views += views; d.loads += loads
      if (views + loads > 0 && (!first || day < first)) first = day
    } else if (groups[r.dim] && inRange.has(day) && typeof r.value === 'string' && r.value) {
      const m = groups[r.dim]
      const cur = m.get(r.value) || { value: r.value, views: 0, loads: 0 }
      cur.views += views; cur.loads += loads
      m.set(r.value, cur)
    }
  }
  const days = month.map(d => perDay.get(d))
  const total = list => list.reduce((t, d) => ({ views: t.views + d.views, loads: t.loads + d.loads }), { views: 0, loads: 0 })
  const tops = {}
  for (const g of GROUPS) {
    const field = g === 'page' ? 'views' : 'loads'
    tops[g] = [...groups[g].values()].filter(x => x[field] > 0).sort((a, b) => b[field] - a[field] || a.value.localeCompare(b.value)).slice(0, LIMITS[g])
  }
  return {
    range: span,
    days: days.slice(-span),
    today: days[days.length - 1],
    yesterday: days[days.length - 2],
    week: total(days.slice(-7)),
    month: total(days),
    first,
    tops,
  }
}
