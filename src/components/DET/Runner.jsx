// Runs one DET practice session: builds the playlist, walks through the items, saves one result
// row per question type, then shows the summary.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, RotateCcw, Check, AlertTriangle } from 'lucide-react'
import Confetti from '../Confetti'
import { sfx } from '../../lib/feedback'
import { saveResult } from '../../lib/supabase'
import { buildPlaylist, typeById, markSeen, SKILL_META } from '../../lib/det/types'
import { pct as pctOf } from '../../lib/det/text'
import { CEFR_FOR } from '../../lib/det/feedback'
import { Btn, Note, Spinner, panel, ScorePill } from './parts'
import ReadComplete from './items/ReadComplete'
import ReadSelect from './items/ReadSelect'
import FillBlank from './items/FillBlank'
import ListenType from './items/ListenType'
import InteractiveReading from './items/InteractiveReading'
import InteractiveListening from './items/InteractiveListening'
import ReadAloud from './items/ReadAloud'
import WritingTask from './items/WritingTask'
import SpeakingTask from './items/SpeakingTask'

const ITEM_FOR = {
  'read-complete': ReadComplete, 'read-select': ReadSelect, 'fill-blanks': FillBlank, 'listen-type': ListenType,
  'interactive-reading': InteractiveReading, 'interactive-listening': InteractiveListening, 'read-aloud': ReadAloud,
  'photo-write': WritingTask, 'interactive-writing': WritingTask, 'writing-sample': WritingTask,
  'photo-speak': SpeakingTask, 'read-speak': SpeakingTask, 'listen-speak': SpeakingTask, 'speaking-sample': SpeakingTask,
}

const itemIds = s => (s.type === 'read-select' ? s.item.words.map(w => w.id) : [s.item.id])

/** One result row per question type (AI-graded types: one per answer). Unscored outcomes are left out. */
export function buildRows(done, tag) {
  const rows = []
  const groups = new Map()
  done.forEach(d => { if (!groups.has(d.type)) groups.set(d.type, []); groups.get(d.type).push(d) })
  for (const [type, list] of groups) {
    const meta = typeById(type)
    const scored = list.filter(d => !d.outcome.unscored)
    if (meta.ai === true) {
      scored.forEach((d, k) => {
        const p = d.outcome.ai
        rows.push({
          skill: meta.skill, test_id: `det:${type}:${tag}${k ? '-' + k : ''}`, test_title: `DET · ${meta.title}`,
          answers: { det: true, type, detScore: p.score, level: p.level || CEFR_FOR(p.score), items: [d.item.id], typed: !!d.outcome.typed },
          feedback: d.outcome.raw || null,
        })
      })
    } else if (scored.length) {
      const score = Math.round(scored.reduce((s, d) => s + d.outcome.score, 0))
      const total = Math.round(scored.reduce((s, d) => s + d.outcome.total, 0))
      if (total > 0) {
        rows.push({
          skill: meta.skill, test_id: `det:${type}:${tag}`, test_title: `DET · ${meta.title}`, score, total,
          answers: { det: true, type, items: scored.flatMap(d => itemIds(d)) },
        })
      }
    }
    list.forEach((d, k) => {
      const s = d.outcome.extra?.summary
      if (s?.parsed?.score) {
        rows.push({
          skill: 'writing', test_id: `det:summarize:${tag}${k ? '-' + k : ''}`, test_title: 'DET · Summarize the Conversation',
          answers: { det: true, type: 'summarize', detScore: s.parsed.score, level: s.parsed.level || CEFR_FOR(s.parsed.score), items: [d.item.id] },
          feedback: s.raw || null,
        })
      }
    })
  }
  return rows
}

