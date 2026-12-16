import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, Check, ChevronDown, ClipboardList, Dumbbell, GraduationCap, Headphones, Languages, Mic, PenLine, TrendingUp, UserCheck } from 'lucide-react'
import PublicShell from './game/PublicShell'
import { DAILY5_KINDS, TRY_QUESTION, checkTry } from '../lib/landing'

// The home page for visitors who are not signed in. Everything on it is a real feature of the app: nothing here is
// promised that the app does not do. It loads on its own, so signed-in students never download it.

const SKILLS = [
  { Icon: Headphones, name: 'Listening', color: 'var(--blue)',   bg: 'var(--blueBg)',   text: 'Exam-style audio with the questions that go with it. Replay and skip around, then see why each answer is right.' },
  { Icon: BookOpen,   name: 'Reading',   color: 'var(--amber)',  bg: 'var(--amberBg)',  text: 'Passages and question types from the exam, with an explanation after every answer.' },
  { Icon: PenLine,    name: 'Writing',   color: 'var(--purple)', bg: 'var(--purpleBg)', text: 'Write your answer, then get AI feedback on what to fix and how to make it better.' },
  { Icon: Mic,        name: 'Speaking',  color: 'var(--coral)',  bg: 'var(--coralBg)',  text: 'Say your answer out loud, then get feedback on what you said.' },
]

const EXAMS = [
  { name: 'IELTS', color: 'var(--blueT)', line: 'Practice tests for all four skills, in the IELTS style.',
    points: ['Listening and Reading, every answer explained', 'Writing tasks with AI feedback', 'Speaking you answer out loud'] },
  { name: 'ELLT', color: 'var(--greenT)', line: 'Practice and a full mock test for the ELLT.',
    points: ['Practice tests for each skill', 'A full mock: all four sections back to back', 'Band scores tracked on your Progress page'] },
  { name: 'DET', color: 'var(--purpleT)', line: 'Practice for every Duolingo English Test question type.',
    points: ['Read and Complete, Listen and Type, Read Aloud and the rest', 'Uses the sample questions Duolingo publishes', 'A Quick Check mix for a fast warm-up'] },
]

const STEPS = [
  { Icon: GraduationCap, color: 'var(--green)',  title: 'Learn',    text: 'Short guided lessons teach one idea at a time. Anything you miss comes back for review, so it sticks.' },
  { Icon: Dumbbell,      color: 'var(--blue)',   title: 'Practise', text: 'Exam-style tests, full mocks and every DET question type, with a reason after each answer.' },
  { Icon: TrendingUp,    color: 'var(--purple)', title: 'Track',    text: 'Today gives you a plan to follow. Streaks, XP and progress charts show how far you have come.' },
]

const FAQ = [
  { q: 'Is it free?', a: 'You can create an account and start practising for free. The Daily 5 needs no account at all.' },
  { q: 'Is this the official exam site?', a: 'No. ELLTPulse is an independent study tool. It is not affiliated with, endorsed by or sponsored by Oxford, Cambridge, IELTS, Duolingo or any exam board, and the scores and bands you see are practice estimates.' },
  { q: 'What do I need to use it?', a: 'A phone, tablet or computer with an up-to-date browser, and headphones for the listening tests. For speaking practice, Chrome, Edge and Safari can turn your speech into text. In other browsers you can type your answer instead.' },
  { q: 'Who can see my progress?', a: <>You can. If you have a mentor, they can also see your practice progress so they can help you improve. The <Link to="/privacy" style={{ color: 'var(--blueT)', fontWeight: 800 }}>privacy page</Link> says in plain words what the site keeps.</> },
]

