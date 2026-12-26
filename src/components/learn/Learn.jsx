import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { GraduationCap, Play, Repeat, Target, ChevronRight, CloudOff, RefreshCw, Lock, LockKeyhole, Trophy, Sparkles, Megaphone } from 'lucide-react'
import { INDEX, learnSummary, challengeName } from '../../lib/learn/engine'
import { unitAccess } from '../../lib/learn/access'
import { SECTIONS, CONCEPTS } from '../../lib/learn/outline'
import { prettyDate } from '../../lib/daily5Days'
import { quietCard, sectionLabel } from '../PlanBits'
import UnitPath, { nodeCount } from './Path'

// The Learn page: where the student stands, what to do next, what is due for revision, and the path itself (docs/LEARN.md).

const Page = ({ children }) => <div className="app-container app-narrow dt-wide fade-up">{children}</div>

function UpNext({ sum, gated, label, ad, seconds }) {
  const next = sum.next
  const unit = next ? INDEX.byUnit.get(next.unit) : null
  const started = sum.doneCount > 0
  const hero = { color: '#fff', borderRadius: 20, padding: '18px 18px 20px', background: 'linear-gradient(135deg, #3b8a00 0%, #2d6b00 100%)', border: '2px solid #255a00', borderBottom: '5px solid #1c4500', boxShadow: 'var(--shadow)' }
  const whiteBtn = { marginTop: 14, textDecoration: 'none', background: '#fff', color: '#2d6b00', borderBottom: '4px solid rgba(0,0,0,0.22)', minHeight: 50 }

  if (!next) {
    return (
      <section aria-label="Up next" style={hero}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <Trophy size={40} aria-hidden="true" style={{ flexShrink: 0 }} />
          <div>
            <div style={{ fontSize: 20, fontWeight: 900, lineHeight: 1.25 }}>You have finished every lesson that is ready</div>
            <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4, opacity: 0.95, lineHeight: 1.5 }}>More units are on the way. Keep your streak with the Daily 5, or revise what you have learned.</div>
          </div>
        </div>
        <Link to="/today" className="duo-btn" style={whiteBtn}>Back to Today</Link>
      </section>
    )
  }

  if (gated) {
    return (
      <section aria-label="Up next" data-offer="up-next" style={hero}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.8px', opacity: 0.95 }}>Up next · Unit {unit.n}</div>
            <div style={{ fontSize: 24, fontWeight: 900, lineHeight: 1.2, margin: '4px 0' }}>Unlock the full course</div>
            <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.5, opacity: 0.95 }}>{label ? `One payment of ${label}` : 'One payment'} opens Unit {unit.n} and every unit after it, for good.</div>
          </div>
          <img src="/brand/mascot.webp" alt="" width="64" height="52" style={{ display: 'block', width: 64, height: 52, flexShrink: 0 }} />
        </div>
        <Link to="/learn/unlock" className="duo-btn" data-start="unlock" style={whiteBtn}>
          <LockKeyhole size={17} aria-hidden="true" /> Unlock{label ? ` for ${label}` : ''}
        </Link>
      </section>
    )
  }

  if (ad) {
    return (
      <section aria-label="Up next" data-offer="ad-next" style={hero}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.8px', opacity: 0.95 }}>Up next · Unit {unit.n}</div>
            <div style={{ fontSize: 24, fontWeight: 900, lineHeight: 1.2, margin: '4px 0' }}>{unit.title}</div>
            <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.5, opacity: 0.95 }}>A short ad comes first, about {seconds} seconds. Then Unit {unit.n} opens.</div>
          </div>
          <img src="/brand/mascot.webp" alt="" width="64" height="52" style={{ display: 'block', width: 64, height: 52, flexShrink: 0 }} />
        </div>
        <Link to={`/learn/ad/${next.unit}`} className="duo-btn" data-start="ad" style={whiteBtn}>
          <Megaphone size={17} aria-hidden="true" /> Watch the ad, then start
        </Link>
      </section>
    )
  }

  return (
    <section aria-label="Up next" style={hero}>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.8px', opacity: 0.95 }}>{started ? 'Up next' : 'Start here'} · Unit {unit.n} · Lesson {next.n}</div>
          <div style={{ fontSize: 24, fontWeight: 900, lineHeight: 1.2, margin: '4px 0' }}>{next.title}</div>
          <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.95 }}>About {next.minutes} minutes</div>
        </div>
        <img src="/brand/mascot.webp" alt="" width="64" height="52" style={{ display: 'block', width: 64, height: 52, flexShrink: 0 }} />
      </div>
      {!started && (
        <p style={{ margin: '10px 0 0', fontSize: 13, fontWeight: 700, lineHeight: 1.5, opacity: 0.95 }}>
          Each lesson starts with a short rule, then you practise it. Anything you miss comes back until you get it.
        </p>
      )}
      <Link to={`/learn/lesson/${next.id}`} className="duo-btn" data-start="up-next" style={whiteBtn}>
        <Play size={17} fill="currentColor" aria-hidden="true" /> {started ? 'Continue' : 'Start'}
      </Link>
    </section>
  )
}

