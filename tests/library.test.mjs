// The Learning Library's rules, with no build and no database (src/lib/library.js, src/lib/libraryCore.js, and the library parts of
// src/lib/seo.js): what an article may hold, how its text becomes HTML (and why nothing a writer types can become a script),
// how the pages' pieces are put together, and how the library is wired into the rest of the site. The pages and the Worker are
// tested against a real build in tests/library-pages.test.mjs; the API in tests/library-api.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  ARTICLE_TEMPLATE_VIEW, CATEGORIES, INDEX_TEMPLATE_VIEW, LIMITS, articleProblems, articleView, cardsHtml, categoryLabel, chipsHtml, cleanArticle, dayLabel,
  escapeHtml, fillTemplate, filterArticles, indexView, inlineHtml, inlineText, isSlug, libraryKind, linksIn, parseBody, publicArticle, readingMinutes,
  relatedHtml, relatedTo, renderBody, resultsHtml, safeHref, slugOf, slugify, summary, templateValues, tocHtml, wordCount,
} from '../src/lib/library.js'
import { PAGES, buildArticleHead, buildHead, buildLibraryHead, buildSitemap, headHtml, libraryPages, pageFor } from '../src/lib/seo.js'
import { pageKind } from '../src/lib/boot.js'

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')
const ORIGIN = 'https://elltpulse.com'

// An article that is fine to publish: 200 words or more, with headings
const SENTENCE = 'You use the present perfect to talk about experience, and the past simple to talk about finished times. '
const GOOD_BODY = `## When to use it\n\n${SENTENCE.repeat(12)}\n\n## What to avoid\n\n${SENTENCE.repeat(10)}`
const GOOD = {
  slug: 'present-perfect-or-past-simple', title: 'Present perfect or past simple? A clear guide',
  description: 'A clear, practical guide to choosing between the present perfect and the past simple, with short examples for each.',
  category: 'grammar', body: GOOD_BODY,
}
const problemsOf = (a, opts) => articleProblems(a, opts).map(p => p.field)

// ── addresses ────────────────────────────────────────────────────────────────────────────────────────────────

test('an address becomes a clean slug: lower case, hyphens, no accents, no leftovers', () => {
  assert.equal(slugify("Don't panic: a Short Guide!"), 'dont-panic-a-short-guide')
  assert.equal(slugify('  Café & Crème — à la carte  '), 'cafe-and-creme-a-la-carte')
  assert.equal(slugify('IELTS Writing: Task 2'), 'ielts-writing-task-2')
  assert.equal(slugify('---'), '')
  assert.equal(slugify(null), '')
  assert.ok(slugify('word '.repeat(60)).length <= LIMITS.slug[1])
  assert.ok(!slugify('word '.repeat(60)).endsWith('-'))
  for (const s of ['present-perfect', 'abc', 'a1-b2-c3']) assert.ok(isSlug(s), s)
  for (const s of ['ab', 'Abc', 'a_b', '-abc', 'abc-', 'a--b', 'a b', 'x'.repeat(81), '', null, 42]) assert.ok(!isSlug(s), String(s))
})

test('the library knows its own addresses, and nothing else', () => {
  assert.equal(libraryKind('/library'), 'index')
  assert.equal(libraryKind('/library/'), 'index')
  assert.equal(libraryKind('/library?q=x#y'), 'index')
  assert.equal(libraryKind('/library/present-perfect'), 'article')
  assert.equal(libraryKind('/library/present-perfect/'), 'article')
  for (const p of ['/library/Present', '/library/ab', '/library/a/b', '/libraryx', '/library/x_y', '/about', '/', '', null]) assert.equal(libraryKind(p), null, String(p))
  assert.equal(slugOf('/library/present-perfect?x=1'), 'present-perfect')
  assert.equal(slugOf('/library'), '')
  assert.equal(slugOf('/about'), '')
})

// ── links ────────────────────────────────────────────────────────────────────────────────────────────────────

test('a link may only go to this site, to a place on the page, or to another site over https', () => {
  for (const ok of ['/english-grammar-practice', '/today?signup=1', '#more', 'https://example.org/page?a=1', ' https://example.org ']) assert.ok(safeHref(ok), ok)
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<b>x</b>', 'vbscript:x', '//evil.example', 'http://example.org', 'ftp://example.org', 'https://user:pw@example.org', 'https://localhost', '/a b', 'mailto:a@b.c', '', null, undefined, '#', '# x'])
    assert.equal(safeHref(bad), '', String(bad))
})

