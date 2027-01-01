import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowDown, ArrowRight, BookOpen, CalendarCheck, Check, ChevronDown, Flame, Headphones, Lightbulb, ListChecks, Mic, Moon, PenLine, RotateCcw, Sun, Trophy, UserCheck } from 'lucide-react'
import Avatar from './Avatar'
import Confetti from './Confetti'
import SiteFooter from './SiteFooter'
import ScrollStack, { ScrollStackItem } from './landing/ScrollStack'
import ProfileCard from './landing/ProfileCard'
import { ListeningDemo, ReadingDemo, SpeakingDemo, WritingDemo } from './landing/demos'
import { prefersReducedMotion, useInView, useMedia, useReveal, useScrollVars, useSmoothScroll } from './landing/hooks'
import { levelFor } from '../lib/game'
import { consumeTakeOver } from '../lib/boot'
import { ADSTERRA_LIVE } from '../lib/adsterra'
import { homeArticles } from '../lib/libraryLinks'
import { categoryLabel } from '../lib/libraryCore'
import {
  BUDDY_UNLOCKS, CHALLENGE_QUESTIONS, DAILY5_KINDS, EXAMPLE_BUDDY, EXAMPLE_STREAK, EXAMPLE_XP, MARQUEE, REVIEW_DAYS_SHOWN, TRY_QUESTION, checkTry,
} from '../lib/landing'
import './landing/landing.css'

// The home page for visitors who are not signed in. Everything on it is a real feature of the app: nothing here is promised that
// the app does not do. It loads on its own (and its tilting-tiles backdrop loads after that), so signed-in students never download it.
// The moving parts live in src/components/landing/ and all of them stand still for people who ask their device for less motion.

// The tiles behind the headline need GSAP, so they come in a second download once the page is up. If that fails, the page simply goes without.
const Cubes = lazy(() => import('./landing/Cubes').catch(() => ({ default: () => null })))

// The one ad on this page, from Adsterra. It exists only while the owner has switched it on (src/lib/adsterra.js, docs/ADSTERRA.md), and until then
// nothing about it is downloaded. The ready-made copy of the page never holds it: it draws itself once the page is on screen.
const AdBanner = lazy(() => import('./AdBanner'))

const SKILLS = [
  { id: 'listening', Icon: Headphones, name: 'Listening', Demo: ListeningDemo, title: 'Hear it. Answer it. See why.',
    text: 'Exam-style audio with the questions that go with it. Replay and skip around, then see why each answer is right.',
    points: ['Replay and skip around', 'A reason for every answer'] },
  { id: 'reading', Icon: BookOpen, name: 'Reading', Demo: ReadingDemo, title: 'Find the answer in the text.',
    text: 'Passages and question types from the exam, with an explanation after every answer.',
    points: ['Exam question types', 'An explanation for every answer'] },
  { id: 'writing', Icon: PenLine, name: 'Writing', Demo: WritingDemo, title: 'Write it. Then make it better.',
    text: 'Write your answer, then get AI feedback on what to fix and how to make it better.',
    points: ['AI feedback', 'What to fix, and how'] },
  { id: 'speaking', Icon: Mic, name: 'Speaking', Demo: SpeakingDemo, title: 'Say it out loud.',
    text: 'Say your answer out loud, then get feedback on what you said.',
    points: ['Speak your answer', 'Feedback on what you said'] },
]

const EXAMS = [
  { id: 'ielts', name: 'IELTS', line: 'Practice tests for all four skills, in the IELTS style.',
    points: ['Listening and Reading, every answer explained', 'Writing tasks with AI feedback', 'Speaking you answer out loud'] },
  { id: 'ellt', name: 'ELLT', line: 'Practice and a full mock test for the ELLT.',
    points: ['Practice tests for each skill', 'A full mock: all four sections back to back', 'Band scores tracked on your Progress page'] },
  { id: 'det', name: 'DET', line: 'Practice for every Duolingo English Test question type.',
    points: ['Read and Complete, Listen and Type, Read Aloud and the rest', 'Uses the sample questions Duolingo publishes', 'A Quick Check mix for a fast warm-up'] },
  { id: 'any', name: 'Any test', line: 'Taking Pearson PTE, TOEFL or another English test? Build the skills every test checks.',
    points: ['Short lessons on grammar, vocabulary and reading', 'Listening, Reading, Writing and Speaking practice', 'The Daily 5, and a countdown to your exam date'] },
]