function Row({ to, icon: Icon, tone, title, sub, label }) {
  return (
    <Link to={to} aria-label={label} style={{ ...quietCard, display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', textDecoration: 'none', color: 'inherit', minHeight: 64 }}>
      <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 12, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `color-mix(in srgb, ${tone} 16%, var(--bg3))`, color: tone }}>
        <Icon size={20} />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 15, fontWeight: 900, color: 'var(--text)', lineHeight: 1.3 }}>{title}</span>
        <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--textM)', marginTop: 2, lineHeight: 1.4 }}>{sub}</span>
      </span>
      <ChevronRight size={18} color="var(--textM)" aria-hidden="true" style={{ flexShrink: 0 }} />
    </Link>
  )
}

function Revision({ sum, todayKey }) {
  const weak = sum.weak[0]
  if (!sum.reviews.length && !weak) return null
  return (
    <section aria-label="Revision" style={{ marginTop: 16 }}>
      <div style={{ ...sectionLabel, marginBottom: 8 }}>Revision</div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {sum.reviews.map(r => {
          const lesson = INDEX.lessons.get(r.lesson)
          return (
            <li key={`${r.lesson}:${r.stage}`}>
              <Row to={`/learn/review/${r.lesson}/${r.stage}`} icon={Repeat} tone="var(--blue)"
                title={`Quick review: ${lesson.title}`}
                sub={`5 questions, about 3 minutes · ${r.dueOn === todayKey ? 'due today' : `was due ${prettyDate(r.dueOn)}`}`}
                label={`Quick review of ${lesson.title}`} />
            </li>
          )
        })}
        {weak && (
          <li>
            <Row to={`/learn/fix/${weak.concept}`} icon={Target} tone="var(--coral)"
              title={`Practise: ${CONCEPTS[weak.concept].label}`}
              sub={`${weak.right} of your last ${weak.total} answers were right. Six new questions on this one idea.`}
              label={`Practise ${CONCEPTS[weak.concept].label}, a weak spot`} />
          </li>
        )}
      </ul>
    </section>
  )
}

