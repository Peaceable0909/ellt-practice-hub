import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Lock, LockKeyhole, Trophy, AlertTriangle, Info } from 'lucide-react'
import { saveResult } from '../../lib/supabase'
import { xpForRow, LEARN_PASS } from '../../lib/game'
import { INDEX, learnSummary, runRow, summarizeRun, challengeSet, reviewSet, fixSet, missedIds } from '../../lib/learn/engine'
import { planFor } from '../../lib/learn/plan'
import { unitAccess } from '../../lib/learn/access'
import { CONCEPTS } from '../../lib/learn/outline'
import { loadUnit } from '../../data/learn'
import { quietCard } from '../PlanBits'
import Player from './Player'
import Result from './Result'

// One screen for the four things a student can play: a lesson, a unit challenge, a spaced review and weak-spot practice.
// The address says which (src/components/learn/index.jsx); src/lib/learn/plan.js decides whether it may open.

const SAVE_TIMEOUT_MS = 15000
const NONE = []

const stampOf = r => { const t = Date.parse(r?.completed_at); return Number.isFinite(t) ? t : 0 }
const latestRow = (rows, testId) => rows.reduce((best, r) => (r?.test_id === testId && (!best || stampOf(r) >= stampOf(best)) ? r : best), null)

/** Saving that gives up after a while, so a weak connection ends in "kept on your device" and not in a spinner that never stops. */
function saveWithTimeout(row) {
  return new Promise(resolve => {
    const timer = setTimeout(() => resolve(false), SAVE_TIMEOUT_MS)
    Promise.resolve().then(() => saveResult(row)).then(
      ok => { clearTimeout(timer); resolve(!!ok) },
      () => { clearTimeout(timer); resolve(false) },
    )
  })
}

/** The text of the units a screen needs, fetched on demand (src/data/learn/index.js). */
function useUnits(ids) {
  const key = ids.join(',')
  const [state, setState] = useState({ key, status: 'loading', units: NONE })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    setState({ key, status: 'loading', units: NONE })
    Promise.all(ids.map(loadUnit)).then(
      units => { if (live) setState({ key, status: units.every(Boolean) ? 'ready' : 'missing', units }) },
      () => { if (live) setState({ key, status: 'error', units: NONE }) },
    )
    return () => { live = false }
  }, [key, tick])
  return { ...state, retry: () => setTick(t => t + 1) }
}

const Page = ({ children }) => <div className="app-container fade-up" style={{ maxWidth: 640 }}>{children}</div>

function Card({ icon: Icon, tone = 'var(--textM)', title, children, actions }) {
  return (
    <Page>
      <section style={{ ...quietCard, padding: 22, textAlign: 'center' }}>
        {Icon && <Icon size={34} color={tone} style={{ display: 'block', margin: '0 auto 10px' }} aria-hidden="true" />}
        <h1 style={{ fontSize: 20, fontWeight: 900, color: 'var(--text)', margin: '0 0 8px' }}>{title}</h1>
        {children && <p style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 700, lineHeight: 1.55, color: 'var(--textM)' }}>{children}</p>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>{actions}</div>
      </section>
    </Page>
  )
}

const btn = { textDecoration: 'none', maxWidth: 280 }
const BackBtn = ({ primary }) => <Link className={`duo-btn ${primary ? 'duo-btn-green' : 'duo-btn-outline'}`} to="/learn" style={btn}>Back to the path</Link>

function Loading({ what }) {
  return <Page><div role="status" style={{ padding: '48px 20px', textAlign: 'center', fontSize: 14, fontWeight: 700, color: 'var(--textM)' }}>Getting your {what}…</div></Page>
}