// The path every lesson follows. The numbers come from the app itself (a test keeps them equal to src/lib/learn/engine.js).
const STEPS = [
  { Icon: Lightbulb, title: 'Read the rule', text: 'Every lesson opens with one short rule, a few examples and a tip. You read it before any question.' },
  { Icon: ListChecks, title: 'Answer, and see why', text: 'Work through a few questions on that one idea. After every answer you see the reason it is right or wrong.' },
  { Icon: RotateCcw, title: 'Missed ones come back', text: 'Get one wrong and it is asked again before the lesson ends, up to three tries. Then the answer is shown.' },
  { Icon: CalendarCheck, title: 'Reviews make it stick', text: 'A finished lesson comes back for a short review a little later.', chips: REVIEW_DAYS_SHOWN.map(d => `Day ${d}`) },
  { Icon: Trophy, title: 'Finish with a challenge', text: `Complete a unit's lessons, then take a ${CHALLENGE_QUESTIONS}-question challenge on all of it.` },
]

const FAQ = [
  { q: 'Is it free?', a: 'You can create an account and start practising for free. The Daily 5 needs no account at all.' },
  { q: 'Which English tests is it for?', a: 'Any of them. The lessons, the Daily 5 and the Listening, Reading, Writing and Speaking practice build the skills every English test checks, so they help with IELTS, the Duolingo English Test, the Oxford ELLT, Pearson PTE, TOEFL and the rest. IELTS, ELLT and DET also have practice in their own style. For other tests the practice builds the same skills, but the questions are not in the same format as that test, so read what the test provider says about its format.' },
  { q: 'Is this the official exam site?', a: 'No. ELLTPulse is an independent study tool. It is not affiliated with, endorsed by or sponsored by Oxford, Cambridge, IELTS, Duolingo, Pearson, TOEFL or any exam board, and the scores and bands you see are practice estimates.' },
  { q: 'What do I need to use it?', a: 'A phone, tablet or computer with an up-to-date browser, and headphones for the listening tests. For speaking practice, Chrome, Edge and Safari can turn your speech into text. In other browsers you can type your answer instead.' },
  { q: 'Who can see my progress?', a: <>You can. If you have a mentor, they can also see your practice progress so they can help you improve. The <Link to="/privacy">privacy page</Link> says in plain words what the site keeps.</> },
]

// The example buddy card: its level and name come from the app's own rules (levelFor), so they cannot drift from the real ones.
const EXAMPLE = levelFor(EXAMPLE_XP)
const LADDER = BUDDY_UNLOCKS.map(u => ({ ...u, avatar: { ...EXAMPLE_BUDDY, gear: 'none', [u.part]: u.id } }))

// A little pattern of stars that the card's foil shows through
const STARS = `data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='46' height='46' viewBox='0 0 46 46'><rect width='46' height='46' fill='black'/><path d='M23 6l3.4 10.2L37 19.6l-10.2 3.4L23 33.2l-3.4-10.2L9 19.6l10.2-3.4z' fill='white'/><circle cx='5' cy='5' r='1.8' fill='white'/><circle cx='41' cy='41' r='1.8' fill='white'/></svg>")}`

/** A heading whose words rise into place, one after another, when it scrolls into view. Read aloud, it is just the sentence. */
function Words({ children }) {
  const words = String(children).split(' ')
  return words.map((w, i) => (
    <Fragment key={i}>
      <span className="lp-w"><span style={{ '--i': i }}>{w}</span></span>
      {i < words.length - 1 ? ' ' : null}
    </Fragment>
  ))
}

function Head({ id, kicker, title, lead, center = false, children }) {
  return (
    <header className={`lp-head${center ? ' lp-head--center' : ''}`}>
      <p className="lp-kicker" data-rv>{kicker}</p>
      <h2 id={id} className="lp-h2" data-rv="words"><Words>{title}</Words></h2>
      {lead && <p className="lp-lead" data-rv style={{ '--d': 2 }}>{lead}</p>}
      {children}
    </header>
  )
}