export default function Runner({ typeId, setIndex, addResult, onExit }) {
  const quick = typeId === 'quick'
  const [attempt, setAttempt] = useState(0)
  const [steps, setSteps] = useState(null)
  const [loadError, setLoadError] = useState(false)
  const [i, setI] = useState(0)
  const [intro, setIntro] = useState(quick)
  const [done, setDone] = useState([])
  const [finished, setFinished] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)
  const [save, setSave] = useState({ state: 'idle', pending: [] })
  const [confetti, setConfetti] = useState(false)
  const tag = useRef(Date.now().toString(36))

  useEffect(() => {
    let alive = true
    setSteps(null); setLoadError(false); setI(0); setDone([]); setFinished(false); setIntro(quick)
    setSave({ state: 'idle', pending: [] }); setConfirmExit(false)
    tag.current = Date.now().toString(36)
    buildPlaylist(typeId, { setIndex: attempt === 0 ? setIndex : null })
      .then(s => { if (alive) setSteps(s) })
      .catch(() => { if (alive) setLoadError(true) })
    return () => { alive = false }
  }, [typeId, setIndex, attempt, quick])

  useEffect(() => { window.scrollTo(0, 0) }, [i, finished, intro])

  const persist = useCallback(async rows => {
    if (!rows.length) { setSave({ state: 'idle', pending: [] }); return }
    setSave({ state: 'saving', pending: [] })
    const failed = []
    for (const row of rows) {
      let ok = false
      try { ok = await saveResult(row) } catch { ok = false }
      if (ok) addResult(row); else failed.push(row)
    }
    setSave({ state: failed.length ? 'error' : 'saved', pending: failed })
  }, [addResult])

  const complete = useCallback(list => {
    const seenByType = {}
    list.forEach(d => { (seenByType[d.type] ||= []).push(...itemIds(d)) })
    Object.entries(seenByType).forEach(([t, ids]) => markSeen(t, ids))
    const rows = buildRows(list, tag.current)
    setFinished(true)
    const pctVals = rows.filter(r => r.total).map(r => r.score / r.total)
    const strong = pctVals.length > 0 && pctVals.reduce((a, b) => a + b, 0) / pctVals.length >= 0.8
    if (strong) setConfetti(true)
    sfx(strong ? 'win' : 'complete')
    persist(rows)
  }, [persist])

  const handleDone = outcome => {
    const list = [...done, { ...steps[i], outcome }]
    setDone(list)
    if (i + 1 < steps.length) setI(i + 1)
    else complete(list)
  }

  // Leaving early still saves what was finished
  const leave = () => {
    if (done.length && !finished) {
      const rows = buildRows(done, tag.current)
      rows.forEach(async row => { try { if (await saveResult(row)) addResult(row) } catch { /* nothing to do on the way out */ } })
      const seenByType = {}
      done.forEach(d => { (seenByType[d.type] ||= []).push(...itemIds(d)) })
      Object.entries(seenByType).forEach(([t, ids]) => markSeen(t, ids))
    }
    onExit()
  }

  const title = quick ? 'Quick Check' : typeById(typeId)?.title

  // ---- chrome: back link and progress -------------------------------------------------------------
  const topBar = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
      <button type="button" onClick={() => (done.length && !finished ? setConfirmExit(true) : leave())} style={{ display: 'inline-flex', alignItems: 'center', gap: 2, minHeight: 40, padding: '0 8px 0 2px', border: 'none', background: 'transparent', color: 'var(--textM)', fontWeight: 800, fontSize: 13, fontFamily: 'Nunito, sans-serif', cursor: 'pointer' }}>
        <ChevronLeft size={18} /> {finished ? 'DET' : 'Exit'}
      </button>
      {steps && steps.length > 1 && !finished && (
        <div className="xp-bar" style={{ flex: 1, height: 12 }} role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={i} aria-label="Session progress">
          <div className="xp-bar-fill" style={{ width: `${(i / steps.length) * 100}%`, background: 'var(--green)' }} />
        </div>
      )}
      {steps && steps.length > 1 && !finished && <span style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', whiteSpace: 'nowrap' }}>{i + 1} / {steps.length}</span>}
      {(!steps || steps.length <= 1 || finished) && <div style={{ flex: 1, fontSize: 13, fontWeight: 900, color: 'var(--textM)', textAlign: 'right' }}>{title}</div>}
    </div>
  )

  if (loadError) {
    return (
      <div className="det-wrap">
        {topBar}
        <Note tone="warn">We could not load these questions. Check your connection and try again.</Note>
        <div style={{ marginTop: 14 }}><Btn onClick={() => setAttempt(a => a + 1)}><RotateCcw size={15} /> Try again</Btn></div>
      </div>
    )
  }
  if (!steps) return <div className="det-wrap">{topBar}<Spinner label="Getting your questions ready…" /></div>

  if (confirmExit) {
    return (
      <div className="det-wrap">
        <div style={{ ...panel, marginTop: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 17, fontWeight: 900 }}>Leave this session?</div>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.6 }}>
            The {done.length === 1 ? 'question' : `${done.length} questions`} you finished will be saved. The one you are on will not.
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Btn onClick={() => setConfirmExit(false)}>Keep going</Btn>
            <Btn kind="outline" onClick={leave}>Leave and save</Btn>
          </div>
        </div>
      </div>
    )
  }

  if (finished) {
    return (
      <div className="det-wrap">
        <Confetti active={confetti} onDone={() => setConfetti(false)} />
        {topBar}
        <Summary done={done} quick={quick} save={save} onRetrySave={() => persist(save.pending)} onAgain={() => setAttempt(a => a + 1)} onExit={onExit} />
      </div>
    )
  }

  if (intro) return <div className="det-wrap">{topBar}<QuickIntro steps={steps} onStart={() => setIntro(false)} /></div>

  const step = steps[i]
  const Item = ITEM_FOR[step.type]
  const sameType = steps.filter(s => s.type === step.type)
  const index = steps.slice(0, i).filter(s => s.type === step.type).length
  return (
    <div className="det-wrap">
      {topBar}
      <Item key={`${attempt}-${i}`} item={step.item} meta={typeById(step.type)} index={index} count={sameType.length} last={i === steps.length - 1} onDone={handleDone} />
    </div>
  )
}