/** Why an address does not open (reasons: src/lib/learn/plan.js). `label` is the price as a student reads it ("$1"), when payments are on. */
function Blocked({ plan, label }) {
  const go = plan.next ? <Link key="go" className="duo-btn duo-btn-green" to={`/learn/lesson/${plan.next.id}`} style={btn}>Go to: {plan.next.title}</Link> : null
  switch (plan.reason) {
    case 'paywall':
      return (
        <Card icon={LockKeyhole} title="This part is in the full course"
          actions={[<Link key="unlock" className="duo-btn duo-btn-green" to="/learn/unlock" data-unlock="open" style={btn}>Unlock{label ? ` for ${label}` : ''}</Link>, <BackBtn key="back" />]}>
          Unit 1 is free. {label ? `One payment of ${label}` : 'One payment'} opens every unit after it, for good.
        </Card>
      )
    case 'ad':
      // Not a dead end: the unit is one short ad away, so the address becomes the ad page, which returns to this address afterwards
      return <Navigate to={`/learn/ad/${plan.unit.id}`} replace state={{ then: plan.lesson ? `/learn/lesson/${plan.lesson.id}` : `/learn/challenge/${plan.unit.id}` }} />
    case 'checking':
      return <Loading what="lessons" />
    case 'locked':
      return (
        <Card icon={Lock} title="Not open yet" actions={[go, <BackBtn key="back" primary={!go} />]}>
          {plan.lesson && plan.next ? `Finish "${plan.next.title}" first, then this one opens.` : 'This opens once the unit before it is finished.'}
        </Card>
      )
    case 'passed':
      return (
        <Card icon={Trophy} tone="var(--amber)" title="You already passed this challenge" actions={[<BackBtn key="back" primary />]}>
          Every lesson in this unit counts as done. A pass is never taken away, so there is nothing to retake.
        </Card>
      )
    case 'needs-lesson':
      return (
        <Card icon={Lock} title="Do the lesson first" actions={[go, <BackBtn key="back" primary={!go} />]}>
          {plan.lesson ? `This comes after the lesson "${plan.lesson.title}".` : 'This comes after the lesson it is about.'}
        </Card>
      )
    case 'done':
      return <Card icon={Info} title="No review waiting here" actions={[<BackBtn key="back" primary />]}>This one is already done, or it is not time for it yet.</Card>
    default:
      return <Card icon={Info} title="We could not find that" actions={[<BackBtn key="back" primary />]}>The path has the lessons that are ready.</Card>
  }
}

/** The unit a lesson or challenge address belongs to (reviews and weak-spot practice are built on lessons already finished, so they have none). */
function unitOf(kind, params) {
  if (kind === 'lesson') return INDEX.lessons.get(params.id)?.unit || null
  if (kind === 'challenge') return params.unit || null
  return null
}

export default function Runner({ kind, ready, unlock, ...rest }) {
  const params = useParams()
  if (!ready) return <Loading what="lessons" />
  const gate = unlock?.gate
  // Whether a unit is behind the payment is decided before the session opens, and the session works it out once. So it waits for
  // the server's first answer (a few seconds at most) rather than opening and then changing its mind in the middle of a lesson.
  const unit = unitOf(kind, params)
  if (unit && unitAccess(gate, unit) === 'checking') return <Loading what="lessons" />
  // A new address is a new session, so nothing carries over from the last lesson
  const key = [kind, params.id, params.unit, params.lesson, params.stage, params.concept].join('|')
  return <Session key={key} kind={kind} params={params} gate={gate} price={unlock?.price} {...rest} />
}

