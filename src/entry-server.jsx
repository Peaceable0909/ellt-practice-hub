import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom/server'
import Landing from './components/Landing'
import Play from './components/game/Play'
import Privacy from './components/game/Privacy'
import TrustPage from './components/trust'
import NotFound from './components/NotFound'
import LibraryIndex from './components/library/LibraryIndex'
import LibraryArticle from './components/library/LibraryArticle'
import EnglishLearning from './components/topics/EnglishLearning'
import Grammar from './components/topics/Grammar'
import Vocabulary from './components/topics/Vocabulary'
import Reading from './components/topics/Reading'
import Listening from './components/topics/Listening'
import Writing from './components/topics/Writing'
import Speaking from './components/topics/Speaking'
import DuolingoEnglishTest from './components/topics/DuolingoEnglishTest'
import OxfordEllt from './components/topics/OxfordEllt'
import { pageKind } from './lib/boot'
import { cleanPath } from './lib/seo'
import { ARTICLE_TEMPLATE_VIEW, INDEX_TEMPLATE_VIEW, SLOT } from './lib/library'

// Draws a public page as HTML text, for scripts/prerender.mjs to write into the built site. It is not part of what visitors download.
// Each page gets the props src/App.jsx gives it to a visitor who is not signed in, so that the app can take over from it with no change.
const noop = () => {}
const shown = { loggedIn: false, dark: true, setDark: noop }

// The study guides (src/lib/topics.js lists them; src/lib/pages.js loads the same ones for the app)
const GUIDES = {
  '/english-learning': EnglishLearning,
  '/english-grammar-practice': Grammar,
  '/english-vocabulary-practice': Vocabulary,
  '/english-reading-practice': Reading,
  '/english-listening-practice': Listening,
  '/english-writing-practice': Writing,
  '/english-speaking-practice': Speaking,
  '/duolingo-english-test-practice': DuolingoEnglishTest,
  '/oxford-ellt-practice': OxfordEllt,
}

/** The HTML for an address: a public page, or (for any other address, such as '/404') the "page not found" page. */
export function render(pathname) {
  const path = cleanPath(pathname)
  const kind = pageKind(path)
  let page
  if (kind === 'home') page = <Landing dark setDark={noop} />
  else if (kind === 'play') page = <Play {...shown} />
  else if (kind === 'privacy') page = <Privacy {...shown} />
  else if (kind === 'info') page = <TrustPage path={path} {...shown} />
  else if (kind === 'topic') { const Guide = GUIDES[path]; page = <Guide {...shown} /> }
  else if (kind === 'library') page = <LibraryIndex {...shown} />   // the page for when the database cannot be reached: an empty library (it says "noindex")
  else if (kind === 'missing') page = <NotFound {...shown} />
  else throw new Error(`${pathname} is a page of the app, not a public page`)
  return renderToString(<StaticRouter location={path}>{page}</StaticRouter>)
}

/**
 * The two pages of the library as templates: drawn once, with a marker such as [[LIB_TITLE]] wherever the words of an article or the
 * list of articles go. worker/library.js puts the real text in for each visit, so a search engine gets a complete page that the app
 * then draws again in exactly the same way (src/components/library). kind: 'index' or 'article'.
 */
export function renderLibraryTemplate(kind) {
  const article = kind === 'article'
  const page = article ? <LibraryArticle view={ARTICLE_TEMPLATE_VIEW} {...shown} /> : <LibraryIndex view={INDEX_TEMPLATE_VIEW} {...shown} />
  return renderToString(<StaticRouter location={article ? `/library/${SLOT('SLUG')}` : '/library'}>{page}</StaticRouter>)
}
