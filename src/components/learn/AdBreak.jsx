import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowRight, Check, ExternalLink, Eye, Play } from 'lucide-react'
import { INDEX, learnSummary, challengeName } from '../../lib/learn/engine'
import { unitAccess } from '../../lib/learn/access'
import { newBreak, needOf, tick, isDone, secondsLeft, onShown, onPaused, onAsked, onFailed, onEnded } from '../../lib/learn/adBreak'
import { prefersReducedMotion } from '../game/parts'
import { quietCard } from '../PlanBits'

// /learn/ad/:unit: the one short ad a student sees before they start a new unit (docs/ADS.md).
//
// Switched on by the owner in the hosting settings; until then nothing sends a student here. The ad is a picture, a video or a few
// lines, always labelled "Advertisement", and no script from anyone else runs on this page. The countdown only runs while the ad is on the
// screen and this tab is in front (src/lib/learn/adBreak.js), and an ad that cannot load lets the student through after a few seconds.
// When the countdown ends the unit is recorded as done on this device (unlock.watch) and the student goes on to what they wanted.

const Page = ({ children }) => <div className="app-container fade-up" style={{ maxWidth: 560 }}>{children}</div>
const hidden = { position: 'absolute', width: 1, height: 1, margin: -1, padding: 0, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap', border: 0 }
const SAFE_TARGET = /^\/learn\/(lesson\/[a-z]\d+-l\d+|challenge\/[a-z]\d+)$/

/** Where the student goes when the ad is over: what they were trying to open (the guard in Runner.jsx passes it along), else the unit's next lesson. */
function targetFor(then, unit, next) {
  if (typeof then === 'string' && SAFE_TARGET.test(then)) return then
  if (next && next.unit === unit.id) return `/learn/lesson/${next.id}`
  return '/learn'
}

const targetLabel = (target, unit) => (target.startsWith('/learn/lesson/') ? `Start Unit ${unit.n}` : target.startsWith('/learn/challenge/') ? `Start the ${challengeName(unit).toLowerCase()}` : 'Back to the path')

function Frame({ ad, children }) {
  return (
    <aside aria-label="Advertisement" data-testid="ad-frame" style={{ margin: '14px 0', borderRadius: 16, border: '2px solid var(--border)', background: 'var(--bg3)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 12px', borderBottom: '2px solid var(--border)' }}>
        <span style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px' }}>
          {ad.house ? 'From ELLTPulse' : `Advertisement${ad.sponsor ? ` · ${ad.sponsor}` : ''}`}
        </span>
        <Link to="/privacy#ads" style={{ fontSize: 11, fontWeight: 800, color: 'var(--textM)', textDecoration: 'underline' }}>Why am I seeing this?</Link>
      </div>
      {children}
    </aside>
  )
}

/** The words of the ad, and the link if it has one. For an ad that is only words this is all there is. */
function Words({ ad, big }) {
  if (!ad.title && !ad.text && !ad.link) return null
  return (
    <div style={{ padding: big ? '22px 16px' : '12px 14px', textAlign: big ? 'center' : 'left' }}>
      {ad.title && <div style={{ fontSize: big ? 22 : 16, fontWeight: 900, lineHeight: 1.3, color: 'var(--text)' }}>{ad.title}</div>}
      {ad.text && <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.55, color: 'var(--textM)', marginTop: ad.title ? 4 : 0 }}>{ad.text}</div>}
      {ad.link && (
        <a href={ad.link} target="_blank" rel="sponsored noopener noreferrer"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 44, marginTop: 6, fontSize: 14, fontWeight: 800, color: 'var(--blueT)' }}>
          Learn more{ad.sponsor && !ad.house ? ` about ${ad.sponsor}` : ''} <ExternalLink size={14} aria-hidden="true" />
        </a>
      )}
    </div>
  )
}

function Picture({ ad, onLoaded, onBroken }) {
  const img = useRef(null)
  const [broken, setBroken] = useState(false)
  const fail = () => { setBroken(true); onBroken() }
  // A picture that was already in the browser's cache can be finished before this page is watching for it
  useEffect(() => {
    const el = img.current
    if (el?.complete) (el.naturalWidth > 0 ? onLoaded : fail)()
  }, [])
  // A picture that will not load is taken away, so the student sees the words and not the browser's broken-picture icon
  if (broken) return null
  return (
    <img ref={img} src={ad.image} alt={ad.alt || ad.title || ad.sponsor || 'Advertisement'} referrerPolicy="no-referrer" decoding="async"
      onLoad={onLoaded} onError={fail}
      style={{ display: 'block', width: '100%', height: 'auto', maxHeight: '52vh', objectFit: 'contain', background: 'var(--bg3)' }} />
  )
}