function UnitHeader({ unit, unitState, gated, adFirst }) {
  const complete = unitState.state === 'complete'
  const locked = unitState.state === 'locked'
  const pct = Math.round((unitState.doneCount / unitState.total) * 100)
  return (
    <header style={{ ...quietCard, padding: '14px 16px', opacity: locked ? 0.8 : 1, borderColor: complete ? 'var(--green)' : 'var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ fontSize: 11, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.7px', color: complete ? 'var(--greenT)' : 'var(--textM)' }}>
          Unit {unit.n}{complete ? ' · Complete' : gated ? ' · Full course' : adFirst ? ' · Short ad first' : locked ? ' · Locked' : ''}
        </div>
        <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)' }}>{unitState.doneCount} of {unitState.total} lessons</div>
      </div>
      <h3 style={{ fontSize: 19, fontWeight: 900, color: 'var(--text)', margin: '4px 0 2px' }}>{unit.title}</h3>
      <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)', margin: 0, lineHeight: 1.45 }}>{unit.blurb}</p>
      <div className="xp-bar" style={{ height: 8, marginTop: 10 }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${unitState.doneCount} of ${unitState.total} lessons in ${unit.title}`}>
        <div className="xp-bar-fill" style={{ width: `${pct}%`, background: 'var(--green)' }} />
      </div>
      {!gated && unitState.state === 'current' && unitState.challenge === 'open' && (
        <Link to={`/learn/challenge/${unit.id}`} data-testout={unit.id}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 8, minHeight: 44, fontSize: 13, fontWeight: 800, color: 'var(--purpleT)' }}>
          <Trophy size={15} aria-hidden="true" /> {unit.checkpoint ? 'Already know it all?' : 'Already know this?'} Take the {challengeName(unit).toLowerCase()}
        </Link>
      )}
    </header>
  )
}

function Soon({ title, blurb, tag }) {
  return (
    <li style={{ ...quietCard, display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', opacity: 0.85 }}>
      <span aria-hidden="true" style={{ width: 36, height: 36, borderRadius: '50%', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg3)', color: 'var(--textM)' }}><Lock size={16} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>{title}{tag ? <span style={{ fontWeight: 700, color: 'var(--textM)' }}> · {tag}</span> : null}</span>
        <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--textM)', marginTop: 2, lineHeight: 1.4 }}>{blurb}</span>
      </span>
      <span style={{ fontSize: 11, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--textM)', flexShrink: 0 }}>Coming soon</span>
    </li>
  )
}

export default function Learn({ rows, ready, learn, todayKey, unlock }) {
  const gate = unlock?.gate
  const label = unlock?.price?.label || ''
  const tz = -new Date().getTimezoneOffset()
  const sum = useMemo(() => (ready ? learnSummary(rows, { todayKey, tz }) : null), [ready, rows, todayKey, tz])
  const [toast, setToast] = useState('')
  useEffect(() => {
    if (!toast) return undefined
    const t = setTimeout(() => setToast(''), 4500)
    return () => clearTimeout(t)
  }, [toast])

  // Until the server has said whether payments are on, the path would flicker between open and paid units, so it waits (a few seconds
  // at most). A student whose own account already carries the unlock has nothing to wait for.
  if (!sum || (gate?.loading && !gate.unlocked)) {
    return <Page><div role="status" style={{ padding: '48px 20px', textAlign: 'center', fontSize: 14, fontWeight: 700, color: 'var(--textM)' }}>Getting your lessons…</div></Page>
  }

  const waiting = learn?.pending?.length || 0
  const stateOf = id => sum.path.units.find(u => u.id === id)
  const paid = id => unitAccess(gate, id) === 'locked'          // behind the one-time payment, and this student has not paid
  const adFor = id => unitAccess(gate, id) === 'ad'              // starts with a short ad, and this student has not watched this unit's yet
  const nextPaid = !!sum.next && paid(sum.next.unit)
  const nextAd = !!sum.next && adFor(sum.next.unit)
  const offerLine = `${label ? `One payment of ${label}` : 'One payment'} opens every unit after Unit 1, for good.`
  let offered = nextPaid                                         // the big card at the top already makes the offer
  let wave = 0

  return (
    <Page>
      <div className="dt-split">
        <div className="dt-top">
          <header style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <span aria-hidden="true" style={{ width: 48, height: 48, borderRadius: 14, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--greenD)', borderBottom: '4px solid #2f6d00', color: '#fff' }}>
              <GraduationCap size={26} />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h1 style={{ fontSize: 24, fontWeight: 900, color: 'var(--text)', lineHeight: 1.15, margin: 0 }}>Learn</h1>
              <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)', margin: '2px 0 0', lineHeight: 1.4 }}>Short lessons: learn the rule, then use it.</p>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }} aria-label={`${sum.doneCount} of ${sum.lessonCount} lessons done`}>
              <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--text)', lineHeight: 1 }}>{sum.doneCount}<span style={{ fontSize: 14, color: 'var(--textM)' }}>/{sum.lessonCount}</span></div>
              <div style={{ fontSize: 10, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--textM)', marginTop: 3 }}>lessons done</div>
            </div>
          </header>

          {waiting > 0 && (
            <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14, padding: '10px 12px', borderRadius: 14, border: '2px solid var(--amber)', background: 'var(--amberBg)' }}>
              <CloudOff size={18} color="var(--amber)" aria-hidden="true" style={{ flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 180, fontSize: 13, fontWeight: 700, lineHeight: 1.45, color: 'var(--text)' }}>
                {waiting === 1 ? '1 finished lesson is' : `${waiting} finished lessons are`} waiting to upload. {waiting === 1 ? 'It already counts' : 'They already count'} on your path, and earn XP once uploaded.
              </div>
              <button type="button" className="duo-btn duo-btn-outline" disabled={learn?.syncing} onClick={() => learn?.flush?.()} style={{ padding: '9px 14px', fontSize: 12, width: 'auto' }}>
                <RefreshCw size={14} aria-hidden="true" /> {learn?.syncing ? 'Uploading…' : 'Upload now'}
              </button>
            </div>
          )}
        </div>

        {/* Up next and revision: in a column beside the path on a desktop screen, above it on a phone (src/index.css, dt-split) */}
        <div className="dt-rail dt-sticky">
          <UpNext sum={sum} gated={nextPaid} label={label} ad={nextAd} seconds={gate?.ads?.seconds} />
          <Revision sum={sum} todayKey={todayKey} />
        </div>

        <div className="dt-main">
          {SECTIONS.map((section, si) => {
            const empty = section.units.length === 0          // a section that is only announced so far
            return (
            <section key={section.id} aria-labelledby={`learn-${section.id}`} style={{ marginTop: empty ? 20 : 28 }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <h2 id={`learn-${section.id}`} style={{ fontSize: 18, fontWeight: 900, color: empty ? 'var(--textM)' : 'var(--text)', margin: 0 }}>Section {si + 1} · {section.title}</h2>
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)' }}>{empty ? `${section.level} · coming soon` : section.level}</span>
              </div>
              <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)', margin: empty ? '4px 0 0' : '4px 0 14px', lineHeight: 1.5 }}>{section.blurb}</p>

              {!empty && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  {section.units.filter(u => !u.soon).map(u => {
                    const unit = INDEX.byUnit.get(u.id)
                    const unitState = stateOf(u.id)
                    const gated = paid(u.id)
                    const adFirst = adFor(u.id) && unitState.state === 'current'      // only the unit the student is about to start: later ones are locked by order
                    const offer = gated && !offered
                    if (offer) offered = true
                    const wave0 = wave
                    wave += nodeCount(unit)
                    return (
                      <Fragment key={u.id}>
                        {offer && (
                          <div data-offer="path">
                            <Row to="/learn/unlock" icon={LockKeyhole} tone="var(--purple)" title="The rest is the full course"
                              sub={offerLine} label={`Unlock the full course. ${offerLine}`} />
                          </div>
                        )}
                        <div data-unit={u.id} data-unit-state={unitState.state} data-unit-paid={gated ? 'true' : undefined}>
                          <UnitHeader unit={unit} unitState={unitState} gated={gated} adFirst={adFirst} />
                          <UnitPath unit={unit} unitState={unitState} progress={sum.progress} status={sum.path.status} wave0={wave0} blocker={sum.next?.title} onLocked={setToast} gated={gated} adFirst={adFirst} />
                        </div>
                      </Fragment>
                    )
                  })}
                  {section.units.some(u => u.soon) && (
                    <div>
                      <div style={{ ...sectionLabel, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Sparkles size={14} aria-hidden="true" /> Coming next</div>
                      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                        {section.units.filter(u => u.soon).map(u => <Soon key={u.id} title={u.title} blurb={u.blurb} />)}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
            )
          })}

          <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', textAlign: 'center', margin: '28px 0 0', lineHeight: 1.5 }}>
            Levels are a guide to how hard the lessons are, not an official CEFR result.
          </p>
        </div>
      </div>

      <div role="status" aria-live="polite" className="learn-toast" data-open={toast ? 'true' : 'false'}>{toast}</div>
    </Page>
  )
}
