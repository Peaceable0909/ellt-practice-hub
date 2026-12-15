// Summaries of the DET practice rows stored in ellt_test_results (test_id "det:<type>:<session>").
import { isDETResult } from '../skillStats.js'

export function parseAnswers(a) {
  if (!a) return null
  if (typeof a === 'string') { try { return JSON.parse(a) } catch { return null } }
  return a
}

export const typeOfResult = r => (/^det:([a-z-]+):/.exec(r.test_id || '') || [])[1] || null
const sessionOf = r => String((r.test_id || '').split(':')[2] || '').split('-')[0]

/** Per question type: how many sessions, average percent correct, average AI-estimated DET score. */
export function detStats(results = []) {
  const byType = {}
  const sessions = new Set()
  let last = 0
  for (const r of results) {
    if (!isDETResult(r)) continue
    sessions.add(sessionOf(r))
    const when = r.completed_at ? new Date(r.completed_at).getTime() : 0
    if (when > last) last = when
    const t = typeOfResult(r)
    if (!t) continue
    const s = (byType[t] ||= { n: 0, pcts: [], det: [] })
    s.n++
    if (r.total > 0) s.pcts.push(r.score / r.total)
    const a = parseAnswers(r.answers)
    if (a?.detScore) s.det.push(a.detScore)
  }
  for (const s of Object.values(byType)) {
    s.avgPct = s.pcts.length ? Math.round((s.pcts.reduce((a, b) => a + b, 0) / s.pcts.length) * 100) : null
    s.avgDet = s.det.length ? Math.round(s.det.reduce((a, b) => a + b, 0) / s.det.length / 5) * 5 : null
  }
  return { byType, sessions: sessions.size, last: last || null }
}
