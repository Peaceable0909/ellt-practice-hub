import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Flame, Play as PlayIcon, UserPlus } from 'lucide-react'
import PublicShell from './PublicShell'
import Daily5Quiz from './Daily5Quiz'
import Daily5Result from './Daily5Result'
import AdSlot from './AdSlot'
import AudioUnlock from './AudioUnlock'
import { deviceStorage } from './parts'
import { quietCard } from '../PlanBits'
import { CATEGORIES } from '../../data/daily5'
import { dailyStreak, loadPlay, playedOnDevice, prettyDate, savePlay, todayOnDevice } from '../../lib/daily5Days'
import './play.css'

// /play: the Daily 5 for anyone, no account. It is the page people land on from a shared result, so it has to work on a
// first visit, on a slow phone, and with the browser's storage switched off. What a visitor did is kept on their device only.

// The date on the visitor's clock; the page moves on to the next day by itself if it is left open overnight
function useToday() {
  const [today, setToday] = useState(todayOnDevice)
  useEffect(() => {
    const id = setInterval(() => setToday(t => { const n = todayOnDevice(); return n === t ? t : n }), 60000)
    return () => clearInterval(id)
  }, [])
  return today
}

export default function Play(props) {
  const today = useToday()
  return <PlayDay key={today} today={today} {...props} />
}