function Session({ kind, params, rows, addResult, learn, todayKey, gate, price }) {
  const navigate = useNavigate()
  const tz = -new Date().getTimezoneOffset()
  const label = price?.label || ''
  // Worked out once, when the screen opens. Finishing a lesson changes the rows, and the screen must not change under the student.
  const [open] = useState(() => {
    const plan = planFor(kind, params, rows, { todayKey, tz, gate })
    return { rows, plan, before: learnSummary(rows, { todayKey, tz }) }
  })
  const { plan, before } = open
  const content = useUnits(plan.ok ? plan.units : NONE)
  const [attempt, setAttempt] = useState(0)
  const [seed0] = useState(() => Date.now().toString(36))
  const [done, setDone] = useState(null)
  const [saveState, setSaveState] = useState('saving')
  const finishing = useRef(false)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const lessons = useMemo(() => content.units.flatMap(u => u.lessons), [content.units])
  const own = plan.ok ? lessons.find(l => l.id === plan.lessonId) : null
  const home = plan.ok && kind === 'fix' ? lessons.find(l => l.id === CONCEPTS[plan.concept].lesson) : null

  const exercises = useMemo(() => {
    if (!plan.ok || content.status !== 'ready') return null
    if (kind === 'lesson') return own?.exercises || []
    if (kind === 'challenge') return challengeSet(lessons, `${seed0}:${attempt}`, plan.size)
    if (kind === 'review') return own ? reviewSet(own, before.progress.lessons[plan.lessonId]?.wrong || [], `rev|${plan.lessonId}|${plan.stage}`) : []
    return fixSet(plan.concept, lessons.filter(l => plan.only.includes(l.id)), missedIds(open.rows), `fix|${plan.concept}|${todayKey}`)
  }, [plan, kind, content.status, lessons, attempt])

  async function save(row) {
    if (alive.current) setSaveState('saving')
    const ok = await saveWithTimeout(row)
    if (ok) {
      addResult?.(row)
      if (alive.current) setSaveState('saved')
      return
    }
    // Not saved: keep it on the device, where it is uploaded later and already counts on the path
    const kept = learn?.queue?.(row) ?? false
    if (alive.current) setSaveState(kept ? 'queued' : 'lost')
  }

  function finish(run) {
    if (finishing.current) return
    finishing.current = true
    const row = runRow({ testId: plan.testId, title: plan.title, type: kind, exercises, run, extra: plan.extra })
    const sum = summarizeRun(run, exercises)
    const passed = kind === 'challenge' && row.total > 0 && row.score / row.total >= LEARN_PASS
    // Where the student will stand once this is saved, to say what comes next without waiting for the save
    const after = learnSummary([...rows, { ...row, completed_at: new Date().toISOString() }], { todayKey, tz })
    const watch = Object.keys(sum.concepts).filter(id => CONCEPTS[id] && sum.concepts[id][0] < sum.concepts[id][1] && after.path.status[CONCEPTS[id].lesson] !== 'locked')
    const unit = kind === 'challenge' ? INDEX.byUnit.get(plan.unitId) : null
    setDone({
      row, passed, watch,
      ok: exercises.map(e => run.first[e.id] === true),
      testedOut: passed && unit ? unit.lessons.filter(l => !before.progress.lessons[l.id]).length : 0,
      next: kind === 'lesson' || passed ? after.next : null,
      // the lesson that comes next is behind the payment: the screen offers the unlock instead of a button that would lead to a wall
      nextPaid: (kind === 'lesson' || passed) && !!after.next && unitAccess(gate, after.next.unit) === 'locked',
      // the lesson that comes next is in a unit that starts with a short ad (src/lib/learn/ads.js)
      nextAd: (kind === 'lesson' || passed) && !!after.next && unitAccess(gate, after.next.unit) === 'ad',
      // what this adds to the student's total: a retry replaces the earlier attempt, so only the gain over it counts
      xp: Math.max(0, xpForRow(row) - xpForRow(latestRow(rows, plan.testId))),
    })
    if (plan.practice) { setSaveState('practice'); return }
    save(row)
  }

  function again() {
    finishing.current = false
    setDone(null)
    setSaveState('saving')
    setAttempt(a => a + 1)
  }

  if (!plan.ok) return <Blocked plan={plan} label={label} />
  if (content.status === 'loading') return <Loading what={kind === 'lesson' ? 'lesson' : 'questions'} />
  if (content.status !== 'ready' || !exercises?.length) {
    return (
      <Card icon={AlertTriangle} tone="var(--coral)" title="This could not load"
        actions={[<button key="retry" type="button" className="duo-btn duo-btn-green" style={btn} onClick={content.retry}>Try again</button>, <BackBtn key="back" />]}>
        Check your connection and try again. Nothing was lost.
      </Card>
    )
  }

  if (done) {
    return (
      <Page>
        <Result mode={kind} title={plan.heading} ok={done.ok} score={done.row.score} total={done.row.total}
          xp={done.xp} saveState={saveState} onRetry={() => save(done.row)}
          passed={done.passed} testedOut={done.testedOut} watch={done.watch} next={done.next} nextPaid={done.nextPaid} nextAd={done.nextAd} priceLabel={label}
          name={kind === 'challenge' ? plan.name : undefined} wholeSection={kind === 'challenge' && plan.section}
          firstLesson={kind === 'lesson' && !plan.practice} onAgain={kind === 'challenge' ? again : undefined} />
      </Page>
    )
  }

  const teach = kind === 'challenge' ? undefined : kind === 'fix' ? home?.teach : own?.teach
  return (
    <Page>
      {plan.practice && (
        <div role="note" style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 12, padding: '9px 12px', borderRadius: 12, background: 'var(--bg3)', border: '2px solid var(--border)', fontSize: 13, fontWeight: 700, color: 'var(--textM)', lineHeight: 1.45 }}>
          <Info size={16} style={{ flexShrink: 0 }} aria-hidden="true" /> You finished this one before, so this is practice. Nothing here is saved.
        </div>
      )}
      <Player key={attempt} label={plan.label} title={plan.heading} minutes={plan.minutes}
        teach={teach} showTeachFirst={kind === 'lesson'} xpHint={!plan.practice} exercises={exercises} requeue={kind === 'lesson'}
        onFinish={finish} onQuit={() => navigate('/learn')} />
    </Page>
  )
}
