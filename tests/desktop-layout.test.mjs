// The desktop layout. From 1000px up (the width where the top nav takes over from the bottom bar) the site uses the width of a computer
// screen: Today, Learn and Progress have a second column, the study guides keep their contents beside them, the Daily 5 page has a wide
// welcome, and a listening test keeps its audio in view. Below 1000px (phones, tablets held upright, the Android app) every screen is the
// single column it always was, with its parts in the same order. These tests keep it that way: nothing that makes columns can apply below
// the breakpoint, and the order the parts are written in the code is the order a phone shows them.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { TOPIC_PAGES } from '../src/lib/topics.js'
import { renderPage } from './helpers/render.mjs'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const stripComments = css => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** The top-level blocks of a stylesheet: the plain rules and the @media blocks, as { head, body }. */
function blocks(css) {
  const out = []
  let depth = 0, start = 0, open = 0, head = ''
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') { if (depth === 0) { head = css.slice(start, i).trim(); open = i + 1 } depth++ }
    else if (css[i] === '}') { depth--; if (depth === 0) { out.push({ head, body: css.slice(open, i) }); start = i + 1 } }
  }
  return out
}

/** The part of src/index.css between the "DESKTOP LAYOUT" heading and the next heading, comments removed. */
function desktopRegion() {
  const raw = read('src/index.css')
  const from = raw.lastIndexOf('/*', raw.indexOf('DESKTOP LAYOUT'))
  const to = raw.lastIndexOf('/*', raw.indexOf('DUOLINGO BUTTON'))
  assert.ok(from >= 0 && to > from, 'the DESKTOP LAYOUT part of src/index.css is missing')
  return stripComments(raw.slice(from, to))
}

const COLUMNS = /display:\s*grid|position:\s*sticky|grid-template/

test('the desktop layout starts at the width where the top nav takes over', () => {
  assert.match(read('src/components/Nav.jsx'), /@media \(min-width: 1000px\)/, 'the top nav should switch at 1000px')
  const media = blocks(desktopRegion()).filter(b => b.head.startsWith('@media'))
  assert.ok(media.length >= 5, 'the desktop rules are in @media blocks')
  for (const m of media) assert.match(m.head, /min-width: 1000px/, `${m.head} must start at 1000px, like the top nav`)
})

test('nothing in the shared desktop rules makes columns outside those blocks', () => {
  for (const b of blocks(desktopRegion()).filter(b => !b.head.startsWith('@media'))) {
    assert.doesNotMatch(b.body, COLUMNS, `${b.head} would change the phone layout`)
  }
})

test('the public frame, the Daily 5 page and the study guides only make columns from 1000px up', () => {
  for (const file of ['src/components/game/public-shell.css', 'src/components/game/play.css', 'src/components/topics/topics.css']) {
    const css = stripComments(read(file))
    const plain = blocks(css).filter(b => !b.head.startsWith('@media'))
    const desktop = blocks(css).filter(b => b.head.startsWith('@media') && /min-width: 1000px/.test(b.head))
    assert.ok(desktop.length > 0, `${file} has a 1000px block`)
    // Columns and sticky parts are only for the side parts of these pages; a plain rule for them would show on a phone
    for (const b of plain) {
      if (/\.(ps-|d5-|tp-side|tp-cta)/.test(b.head) || /^\.tp\b(?![-\w])/.test(b.head)) assert.doesNotMatch(b.body, COLUMNS, `${file}: ${b.head} would change the phone layout`)
    }
  }
  const topics = stripComments(read('src/components/topics/topics.css'))
  const side = blocks(topics).filter(b => b.head.startsWith('@media') && /min-width: 1000px/.test(b.head)).map(b => b.body).join('\n')
  assert.match(side, /\.tp\s*\{[^}]*display:\s*grid/, 'the guide is a grid from 1000px up')
  assert.match(side, /\.tp-side\s*\{[^}]*position:\s*sticky/, 'the contents box stays in view from 1000px up')
  assert.match(topics, /\.tp-cta\s*\{\s*display:\s*none;?\s*\}/, 'the side box that says where to practise is not shown on a phone')
})