// ---- Quick Check intro ---------------------------------------------------------------------------

function QuickIntro({ steps, onStart }) {
  const order = [...new Set(steps.map(s => s.type))]
  return (
    <div className="anim-fadeUp">
      <h2 style={{ fontSize: 22, fontWeight: 900, marginBottom: 6 }}>Quick Check</h2>
      <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.65, marginBottom: 16 }}>
        A short mix of the reading and listening question types, marked instantly. About 12 minutes. Use headphones or turn your sound up.
      </p>
      <div style={{ ...panel, display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
        {order.map((t, k) => {
          const meta = typeById(t)
          const n = steps.filter(s => s.type === t).length
          return (
            <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ width: 26, height: 26, borderRadius: 8, background: SKILL_META[meta.skill].bg, color: SKILL_META[meta.skill].text, fontSize: 12, fontWeight: 900, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{k + 1}</span>
              <span style={{ fontWeight: 800, fontSize: 15 }}>{meta.title}</span>
              <span style={{ marginLeft: 'auto', fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>{t === 'read-select' ? `${steps.find(s => s.type === t).item.words.length} words` : n > 1 ? `${n} questions` : '1 question'}</span>
            </div>
          )
        })}
      </div>
      <Btn onClick={onStart}>Start</Btn>
    </div>
  )
}

// ---- Summary -----------------------------------------------------------------------------------

function Summary({ done, quick, save, onRetrySave, onAgain, onExit }) {
  const types = [...new Set(done.map(d => d.type))]
  const lines = types.map(t => {
    const meta = typeById(t)
    const list = done.filter(d => d.type === t && !d.outcome.unscored)
    if (meta.ai === true) {
      const p = list[0]?.outcome.ai
      return { t, meta, ai: p || null }
    }
    const score = list.reduce((s, d) => s + d.outcome.score, 0)
    const total = list.reduce((s, d) => s + d.outcome.total, 0)
    const summary = list.find(d => d.outcome.extra?.summary)?.outcome.extra.summary.parsed
    return { t, meta, score, total, pct: total ? pctOf(score, total) : null, summary }
  })
  const graded = lines.filter(l => l.pct != null)
  const overall = graded.length ? Math.round(graded.reduce((s, l) => s + l.pct, 0) / graded.length) : null
  const weakest = graded.length > 1 ? [...graded].sort((a, b) => a.pct - b.pct)[0] : null
  const single = !quick && lines.length === 1 ? lines[0] : null

  return (
    <div className="anim-fadeUp" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ ...panel, textAlign: 'center', padding: '24px 16px' }}>
        <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.8px', marginBottom: 8 }}>{quick ? 'Quick Check complete' : 'Session complete'}</div>
        {overall != null ? (
          <>
            <div className="score-num" style={{ fontSize: 56, fontWeight: 900, lineHeight: 1, color: overall >= 75 ? 'var(--greenT)' : overall >= 50 ? 'var(--amberT)' : 'var(--coralT)' }}>{overall}%</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)', marginTop: 8 }}>{quick ? 'average across the parts below' : `${single?.score != null ? Math.round(single.score) : ''} of ${single?.total ?? ''} correct`}</div>
          </>
        ) : single?.ai ? (
          <ScorePill score={single.ai.score} level={single.ai.level} />
        ) : (
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--textM)' }}>Nothing was scored this time.</div>
        )}
      </div>

      {(quick || lines.length > 1) && (
        <div style={{ ...panel, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {lines.map(l => (
            <div key={l.t}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ width: 8, height: 28, borderRadius: 4, background: SKILL_META[l.meta.skill].color }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: 14 }}>{l.meta.title}</div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{SKILL_META[l.meta.skill].label}</div>
                </div>
                <div style={{ fontWeight: 900, fontSize: 15, color: l.pct == null ? 'var(--textM)' : l.pct >= 75 ? 'var(--greenT)' : l.pct >= 50 ? 'var(--amberT)' : 'var(--coralT)' }}>
                  {l.pct != null ? `${Math.round(l.score)}/${l.total} · ${l.pct}%` : l.ai ? `${l.ai.score} · ${l.ai.level}` : 'not scored'}
                </div>
              </div>
              {l.summary && <div style={{ marginTop: 6, marginLeft: 18, fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>Summary writing: {l.summary.score} / 160 ({l.summary.level})</div>}
            </div>
          ))}
        </div>
      )}
      {single?.summary && !quick && lines.length === 1 && <Note>Your summary scored {single.summary.score} / 160 ({single.summary.level}). It is saved under Writing.</Note>}

      {weakest && weakest.pct < 75 && (
        <Note icon={Check}>Practise <b>{weakest.meta.title}</b> next. It was your lowest part at {weakest.pct}%.</Note>
      )}

      {save.state === 'saving' && <Spinner label="Saving your result…" />}
      {save.state === 'saved' && <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--greenT)', display: 'flex', alignItems: 'center', gap: 6 }}><Check size={15} /> Saved to your DET progress</div>}
      {save.state === 'error' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Note tone="bad" icon={AlertTriangle}>Your result could not be saved. Check your connection and try again.</Note>
          <div><Btn kind="outline" onClick={onRetrySave}>Retry saving</Btn></div>
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Btn onClick={onAgain}><RotateCcw size={15} /> {quick ? 'New Quick Check' : 'Practise again'}</Btn>
        <Btn kind="outline" onClick={onExit}>Back to DET</Btn>
      </div>
      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--textM)', lineHeight: 1.6 }}>
        Scores here are practice results, not official Duolingo English Test scores. For a free official practice test, visit englishtest.duolingo.com.
      </div>
    </div>
  )
}