test('a link cannot use a backslash to leave the site: browsers read "/\\evil.example" as "//evil.example"', () => {
  for (const bad of ['/\\evil.example', '/\\\\evil.example', '/ok\\evil.example', '/a/b\\c', '/\t/evil.example', '/\n/evil.example', '/ ok']) assert.equal(safeHref(bad), '', JSON.stringify(bad))
  assert.equal(inlineHtml('[x](/\\evil.example)'), 'x', 'shown as plain words, with no link')
  for (const ok of ['/library/a-guide?x=1#top', '/today', '/']) assert.equal(safeHref(ok), ok, 'ordinary pages of the site still work')
})

test('bold, italic and links turn into safe HTML, and everything else is plain text', () => {
  assert.equal(inlineHtml('a **b** and *c* and [d](/e)'), 'a <strong>b</strong> and <em>c</em> and <a href="/e">d</a>')
  assert.equal(inlineHtml('[out](https://example.org/x)'), '<a href="https://example.org/x" rel="noopener noreferrer">out</a>', 'outside links carry rel')
  assert.equal(inlineHtml('[bad](javascript:alert(1))'), 'bad', 'a link that is not allowed shows only its words')
  assert.equal(inlineHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;')
  assert.equal(inlineHtml('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;')
  assert.equal(inlineHtml('"quoted" & <b>'), '&quot;quoted&quot; &amp; &lt;b&gt;')
  assert.equal(inlineHtml('[a "title" <x>](/p?a=1&b=2)'), '<a href="/p?a=1&amp;b=2">a &quot;title&quot; &lt;x&gt;</a>')
  assert.equal(inlineHtml('2 * 3 * 4'), '2 * 3 * 4', 'a sum is not italics')
  assert.equal(inlineHtml('[Foo](https://en.wikipedia.org/wiki/Foo_(bar)) is fine.'), '<a href="https://en.wikipedia.org/wiki/Foo_(bar)" rel="noopener noreferrer">Foo</a> is fine.', 'a link can hold brackets, as Wikipedia ones do')
  assert.equal(inlineHtml('(see [this](/x))'), '(see <a href="/x">this</a>)')
  assert.equal(inlineText('a **b** and *c* and [d](/e)'), 'a b and c and d')
  assert.deepEqual(linksIn('see [one](/a) and [two](https://b.example)'), [{ text: 'one', href: '/a' }, { text: 'two', href: 'https://b.example' }])
  assert.equal(escapeHtml('<&">'), '&lt;&amp;&quot;&gt;')
})

// ── the body ─────────────────────────────────────────────────────────────────────────────────────────────────

test('a body is read in blocks: headings, paragraphs, lists, quotations and tables', () => {
  const blocks = parseBody([
    '# One', '', '## Two', '### Three', '',
    'First line', 'still the same paragraph', '',
    '- a', '- b', '  carried on', '', '1. x', '2) y', '',
    '> quoted', '> twice', '',
    '| A | B |', '|---|:--:|', '| 1 | 2 |', '| 3 |', '',
  ].join('\n'))
  assert.deepEqual(blocks.map(b => b.type), ['h2', 'h2', 'h3', 'p', 'ul', 'ol', 'quote', 'table'])
  assert.equal(blocks[3].text, 'First line still the same paragraph')
  assert.deepEqual(blocks[4].items, ['a', 'b carried on'])
  assert.deepEqual(blocks[5].items, ['x', 'y'])
  assert.equal(blocks[6].text, 'quoted twice')
  assert.deepEqual(blocks[7], { type: 'table', head: ['A', 'B'], rows: [['1', '2'], ['3']] })
  assert.deepEqual(parseBody('Windows\r\nline\r\n\r\n## Head\r\n').map(b => b.type), ['p', 'h2'], 'Windows line endings')
  assert.deepEqual(parseBody(''), [])
  assert.deepEqual(parseBody('| A | B |\n---').map(b => b.type), ['p'], 'without a proper rule of the same width it is only a paragraph')
  assert.ok(parseBody('| A | B |\n|---|\n| 1 | 2 |').every(b => b.type === 'p'), 'a rule with fewer cells than the heading does not make a table')
  assert.deepEqual(parseBody('| A | B |\n|---|---|\n| 1 | 2 |')[0].head, ['A', 'B'])
})

test('the body becomes HTML with its own heading ids, a list of the main parts, and a word count', () => {
  const { html, toc, words } = renderBody('## Same\n\ntext one two\n\n## Same\n\n### Inner\n\nmore text\n\n## More\n\n## Café & Crème')
  assert.deepEqual(toc.map(t => t.id), ['same', 'same-2', 'more-section', 'cafe-and-creme'], 'unique ids, and "more" is kept for the page itself')
  assert.ok(html.includes('<h2 id="same">Same</h2>') && html.includes('<h3 id="inner">Inner</h3>'))
  assert.ok(html.includes('<h2 id="cafe-and-creme">Café &amp; Crème</h2>'))
  assert.equal(words, wordCount('Same text one two Same Inner more text More Café Crème'))
  const table = renderBody('| A | B |\n|---|---|\n| **x** | [y](/z) |').html
  assert.ok(table.startsWith('<div class="lib-table-wrap" tabindex="0" role="region" aria-label="Table"><table class="lib-table"><thead>'), 'a table scrolls on its own, and can be reached by keyboard')
  assert.ok(table.includes('<th scope="col">A</th>') && table.includes('<td><strong>x</strong></td>') && table.includes('<td><a href="/z">y</a></td>'))
})

test('nothing in a body can become markup, whatever is typed', () => {
  const nasty = [
    '<script>alert(1)</script>', '</div><script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<a href="javascript:alert(1)">x</a>',
    '[x](javascript:alert(1))', '[x](data:text/html;base64,AAAA)', '[<img src=x onerror=alert(1)>](/ok)', '**<b onmouseover=alert(1)>**',
    '| <script> | <iframe> |\n|---|---|\n| <svg onload=alert(1)> | y |', '> <style>*{display:none}</style>', '- <object data=x>',
    '## <script>alert(1)</script>', '### "><svg/onload=alert(1)>', '1. <meta http-equiv=refresh content=0>',
  ]
  for (const text of nasty) {
    const { html } = renderBody(text)
    const stripped = html.replace(/<\/?(h[23]|p|ul|ol|li|strong|em|blockquote|table|thead|tbody|tr|th|td|div)(\s[^>]*)?>/g, '').replace(/<a href="[^"]*"( rel="[^"]*")?>|<\/a>/g, '')
    assert.ok(!/<[a-z!/]/i.test(stripped), `${text} left a tag in the HTML: ${html}`)
    for (const tag of html.matchAll(/<[^>]+>/g)) assert.ok(!/\son[a-z]+=|javascript:/i.test(tag[0]), `${text}: an event handler or a script link got into a tag: ${tag[0]}`)
  }
})

// ── what an article may be ───────────────────────────────────────────────────────────────────────────────────

test('a good article has no problems, as a draft or to publish', () => {
  assert.deepEqual(articleProblems(GOOD), [])
  assert.deepEqual(articleProblems(GOOD, { publish: true }), [])
  assert.ok(wordCount(GOOD_BODY) >= LIMITS.publishWords)
})

test('each field has its limits, and a problem says which field and what to do', () => {
  assert.deepEqual(problemsOf({ ...GOOD, title: 'Short' }), ['title'])
  assert.deepEqual(problemsOf({ ...GOOD, title: 'x'.repeat(71) }), ['title'])
  assert.deepEqual(problemsOf({ ...GOOD, title: 'A title with <b> in it' }), ['title'])
  assert.deepEqual(problemsOf({ ...GOOD, slug: 'Not A Slug' }), ['slug'])
  assert.deepEqual(problemsOf({ ...GOOD, slug: 'ab' }), ['slug'])
  assert.deepEqual(problemsOf({ ...GOOD, description: 'Too short.' }), ['description'])
  assert.deepEqual(problemsOf({ ...GOOD, description: 'x'.repeat(161) }), ['description'])
  assert.deepEqual(problemsOf({ ...GOOD, category: 'cooking' }), ['category'])
  assert.deepEqual(problemsOf({ ...GOOD, category: '' }), ['category'])
  assert.deepEqual(problemsOf({ ...GOOD, body: 'tiny' }), ['body'])
  assert.deepEqual(problemsOf({ ...GOOD, body: 'x'.repeat(30001) }), ['body'])
  for (const p of articleProblems({ ...GOOD, title: 'Short' })) assert.ok(p.message.length > 20 && /\d/.test(p.message), 'the message says the numbers')
  assert.deepEqual(articleProblems(null).map(p => p.field).sort(), ['body', 'category', 'description', 'slug', 'title'])
})

test('HTML tags and links that are not allowed are refused, as a draft too', () => {
  assert.deepEqual(problemsOf({ ...GOOD, body: `${GOOD_BODY}\n\n<div>no</div>` }), ['body'])
  assert.deepEqual(problemsOf({ ...GOOD, body: `${GOOD_BODY}\n\n<script>alert(1)</script>` }), ['body'])
  assert.deepEqual(problemsOf({ ...GOOD, body: `${GOOD_BODY}\n\n[x](javascript:alert(1))` }), ['body'])
  assert.deepEqual(problemsOf({ ...GOOD, body: `${GOOD_BODY}\n\n[x](http://insecure.example)` }), ['body'])
  assert.deepEqual(problemsOf({ ...GOOD, body: `${GOOD_BODY}\n\n[x](https://fine.example/page) and [y](/fine)` }), [])
  assert.deepEqual(problemsOf({ ...GOOD, body: `${GOOD_BODY}\n\n3 < 5 and 7 > 2` }), [], 'a sum is not a tag')
})

test('to publish, an article also needs enough words, a heading, and no main heading of its own', () => {
  const short = { ...GOOD, body: '## A heading\n\nThis is only a very short body of text.' }
  assert.deepEqual(articleProblems(short), [], 'a short draft is fine')
  assert.deepEqual(problemsOf(short, { publish: true }), ['body'])
  assert.match(articleProblems(short, { publish: true })[0].message, /200 words/)
  const flat = { ...GOOD, body: SENTENCE.repeat(25) }
  assert.deepEqual(problemsOf(flat, { publish: true }), ['body'])
  assert.match(articleProblems(flat, { publish: true })[0].message, /##/)
  const h1 = { ...GOOD, body: `# Main heading\n\n${GOOD_BODY}` }
  assert.deepEqual(articleProblems(h1), [], 'a draft may use # (it is read as ##)')
  assert.match(articleProblems(h1, { publish: true }).map(p => p.message).join(' '), /Start headings with ##/)
})

test('an article is tidied before it is saved', () => {
  assert.deepEqual(cleanArticle({ slug: ' Present-Perfect ', title: '  A   spaced \n title ', description: ' a  b ', category: ' grammar ', body: '\r\n  text\r\nmore \r\n' }),
    { slug: 'present-perfect', title: 'A spaced title', description: 'a b', category: 'grammar', body: 'text\nmore' })
  assert.deepEqual(cleanArticle(), { slug: '', title: '', description: '', category: '', body: '' })
})

test('the topics, the limits and the database agree', () => {
  assert.deepEqual(CATEGORIES.map(c => c.id), ['grammar', 'vocabulary', 'reading', 'listening', 'writing', 'speaking', 'exam-tips', 'study-habits'])
  assert.equal(categoryLabel('exam-tips'), 'Exam tips'); assert.equal(categoryLabel('nope'), '')
  const sql = read('docs/sql/library.sql')
  for (const c of CATEGORIES) assert.ok(sql.includes(`'${c.id}'`), `${c.id} is missing from docs/sql/library.sql`)
  assert.ok(sql.includes(`between ${LIMITS.title[0]} and ${LIMITS.title[1]}`) && sql.includes(`between ${LIMITS.description[0]} and ${LIMITS.description[1]}`))
  assert.ok(sql.includes(`between ${LIMITS.body[0]} and ${LIMITS.body[1]}`) && sql.includes(`between ${LIMITS.slug[0]} and ${LIMITS.slug[1]}`))
  assert.match(sql, /enable row level security/i)
  assert.match(sql, /for select\s+to anon, authenticated\s+using \(status = 'published'\)/i, 'the public can read published articles, and only those')
  assert.ok(!/for (insert|update|delete|all)\b/i.test(sql.replace(/--.*$/gm, '')), 'no write policy for the public or signed-in keys')
  assert.match(sql, /revoke all on public\.library_articles from anon, authenticated/i)
  assert.match(sql, /grant select on public\.library_articles to anon, authenticated/i)
})

test('dates and reading time', () => {
  assert.equal(dayLabel('2026-12-20T09:30:00Z'), '20 December 2026')
  assert.equal(dayLabel('nonsense'), '')
  assert.equal(readingMinutes(0), 1); assert.equal(readingMinutes(200), 1); assert.equal(readingMinutes(201), 2); assert.equal(readingMinutes(950), 5)
})

// ── the pieces of the pages ──────────────────────────────────────────────────────────────────────────────────

const ROWS = [
  { slug: 'present-perfect-guide', title: 'Present perfect or past simple?', description: 'Choose between two tenses with short, clear examples.', category: 'grammar', word_count: 900, published_at: '2026-12-18T08:00:00Z', updated_at: '2026-12-19T08:00:00Z' },
  { slug: 'ielts-writing-task-2', title: 'IELTS Writing Task 2: a plan', description: 'A five-step plan for the essay, with a model paragraph.', category: 'writing', word_count: 1200, published_at: '2026-12-17T08:00:00Z', updated_at: '2026-12-17T08:00:00Z' },
  { slug: 'learn-words-for-good', title: 'Learn new words so they stay', description: 'Spaced repetition and other small habits for vocabulary.', category: 'study-habits', word_count: 600, published_at: '2026-12-16T08:00:00Z', updated_at: '2026-12-16T08:00:00Z' },
  { slug: 'more-grammar-tips', title: 'Three more grammar tips', description: 'Short answers to questions about articles and prepositions.', category: 'grammar', word_count: 500, published_at: '2026-12-15T08:00:00Z', updated_at: '2026-12-15T08:00:00Z' },
].map(summary)

test('what the index needs from an article is a summary, with no text and no private fields', () => {
  const s = summary({ id: 'x', status: 'draft', body: 'long', slug: 'a-b-c', title: 'T', description: 'D', category: 'grammar', word_count: 321, published_at: '2026-12-18T08:00:00Z', updated_at: '2026-12-19T09:00:00Z' })
  assert.deepEqual(s, { slug: 'a-b-c', title: 'T', description: 'D', category: 'grammar', words: 321, published: '2026-12-18', updated: '2026-12-19' })
  const row = { id: 'x', status: 'published', slug: 'a-b-c', title: 'T', description: 'D', category: 'grammar', body: 'text', word_count: 321, published_at: 'p', updated_at: 'u', created_at: 'c' }
  assert.deepEqual(Object.keys(publicArticle(row)).sort(), ['body', 'category', 'description', 'published', 'slug', 'title', 'updated', 'words'])
  assert.deepEqual(publicArticle(publicArticle(row)), publicArticle(row), 'a public article read again stays the same')
})

test('the topic buttons only list topics that have articles, and only when there is a choice', () => {
  const html = chipsHtml(ROWS)
  assert.ok(html.includes('data-category="" aria-pressed="true">All <span class="lib-chip-n">4</span>'), 'with no topic chosen, "All" is the pressed one')
  assert.ok(html.includes('data-category="grammar" aria-pressed="false">Grammar <span class="lib-chip-n">2</span>'))
  assert.ok(html.includes('data-category="writing"') && html.includes('data-category="study-habits"'))
  assert.ok(!html.includes('data-category="reading"'), 'no button for a topic without an article')
  assert.ok(chipsHtml(ROWS, 'grammar').includes('data-category="grammar" aria-pressed="true"'))
  assert.equal(chipsHtml(ROWS.filter(a => a.category === 'grammar')), '', 'one topic: nothing to choose')
  assert.equal(chipsHtml([]), '')
})

test('search finds articles by every word, in the title, the summary or the topic', () => {
  const find = (q, category = '') => filterArticles(ROWS, { q, category }).map(a => a.slug)
  assert.equal(find('').length, 4)
  assert.deepEqual(find('present perfect'), ['present-perfect-guide'])
  assert.deepEqual(find('PRESENT   perfect'), ['present-perfect-guide'], 'capitals and spaces do not matter')
  assert.deepEqual(find('essay'), ['ielts-writing-task-2'], 'the summary counts')
  assert.deepEqual(find('study habits'), ['learn-words-for-good'], 'so does the topic')
  assert.deepEqual(find('grammar'), ['present-perfect-guide', 'more-grammar-tips'])
  assert.deepEqual(find('present zebra'), [], 'every word has to match')
  assert.deepEqual(find('', 'grammar'), ['present-perfect-guide', 'more-grammar-tips'])
  assert.deepEqual(find('tips', 'grammar'), ['more-grammar-tips'])
  assert.deepEqual(find('tips', 'writing'), [])
})

test('the list says how many, what to do when nothing matches, and what to do when there is nothing yet', () => {
  assert.ok(resultsHtml(ROWS, ROWS).startsWith('<p class="lib-count">4 articles</p><ul class="lib-cards">'))
  assert.ok(resultsHtml(ROWS, ROWS.slice(0, 1), { category: 'grammar' }).startsWith('<p class="lib-count">1 article of 4</p>'))
  const none = resultsHtml(ROWS, [], { q: '<b>zebra' })
  assert.ok(none.includes('No article matches “&lt;b&gt;zebra”') && none.includes('data-clear') && !none.includes('<b>'), 'what was typed is shown safely, with a way back')
  const empty = resultsHtml([], [])
  assert.ok(empty.includes('The first articles are on their way') && !empty.includes('data-clear'))
  const cards = cardsHtml(ROWS)
  assert.ok(cards.includes('href="/library/present-perfect-guide"') && cards.includes('Grammar') && cards.includes('5 min read') && cards.includes('Updated 19 December 2026'))
  assert.equal(cardsHtml([]), '')
  assert.ok(!cardsHtml([{ ...ROWS[0], title: '<img src=x onerror=alert(1)>' }]).includes('<img'), 'a title is text')
})

test('more to read: the same topic first, then the rest, never the article itself', () => {
  assert.deepEqual(relatedTo(ROWS[0], ROWS).map(a => a.slug), ['more-grammar-tips', 'ielts-writing-task-2', 'learn-words-for-good'])
  assert.deepEqual(relatedTo(ROWS[1], ROWS, 2).map(a => a.slug), ['present-perfect-guide', 'learn-words-for-good'])
  assert.deepEqual(relatedTo(ROWS[0], [ROWS[0]]), [])
  assert.equal(relatedHtml([]), '')
  assert.ok(relatedHtml(ROWS.slice(1)).includes('<h2 class="lib-h2" id="more">More from the library</h2>'))
})

test('the "In this article" box needs at least three parts', () => {
  assert.equal(tocHtml([{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }]), '')
  const html = tocHtml([{ id: 'a', text: 'A & B' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }])
  assert.ok(html.includes('<a href="#a">A &amp; B</a>') && html.includes('aria-label="In this article"'))
})

test('an article page is worked out once: the same view for the browser and the Worker', () => {
  const view = articleView({ ...GOOD, body: GOOD_BODY, published_at: '2026-12-18T08:00:00Z', updated_at: '2026-12-19T09:00:00Z' }, ROWS.slice(0, 2))
  assert.equal(view.title, GOOD.title); assert.equal(view.categoryLabel, 'Grammar'); assert.equal(view.updated, '2026-12-19'); assert.equal(view.updatedLabel, '19 December 2026')
  assert.equal(view.minutes, readingMinutes(wordCount(GOOD_BODY)))
  assert.ok(view.bodyHtml.includes('<h2 id="when-to-use-it">') && view.relatedHtml.includes('More from the library') && view.tocHtml === '', 'two parts: no contents box')
  // the same article, as the public API sends it (different field names), looks the same
  const viaApi = articleView(publicArticle({ ...GOOD, word_count: 1, published_at: '2026-12-18T08:00:00Z', updated_at: '2026-12-19T09:00:00Z' }), ROWS.slice(0, 2))
  assert.deepEqual(viaApi, view)
})

test('a template marker is filled in once, and what a writer typed is never read as a marker', () => {
  assert.equal(fillTemplate('a [[LIB_TITLE]] b [[LIB_TITLE]] c [[LIB_OTHER]] d', { TITLE: 'X' }), 'a X b X c [[LIB_OTHER]] d', 'a marker with no value is left alone')
  assert.equal(fillTemplate('[[LIB_TITLE]]', { TITLE: '[[LIB_BODY_HTML]]', BODY_HTML: 'oops' }), '[[LIB_BODY_HTML]]', 'the value is not scanned again')
  const values = templateValues({ title: 'Tom & "Jerry" <b>', bodyHtml: '<p>x</p>', tocHtml: '<nav></nav>', minutes: 5 }, '{"a":1}')
  assert.deepEqual(values, { TITLE: 'Tom &amp; &quot;Jerry&quot; &lt;b&gt;', BODY_HTML: '<p>x</p>', TOC_HTML: '<nav></nav>', MINUTES: '5', DATA: '{"a":1}' }, 'text is escaped, the pieces that are already HTML are not')
  // every piece of a view has a marker, and the markers read the same as the view's own names
  assert.deepEqual(Object.keys(ARTICLE_TEMPLATE_VIEW).sort(), Object.keys(articleView({ ...GOOD }, [])).filter(k => k !== 'words' && k !== 'category').sort())
  assert.equal(ARTICLE_TEMPLATE_VIEW.categoryLabel, '[[LIB_CATEGORY_LABEL]]'); assert.equal(ARTICLE_TEMPLATE_VIEW.updatedLabel, '[[LIB_UPDATED_LABEL]]')
  assert.deepEqual(Object.keys(INDEX_TEMPLATE_VIEW).sort(), Object.keys(indexView([])).sort())
  assert.deepEqual(indexView(ROWS).count, '4')
})

// ── what search engines are told ─────────────────────────────────────────────────────────────────────────────

test('the library index is a page of its own, listed only when it has something on it', () => {
  const page = pageFor('/library')
  assert.ok(page.dynamic && page.label === 'Library' && page.schema === 'CollectionPage')
  assert.equal(buildHead('/library', ORIGIN).robots, 'noindex, nofollow', 'the empty library (what the build writes) is not listed')
  assert.equal(buildLibraryHead(ORIGIN, { count: 0 }).robots, 'noindex, nofollow')
  const listed = buildLibraryHead(ORIGIN, { count: 3 })
  assert.match(listed.robots, /^index, follow/)
  assert.equal(listed.canonical, `${ORIGIN}/library`); assert.equal(listed.title, page.title)
  assert.ok(listed.jsonLd['@graph'].some(n => n['@type'] === 'CollectionPage'))
  assert.ok(!buildSitemap(ORIGIN).includes('/library'), 'the fixed sitemap has no database pages')
  assert.ok(PAGES.some(p => p.path === '/library'))
})

test('an article gets its own title, address, share tags and structured data, with the site as its author', () => {
  const article = { slug: 'present-perfect-guide', title: 'Present perfect or past simple?', description: ROWS[0].description, category: 'grammar', words: 900, published: '2026-12-18', updated: '2026-12-19' }
  const h = buildArticleHead(article, ORIGIN)
  assert.equal(h.title, 'Present perfect or past simple? | ELLTPulse')
  assert.equal(h.description, article.description)
  assert.match(h.robots, /^index, follow/)
  assert.equal(h.canonical, `${ORIGIN}/library/present-perfect-guide`)
  const og = Object.fromEntries(h.og)
  assert.equal(og['og:type'], 'article'); assert.equal(og['og:url'], h.canonical); assert.equal(og['og:title'], article.title); assert.equal(Object.fromEntries(h.twitter)['twitter:card'], 'summary_large_image')
  const [node, crumbs] = h.jsonLd['@graph']
  assert.equal(node['@type'], 'Article'); assert.equal(node.headline, article.title); assert.equal(node.datePublished, '2026-12-18'); assert.equal(node.dateModified, '2026-12-19')
  assert.equal(node.articleSection, 'Grammar'); assert.equal(node.wordCount, 900); assert.equal(node.inLanguage, 'en')
  assert.equal(node.author['@type'], 'Organization'); assert.equal(node.author.name, 'ELLTPulse'); assert.equal(node.publisher.name, 'ELLTPulse')
  assert.deepEqual(crumbs.itemListElement.map(i => [i.position, i.name, i.item]), [[1, 'Home', `${ORIGIN}/`], [2, 'Library', `${ORIGIN}/library`], [3, article.title, h.canonical]])
  assert.ok(!/aggregateRating|"review"|ratingValue|"sameAs"|"offers"|"founder"/.test(JSON.stringify(h.jsonLd)), 'no invented ratings, reviews or profiles')
  // the title keeps the site's name only while it fits in a search result, and the head can be written as HTML
  assert.equal(buildArticleHead({ ...article, title: 'x'.repeat(66) }, ORIGIN).title, 'x'.repeat(66))
  const html = headHtml(buildArticleHead({ ...article, title: 'Tom & "Jerry" <b>' }, ORIGIN))
  assert.ok(html.includes('<title>Tom &amp; "Jerry" &lt;b&gt; | ELLTPulse</title>') && !html.includes('<b>'))
  // the same head whichever way the article arrives (a row from the database, or what the API sends)
  assert.deepEqual(buildArticleHead(summary({ ...ROWS[0], word_count: 900, published_at: '2026-12-18T08:00:00Z', updated_at: '2026-12-19T08:00:00Z' }), ORIGIN), buildArticleHead({ ...ROWS[0], words: 900 }, ORIGIN))
})

test('the library adds itself to the sitemap only when it has articles, with the day each changed', () => {
  assert.deepEqual(libraryPages([]), [])
  const lines = libraryPages(ROWS)
  assert.deepEqual(lines[0], { path: '/library', modified: '2026-12-19' }, 'the index changed when its newest article did')
  assert.deepEqual(lines.slice(1).map(l => l.path), ROWS.map(a => `/library/${a.slug}`))
  const xml = buildSitemap(ORIGIN, [...PAGES, ...lines])
  assert.ok(xml.includes(`<url><loc>${ORIGIN}/library</loc><lastmod>2026-12-19</lastmod></url>`))
  assert.ok(xml.includes(`<url><loc>${ORIGIN}/library/ielts-writing-task-2</loc><lastmod>2026-12-17</lastmod></url>`))
  assert.equal((xml.match(/\/library<\/loc>/g) || []).length, 1, 'the index once')
  assert.equal((xml.match(/<url>/g) || []).length, PAGES.length - 1 + lines.length, 'every fixed page, plus the library')
})

// ── how it is wired in ───────────────────────────────────────────────────────────────────────────────────────

test('the app opens the library pages like any public page, and keeps its own head off them', () => {
  assert.equal(pageKind('/library'), 'library'); assert.equal(pageKind('/library/'), 'library')
  assert.equal(pageKind('/library/present-perfect-guide'), 'article')
  assert.equal(pageKind('/library/Not_A_Slug'), 'missing'); assert.equal(pageKind('/library/a/b'), 'missing')
  const pages = read('src/lib/pages.js'); const app = read('src/App.jsx'); const server = read('src/entry-server.jsx')
  assert.match(pages, /LibraryIndex = lazyPage\(\(\) => import\('\.\.\/components\/library\/LibraryIndex'\)\)/)
  assert.match(pages, /LibraryArticle = lazyPage\(\(\) => import\('\.\.\/components\/library\/LibraryArticle'\)\)/)
  assert.match(pages, /library: LibraryIndex, article: LibraryArticle/)
  assert.match(pages, /\['privacy', 'info', 'topic', 'library', 'article'\]\.includes\(kind\)/, 'a signed-in reader can open the library too')
  assert.match(app, /const libraryRoute = libraryKind\(publicPath\)/); assert.match(app, /isPublicPage = PUBLIC_PAGES\.includes\(publicPath\) \|\| !!libraryRoute/)
  assert.match(app, /if \(libraryKind\(path\)\) return\s+applyHead/, 'the app must never replace the head the server sent for a library page')
  assert.match(server, /export function renderLibraryTemplate\(kind\)/); assert.match(server, /kind === 'library'/)
})

test('the part of the library every visitor downloads stays small, and the rest is only loaded by library pages', () => {
  const core = read('src/lib/libraryCore.js')
  assert.ok(!/^import /m.test(core), 'the core imports nothing')
  assert.ok(core.length < 3500, `libraryCore.js is ${core.length} characters: keep it to what the whole app needs`)
  for (const file of ['src/lib/seo.js', 'src/lib/boot.js', 'src/App.jsx', 'src/lib/pages.js', 'src/lib/trustData.js', 'src/components/game/PublicShell.jsx', 'src/lib/origin.js']) {
    assert.ok(!/from '\.{1,2}\/(?:lib\/)?library(?:\.js)?'/.test(read(file)), `${file} must read libraryCore.js, not library.js (which holds the page-building code)`)
  }
})

test('the hosts know the library: Worker settings, Vercel rewrite, template headers and the mentor tab', () => {
  const cfg = JSON.parse(read('wrangler.jsonc').replace(/^\s*\/\/.*$/gm, ''))
  assert.deepEqual(cfg.assets.run_worker_first.slice(1), ['/library', '/library/*', '/sitemap.xml'])
  const vercel = JSON.parse(read('vercel.json'))
  assert.ok(vercel.rewrites.some(r => r.source === '/library/:slug' && r.destination === '/app.html'), 'on Vercel an article opens the app, which fetches it')
  const headers = read('public/_headers')
  for (const f of ['/library.tpl', '/library-article.tpl']) assert.match(headers, new RegExp(`^${f.replace('.', '\\.')}\\n  X-Robots-Tag: noindex, nofollow$`, 'm'))
  const mentor = read('src/components/Mentor/index.jsx')
  assert.match(mentor, /to: '\/mentor\/library', label: 'Library'/); assert.match(mentor, /<Route path="library\/\*" element={<Library \/>} \/>/)
  assert.match(read('worker/router.js'), /'\/api\/library': library/)
})
