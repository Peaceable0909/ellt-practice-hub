// The Learning Library: articles that the owner writes in the mentor area and publishes at /library (see docs/LIBRARY.md).
//
// Pure code that the browser, the server (api/library.js), the Worker (worker/library.js) and the tests all use. It holds the
// rules for what an article may contain and the one way of turning its text into HTML, so that what a search engine is given
// is exactly what a reader sees, and nothing a writer types can ever become a script or a stray tag: every piece of text is
// escaped, links are checked, and the only markup that exists is the small set below.
//
// What an article body may hold (a small, safe kind of Markdown):
//   ## A heading, ### A smaller heading       (the title is the page's one h1, so the body starts at ##)
//   a paragraph                               (lines next to each other make one paragraph; a blank line starts the next)
//   - a bullet list      1. a numbered list      > a quotation
//   | a | table |  with a second line of |---|---|
//   **bold**   *italic*   [a link](/an-address-on-this-site)   [a link](https://another-site.example)
// Nothing else: no pictures, no HTML.

import { LIBRARY_PATH, LIMITS, SLUG, categoryLabel, CATEGORIES, isoDay } from './libraryCore.js'

// The small shared part lives in libraryCore.js (it is all the rest of the app downloads); everything is available from here too.
export * from './libraryCore.js'
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const escapeHtml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 'Don't panic: a Short Guide' becomes 'dont-panic-a-short-guide'. */
export function slugify(text) {
  return String(text ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, LIMITS.slug[1]).replace(/-+$/, '')
}

/**
 * The address a link may point to: a page on this site (/…), a place on this page (#…) or an https:// address. Anything else gives ''.
 * A page of this site starts with one slash and holds no space and no backslash: browsers read "/\evil.example" as "//evil.example",
 * an address on another site, so a backslash anywhere would let a link leave the site while looking like one of its own pages.
 */