const CSS = `
.lp-hero { display: grid; gap: 34px; align-items: center; padding-top: 6px; }
@media (min-width: 880px) { .lp-hero { grid-template-columns: minmax(0, 1.08fr) minmax(0, .92fr); gap: 56px; padding-top: 30px; } }
.lp-chips { display: flex; flex-wrap: wrap; gap: 8px; list-style: none; }
.lp-chips li { padding: 5px 14px; border-radius: 99px; background: var(--bg2); border: 2px solid var(--border); font-size: 12px; font-weight: 900; letter-spacing: .6px; color: var(--textM); }
.lp-h1 { font-size: clamp(34px, 8.6vw, 56px); font-weight: 900; line-height: 1.06; letter-spacing: -.025em; color: var(--text); margin: 16px 0 14px; text-wrap: balance; }
.lp-sub { font-size: clamp(16px, 2.6vw, 19px); font-weight: 600; line-height: 1.6; color: var(--textM); max-width: 34em; }
.lp-ctas { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 26px; }
.lp-ctas .duo-btn, .lp-band .duo-btn { text-decoration: none; padding: 16px 26px; font-size: 15px; }
@media (max-width: 479px) { .lp-ctas { flex-direction: column; } }
.lp-note { display: flex; align-items: center; gap: 8px; margin-top: 14px; font-size: 13px; font-weight: 700; color: var(--textM); }

.lp-art { position: relative; width: 100%; max-width: 440px; margin: 0 auto; }
.lp-art::before { content: ''; position: absolute; inset: -8% -3% 0; background: radial-gradient(closest-side, var(--greenBg), transparent); border-radius: 50%; z-index: 0; }
.lp-mascot { position: relative; z-index: 1; display: block; width: min(190px, 46%); height: auto; margin: 0 auto -15px; }
@media (prefers-reduced-motion: no-preference) { .lp-mascot { animation: lp-float 4.5s ease-in-out infinite; } }
@keyframes lp-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-7px); } }

.lp-card { position: relative; z-index: 0; background: var(--bg2); border: 2px solid var(--border); border-bottom: 4px solid var(--borderB); border-radius: 20px; padding: 18px; }
.lp-kicker { font-size: 12px; font-weight: 900; letter-spacing: .8px; text-transform: uppercase; color: var(--textM); }
.lp-sentence { font-size: 22px; font-weight: 800; line-height: 1.5; color: var(--text); margin: 6px 0 16px; }
.lp-gap { display: inline-block; min-width: 76px; padding: 0 6px; text-align: center; border-bottom: 3px solid var(--borderB); color: var(--blueT); }
.lp-gap[data-state="ok"] { color: var(--greenT); border-color: var(--green); }
.lp-gap[data-state="bad"] { color: var(--coralT); border-color: var(--coral); }
.lp-opts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.lp-opt { min-height: 52px; padding: 10px; border-radius: 12px; border: 2px solid var(--border); border-bottom: 4px solid var(--borderB); background: var(--bg2); color: var(--text); font: 800 16px/1.2 'Nunito', system-ui, sans-serif; cursor: pointer; transition: transform .1s, border-color .15s, background .15s; }
.lp-opt:hover:not(:disabled) { border-color: var(--blue); background: var(--blueBg); }
.lp-opt:active:not(:disabled) { transform: translateY(2px); }
.lp-opt:disabled { cursor: default; }
.lp-opt[data-state="ok"] { border-color: var(--green); background: var(--greenBg); color: var(--greenT); }
.lp-opt[data-state="bad"] { border-color: var(--coral); background: var(--coralBg); color: var(--coralT); }
.lp-fb { margin-top: 14px; min-height: 64px; padding: 12px 14px; border-radius: 14px; background: var(--bg3); color: var(--textM); font-size: 14px; font-weight: 700; line-height: 1.5; display: flex; flex-direction: column; justify-content: center; gap: 10px; }
.lp-fb[data-tone="ok"] { background: var(--greenBg); color: var(--greenT); box-shadow: inset 0 0 0 2px var(--greenBdr); }
.lp-fb[data-tone="bad"] { background: var(--coralBg); color: var(--coralT); box-shadow: inset 0 0 0 2px var(--coralBdr); }
.lp-fb a { align-self: flex-start; }

.lp-section { margin-top: 64px; }
@media (max-width: 639px) { .lp-section { margin-top: 52px; } }
.lp-h2 { font-size: clamp(25px, 4.6vw, 34px); font-weight: 900; line-height: 1.15; letter-spacing: -.015em; color: var(--text); text-wrap: balance; }
.lp-lead { font-size: 16px; font-weight: 600; line-height: 1.6; color: var(--textM); max-width: 38em; margin-top: 8px; }
.lp-grid { display: grid; gap: 14px; margin-top: 22px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); }
.lp-tile { background: var(--bg2); border: 2px solid var(--border); border-bottom: 4px solid var(--borderB); border-radius: 18px; padding: 18px; }
.lp-tile h3 { font-size: 18px; font-weight: 900; color: var(--text); margin: 12px 0 6px; }
.lp-tile p { font-size: 14px; font-weight: 600; line-height: 1.6; color: var(--textM); }
.lp-icon { width: 48px; height: 48px; border-radius: 14px; display: flex; align-items: center; justify-content: center; }
.lp-points { list-style: none; display: grid; gap: 9px; margin-top: 14px; }
.lp-points li { display: flex; gap: 9px; align-items: flex-start; font-size: 14px; font-weight: 700; line-height: 1.5; color: var(--text); }
.lp-points svg { flex: none; margin-top: 2px; color: var(--greenT); }
.lp-num { width: 30px; height: 30px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 900; color: #fff; flex: none; }

.lp-band { margin-top: 64px; display: grid; gap: 18px; align-items: center; padding: 24px; border-radius: 22px; background: var(--greenBg); border: 2px solid var(--greenBdr); border-bottom-width: 4px; }
@media (min-width: 760px) { .lp-band { grid-template-columns: 1fr auto; gap: 32px; padding: 30px 32px; } }
.lp-band p { font-size: 16px; font-weight: 600; line-height: 1.6; color: var(--text); margin-top: 8px; max-width: 36em; }
.lp-mentor { margin-top: 20px; display: flex; gap: 14px; align-items: flex-start; padding: 16px 18px; border-radius: 18px; background: var(--bg2); border: 2px solid var(--border); }
.lp-mentor p { font-size: 14px; font-weight: 600; line-height: 1.6; color: var(--textM); }
.lp-mentor strong { color: var(--text); font-weight: 900; }

.lp-faq { background: var(--bg2); border: 2px solid var(--border); border-radius: 16px; }
.lp-faq + .lp-faq { margin-top: 10px; }
.lp-faq summary { list-style: none; display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 56px; padding: 12px 16px; cursor: pointer; font-size: 16px; font-weight: 800; color: var(--text); }
.lp-faq summary::-webkit-details-marker { display: none; }
.lp-faq summary svg { flex: none; color: var(--textM); transition: transform .2s; }
.lp-faq[open] summary svg { transform: rotate(180deg); }
.lp-faq p { padding: 0 16px 16px; font-size: 15px; font-weight: 600; line-height: 1.65; color: var(--textM); }
.lp-end { margin-top: 64px; text-align: center; padding: 8px 0 4px; }
.lp-end .lp-ctas { justify-content: center; }

.lp a:focus-visible, .lp button:focus-visible, .lp summary:focus-visible { outline: 3px solid var(--blue); outline-offset: 3px; }
`