test('a screen with two columns is written in the order a phone shows it', () => {
  const at = (src, marker) => { const i = src.indexOf(marker); assert.ok(i >= 0, `${marker} is missing`); return i }
  const ascending = list => list.every((n, i) => !i || n > list[i - 1])

  const today = read('src/components/Today.jsx')
  const split = today.slice(at(today, 'function Split('))
  assert.ok(ascending(['dt-top', 'dt-main', 'dt-rail', 'dt-foot'].map(c => at(split, `className="${c}"`))), 'Today: the header, the plan, the side parts, then the footer')

  const learn = read('src/components/learn/Learn.jsx')
  assert.ok(ascending(['dt-top', 'dt-rail', 'dt-main'].map(c => at(learn, `className="${c}`))), 'Learn: the header, up next and revision, then the units')
  assert.match(learn, /className="app-container app-narrow dt-wide fade-up"/)

  const progress = read('src/components/Progress.jsx')
  assert.ok(at(progress, 'className="pg-main"') < at(progress, 'className="pg-rail"'), 'Progress: the level and achievements, then the skill numbers')

  const taker = read('src/components/Practice/TestTaker.jsx')
  assert.match(taker, /className=\{isReading \? undefined : 'lt-cols'\}/, 'only a listening test gets the audio column')
  assert.ok(at(taker, 'className="lt-audio"') < at(taker, 'skill-card anim-fadeUp'), 'the audio comes before the questions')
})

test('Today and Learn keep their phone width unless the screen is wide', () => {
  const css = read('src/index.css')
  assert.match(css, /\.app-narrow\s*\{\s*max-width:\s*640px;\s*\}/)
  assert.match(css, /@media \(min-width: 1000px\)\s*\{\s*\.app-narrow\.dt-wide\s*\{\s*max-width:\s*1100px;/)
  for (const file of ['src/components/Today.jsx', 'src/components/learn/Learn.jsx']) {
    assert.doesNotMatch(read(file), /maxWidth:\s*640/, `${file}: a fixed 640px would stop the screen using a wide window`)
  }
})

test('the public pages share one frame that is wider only from 1000px up', () => {
  const shell = read('src/components/game/PublicShell.jsx')
  assert.match(shell, /import '\.\/public-shell\.css'/)
  for (const cls of ['ps-bar', 'ps-main', 'ps-foot']) assert.ok(shell.includes(cls), `the frame uses ${cls}`)
  const css = stripComments(read('src/components/game/public-shell.css'))
  assert.match(css, /\.ps-bar, \.ps-main, \.ps-foot \{ max-width: var\(--ps-w, 560px\)/, 'on a phone each part is as wide as the page asks')
  const desktop = blocks(css).filter(b => /min-width: 1000px/.test(b.head)).map(b => b.body).join('\n')
  assert.match(desktop, /\.ps-bar, \.ps-foot \{ max-width: 1100px/, 'the header and the footer use the width of the site from 1000px up')
  // The pages that lay out columns of their own ask for the wide main part
  for (const file of ['src/components/game/Play.jsx', 'src/components/topics/TopicPage.jsx']) assert.match(read(file), /<PublicShell[^>]*\bwide\b/, `${file} asks for the wide frame`)
})

test('a study guide keeps its contents where a phone reads them, and the side box is honest', async () => {
  const guide = TOPIC_PAGES[0]
  const file = `src/components/topics/${guide.file}.jsx`
  const html = await renderPage(file, { route: guide.path })
  const side = html.indexOf('class="tp-side"')
  assert.ok(side > 0, 'the guide has a side column')
  assert.ok(side < html.indexOf('<section'), 'the contents box comes before the first section, as it always did')
  assert.ok(html.indexOf('class="tp-toc"') > side && html.indexOf('class="tp-toc"') < html.indexOf('class="tp-cta"'), 'the contents box, then the box that says where to practise')
  const cta = html.slice(html.indexOf('class="tp-cta"'), html.indexOf('</div>', html.indexOf('class="tp-cta"')))
  assert.match(cta, /Free to start\. The Daily 5 needs no account\./)
  assert.match(cta, /href="\/today\?signup=1"[^>]*>Create a free account</)
  assert.match(cta, /href="\/play"[^>]*>Try today(&#x27;|')s Daily 5</)
  assert.doesNotMatch(cta, /\bfree forever\b|\bunlimited\b|\bguarantee/i, 'the side box promises nothing the site cannot back up')

  const signedIn = await renderPage(file, { route: guide.path, props: { loggedIn: true } })
  const mine = signedIn.slice(signedIn.indexOf('class="tp-cta"'), signedIn.indexOf('</div>', signedIn.indexOf('class="tp-cta"')))
  assert.match(mine, /href="\/today"[^>]*>Open the app</)
  assert.doesNotMatch(mine, /Create a free account/, 'someone who is signed in is not asked to sign up')
})

test('the Daily 5 page keeps its phone wording and gets a wide welcome only from 1000px up', () => {
  const play = read('src/components/game/Play.jsx')
  assert.match(play, /import '\.\/play\.css'/)
  for (const cls of ['d5-intro', 'd5-art', 'd5-h1', 'd5-lead', 'd5-chips', 'd5-focus']) assert.ok(play.includes(cls), `the page uses ${cls}`)
  const css = stripComments(read('src/components/game/play.css'))
  assert.match(css, /\.d5-intro \{ text-align: center; \}/, 'on a phone the welcome is one centred column')
  assert.match(css, /\.d5-lead \{[^}]*max-width: 420px/)
})