function PlayDay({ today, loggedIn, dark, setDark }) {
  const store = deviceStorage()
  const [done, setDone] = useState(() => loadPlay(store, today))     // { ids, ok } once played today
  const [phase, setPhase] = useState(done ? 'done' : 'intro')        // intro, playing or done
  const [justFinished, setJustFinished] = useState(false)
  const streak = useMemo(() => dailyStreak(playedOnDevice(store), today), [store, today, done])

  function finish({ row }) {
    const { ids, ok } = row.answers
    savePlay(store, today, ids, ok)
    setDone({ ids, ok })
    setJustFinished(true)
    setPhase('done')
  }

  const intro = (
    <div className="d5-intro">
      <img className="d5-art" src="/brand/mascot.webp" alt="" width="96" height="77" />
      <div className="d5-date">{/* the copy written at build time has no day to show: the visitor's own day appears once the app takes over */ typeof window === 'undefined' ? '\u00a0' : prettyDate(today)}</div>
      <h1 className="d5-h1">Today's Daily 5</h1>
      <p className="d5-lead">
        Five quick English questions, the same for everyone today. It takes about two minutes and you do not need an account.
      </p>
      <ul aria-label="What is in it" className="d5-chips">
        {CATEGORIES.map(c => (
          <li key={c.key} style={{ padding: '5px 12px', borderRadius: 99, background: 'var(--bg2)', border: '2px solid var(--border)', fontSize: 12, fontWeight: 800, color: 'var(--textM)' }}>{c.label}</li>
        ))}
      </ul>
      {streak > 0 && (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 16, padding: '6px 12px', borderRadius: 99, background: 'var(--amberBg)', border: '2px solid var(--amberBdr)', color: 'var(--amberT)', fontSize: 13, fontWeight: 900 }}>
          <Flame size={15} fill="currentColor" aria-hidden="true" /> You played {streak === 1 ? 'yesterday' : `${streak} days in a row`}. Keep it going.
        </div>
      )}
      <div>
        <button type="button" className="duo-btn duo-btn-green" onClick={() => setPhase('playing')} style={{ minHeight: 54, fontSize: 16, maxWidth: 320, width: '100%' }}>
          <PlayIcon size={18} fill="currentColor" aria-hidden="true" /> Start
        </button>
      </div>
      <div className="d5-ad"><AdSlot /></div>
    </div>
  )

  // What the page is, in words a search engine and a first-time visitor can both read. It is only shown before the first question.
  const about = (
    <section className="d5-about" aria-labelledby="d5-about-h">
      <h2 id="d5-about-h">How the Daily 5 works</h2>
      <p>
        Every day there are five new questions, and everyone gets the same five: one on vocabulary, one on word choice, one on grammar, one on fixing a
        sentence and one on reading a short text. After each answer you see whether it was right and a short reason why, and at the end you get a score
        out of five that you can share with friends.
      </p>
      <p>
        It is free, and you do not need an account. What you answered stays on your own device, only to count your days in a row. A new Daily 5 opens at midnight.
      </p>

      <h3>The five questions</h3>
      <ul>
        <li><b>Vocabulary.</b> A sentence with a gap and four words to choose from. Pick the word whose meaning fits, as you would in the vocabulary questions of an English test.</li>
        <li><b>Word choice.</b> Four words that all look possible, but only one that English speakers really use with the rest of the sentence. We <i>make</i> a mistake but we <i>do</i> homework. This is the skill behind <Link to="/library/collocations-that-make-english-sound-natural">collocations</Link>.</li>
        <li><b>Grammar.</b> Four forms of the same verb or structure. Choose the one the sentence needs, such as the right tense or the right <Link to="/library/the-four-conditionals-with-examples">conditional</Link>.</li>
        <li><b>Fix the sentence.</b> Four versions of one sentence, and only one has no mistake. It trains your eye for the errors that <Link to="/library/common-grammar-mistakes-that-cost-marks">cost marks in writing</Link>.</li>
        <li><b>Reading.</b> A short text and a question about it, such as its main idea or one detail. It is a very small version of a reading section, and it rewards finding the answer in the text, not guessing from memory.</li>
      </ul>

      <h3>How the score works</h3>
      <p>
        You get one point for each right answer, so your score is from 0 to 5. It is a quick check for today. It is not an exam result and it does not predict one.
        The reason shown after each answer is the most useful part, so read it even when you were right.
      </p>

      <h3>Why five questions a day</h3>
      <p>
        Short, regular practice is easier to keep up than one long session now and then, and two minutes is short enough to do on a bus or before bed.
        Each kind of question works through its own bank in a shuffled order and then starts again, so a question comes round again after a few weeks.
        That is on purpose: meeting a word or a rule a second time is how it starts to stick.
      </p>

      <h3>Where to go next</h3>
      <p>
        Every kind of question has a longer explanation in the <Link to="/library">Learning Library</Link>, for example the article on
        {' '}<Link to="/library/paraphrasing-five-techniques">paraphrasing</Link> for reading and vocabulary. Want more? <Link to="/english-learning">Read the study guides</Link> for IELTS, Oxford ELLT,
        Duolingo English Test, Pearson PTE, TOEFL and other English tests, or <Link to={loggedIn ? '/today' : '/today?signup=1'}>{loggedIn ? 'open the app' : 'make a free account'}</Link> for full practice tests.
      </p>
    </section>
  )

  const cta = (
    <div style={{ ...quietCard, marginTop: 18, padding: '16px 16px 14px', textAlign: 'center' }}>
      <div style={{ fontSize: 17, fontWeight: 900, color: 'var(--text)', marginBottom: 4 }}>Want more than five questions?</div>
      <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.55, color: 'var(--textM)', marginBottom: 12 }}>
        Make a free account for full practice tests, AI feedback on your writing, a study plan with reminders, and XP and levels that keep track of your progress.
      </div>
      <Link to={loggedIn ? '/today' : '/today?signup=1'} className="duo-btn duo-btn-green" style={{ textDecoration: 'none', minHeight: 50 }}>
        <UserPlus size={17} aria-hidden="true" /> {loggedIn ? 'Open the app' : 'Create a free account'}
      </Link>
    </div>
  )

  return (
    <PublicShell loggedIn={loggedIn} dark={dark} setDark={setDark} wide>
      <AudioUnlock />
      {phase === 'intro' && <>{intro}{about}</>}

      {phase === 'playing' && (
        <section aria-label="Daily 5" className="d5-focus" style={{ ...quietCard, padding: 16 }}>
          <Daily5Quiz dateKey={today} onFinish={finish} onQuit={() => setPhase('intro')} />
        </section>
      )}

      {phase === 'done' && done && (
        <div className="d5-focus">
          <section aria-label="Your Daily 5 result" style={{ ...quietCard, padding: 18 }}>
            <Daily5Result dateKey={today} ok={done.ok} ids={done.ids} streak={streak} celebrate={justFinished} shareUrl={`${window.location.origin}/play`} />
            <div style={{ marginTop: 14, fontSize: 12, fontWeight: 700, color: 'var(--textM)', textAlign: 'center' }}>A new Daily 5 opens at midnight. Come back tomorrow to keep your streak.</div>
          </section>
          {cta}
          <AdSlot />
        </div>
      )}
    </PublicShell>
  )
}
