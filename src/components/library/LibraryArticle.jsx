import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import PublicShell from '../game/PublicShell'
import NotFound from '../NotFound'
import { A } from '../trust/Doc'
import { articleView, slugOf } from '../../lib/library'
import { embeddedData, fetchArticle, internalLinks, spendEmbedded } from '../../lib/libraryClient'
import { applyHead, buildArticleHead, buildHead } from '../../lib/seo'
import { ORIGIN } from '../../lib/origin'
import './library.css'

// One article of the library, at /library/<address>.
//
// The page that comes from the server already holds the whole article (worker/library.js), so it can be read without scripts, and the
// app draws the same page again from the same data (articleView in src/lib/library.js builds the pieces for both). The article's own
// text arrives as HTML that src/lib/library.js made from what the editor typed: every piece of text in it is escaped, links are
// checked, and only a small set of elements exists. That is the only reason it is allowed to be put on the page as HTML.

/** The page itself. `view` is what an article says (articleView); the build passes markers instead of real text. */
export function ArticleView({ view, loggedIn = false, dark, setDark }) {
  const navigate = useNavigate()
  const follow = useMemo(() => internalLinks(navigate), [navigate])
  return (
    <PublicShell loggedIn={loggedIn} dark={dark} setDark={setDark} width={720} trail={[{ label: 'Library', to: '/library' }, { label: view.title }]}>
      <article className="lib lib--article" onClick={follow}>
        <header>
          <p className="lib-tag">{view.categoryLabel}</p>
          <h1 className="lib-h1">{view.title}</h1>
          <p className="lib-lead">{view.description}</p>
          <p className="lib-meta">{`By ELLTPulse · ${view.minutes} min read · Updated `}<time dateTime={view.updated}>{view.updatedLabel}</time></p>
        </header>

        <div dangerouslySetInnerHTML={{ __html: view.tocHtml }} />
        <div className="lib-body" dangerouslySetInnerHTML={{ __html: view.bodyHtml }} />

        <section className="lib-practise" aria-labelledby="lib-practise">
          <h2 id="lib-practise" className="lib-h2">Practise on ELLTPulse</h2>
          <p>Reading about English helps. Practising it helps more. ELLTPulse has free guided lessons, practice tests and a five-question game every day.</p>
          <div className="lib-actions">
            <Link to="/today?signup=1" className="lib-btn lib-btn--green">Create a free account</Link>
            <Link to="/play" className="lib-btn">Try today's Daily 5</Link>
          </div>
        </section>

        <div className="lib-related" dangerouslySetInnerHTML={{ __html: view.relatedHtml }} />

        <p className="lib-note">
          ELLTPulse is an independent study tool. It is not connected to any exam board or test provider, and its scores are practice estimates, not official results (see the <A to="/disclaimer">exam disclaimer</A>).
          If you find a mistake in this article, please <A to="/contact">tell us</A>.
        </p>
      </article>
    </PublicShell>
  )
}

export default function LibraryArticle(props) {
  // The build draws the page once with markers where the words go (scripts/prerender.mjs); the Worker fills them in for each visit.
  if (props.view) return <ArticleView {...props} />
  return <ArticleLoader {...props} />
}

function ArticleLoader({ loggedIn, dark, setDark }) {
  const { pathname } = useLocation()
  const slug = slugOf(pathname)
  // Another article is another page: start again, so nothing of the one before is left behind
  return <OneArticle key={slug} slug={slug} loggedIn={loggedIn} dark={dark} setDark={setDark} />
}

function OneArticle({ slug, loggedIn, dark, setDark }) {
  const [state, setState] = useState(() => {
    const data = embeddedData('article', slug)
    return data ? { status: 'ready', article: data.article, related: data.related || [] } : { status: 'loading' }
  })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => { spendEmbedded() }, [])

  // The article was not in the page (the page came from the static file, or the app moved here from another page): ask the server
  useEffect(() => {
    if (state.status === 'ready' || state.status === 'missing') return undefined
    let live = true
    setState({ status: 'loading' })
    fetchArticle(slug).then(res => {
      if (!live) return
      if (res.ok) setState({ status: 'ready', article: res.article, related: res.related || [] })
      else setState({ status: res.status === 404 ? 'missing' : 'error' })
    })
    return () => { live = false }
  }, [attempt]) // eslint-disable-line react-hooks/exhaustive-deps

  // The tab title, canonical link, share tags and structured data follow the article (src/lib/seo.js; the page from the server said the same)
  useEffect(() => {
    if (state.status === 'ready') applyHead(document, buildArticleHead(state.article, ORIGIN))
    else if (state.status === 'missing') applyHead(document, buildHead(`/library/${slug}`, ORIGIN, { notFound: true }))
  }, [state, slug])

  const view = useMemo(() => (state.status === 'ready' ? articleView(state.article, state.related) : null), [state])

  if (view) return <ArticleView view={view} loggedIn={loggedIn} dark={dark} setDark={setDark} />
  if (state.status === 'missing') return <NotFound loggedIn={loggedIn} dark={dark} setDark={setDark} />
  return (
    <PublicShell loggedIn={loggedIn} dark={dark} setDark={setDark} width={720} trail={[{ label: 'Library', to: '/library' }, { label: 'Article' }]}>
      <div className="lib" role="status">
        {state.status === 'error'
          ? <p className="lib-problem" role="alert">We could not load this article just now. Check your connection, then <button type="button" className="lib-link" onClick={() => setAttempt(n => n + 1)}>try again</button>.</p>
          : <p className="lib-loading">Loading the article…</p>}
      </div>
    </PublicShell>
  )
}
