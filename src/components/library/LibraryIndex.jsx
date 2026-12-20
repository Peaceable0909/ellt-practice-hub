import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Library } from 'lucide-react'
import PublicShell from '../game/PublicShell'
import { A } from '../trust/Doc'
import { TOPIC_PAGES } from '../../lib/topics'
import { filterArticles, indexView, newestDay } from '../../lib/library'
import { embeddedData, fetchIndex, internalLinks, spendEmbedded } from '../../lib/libraryClient'
import { applyHead, buildLibraryHead } from '../../lib/seo'
import { ORIGIN } from '../../lib/origin'
import './library.css'

// /library: the articles that have been published, with a search box and a button for each topic.
//
// The page that comes from the server already holds the list (worker/library.js), so it can be read without scripts, and the app
// draws the same page again from the same data (src/lib/library.js builds the pieces for both). Searching and choosing a topic
// happen here, in the browser, over the list the page already has.

const noop = () => {}
// Putting the focus back needs the page, which the server build does not have (and React would warn about a layout effect there)
const useAfterRender = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** The page itself. `view` is what the list and the topic buttons say (indexView in src/lib/library.js); the build passes markers instead of real text. */
export function IndexView({ view, q = '', onQuery = noop, onPick = noop, onClear = noop, retry = null, loggedIn = false, dark, setDark }) {
  const navigate = useNavigate()
  const follow = useMemo(() => internalLinks(navigate), [navigate])
  const root = useRef(null)
  const focusAfter = useRef(null)

  // The buttons and the list are HTML text (the Worker fills them in), so a click is read from the page, and a topic button that is
  // pressed is replaced with a new one: put the keyboard focus back on it so that nobody loses their place.
  const onClick = event => {
    const chip = event.target.closest?.('[data-category]')
    if (chip) { focusAfter.current = chip.dataset.category; onPick(chip.dataset.category); return }
    if (event.target.closest?.('[data-clear]')) { onClear(); return }
    follow(event)
  }
  useAfterRender(() => {
    if (focusAfter.current === null) return
    const id = focusAfter.current
    focusAfter.current = null
    root.current?.querySelector(`[data-category="${id}"]`)?.focus()
  })

  return (
    <PublicShell loggedIn={loggedIn} dark={dark} setDark={setDark} width={720}>
      <div className="lib" data-count={view.count} ref={root} onClick={onClick}>
        <header>
          <p className="lib-tag"><Library size={16} aria-hidden="true" />English study articles</p>
          <h1 className="lib-h1">Learning Library</h1>
          <p className="lib-lead">Free articles on English grammar, vocabulary, reading, listening, writing and speaking, and on getting ready for your exam. Read them here, then practise on ELLTPulse.</p>
        </header>

        <div className="lib-search" role="search">
          <label className="lib-search-label" htmlFor="lib-search">Search the library</label>
          <input id="lib-search" className="lib-input" type="search" value={q} onChange={e => onQuery(e.target.value)} autoComplete="off" enterKeyHint="search" placeholder="Try “present perfect” or “IELTS writing”" />
        </div>
        <div dangerouslySetInnerHTML={{ __html: view.chipsHtml }} />
        {retry && <p className="lib-problem" role="alert">We could not load the articles just now. Check your connection, then <button type="button" className="lib-link" onClick={retry}>try again</button>.</p>}
        <div id="lib-results" className="lib-results" aria-live="polite" dangerouslySetInnerHTML={{ __html: view.resultsHtml }} />

        <section className="lib-guides-box" aria-labelledby="lib-guides">
          <h2 id="lib-guides" className="lib-h2">Study guides</h2>
          <p>Longer guides to each skill and exam, each with a short exercise you can try straight away.</p>
          <ul className="lib-guides-list">{TOPIC_PAGES.map(t => <li key={t.path}><Link to={t.path}>{t.label}</Link></li>)}</ul>
        </section>

        <p className="lib-note">
          ELLTPulse is an independent study tool. It is not connected to any exam board or test provider (see the <A to="/disclaimer">exam disclaimer</A>).
          If you find a mistake in an article, please <A to="/contact">tell us</A>.
        </p>
      </div>
    </PublicShell>
  )
}

export default function LibraryIndex(props) {
  // The build draws the page once with markers where the words go (scripts/prerender.mjs); the Worker fills them in for each visit.
  if (props.view) return <IndexView {...props} />
  return <IndexLoader {...props} />
}

function IndexLoader({ loggedIn, dark, setDark }) {
  const [state, setState] = useState(() => {
    const data = embeddedData('index')
    return data ? { status: 'ready', articles: data.articles } : { status: 'loading', articles: [] }
  })
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => { spendEmbedded() }, [])

  // The list was not in the page (the page came from the static file, or the app moved here from another page): ask the server
  useEffect(() => {
    if (state.status === 'ready') return undefined
    let live = true
    setState(s => (s.status === 'error' ? { status: 'loading', articles: [] } : s))
    fetchIndex().then(res => { if (live) setState(res.ok ? { status: 'ready', articles: res.articles } : { status: 'error', articles: [] }) })
    return () => { live = false }
  }, [attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  // Search engines are only asked to list the page when there is something on it
  useEffect(() => {
    if (state.status === 'ready') applyHead(document, buildLibraryHead(ORIGIN, { count: state.articles.length, updated: newestDay(state.articles) }))
  }, [state])

  const { articles } = state
  const shown = useMemo(() => filterArticles(articles, { q, category }), [articles, q, category])
  // When the list could not be loaded there is nothing to say about it: the message above says so
  const view = useMemo(() => (state.status === 'error' ? { count: '0', chipsHtml: '', resultsHtml: '' } : indexView(articles, shown, { q, category })), [state.status, articles, shown, q, category])
  const clear = useCallback(() => { setQ(''); setCategory('') }, [])
  const pick = useCallback(id => setCategory(c => (c === id ? '' : id)), [])

  return <IndexView view={view} q={q} onQuery={setQ} onPick={pick} onClear={clear} retry={state.status === 'error' ? () => setAttempt(n => n + 1) : null} loggedIn={loggedIn} dark={dark} setDark={setDark} />
}
