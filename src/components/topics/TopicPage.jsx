import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, BookText, Check, ClipboardCheck, Compass, Headphones, Languages, Lightbulb, Mic, MonitorSmartphone, PenLine, X } from 'lucide-react'
import PublicShell from '../game/PublicShell'
import { A, Short } from '../trust/Doc'
import { pageFor } from '../../lib/seo'
import { tokens } from '../../lib/inline'
import { TOPIC_PAGES } from '../../lib/topics'
import { guideArticles } from '../../lib/libraryLinks'
import { categoryLabel } from '../../lib/libraryCore'
import './topics.css'

// The template every study guide shares (src/lib/topics.js lists them; each guide's own words are in its file here).
// A guide is data: a heading, a lead, "the short version", sections made of a few kinds of block, a short exercise, what
// ELLTPulse offers for the skill, and where to go next. Keeping the shape the same means every guide has a clear heading order,
// a way to jump to each part, and the same honest closing note, and a test holds each one to the same standard.

const ICONS = {
  '/english-learning': Compass, '/english-grammar-practice': BookText, '/english-vocabulary-practice': Languages,
  '/english-reading-practice': BookOpen, '/english-listening-practice': Headphones, '/english-writing-practice': PenLine,
  '/english-speaking-practice': Mic, '/duolingo-english-test-practice': MonitorSmartphone, '/oxford-ellt-practice': ClipboardCheck,
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** '2026-12-19' as '19 December 2026' */
export function longDay(day) {
  const [y, m, d] = String(day).split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

/** The id a heading gets, so that "In this guide" can jump to it: 'Why order matters' becomes 'why-order-matters'. */
export const slug = text => String(text).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

function Inline({ text }) {
  return tokens(text).map((t, i) => {
    if (t.type === 'bold') return <b key={i}>{t.text}</b>
    if (t.type === 'link') return t.href.startsWith('/') ? <A key={i} to={t.href}>{t.text}</A> : <A key={i} href={t.href}>{t.text}</A>
    return t.text
  })
}

function Block({ block }) {
  if (typeof block === 'string') return <p className="tp-p"><Inline text={block} /></p>
  if (block.h3) return <h3 className="tp-h3">{block.h3}</h3>
  if (block.ul) return <ul className="tp-list">{block.ul.map((t, i) => <li key={i}><Inline text={t} /></li>)}</ul>
  if (block.ol) return <ol className="tp-list">{block.ol.map((t, i) => <li key={i}><Inline text={t} /></li>)}</ol>
  if (block.tip) return <aside className="tp-tip"><Lightbulb size={20} aria-hidden="true" /><p><b>Tip.</b> <Inline text={block.tip} /></p></aside>
  if (block.example) {
    const { label = 'Example', lines } = block.example
    return (
      <div className="tp-ex">
        <p className="tp-ex-label">{label}</p>
        {lines.map((l, i) => <p key={i} className="tp-ex-line"><Inline text={l} /></p>)}
      </div>
    )
  }
  if (block.fix) {
    const [badTag, goodTag] = block.labels || ['Not this:', 'Say this:']
    return (
      <div className="tp-fixes">
        {block.fix.map((f, i) => (
          <div key={i} className="tp-fix">
            <p className="tp-fix-bad"><X size={16} aria-hidden="true" /><span><span className="tp-fix-tag">{badTag}</span> <Inline text={f.wrong} /></span></p>
            <p className="tp-fix-good"><Check size={16} aria-hidden="true" /><span><span className="tp-fix-tag">{goodTag}</span> <Inline text={f.right} /></span></p>
            {f.why && <p className="tp-fix-why"><Inline text={f.why} /></p>}
          </div>
        ))}
      </div>
    )
  }
  if (block.table) {
    const { caption, head, rows } = block.table
    return (
      <div className="tp-table-wrap" role="region" aria-label={caption} tabIndex={0}>
        <table className="tp-table">
          <caption>{caption}</caption>
          <thead><tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row"><Inline text={c} /></th> : <td key={j}><Inline text={c} /></td>))}</tr>)}</tbody>
        </table>
      </div>
    )
  }
  return null
}

function TextCard({ text }) {
  return (
    <div className="tp-text">
      <p className="tp-ex-label">{text.label}</p>
      {text.title && <p className="tp-text-title">{text.title}</p>}
      {text.paragraphs.map((t, i) => <p key={i} className="tp-text-p"><Inline text={t} /></p>)}
    </div>
  )
}

const LETTERS = 'ABCDEFGH'

export default function TopicPage({ content, loggedIn = false, dark, setDark }) {
  const page = pageFor(content.path)
  const Icon = ICONS[content.path] || Compass
  const group = TOPIC_PAGES.find(p => p.path === content.path)?.group
  const articles = guideArticles(content.path)
  const tryId = 'try-it', practiseId = 'practise'
  const jumps = [...content.sections.map(s => ({ id: slug(s.h2), text: s.h2 })), { id: tryId, text: content.exercise.heading }, { id: practiseId, text: content.practise.heading }]

  return (
    <PublicShell loggedIn={loggedIn} dark={dark} setDark={setDark} width={720} wide>
      <article className={`tp tp--${group}`}>
        <header>
          <p className="tp-chip"><Icon size={16} aria-hidden="true" />{group === 'exams' ? 'Exam guide' : 'Skill guide'}</p>
          <h1 className="tp-h1">{content.h1}</h1>
          <p className="tp-lead">{content.lead}</p>
          <p className="tp-meta">By ELLTPulse · Last updated <time dateTime={page.modified}>{longDay(page.modified)}</time></p>
        </header>

        <Short items={content.short} />

        {/* On a phone this sits between the short version and the first section; from 1000px up it is the side column (topics.css), and stays in view */}
        <div className="tp-side">
          <nav className="tp-toc" aria-label="In this guide">
            <p className="tp-toc-h">In this guide</p>
            <ol>{jumps.map(j => <li key={j.id}><a href={`#${j.id}`}>{j.text}</a></li>)}</ol>
          </nav>
          <div className="tp-cta">
            <p className="tp-cta-h">Practise on ELLTPulse</p>
            <p className="tp-cta-p">{loggedIn ? 'Pick up where you left off.' : 'Free to start. The Daily 5 needs no account.'}</p>
            {loggedIn
              ? <Link to="/today" className="tp-btn tp-btn--green">Open the app</Link>
              : <Link to="/today?signup=1" className="tp-btn tp-btn--green">Create a free account</Link>}
            <Link to="/play" className="tp-btn">Try today's Daily 5</Link>
          </div>
        </div>

        {content.sections.map(section => (
          <section key={section.h2} aria-labelledby={slug(section.h2)}>
            <h2 id={slug(section.h2)} className="tp-h2">{section.h2}</h2>
            {section.blocks.map((b, i) => <Block key={i} block={b} />)}
          </section>
        ))}

        <section id={tryId} aria-labelledby={`${tryId}-h`} className="tp-exercise">
          <h2 id={`${tryId}-h`} className="tp-h2">{content.exercise.heading}</h2>
          <p className="tp-p"><Inline text={content.exercise.intro} /></p>
          {content.exercise.text && <TextCard text={content.exercise.text} />}
          <ol className="tp-qs">
            {content.exercise.items.map((item, i) => (
              <li key={i} className="tp-q">
                <p className="tp-q-text"><Inline text={item.q} /></p>
                {item.options && <ol className="tp-q-opts">{item.options.map((o, j) => <li key={j}>{o}</li>)}</ol>}
                <details>
                  <summary>Show the answer</summary>
                  <p className="tp-q-a">
                    {item.options
                      ? <><b>Answer: {LETTERS[item.answer]}.</b> <Inline text={item.why} /></>
                      : <><b>Answer:</b> <Inline text={item.answer} />{item.why ? <> <Inline text={item.why} /></> : null}</>}
                  </p>
                </details>
              </li>
            ))}
          </ol>
        </section>

        <section id={practiseId} aria-labelledby={`${practiseId}-h`} className="tp-practise">
          <h2 id={`${practiseId}-h`} className="tp-h2">{content.practise.heading}</h2>
          <p className="tp-p"><Inline text={content.practise.intro} /></p>
          <ul className="tp-list">{content.practise.items.map((t, i) => <li key={i}><Inline text={t} /></li>)}</ul>
          <div className="tp-actions">
            <Link to="/today?signup=1" className="tp-btn tp-btn--green">Create a free account</Link>
            <Link to="/play" className="tp-btn">Try today's Daily 5</Link>
          </div>
        </section>

        {articles.length > 0 && (
          <section aria-labelledby="read-deeper" className="tp-related">
            <h2 id="read-deeper" className="tp-h2">Read deeper in the library</h2>
            <p className="tp-p">Longer articles on one point at a time, free in the <A to="/library">Learning Library</A>.</p>
            <ul className="tp-related-list">
              {articles.map(a => (
                <li key={a.slug}>
                  <Link to={`/library/${a.slug}`}><span className="tp-related-name">{a.title}<ArrowRight size={16} aria-hidden="true" /></span><span className="tp-related-why">{categoryLabel(a.category)}</span></Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="keep-going" className="tp-related">
          <h2 id="keep-going" className="tp-h2">Keep going</h2>
          <ul className="tp-related-list">
            {content.related.map(r => (
              <li key={r.to}>
                <Link to={r.to}><span className="tp-related-name">{pageFor(r.to)?.label}<ArrowRight size={16} aria-hidden="true" /></span><span className="tp-related-why">{r.text}</span></Link>
              </li>
            ))}
          </ul>
        </section>

        <p className="tp-note">
          ELLTPulse is an independent study tool. It is not connected to any exam board or test provider, and its scores are practice estimates, not official results (see the <A to="/disclaimer">exam disclaimer</A>).
          This guide was written with the help of AI and has not been checked by a teacher yet. If you find a mistake, please <A to="/contact">tell us</A>.
        </p>
      </article>
    </PublicShell>
  )
}