// One question to try. Nothing is saved and nobody is asked for anything: it is only a taste of what the app does.
function TryOne() {
  const q = TRY_QUESTION
  const [picked, setPicked] = useState(null)
  const result = picked == null ? null : checkTry(picked)
  const state = result ? (result.ok ? 'ok' : 'bad') : ''
  return (
    <div className="lp-card" role="group" aria-labelledby="lp-try-title">
      <div id="lp-try-title" className="lp-kicker">Try one now</div>
      <p style={{ fontSize: 13, fontWeight: 800, color: 'var(--textM)', marginTop: 10 }}>{q.prompt}</p>
      <p className="lp-sentence">
        {q.before} <span className="lp-gap" data-state={state}>{picked == null ? ' ' : q.options[picked]}</span> {q.after}
      </p>
      <div className="lp-opts">
        {q.options.map((o, i) => (
          <button key={o} type="button" className="lp-opt" disabled={result?.ok} aria-pressed={picked === i}
            data-state={picked === i ? state : ''} onClick={() => setPicked(i)}>
            {o}
          </button>
        ))}
      </div>
      <div className="lp-fb" role="status" aria-live="polite" data-tone={state}>
        {!result && <span>Tap an answer to check it.</span>}
        {result && <span>{result.text}</span>}
        {result?.ok && (
          <Link to="/play" className="duo-btn duo-btn-green" style={{ textDecoration: 'none', padding: '10px 16px', fontSize: 13 }}>
            Five more in the Daily 5 <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
      </div>
    </div>
  )
}

export default function Landing({ dark, setDark }) {
  return (
    <PublicShell dark={dark} setDark={setDark} width={1040}>
      <style>{CSS}</style>
      <div className="lp">

        <section className="lp-hero" aria-labelledby="lp-h1">
          <div className="anim-fadeUp">
            <ul className="lp-chips" aria-label="Exams covered"><li>IELTS</li><li>ELLT</li><li>DET</li></ul>
            <h1 id="lp-h1" className="lp-h1">Practise English for your <span style={{ color: 'var(--greenT)' }}>exam</span></h1>
            <p className="lp-sub">Listening, Reading, Writing and Speaking, with a reason after every answer and AI feedback on your writing and speaking.</p>
            <div className="lp-ctas">
              <Link to="/today?signup=1" className="duo-btn duo-btn-green">Create a free account</Link>
              <Link to="/play" className="duo-btn duo-btn-outline">Try today's Daily 5</Link>
            </div>
            <p className="lp-note"><Check size={16} aria-hidden="true" style={{ color: 'var(--greenT)' }} />Free to start. The Daily 5 needs no account.</p>
          </div>
          <div className="lp-art">
            <img className="lp-mascot" src="/brand/mascot.webp" alt="" width="560" height="448" />
            <TryOne />
          </div>
        </section>

        <section className="lp-section" aria-labelledby="lp-skills">
          <h2 id="lp-skills" className="lp-h2">Every part of the exam, in one place</h2>
          <p className="lp-lead">Practise each skill the way the exam asks for it, and find out why an answer was right or wrong.</p>
          <div className="lp-grid">
            {SKILLS.map(({ Icon, name, color, bg, text }) => (
              <div key={name} className="lp-tile">
                <div className="lp-icon" style={{ background: bg, color }}><Icon size={26} aria-hidden="true" /></div>
                <h3>{name}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="lp-section" aria-labelledby="lp-exams">
          <h2 id="lp-exams" className="lp-h2">Pick your exam</h2>
          <p className="lp-lead">One account covers all three. Switch whenever you like.</p>
          <div className="lp-grid">
            {EXAMS.map(e => (
              <div key={e.name} className="lp-tile">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {e.name === 'DET' ? <Languages size={22} aria-hidden="true" style={{ color: e.color }} /> : <ClipboardList size={22} aria-hidden="true" style={{ color: e.color }} />}
                  <h3 style={{ margin: 0, fontSize: 22, color: e.color }}>{e.name}</h3>
                </div>
                <p style={{ marginTop: 8 }}>{e.line}</p>
                <ul className="lp-points">
                  {e.points.map(p => <li key={p}><Check size={16} aria-hidden="true" />{p}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="lp-section" aria-labelledby="lp-how">
          <h2 id="lp-how" className="lp-h2">A plan you can follow</h2>
          <p className="lp-lead">Learn it, practise it, and see it improve.</p>
          <div className="lp-grid">
            {STEPS.map(({ Icon, color, title, text }, i) => (
              <div key={title} className="lp-tile">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="lp-num" style={{ background: color }} aria-hidden="true">{i + 1}</span>
                  <Icon size={22} aria-hidden="true" style={{ color: 'var(--textM)' }} />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
          <div className="lp-mentor">
            <UserCheck size={24} aria-hidden="true" style={{ color: 'var(--blueT)', flex: 'none', marginTop: 1 }} />
            <p><strong>Studying with a teacher or coach?</strong> A mentor can see your practice progress, send you messages and leave a note that shows on your Today screen.</p>
          </div>
        </section>

        <section className="lp-band" aria-labelledby="lp-daily">
          <div>
            <h2 id="lp-daily" className="lp-h2">Two minutes a day</h2>
            <p>The Daily 5 is five quick English questions, the same for everyone each day. No account needed, and you can share your result with a friend.</p>
            <ul className="lp-chips" aria-label="What is in it" style={{ marginTop: 14 }}>
              {DAILY5_KINDS.map(k => <li key={k}>{k}</li>)}
            </ul>
          </div>
          <Link to="/play" className="duo-btn duo-btn-green">Play today's Daily 5</Link>
        </section>

        <section className="lp-section" id="faq" aria-labelledby="lp-faq-h">
          <h2 id="lp-faq-h" className="lp-h2" style={{ marginBottom: 18 }}>Questions</h2>
          {FAQ.map(({ q, a }) => (
            <details key={q} className="lp-faq">
              <summary>{q}<ChevronDown size={20} aria-hidden="true" /></summary>
              <p>{a}</p>
            </details>
          ))}
        </section>

        <section className="lp-end" aria-labelledby="lp-end-h">
          <img src="/brand/mascot.webp" alt="" width="560" height="448" style={{ display: 'block', margin: '0 auto 6px', width: 120, height: 'auto' }} />
          <h2 id="lp-end-h" className="lp-h2">Start practising today</h2>
          <p className="lp-lead" style={{ margin: '8px auto 0' }}>It is free to start, and it takes a minute to sign up.</p>
          <div className="lp-ctas">
            <Link to="/today?signup=1" className="duo-btn duo-btn-green">Create a free account</Link>
            <Link to="/today" className="duo-btn duo-btn-outline">I have an account</Link>
          </div>
        </section>

      </div>
    </PublicShell>
  )
}