export function safeHref(href) {
  const h = String(href ?? '').trim()
  if (/^\/(?!\/)[^\s\\]*$/.test(h)) return h
  if (/^#[A-Za-z0-9_-]+$/.test(h)) return h
  try {
    const u = new URL(h)
    if (u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.')) return u.href
  } catch { /* not an address at all */ }
  return ''
}

// ── text inside a line ───────────────────────────────────────────────────────────────────────────────────────────

// An address in a link may hold one level of brackets, as in https://en.wikipedia.org/wiki/Foo_(bar)
const HREF = '((?:[^()\\s]|\\([^()\\s]*\\))+)'
const LINK = `\\[([^\\]\\n]+)\\]\\(${HREF}\\)`
const INLINE = new RegExp(`${LINK}|\\*\\*([^*\\n]+?)\\*\\*|\\*([^*\\s](?:[^*\\n]*[^*\\s])?)\\*`, 'g')

/** One line of body text as HTML: bold, italic and links, everything else written out as plain, escaped text. */
export function inlineHtml(text) {
  const source = String(text ?? '')
  let out = ''
  let last = 0
  for (const m of source.matchAll(INLINE)) {
    out += escapeHtml(source.slice(last, m.index))
    if (m[1] !== undefined) {
      const href = safeHref(m[2])
      if (!href) out += escapeHtml(m[1])
      else out += `<a href="${escapeHtml(href)}"${href.startsWith('https:') ? ' rel="noopener noreferrer"' : ''}>${escapeHtml(m[1])}</a>`
    } else if (m[3] !== undefined) out += `<strong>${escapeHtml(m[3])}</strong>`
    else out += `<em>${escapeHtml(m[4])}</em>`
    last = m.index + m[0].length
  }
  return out + escapeHtml(source.slice(last))
}

/** The same text with the marks taken out. */
export function inlineText(text) {
  return String(text ?? '').replace(INLINE, (_, link, _href, bold, italic) => link ?? bold ?? italic)
}

/** Every link written in a body, as typed: [{ text, href }]. */
export function linksIn(body) {
  return [...String(body ?? '').matchAll(new RegExp(LINK, 'g'))].map(m => ({ text: m[1], href: m[2] }))
}

export function wordCount(text) {
  const plain = String(text ?? '').replace(new RegExp(LINK, 'g'), '$1').replace(/[#>*|`_]+/g, ' ')
  return (plain.match(/[A-Za-z0-9\u00C0-\u024F][A-Za-z0-9\u00C0-\u024F'’-]*/g) || []).length
}

/** Minutes to read at a steady pace, never less than 1. */
export const readingMinutes = words => Math.max(1, Math.ceil((Number(words) || 0) / 200))

// ── the body, block by block ─────────────────────────────────────────────────────────────────────────────────────

const HEADING = /^(#{1,3})\s+(.+?)\s*#*\s*$/
const BULLET = /^\s{0,3}[-*+]\s+(.*)$/
const NUMBER = /^\s{0,3}\d{1,3}[.)]\s+(.*)$/
const QUOTE = /^\s{0,3}>\s?(.*)$/
const TABLE_ROW = /^\s*\|.*\|\s*$/

const cells = row => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim())
/** The second line of a table: |---|:--:| with as many cells as the heading row. */
const isTableRule = (line, columns) => line.includes('|') && cells(line).length === columns && cells(line).every(c => /^:?-+:?$/.test(c))

/** The blocks of a body: [{ type: 'h2' | 'h3' | 'p' | 'ul' | 'ol' | 'quote' | 'table', … }]. A "#" heading is read as "##": the page has its own h1. */
export function parseBody(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
  const blocks = []
  const startsBlock = line => HEADING.test(line) || BULLET.test(line) || NUMBER.test(line) || QUOTE.test(line) || TABLE_ROW.test(line)
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) { i += 1; continue }
    let m = HEADING.exec(line)
    if (m) { blocks.push({ type: m[1].length >= 3 ? 'h3' : 'h2', text: m[2] }); i += 1; continue }
    if (TABLE_ROW.test(line) && i + 1 < lines.length && isTableRule(lines[i + 1], cells(line).length)) {
      const head = cells(line)
      const rows = []
      i += 2
      while (i < lines.length && TABLE_ROW.test(lines[i])) { rows.push(cells(lines[i])); i += 1 }
      blocks.push({ type: 'table', head, rows })
      continue
    }
    const list = BULLET.test(line) ? ['ul', BULLET] : NUMBER.test(line) ? ['ol', NUMBER] : null
    if (list) {
      const items = []
      while (i < lines.length) {
        const item = list[1].exec(lines[i])
        if (item) { items.push(item[1].trim()); i += 1; continue }
        // a line that carries on the item above it: indented, and not the start of something else
        if (items.length && /^\s{2,}\S/.test(lines[i]) && !startsBlock(lines[i])) { items[items.length - 1] += ` ${lines[i].trim()}`; i += 1; continue }
        break
      }
      blocks.push({ type: list[0], items })
      continue
    }
    if (QUOTE.test(line)) {
      const parts = []
      while (i < lines.length && QUOTE.test(lines[i])) { parts.push(QUOTE.exec(lines[i])[1].trim()); i += 1 }
      blocks.push({ type: 'quote', text: parts.join(' ').trim() })
      continue
    }
    const parts = [line.trim()]
    i += 1
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) { parts.push(lines[i].trim()); i += 1 }
    blocks.push({ type: 'p', text: parts.join(' ') })
  }
  return blocks
}

// Ids the pages use themselves, so that a heading in an article can never take one
const RESERVED_IDS = new Set(['more', 'lib-search', 'lib-results', 'lib-practise', 'lib-guides', 'library-data', 'root', 'main'])

function headingId(text, used) {
  const base = slugify(inlineText(text)) || 'section'
  let id = RESERVED_IDS.has(base) ? `${base}-section` : base
  for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`
  used.add(id)
  return id
}

/** An article body as HTML, with its list of "##" headings (for the contents box) and its length in words. */
export function renderBody(text) {
  const used = new Set()
  const toc = []
  const html = parseBody(text).map(b => {
    switch (b.type) {
      case 'h2':
      case 'h3': {
        const id = headingId(b.text, used)
        if (b.type === 'h2') toc.push({ id, text: inlineText(b.text) })
        return `<${b.type} id="${id}">${escapeHtml(inlineText(b.text))}</${b.type}>`
      }
      case 'p': return `<p>${inlineHtml(b.text)}</p>`
      case 'ul':
      case 'ol': return `<${b.type}>${b.items.map(t => `<li>${inlineHtml(t)}</li>`).join('')}</${b.type}>`
      case 'quote': return `<blockquote><p>${inlineHtml(b.text)}</p></blockquote>`
      case 'table': {
        const head = b.head.map(c => `<th scope="col">${inlineHtml(c)}</th>`).join('')
        const rows = b.rows.map(r => `<tr>${b.head.map((_, k) => `<td>${inlineHtml(r[k] ?? '')}</td>`).join('')}</tr>`).join('')
        return `<div class="lib-table-wrap" tabindex="0" role="region" aria-label="Table"><table class="lib-table"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`
      }
      default: return ''
    }
  }).join('\n')
  return { html, toc, words: wordCount(text) }
}

// ── what an article may be ───────────────────────────────────────────────────────────────────────────────────────

const squash = s => String(s ?? '').replace(/\s+/g, ' ').trim()

/** The fields a writer can set, tidied: spaces collapsed, the slug lower-cased, the body's line endings made the same. */
export function cleanArticle(value) {
  const input = value && typeof value === 'object' ? value : {}
  return {
    slug: String(input.slug ?? '').trim().toLowerCase(),
    title: squash(input.title),
    description: squash(input.description),
    category: String(input.category ?? '').trim(),
    body: String(input.body ?? '').replace(/\r\n?/g, '\n').trim(),
  }
}

const range = ([min, max]) => `${min} to ${max}`

/**
 * What is wrong with an article, as [{ field, message }] (empty when it is fine). A draft only has to be well formed; to publish,
 * it also has to be worth reading: long enough, with sections, and with every link allowed.
 */
export function articleProblems(input, { publish = false } = {}) {
  const a = cleanArticle(input)
  const out = []
  const add = (field, message) => out.push({ field, message })

  if (a.title.length < LIMITS.title[0] || a.title.length > LIMITS.title[1]) add('title', `The title needs ${range(LIMITS.title)} characters. It has ${a.title.length}.`)
  else if (/[<>]/.test(a.title)) add('title', 'The title cannot contain < or >.')
  if (!SLUG.test(a.slug) || a.slug.length < LIMITS.slug[0] || a.slug.length > LIMITS.slug[1]) add('slug', `The address needs ${range(LIMITS.slug)} characters: small letters, numbers and single hyphens (for example present-perfect-or-past-simple).`)
  if (a.description.length < LIMITS.description[0] || a.description.length > LIMITS.description[1]) add('description', `The summary needs ${range(LIMITS.description)} characters. It has ${a.description.length}. It is what people read in search results.`)
  else if (/[<>]/.test(a.description)) add('description', 'The summary cannot contain < or >.')
  if (!categoryLabel(a.category)) add('category', 'Choose a topic.')
  if (a.body.length < LIMITS.body[0] || a.body.length > LIMITS.body[1]) add('body', `The article text needs ${range(LIMITS.body)} characters. It has ${a.body.length}.`)
  if (/<\/?[a-z][a-z0-9-]*(\s[^>]*)?>/i.test(a.body)) add('body', 'Remove the HTML tags (things like <b> or <div>). They would show as plain text. Use ## for headings and ** for bold.')
  for (const link of linksIn(a.body)) {
    if (!safeHref(link.href)) add('body', `The link "${link.text}" goes to "${link.href}", which is not allowed. Use an address that starts with https:// (another site) or / (a page on this site).`)
  }
  if (publish) {
    const words = wordCount(a.body)
    if (words < LIMITS.publishWords) add('body', `An article needs at least ${LIMITS.publishWords} words to be published. This one has ${words}.`)
    if (!parseBody(a.body).some(b => b.type === 'h2')) add('body', 'Add at least one heading that starts with ## so that readers (and search engines) can see the parts of the article.')
    if (/^#\s/m.test(a.body)) add('body', 'Start headings with ##, not #. The title is already the main heading of the page.')
  }
  return out
}

// ── dates ───────────────────────────────────────────────────────────────────────────────────────────────────────

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** '2026-12-20T09:30:00Z' as '20 December 2026'. */
export function dayLabel(value) {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`
}

// ── the pieces of the library pages, as HTML text ────────────────────────────────────────────────────────────────
// The browser and the Worker both use these, so the page a search engine gets and the page a reader's browser draws say the same.

/** The pieces of an article that anyone may be given (never the id, the status or the creation date): what /api/library and the pages carry. */
export const publicArticle = a => ({
  slug: a.slug, title: a.title, description: a.description, category: a.category, body: a.body,
  words: a.word_count ?? a.words, published: a.published_at ?? a.published, updated: a.updated_at ?? a.updated,
})

/** What the index page needs from an article: no body. */
export const summary = a => ({
  slug: a.slug, title: a.title, description: a.description, category: a.category,
  words: Number(a.word_count ?? a.words) || 0, published: isoDay(a.published_at ?? a.published), updated: isoDay(a.updated_at ?? a.updated),
})

export function cardsHtml(articles) {
  if (!articles.length) return ''
  const items = articles.map(a => {
    const meta = [a.words ? `${readingMinutes(a.words)} min read` : '', a.updated ? `Updated ${dayLabel(a.updated)}` : ''].filter(Boolean).join(' · ')
    return `<li><a class="lib-card" href="${LIBRARY_PATH}/${escapeHtml(a.slug)}"><span class="lib-card-cat">${escapeHtml(categoryLabel(a.category))}</span><span class="lib-card-title">${escapeHtml(a.title)}</span><span class="lib-card-desc">${escapeHtml(a.description)}</span>${meta ? `<span class="lib-card-meta">${escapeHtml(meta)}</span>` : ''}</a></li>`
  })
  return `<ul class="lib-cards">${items.join('')}</ul>`
}

/** The topic buttons: only topics that have an article, and none at all when there is just one to choose from. */
export function chipsHtml(articles, active = '') {
  const counts = new Map()
  for (const a of articles) counts.set(a.category, (counts.get(a.category) || 0) + 1)
  const topics = CATEGORIES.filter(c => counts.has(c.id))
  if (topics.length < 2) return ''
  const chip = (id, label, n) => `<button type="button" class="lib-chip" data-category="${id}" aria-pressed="${active === id ? 'true' : 'false'}">${escapeHtml(label)} <span class="lib-chip-n">${n}</span></button>`
  return `<div class="lib-chips" role="group" aria-label="Topics">${chip('', 'All', articles.length)}${topics.map(c => chip(c.id, c.label, counts.get(c.id))).join('')}</div>`
}

/** Articles that match what was typed (every word, in the title, the summary or the topic) and the chosen topic. */
export function filterArticles(articles, { q = '', category = '' } = {}) {
  const words = squash(q).toLowerCase().split(' ').filter(Boolean)
  return articles.filter(a => {
    if (category && a.category !== category) return false
    if (!words.length) return true
    const hay = `${a.title} ${a.description} ${categoryLabel(a.category)}`.toLowerCase()
    return words.every(w => hay.includes(w))
  })
}

/** The list under the search box: how many, then the cards; or what to do when there is nothing to show. */
export function resultsHtml(all, shown, { q = '', category = '' } = {}) {
  if (!all.length) {
    return '<div class="lib-empty"><p><strong>The first articles are on their way.</strong></p><p>Until then, the study guides below cover each skill and exam, with a short exercise in each.</p></div>'
  }
  if (!shown.length) {
    const what = squash(q) ? `“${escapeHtml(squash(q))}”` : 'this topic'
    return `<div class="lib-empty"><p><strong>No article matches ${what}.</strong></p><p><button type="button" class="lib-link" data-clear>Show every article</button></p></div>`
  }
  const filtered = squash(q) || category
  return `<p class="lib-count">${shown.length} ${shown.length === 1 ? 'article' : 'articles'}${filtered ? ` of ${all.length}` : ''}</p>${cardsHtml(shown)}`
}

/** The "In this article" box, only for an article with enough parts to need one. */
export function tocHtml(toc) {
  if (toc.length < 3) return ''
  return `<nav class="lib-toc" aria-label="In this article"><p class="lib-toc-h">In this article</p><ol>${toc.map(t => `<li><a href="#${t.id}">${escapeHtml(t.text)}</a></li>`).join('')}</ol></nav>`
}

export function relatedHtml(related) {
  if (!related.length) return ''
  return `<section class="lib-related" aria-labelledby="more"><h2 class="lib-h2" id="more">More from the library</h2>${cardsHtml(related)}</section>`
}

/** The other articles to suggest under one: the same topic first, then the newest, never the article itself. */
export function relatedTo(article, all, count = 3) {
  const others = all.filter(a => a.slug !== article.slug)
  const same = others.filter(a => a.category === article.category)
  return [...same, ...others.filter(a => a.category !== article.category)].slice(0, count)
}

/** Everything an article page shows, worked out once (the browser and the Worker both draw the page from this). */
export function articleView(article, related = []) {
  const { html, toc, words } = renderBody(article.body)
  return {
    slug: article.slug, title: article.title, description: article.description,
    category: article.category, categoryLabel: categoryLabel(article.category),
    minutes: readingMinutes(words), words,
    published: isoDay(article.published_at ?? article.published), updated: isoDay(article.updated_at ?? article.updated),
    updatedLabel: dayLabel(article.updated_at ?? article.updated),
    tocHtml: tocHtml(toc), bodyHtml: html, relatedHtml: relatedHtml(related),
  }
}

// ── the page templates ───────────────────────────────────────────────────────────────────────────────────────────
// The build draws each library page once with these markers where the words and the list go (dist/library.tpl and
// dist/library-article.tpl); the Worker puts the real text in for every visit (worker/library.js).

export const SLOT = key => `[[LIB_${key}]]`

const keyOf = name => name.replace(/[A-Z]/g, c => `_${c}`).toUpperCase()
const templateOf = names => Object.fromEntries(names.map(n => [n, SLOT(keyOf(n))]))

/** What the template of an article page is drawn from: every changing part is a marker. */
export const ARTICLE_TEMPLATE_VIEW = templateOf(['slug', 'title', 'description', 'categoryLabel', 'minutes', 'published', 'updated', 'updatedLabel', 'tocHtml', 'bodyHtml', 'relatedHtml'])
/** The same for the index page. */
export const INDEX_TEMPLATE_VIEW = templateOf(['count', 'chipsHtml', 'resultsHtml'])

/** Everything the index page shows, worked out once (the browser and the Worker both draw the page from this). `all` are the published articles, `shown` the ones that match. */
export function indexView(all, shown = all, { q = '', category = '' } = {}) {
  return { count: String(all.length), chipsHtml: chipsHtml(all, category), resultsHtml: resultsHtml(all, shown, { q, category }) }
}

/** Puts the values into a template: every [[LIB_NAME]] becomes values.NAME (a marker with no value is left as it is). */
export function fillTemplate(template, values) {
  return template.replace(/\[\[LIB_([A-Z_]+)\]\]/g, (whole, key) => (Object.hasOwn(values, key) ? values[key] : whole))
}

/** The pieces that are already HTML; every other value is text, and is escaped on the way in. */
const HTML_VALUES = new Set(['TOC_HTML', 'BODY_HTML', 'RELATED_HTML', 'CHIPS_HTML', 'RESULTS_HTML'])

/** The values for a template, from a view (articleView, or { chipsHtml, resultsHtml }); `data` is the JSON for the page's own script. */
export function templateValues(view, data = '') {
  const values = {}
  for (const [name, value] of Object.entries(view)) {
    const key = keyOf(name)
    values[key] = HTML_VALUES.has(key) ? value : escapeHtml(value)
  }
  values.DATA = data
  return values
}