// One question to try. Nothing is saved and nobody is asked for anything: it is only a taste of what the app does.
function TryOne() {
  const q = TRY_QUESTION
  const [picked, setPicked] = useState(null)
  const result = picked == null ? null : checkTry(picked)
  const state = result ? (result.ok ? 'ok' : 'bad') : ''
  return (
    <div className="lp-try" role="group" aria-labelledby="lp-try-title">
      <div id="lp-try-title" className="lp-try-kicker"><i aria-hidden="true" />Try one now</div>
      <p className="lp-try-prompt">{q.prompt}</p>
      <p className="lp-try-sentence">
        {q.before} <span className="lp-try-gap" data-state={state}>{picked == null ? ' ' : q.options[picked]}</span> {q.after}
      </p>
      <div className="lp-try-opts">
        {q.options.map((o, i) => (
          <button key={o} type="button" className="lp-try-opt" disabled={result?.ok} aria-pressed={picked === i}
            data-state={picked === i ? state : ''} onClick={() => setPicked(i)}>
            {o}
          </button>
        ))}
      </div>
      <div className="lp-try-fb" role="status" aria-live="polite" data-tone={state}>
        {!result && <span>Tap an answer to check it.</span>}
        {result && <span>{result.text}</span>}
        {result?.ok && (
          <Link to="/play" className="lp-btn lp-btn--lime lp-try-more">
            Five more in the Daily 5 <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  )
}

// The exam name in the headline changes every few seconds. The heading itself says "exam" (lp-sr); with reduced motion the word stays "exam".
const ROLL = ['IELTS', 'ELLT', 'DET', 'PTE', 'TOEFL']
function RollingExam() {
  const reduced = prefersReducedMotion()
  const [i, setI] = useState(0)
  useEffect(() => {
    if (reduced) return undefined
    const t = window.setInterval(() => setI(n => (n + 1) % ROLL.length), 2600)
    return () => window.clearInterval(t)
  }, [reduced])
  const word = reduced ? 'exam' : ROLL[i]
  return (
    <>
      <span className="lp-slot" aria-hidden="true"><span key={word} className="lp-slot-word">{word}</span></span>
      {/* the space keeps the heading's text readable to a search engine ("IELTS exam", not "IELTSexam"); at the end of the line it takes no room */}
      {' '}<span className="lp-sr">exam</span>
    </>
  )
}

/** The mascot on its lime orb, which sends out rings like a pulse */
function Mascot({ className = '' }) {
  return (
    <div className={className} aria-hidden="true">
      <div className="lp-orb"><i /><i /><i /></div>
      {/* The biggest thing on the first screen. fetchpriority is written in lower case because React 18 does not know the camel-case name. Chromium
          still asks for an <img> at low priority, so the home page's head also carries a high-priority preload for this file (scripts/prerender.mjs). */}
      <img className="lp-mascot" src="/brand/mascot.webp" alt="" width="560" height="448" fetchpriority="high" decoding="async" />
    </div>
  )
}

export default function Landing({ dark, setDark }) {
  const rootRef = useRef(null)
  const heroRef = useRef(null)
  const endRef = useRef(null)
  const { hash } = useLocation()
  const navigate = useNavigate()
  const compact = useMedia('(max-width: 719px)')
  // The header and the first screen follow the theme: the cobalt poster in dark, paper with cobalt ink in light. Without the prop (it is
  // always passed by App) the page keeps the poster. The panels further down are the same in both themes on purpose.
  const light = dark === false
  const lenis = useSmoothScroll()
  const heroSeen = useInView(heroRef, '0px')
  const [cubes, setCubes] = useState(false)
  const [party, setParty] = useState(false)
  const partied = useRef(false)

  useReveal(rootRef)
  useScrollVars(rootRef)

  // No bottom bar on this page (the stylesheet reads the attribute; the app's own theme code owns the body's class, so it is not used)
  useEffect(() => {
    document.body.dataset.lp = ''
    return () => { delete document.body.dataset.lp }
  }, [])

  // Arriving from another page starts at the top, and a link such as /#faq scrolls to its section. When the app takes over the ready-made
  // copy, a reader who has already scrolled it keeps their place.
  useEffect(() => {
    const id = hash ? decodeURIComponent(hash.slice(1)) : ''
    const target = id ? document.getElementById(id) : null
    if (target) target.scrollIntoView(); else if (!consumeTakeOver()) window.scrollTo(0, 0)
  }, [hash])

  // The app's copy skipped the start-up animation when it took over a page that was already on screen (landing.css). Once this page has
  // been left, a later visit is introduced as designed.
  useEffect(() => () => {
    document.documentElement.classList.remove('ellt-resumed')
    document.documentElement.style.removeProperty('--ellt-resumed')
  }, [])

  // The tilting tiles behind the headline: only where there is room for them, a decent device, and no request for less motion or less data
  useEffect(() => {
    const saveData = !!navigator.connection?.saveData
    const lowMemory = navigator.deviceMemory != null && navigator.deviceMemory < 4
    if (prefersReducedMotion() || saveData || lowMemory) return undefined
    const t = window.setTimeout(() => setCubes(true), 700)
    return () => window.clearTimeout(t)
  }, [])

  // A little confetti, once, when the visitor reaches the end
  useEffect(() => {
    const el = endRef.current
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return undefined
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !partied.current) { partied.current = true; setParty(true) }
    }, { threshold: 0.6 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // In-page links glide to their section (Lenis when it is running, the browser otherwise), and keyboard focus follows
  const goTo = useCallback(id => e => {
    const el = document.getElementById(id)
    if (!el) return
    e.preventDefault()
    if (lenis.current) lenis.current.scrollTo(el)   // Lenis reads the section's scroll-margin-top, so the header never covers its heading
    else el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' })
    el.focus({ preventScroll: true })
  }, [lenis])

  return (
    <div className="lp" ref={rootRef}>
      <a className="lp-skip" href="#skills" onClick={goTo('skills')}>Skip to the content</a>

      <header className={`lp-header ${light ? 'lp-light' : 'lp-dark'}`}>
        <div className="lp-header-in">
          <Link to="/" className="lp-brand" aria-label="ELLTPulse home">
            <img src="/brand/mascot.webp" alt="" width="45" height="36" />
            <span>ELLT<b>P</b>ulse</span>
          </Link>
          <nav className="lp-nav" aria-label="On this page">
            <a href="#skills" onClick={goTo('skills')}>Skills</a>
            <a href="#exams" onClick={goTo('exams')}>Exams</a>
            <a href="#how" onClick={goTo('how')}>How it works</a>
            <a href="#library" onClick={goTo('library')}>Library</a>
            <a href="#faq" onClick={goTo('faq')}>Questions</a>
          </nav>
          {setDark && (
            <button type="button" className="lp-pill lp-pill--icon" onClick={() => setDark(d => !d)} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
              {dark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
            </button>
          )}
          <Link to="/today" className="lp-pill">Log in</Link>
        </div>
        <div className="lp-progress" aria-hidden="true"><i data-progress /></div>
      </header>

      <main>
        <section ref={heroRef} className={`lp-hero ${light ? 'lp-light' : 'lp-dark'}`} aria-labelledby="lp-h1">
          <div className="lp-hero-bg" aria-hidden="true" data-drift="0.16">
            <div className="lp-cubes-wrap" data-on={cubes && heroSeen}>
              {cubes && (
                <Suspense fallback={null}>
                  {/* keyed by theme: a tile that has rippled keeps its colour as an inline style, so a new theme needs fresh tiles */}
                  <Cubes
                    key={light ? 'light' : 'dark'}
                    gridSize={compact ? 6 : 9} maxAngle={compact ? 36 : 46} radius={compact ? 2.4 : 3.3} cellGap={compact ? 6 : 10}
                    borderStyle={light ? '1px solid rgba(30, 75, 192, .2)' : '1px solid rgba(143, 176, 255, .24)'}
                    faceColor={light ? '#dde7ff' : '#0a2b80'} rippleColor={light ? '#9db9ff' : '#2a5bd7'} rippleSpeed={1.6}
                    autoAnimate rippleOnClick paused={!heroSeen}
                  />
                </Suspense>
              )}
            </div>
          </div>

          <div className="lp-wrap lp-hero-grid">
            <div className="lp-hero-copy" data-drift="0.04">
              <p className="lp-eyebrow" data-intro style={{ '--d': 0 }}><i aria-hidden="true" />Free practice for any English test</p>
              <h1 id="lp-h1" className="lp-h1" data-intro style={{ '--d': 1 }}>
                Practise English for your <RollingExam />
              </h1>
              <p className="lp-sub" data-intro style={{ '--d': 2 }}>
                Listening, Reading, Writing and Speaking, with a reason after every answer and AI feedback on your writing and speaking.
              </p>
              <div className="lp-ctas" data-intro style={{ '--d': 3 }}>
                <Link to="/today?signup=1" className="lp-btn lp-btn--lime">Create a free account</Link>
                <Link to="/play" className="lp-btn lp-btn--ghost">Try today's Daily 5</Link>
              </div>
              <p className="lp-note" data-intro style={{ '--d': 4 }}>
                <Check size={17} aria-hidden="true" />Free to start. The Daily 5 needs no account.
              </p>
            </div>

            <div className="lp-hero-art" data-drift="-0.06">
              {/* "fade": this block appears in place instead of rising 30px like the headline block (see landing.css) */}
              <div data-intro="fade" style={{ '--d': 2 }}>
                <Mascot className="lp-stage" />
                <TryOne />
              </div>
            </div>
          </div>

          <a href="#skills" className="lp-cue" onClick={goTo('skills')}>Scroll<ArrowDown size={18} aria-hidden="true" /></a>
        </section>

        <div className="lp-marquee" aria-hidden="true">
          <div className="lp-marquee-band">
            <div className="lp-marquee-track">
              {[0, 1].map(k => <ul className="lp-marquee-list" key={k}>{MARQUEE.map(m => <li key={m}>{m}</li>)}</ul>)}
            </div>
          </div>
        </div>

        <section id="skills" tabIndex={-1} className="lp-section lp-skills" aria-labelledby="lp-skills-h">
          <div className="lp-wrap">
            <Head id="lp-skills-h" kicker="The four skills" title="Every part of the exam, in one place"
              lead="Practise each skill the way the exam asks for it, and find out why an answer was right or wrong." />
            <ScrollStack stackPosition={compact ? 78 : 94} itemStackDistance={compact ? 14 : 20} itemDistance={compact ? 28 : 40} endSpace={compact ? 40 : 56}>
              {SKILLS.map(({ id, Icon, name, title, text, points, Demo }) => (
                <ScrollStackItem key={id} itemClassName={`lp-skill lp-skill--${id}`}>
                  <div className="lp-skill-copy">
                    <p className="lp-skill-tag"><Icon size={18} aria-hidden="true" />{name}</p>
                    <h3>{title}</h3>
                    <p>{text}</p>
                    <ul className="lp-skill-points">{points.map(p => <li key={p}><Check size={15} aria-hidden="true" />{p}</li>)}</ul>
                  </div>
                  <div className="lp-skill-art"><Demo /></div>
                </ScrollStackItem>
              ))}
            </ScrollStack>
          </div>
        </section>

        <section id="exams" tabIndex={-1} className="lp-section" aria-labelledby="lp-exams-h">
          <div className="lp-wrap">
            <Head id="lp-exams-h" kicker="Your exam" title="Pick your exam" lead="One account covers every test. Switch whenever you like." />
            <div className="lp-exams">
              {EXAMS.map((e, i) => (
                <article key={e.id} className={`lp-exam lp-exam--${e.id}`} data-rv style={{ '--d': i }}>
                  <h3>{e.name}</h3>
                  <p>{e.line}</p>
                  <ul className="lp-points">{e.points.map(p => <li key={p}><Check size={17} aria-hidden="true" />{p}</li>)}</ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="how" tabIndex={-1} className="lp-path-sec" aria-labelledby="lp-how-h">
          <div className="lp-wrap lp-path-grid">
            <div className="lp-path-head">
              <Head id="lp-how-h" kicker="How a lesson works" title="One idea at a time"
                lead="Every lesson follows the same path, so you always know what comes next. What you miss comes back until it sticks.">
                <div className="lp-mentor" data-rv style={{ '--d': 3 }}>
                  <UserCheck size={24} aria-hidden="true" />
                  <p><strong>Studying with a teacher or coach?</strong> A mentor can see your practice progress, send you messages and leave a note that shows on your Today screen.</p>
                </div>
              </Head>
            </div>
            <ol className="lp-path">
              {STEPS.map(({ Icon, title, text, chips }) => (
                <li key={title} className="lp-step" data-fill>
                  <span className="lp-node" aria-hidden="true"><Icon size={25} /></span>
                  <div className="lp-step-body" data-rv>
                    <h3>{title}</h3>
                    <p>{text}</p>
                    {chips && <ul className="lp-step-chips" aria-label="Review days">{chips.map(c => <li key={c}>{c}</li>)}</ul>}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="levels" tabIndex={-1} className="lp-section" aria-labelledby="lp-level-h">
          <div className="lp-wrap">
            <div className="lp-panel lp-level-panel lp-dark">
              <div>
                <Head id="lp-level-h" kicker="Levels and your buddy" title="Keep going. Level up."
                  lead="Practising earns XP and builds a streak. Every new level gives your buddy something new to wear, from an explorer hat to a golden halo." />
                <ul className="lp-ladder" aria-label="What each level unlocks">
                  {LADDER.map((u, i) => (
                    <li key={u.id} data-rv="pop" style={{ '--d': i + 2 }}>
                      <span><Avatar avatar={u.avatar} size={64} /></span>
                      <b>Level {u.level}</b>
                      <small>{u.label}</small>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lp-level-card" data-rv style={{ '--d': 2 }}>
                <ProfileCard
                  label="An example buddy card"
                  portrait={<Avatar avatar={EXAMPLE_BUDDY} size={220} />}
                  name={EXAMPLE.name} title={`Level ${EXAMPLE.level}`}
                  handle={`${EXAMPLE_STREAK}-day streak`} handleIcon={<Flame size={18} aria-hidden="true" />}
                  status={`${EXAMPLE.xp.toLocaleString('en-GB')} XP`}
                  contactText="Make yours" onContactClick={() => navigate('/today?signup=1')} enableTilt={!prefersReducedMotion()}
                  iconUrl={STARS} innerGradient="linear-gradient(150deg, #2146b8cc 0%, #0a1f63 55%, #1f6a0f99 130%)"
                  behindGlowColor="rgba(88, 204, 2, .5)" behindGlowSize="55%"
                />
                <p className="lp-level-cap">An example card. Everyone starts at level 1 and picks their own buddy.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="daily" tabIndex={-1} className="lp-section" aria-labelledby="lp-daily-h">
          <div className="lp-wrap">
            <div className="lp-daily-panel">
              <div>
                <Head id="lp-daily-h" kicker="The Daily 5" title="Two minutes a day"
                  lead="The Daily 5 is five quick English questions, the same for everyone each day. No account needed, and you can share your result with a friend." />
                <ul className="lp-kinds" aria-label="What is in it">
                  {DAILY5_KINDS.map((k, i) => <li key={k} data-rv="pop" style={{ '--d': i + 2 }}>{k}</li>)}
                </ul>
              </div>
              <Link to="/play" className="lp-btn lp-btn--ink" data-rv style={{ '--d': 4 }}>Play today's Daily 5</Link>
            </div>
          </div>
        </section>

        {ADSTERRA_LIVE && <Suspense fallback={null}><AdBanner /></Suspense>}

        <section id="library" tabIndex={-1} className="lp-section" aria-labelledby="lp-library-h">
          <div className="lp-wrap">
            <Head id="lp-library-h" kicker="Learning Library" title="Read it once, get it right"
              lead="Free articles on grammar, vocabulary and exam skills. One point at a time, with examples and a short check at the end." />
            <ul className="lp-lib">
              {homeArticles().map((a, i) => (
                <li key={a.slug} data-rv style={{ '--d': i }}>
                  <Link to={`/library/${a.slug}`} className="lp-lib-card">
                    <span className="lp-lib-cat">{categoryLabel(a.category)}</span>
                    <span className="lp-lib-title">{a.title}</span>
                    <span className="lp-lib-line">{a.line}</span>
                    <span className="lp-lib-go">Read the article<ArrowRight size={16} aria-hidden="true" /></span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="lp-lib-more"><Link to="/library" className="lp-btn lp-btn--lime" data-rv>See all articles</Link></div>
          </div>
        </section>

        <section id="faq" tabIndex={-1} className="lp-section" aria-labelledby="lp-faq-h">
          <div className="lp-wrap">
            <Head id="lp-faq-h" kicker="Good to know" title="Questions" center />
            <div className="lp-faq-list">
              {FAQ.map(({ q, a }, i) => (
                <details key={q} className="lp-faq" data-rv style={{ '--d': i }}>
                  <summary>{q}<ChevronDown size={22} aria-hidden="true" /></summary>
                  <div className="lp-faq-a">{a}</div>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section ref={endRef} className="lp-section lp-end" aria-labelledby="lp-end-h">
          <div className="lp-wrap">
            <div className="lp-panel lp-end-panel lp-dark" data-rv>
              <Mascot className="lp-end-art" />
              <h2 id="lp-end-h" className="lp-h2">Start practising today</h2>
              <p className="lp-lead">It is free to start, and it takes a minute to sign up.</p>
              <div className="lp-ctas">
                <Link to="/today?signup=1" className="lp-btn lp-btn--lime">Create a free account</Link>
                <Link to="/today" className="lp-btn lp-btn--ghost">I have an account</Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap">
          <SiteFooter />
        </div>
      </footer>

      <Confetti active={party} onDone={() => setParty(false)} sound={false} />
    </div>
  )
}
