import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Zap } from 'lucide-react'
import { saveResult } from '../../lib/supabase'
import { DAILY5_PREFIX, xpForRow, perfectXp } from '../../lib/game'
import { PER_DAY, dailyStreak, playedDays, prettyDate } from '../../lib/daily5Days'
import { quietCard } from '../PlanBits'
import Daily5Result from './Daily5Result'
import AdSlot from './AdSlot'

// The quiz carries the whole question bank, so it is fetched only when someone starts it
const Daily5Quiz = lazy(() => import('./Daily5Quiz'))

// What a saved row says about how the day went. `answers` comes back from the database as an object (or, in older rows, text).
function outcomeOf(row) {
  let a = row?.answers
  if (typeof a === 'string') { try { a = JSON.parse(a) } catch { a = null } }
  const ok = Array.isArray(a?.ok) && a.ok.length === PER_DAY && a.ok.every(v => typeof v === 'boolean')
    ? a.ok
    : Array.from({ length: PER_DAY }, (_, i) => i < Math.max(0, Math.min(PER_DAY, Number(row?.score) || 0)))
  return { ok, ids: Array.isArray(a?.ids) ? a.ids.filter(x => typeof x === 'string') : [] }
}

/**
 * The Daily 5 on the Today screen. Not played yet: a card that starts it. Playing: the quiz. Played: the result.
 * Finishing saves one result row (src/lib/daily5.js resultRow), which is what gives XP and the streak.
 */
export default function Daily5Card({ todayKey, results = [], addResult }) {
  const row = useMemo(() => results.find(r => r?.test_id === `${DAILY5_PREFIX}${todayKey}`) || null, [results, todayKey])
  const [playing, setPlaying] = useState(false)
  const [fresh, setFresh] = useState(null)              // the result of a quiz finished in this visit
  const [saveState, setSaveState] = useState(null)      // null, 'saving', 'saved' or 'failed'
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const outcome = fresh ? { ok: fresh.row.answers.ok, ids: fresh.row.answers.ids } : row ? outcomeOf(row) : null
  const played = !!outcome
  const streak = useMemo(() => {
    if (!played) return 0
    const days = playedDays(results)
    days.add(todayKey)
    return dailyStreak(days, todayKey)
  }, [results, todayKey, played])

  async function save(r) {
    setSaveState('saving')
    let saved = false
    try { saved = await saveResult(r) } catch { saved = false }
    if (saved) addResult?.(r)
    if (alive.current) setSaveState(saved ? 'saved' : 'failed')
  }

  function finish({ row: finished }) {
    setPlaying(false)
    setFresh({ row: finished })
    save(finished)
  }

  const wrap = { ...quietCard, padding: 16 }

  if (outcome) {
    const xp = xpForRow(fresh?.row || row)
    return (
      <section aria-label="Daily 5" style={wrap}>
        <Daily5Result compact dateKey={todayKey} ok={outcome.ok} ids={outcome.ids} streak={streak} xp={xp} celebrate={!!fresh}
          shareUrl={`${window.location.origin}/play`} saveState={fresh ? saveState : null} onRetry={() => fresh && save(fresh.row)}>
          <AdSlot />
          <div style={{ marginTop: 14, fontSize: 12, fontWeight: 700, color: 'var(--textM)', textAlign: 'center' }}>A new Daily 5 opens at midnight.</div>
        </Daily5Result>
      </section>
    )
  }

  if (playing) {
    return (
      <section aria-label="Daily 5" style={wrap}>
        <Suspense fallback={<div style={{ padding: 24, textAlign: 'center', fontSize: 14, fontWeight: 700, color: 'var(--textM)' }}>Getting today's five…</div>}>
          <Daily5Quiz dateKey={todayKey} onFinish={finish} onQuit={() => setPlaying(false)} />
        </Suspense>
      </section>
    )
  }

  return (
    <button type="button" onClick={() => setPlaying(true)} aria-label={`Play the Daily 5 for ${prettyDate(todayKey)}. Up to ${perfectXp('daily5')} XP`}
      style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%', textAlign: 'left', fontFamily: 'inherit', color: '#fff', cursor: 'pointer', padding: '16px 18px', borderRadius: 18,
        background: 'linear-gradient(135deg, #a15f00 0%, #8a5100 100%)', border: '2px solid #7a4800', borderBottom: '5px solid #5e3700', boxShadow: 'var(--shadow)' }}>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 11, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.9px', marginBottom: 4 }}>Daily 5 · {prettyDate(todayKey)}</span>
        <span style={{ display: 'block', fontSize: 18, fontWeight: 900, lineHeight: 1.25 }}>Five quick questions, about two minutes</span>
        <span style={{ display: 'block', fontSize: 13, fontWeight: 700, marginTop: 4, opacity: 0.95 }}>Same five for every student today. Up to {perfectXp('daily5')} XP, and it keeps your streak.</span>
      </span>
      <span aria-hidden="true" style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(255,255,255,0.22)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        <Zap size={24} fill="#fff" color="#fff" />
      </span>
    </button>
  )
}