function Clip({ ad, asked, onAsk, setS }) {
  const video = useRef(null)
  function play() {
    onAsk()
    const started = video.current?.play?.()
    if (started && typeof started.catch === 'function') started.catch(() => { /* the wait for it to start ends in "could not load" */ })
  }
  return (
    <div style={{ position: 'relative', background: '#000' }}>
      <video ref={video} src={ad.video} poster={ad.image || undefined} playsInline preload="metadata" disablePictureInPicture controlsList="nodownload noplaybackrate"
        aria-label={ad.alt || ad.title || 'Advertisement video'}
        onPlaying={() => setS(onShown)} onPause={() => setS(onPaused)} onWaiting={() => setS(onPaused)} onEnded={() => setS(onEnded)} onError={() => setS(onFailed)}
        style={{ display: 'block', width: '100%', height: 'auto', maxHeight: '52vh' }} />
      {!asked && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
          <button type="button" onClick={play} className="duo-btn duo-btn-green" data-testid="ad-play"
            style={{ width: 'auto', minHeight: 52, whiteSpace: 'nowrap', pointerEvents: 'auto' }}>
            <Play size={18} fill="currentColor" aria-hidden="true" /> Tap to play the ad
          </button>
        </div>
      )}
    </div>
  )
}

function Break({ unit, ad, gate, watch, then, preview, next }) {
  const navigate = useNavigate()
  const [s, setS] = useState(() => newBreak(ad.seconds, { video: !!ad.video }))
  const done = isDone(s)
  const target = preview ? '/learn' : targetFor(then, unit, next)
  const head = useRef(null)
  const reduced = useMemo(() => prefersReducedMotion(), [])

  // Words with no picture or video are on the screen from the start
  useEffect(() => { if (!ad.image && !ad.video) setS(onShown) }, [])
  // The clock: it stops while this tab is hidden and while the ad is not showing
  useEffect(() => {
    if (done) return undefined
    let last = performance.now()
    const timer = setInterval(() => {
      const now = performance.now()
      const dt = (now - last) / 1000
      last = now
      const visible = document.visibilityState === 'visible'
      setS(cur => tick(cur, dt, visible))
    }, 250)
    return () => clearInterval(timer)
  }, [done])
  // The ad is over: remember it (a preview remembers nothing) and move the focus to the heading so a screen reader says what changed
  useEffect(() => {
    if (!done) return
    if (!preview) watch(unit.id)
    head.current?.focus({ preventScroll: true })
  }, [done])

  const left = secondsLeft(s)
  const pct = Math.min(100, Math.round((s.got / Math.max(1, needOf(s))) * 100))
  const title = done ? (preview ? 'That is the ad' : `Unit ${unit.n} is open`) : `One short ad, then Unit ${unit.n}`
  const word = left === 1 ? 'second' : 'seconds'
  const hint = s.failed ? 'The ad could not be shown, so you can go on in a moment.'
    : ad.video && !s.asked ? `Tap play to start the ad. It takes about ${s.need} seconds.`
    : `${left} ${word} left. Keep this page open.`

  return (
    <Page>
      <section aria-labelledby="ad-title" style={{ ...quietCard, padding: 18 }}>
        {preview && (
          <div role="note" style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '0 0 12px', padding: '9px 12px', borderRadius: 12, background: 'var(--bg3)', border: '2px solid var(--border)', fontSize: 13, fontWeight: 700, color: 'var(--textM)', lineHeight: 1.45 }}>
            <Eye size={16} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" /> Preview for mentors. This is what a student sees before Unit {unit.n}. Nothing is saved.
          </div>
        )}
        <div style={{ fontSize: 11, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.7px', color: 'var(--textM)' }}>Unit {unit.n} · {unit.title}</div>
        <h1 id="ad-title" ref={head} tabIndex={-1} style={{ fontSize: 22, fontWeight: 900, color: 'var(--text)', margin: '4px 0 0', lineHeight: 1.25, outline: 'none' }}>{title}</h1>
        {!done && <p style={{ margin: '4px 0 0', fontSize: 14, fontWeight: 700, lineHeight: 1.5, color: 'var(--textM)' }}>An ad keeps ELLTPulse free. You see one for each new unit, and only once.</p>}

        <Frame ad={ad}>
          {ad.video ? <Clip ad={ad} asked={s.asked} onAsk={() => setS(onAsked)} setS={setS} />
            : ad.image ? <Picture ad={ad} onLoaded={() => setS(onShown)} onBroken={() => setS(onFailed)} /> : null}
          <Words ad={ad} big={!ad.image && !ad.video} />
        </Frame>

        {!done && (
          <div style={{ margin: '0 0 12px' }}>
            <div aria-hidden="true" style={{ height: 8, borderRadius: 99, background: 'var(--bg3)', border: '2px solid var(--border)', overflow: 'hidden' }}>
              <div data-testid="ad-bar" style={{ width: `${pct}%`, height: '100%', background: 'var(--green)', transition: reduced ? 'none' : 'width .3s linear' }} />
            </div>
            <div aria-hidden="true" data-testid="ad-count" style={{ marginTop: 6, fontSize: 13, fontWeight: 800, color: 'var(--textM)', textAlign: 'center' }}>{hint}</div>
          </div>
        )}
        {/* Said when something goes wrong, not every second; when the ad ends the focus moves to the heading, which says so */}
        <div role="status" aria-live="polite" style={hidden}>{s.failed && !done ? 'The ad could not be shown. You can go on in a moment.' : ''}</div>
        {done && !preview && (
          <p style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 14, fontWeight: 800, color: 'var(--greenT)' }}>
            <Check size={17} strokeWidth={3.5} aria-hidden="true" /> {s.failed ? 'The ad could not be shown, so you can go on.' : 'Thanks for watching.'}
          </p>
        )}

        <button type="button" className={`duo-btn ${done ? 'duo-btn-green' : 'duo-btn-outline'}`} data-testid="ad-continue" aria-disabled={done ? undefined : 'true'}
          onClick={() => { if (done) navigate(target, { replace: true }) }}
          style={{ width: '100%', minHeight: 52, ...(done ? {} : { opacity: 0.6, cursor: 'not-allowed' }) }}>
          {done ? <>{targetLabel(target, unit)} <ArrowRight size={17} aria-hidden="true" /></> : `You can go on in ${left} ${word}`}
        </button>

        {gate.enabled && !gate.unlocked && !preview && (
          <p style={{ margin: '12px 0 0', textAlign: 'center' }}>
            <Link to="/learn/unlock" style={{ fontSize: 13, fontWeight: 800, color: 'var(--blueT)', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Or unlock every unit once and skip the ads</Link>
          </p>
        )}
        <p style={{ margin: gate.enabled && !gate.unlocked && !preview ? 0 : '8px 0 0', textAlign: 'center' }}>
          <Link to="/learn" style={{ fontSize: 13, fontWeight: 800, color: 'var(--textM)', display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Back to the path</Link>
        </p>
      </section>
    </Page>
  )
}

const Waiting = () => <Page><div role="status" style={{ padding: '48px 20px', textAlign: 'center', fontSize: 14, fontWeight: 700, color: 'var(--textM)' }}>One moment…</div></Page>

export default function AdBreak({ rows, ready, todayKey, unlock }) {
  const { unit: unitId } = useParams()
  const location = useLocation()
  const [params] = useSearchParams()
  const gate = unlock?.gate
  const unit = INDEX.byUnit.get(unitId)
  const tz = -new Date().getTimezoneOffset()
  const sum = useMemo(() => (ready ? learnSummary(rows, { todayKey, tz }) : null), [ready, rows, todayKey, tz])

  // Whether this student needs the ad depends on the server's answer and on their finished work, so both have to be in first
  if (!unit) return <Navigate to="/learn" replace />
  if (!ready || !gate || gate.loading || !sum) return <Waiting />
  return <Decide key={unit.id} unit={unit} gate={gate} sum={sum} watch={unlock.watch} then={location.state?.then} preview={params.get('preview') === '1' && gate.exempt === true} />
}

// Decided once, when the page opens: finishing the ad changes the answer, and the page must not jump away while it says "thanks"
function Decide({ unit, gate, sum, watch, then, preview }) {
  const [needed] = useState(() => preview || unitAccess(gate, unit.id) === 'ad')
  if (!needed || !gate.ads) return <Navigate to={targetFor(then, unit, sum.next)} replace />
  return <Break unit={unit} ad={gate.ads} gate={gate} watch={watch} then={then} preview={preview} next={sum.next} />
}
