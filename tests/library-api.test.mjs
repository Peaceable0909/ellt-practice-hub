// /api/library: what anyone can read, and what only a mentor can change. The database is a stand-in (tests/helpers/fakeLibraryDb.mjs).
import test from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/library.js'
import { ANON, SERVICE, URL_BASE, fakeLibraryDb } from './helpers/fakeLibraryDb.mjs'

const MENTOR = { id: 'u-mentor', email: 'teacher@example.org', email_confirmed_at: '2026-01-01T00:00:00Z' }
const STUDENT = { id: 'u-student', email: 'student@example.org', email_confirmed_at: '2026-01-01T00:00:00Z' }
const UNSURE = { id: 'u-unsure', email: 'teacher@example.org' }          // same address as the mentor, never confirmed
const USERS = { 'token-mentor': MENTOR, 'token-student': STUDENT, 'token-unsure': UNSURE }

/** About 260 words in four parts: enough to publish. */
const BODY = [
  '## Why it matters',
  'This is the opening part of the article, and it says in plain words what the reader will learn and why it is worth the time. '.repeat(5).trim(),
  '## The rule',
  'Here the rule is explained with a short example, **one thing at a time**, so that a reader can follow it without a teacher beside them. '.repeat(5).trim(),
  '## Common mistakes',
  '- Mixing the two forms in one sentence\n- Forgetting the ending on the main verb\n- Translating word for word from another language',
  '## Practise',
  'Write five sentences of your own today, then read them aloud and check each one against the rule above. Repeat tomorrow with five new ones. '.repeat(4).trim(),
].join('\n\n')

const fields = (over = {}) => ({
  slug: 'present-perfect-or-past-simple', title: 'Present perfect or past simple?', category: 'grammar', body: BODY,
  description: 'When to use the present perfect and when to use the past simple, with clear examples and the mistakes to avoid.', ...over,
})

const row = (n, over = {}) => ({
  id: `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`, status: 'published', slug: `article-number-${n}`, title: `A published article, number ${n}`,
  description: `A summary of article number ${n} that is long enough to be a proper description for a search result page.`,
  category: n % 2 ? 'grammar' : 'writing', body: BODY, word_count: 260, published_at: `2026-12-${String(10 + n).padStart(2, '0')}T09:00:00Z`,
  created_at: '2026-12-01T00:00:00Z', updated_at: `2026-12-${String(10 + n).padStart(2, '0')}T09:00:00Z`, ...over,
})

const original = { fetch: globalThis.fetch, env: { ...process.env } }
// The articles that come with the site are switched off here, so that these tests are about the database's articles alone (the built-in
// ones, and how they mix with these, are in tests/library-builtin.test.mjs).
function setup(options = {}, env = {}) {
  const fake = fakeLibraryDb({ users: USERS, ...options })
  globalThis.fetch = fake.fetch
  Object.assign(process.env, { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, MENTOR_EMAILS: 'teacher@example.org', LIBRARY_BUILTIN: 'off' }, env)
  for (const [k, v] of Object.entries(env)) if (v === undefined) delete process.env[k]
  return fake
}
test.afterEach(() => { globalThis.fetch = original.fetch; process.env = { ...original.env } })

const get = (query = '') => handler(new Request(`https://site.test/api/library${query}`))
const post = (body, token = 'token-mentor') => handler(new Request('https://site.test/api/library', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: typeof body === 'string' ? body : JSON.stringify(body),
}))
const read = async res => ({ status: res.status, body: await res.json(), headers: res.headers })

// ── reading ──────────────────────────────────────────────────────────────────────────────────────────────────────

test('the list has published articles only, newest first, with no text and no private fields', async () => {
  setup({ rows: [row(1), row(2), row(3, { status: 'draft', published_at: null })] })
  const { status, body, headers } = await read(await get())
  assert.equal(status, 200)
  assert.deepEqual(body.articles.map(a => a.slug), ['article-number-2', 'article-number-1'])
  for (const a of body.articles) {
    assert.deepEqual(Object.keys(a).sort(), ['category', 'description', 'published', 'slug', 'title', 'updated', 'words'])
    assert.equal(a.words, 260)
  }
  assert.match(headers.get('cache-control'), /public/)
})

test('one article comes with its text and a few others to read, and never a draft', async () => {
  setup({ rows: [row(1), row(2), row(3), row(4, { status: 'draft', published_at: null })] })
  const { status, body } = await read(await get('?slug=article-number-1'))
  assert.equal(status, 200)
  assert.equal(body.article.slug, 'article-number-1')
  assert.ok(body.article.body.includes('## The rule'))
  assert.ok(!('id' in body.article) && !('status' in body.article) && !('created_at' in body.article))
  assert.deepEqual(body.related.map(a => a.slug), ['article-number-3', 'article-number-2'], 'the same topic first, never the article itself, never a draft')
  assert.ok(body.related.every(a => !('body' in a)))

  assert.equal((await get('?slug=article-number-4')).status, 404, 'a draft is not there for the public')
  assert.equal((await get('?slug=nothing-here')).status, 404)
  assert.equal((await get('?slug=../../etc')).status, 404, 'an address that is not a plain slug is refused before it reaches the database')
})

test('the public key is used for reading, never the service key', async () => {
  const fake = setup({ rows: [row(1)] })
  await get()
  await get('?slug=article-number-1')
  const table = fake.calls.filter(c => c.path.startsWith('/rest/v1/'))
  assert.ok(table.length >= 3)
  assert.ok(table.every(c => c.method === 'GET' && c.key === ANON), 'every read of the table uses the public key')
})

test('a library that was never set up reads as empty, and a database that is down is an error', async () => {
  setup({ missingTable: true })
  const empty = await read(await get())
  assert.equal(empty.status, 200)
  assert.deepEqual(empty.body.articles, [])
  assert.equal(empty.body.setup, false)
  assert.equal((await get('?slug=anything-at-all')).status, 404)

  setup({ down: true })
  const down = await read(await get())
  assert.equal(down.status, 502)
  assert.equal(down.body.ok, false)
})

test('with the database settings missing, readers see an empty library and a mentor is told what to add', async () => {
  const fake = setup({ rows: [row(1)] }, { VITE_SUPABASE_URL: undefined, VITE_SUPABASE_ANON_KEY: undefined })
  const empty = await read(await get())
  assert.equal(empty.status, 200)
  assert.deepEqual(empty.body.articles, [])
  assert.equal((await get('?slug=article-number-1')).status, 404)
  const mentor = await read(await post({ action: 'whoami' }))
  assert.equal(mentor.status, 503)
  assert.equal(mentor.body.error, 'not_connected')
  assert.match(mentor.body.message, /VITE_SUPABASE_URL/)
  assert.equal(fake.calls.length, 0, 'nothing was sent anywhere')
})

test('only GET and POST are answered', async () => {
  setup()
  const res = await handler(new Request('https://site.test/api/library', { method: 'DELETE' }))
  assert.equal(res.status, 405)
  assert.equal(res.headers.get('allow'), 'GET, POST')
})

// ── who may change it ────────────────────────────────────────────────────────────────────────────────────────────

test('changing the library needs a signed-in mentor with a confirmed address', async () => {
  setup({ rows: [row(1)] })
  assert.equal((await post({ action: 'list' }, null)).status, 401)
  assert.equal((await post({ action: 'list' }, 'a-token-nobody-has')).status, 401)
  assert.equal((await post({ action: 'list' }, 'token-student')).status, 403)
  assert.equal((await post({ action: 'list' }, 'token-unsure')).status, 403, 'an address that was never confirmed is not a mentor, whatever the list says')
  assert.equal((await post({ action: 'list' }, 'token-mentor')).status, 200)
  for (const action of ['save', 'publish', 'unpublish', 'delete', 'get']) assert.equal((await post({ action, id: row(1).id, article: fields() }, 'token-student')).status, 403, action)
})

test('whoami tells everyone who is signed in whether they may edit, and whether saving is ready', async () => {
  setup()
  assert.deepEqual(await (await post({ action: 'whoami' }, 'token-student')).json(), { ok: true, editor: false, ready: true })
  assert.deepEqual(await (await post({ action: 'whoami' }, 'token-mentor')).json(), { ok: true, editor: true, ready: true })
  setup({}, { SUPABASE_SERVICE_ROLE_KEY: undefined })
  assert.equal((await (await post({ action: 'whoami' }, 'token-mentor')).json()).ready, false)
})

test('without the service key, saving says what is missing instead of failing quietly', async () => {
  setup({}, { SUPABASE_SERVICE_ROLE_KEY: undefined })
  const { status, body } = await read(await post({ action: 'save', article: fields() }))
  assert.equal(status, 501)
  assert.equal(body.error, 'needs_service_key')
  assert.match(body.message, /SUPABASE_SERVICE_ROLE_KEY/)
})

test('a bad body or an unknown action is refused plainly', async () => {
  setup()
  assert.equal((await post('this is not json')).status, 400)
  assert.equal((await post({ action: 'make-me-an-admin' })).status, 400)
})

// ── writing ──────────────────────────────────────────────────────────────────────────────────────────────────────

test('a new article starts as a draft, which the public cannot see', async () => {
  const fake = setup()
  const { status, body } = await read(await post({ action: 'save', article: fields() }))
  assert.equal(status, 200)
  assert.equal(body.article.status, 'draft')
  assert.equal(body.article.published_at, null)
  assert.ok(body.article.word_count > 200, 'the word count is worked out on the server')
  assert.equal(fake.db.length, 1)
  assert.deepEqual((await read(await get())).body.articles, [])
  assert.equal((await get('?slug=present-perfect-or-past-simple')).status, 404)
})

test('what is wrong is said in plain words, and nothing is saved', async () => {
  const fake = setup()
  const { status, body } = await read(await post({ action: 'save', article: fields({ title: 'Short', slug: 'Bad Slug!', description: 'Too short.', category: 'cooking', body: 'tiny <b>html</b>' }) }))
  assert.equal(status, 422)
  assert.equal(body.error, 'invalid')
  assert.deepEqual([...new Set(body.problems.map(p => p.field))].sort(), ['body', 'category', 'description', 'slug', 'title'])
  assert.equal(body.message, body.problems[0].message)
  assert.equal(fake.db.length, 0)
})

test('an address can be used once', async () => {
  setup({ rows: [row(1, { slug: 'taken-address', status: 'draft', published_at: null })] })
  const { status, body } = await read(await post({ action: 'save', article: fields({ slug: 'taken-address' }) }))
  assert.equal(status, 409)
  assert.equal(body.error, 'slug_taken')
})

test('a draft can be changed freely; publishing needs a real article', async () => {
  const fake = setup()
  const saved = (await read(await post({ action: 'save', article: fields() }))).body.article
  const changed = await read(await post({ action: 'save', article: { ...fields({ slug: 'a-new-address-for-it', title: 'A better title for it' }), id: saved.id } }))
  assert.equal(changed.status, 200)
  assert.equal(changed.body.article.slug, 'a-new-address-for-it')
  assert.equal(fake.db.length, 1, 'saving again changes the article, it does not add another')

  const thin = (await read(await post({ action: 'save', article: fields({ slug: 'thin-article-here', body: '## One part\n\nJust a few words here, nothing more than that.' }) }))).body.article
  const refused = await read(await post({ action: 'publish', id: thin.id }))
  assert.equal(refused.status, 422)
  assert.match(refused.body.message, /at least 200 words/)
  assert.equal(fake.db.find(r => r.id === thin.id).status, 'draft')
})

test('publishing makes it public, keeps its first date when taken down and put up again, and locks the address', async () => {
  const fake = setup()
  const saved = (await read(await post({ action: 'save', article: fields() }))).body.article

  const live = (await read(await post({ action: 'publish', id: saved.id }))).body.article
  assert.equal(live.status, 'published')
  assert.ok(live.published_at)
  const one = await read(await get(`?slug=${saved.slug}`))
  assert.equal(one.status, 200)
  assert.equal(one.body.article.title, 'Present perfect or past simple?')
  assert.deepEqual((await read(await get())).body.articles.map(a => a.slug), [saved.slug])

  // the address of a published article is locked; other changes go live as soon as they are saved
  const moved = await read(await post({ action: 'save', article: { ...fields({ slug: 'another-address-now' }), id: saved.id } }))
  assert.equal(moved.status, 409)
  assert.equal(moved.body.error, 'slug_locked')
  const edited = await read(await post({ action: 'save', article: { ...fields({ title: 'Present perfect or past simple? A clear guide' }), id: saved.id } }))
  assert.equal(edited.status, 200)
  assert.equal((await read(await get(`?slug=${saved.slug}`))).body.article.title, 'Present perfect or past simple? A clear guide')
  // and a published article cannot be saved into a state that could not be published
  const gutted = await read(await post({ action: 'save', article: { ...fields({ body: '## Hollow\n\nNot enough here.' }), id: saved.id } }))
  assert.equal(gutted.status, 422)

  const down = (await read(await post({ action: 'unpublish', id: saved.id }))).body.article
  assert.equal(down.status, 'draft')
  assert.equal((await get(`?slug=${saved.slug}`)).status, 404)
  const again = (await read(await post({ action: 'publish', id: saved.id }))).body.article
  assert.equal(again.published_at, live.published_at, 'the day it was first published does not move')
  assert.equal(fake.db.length, 1)
})

test('only a draft can be deleted', async () => {
  const fake = setup()
  const saved = (await read(await post({ action: 'save', article: fields() }))).body.article
  await post({ action: 'publish', id: saved.id })
  const refused = await read(await post({ action: 'delete', id: saved.id }))
  assert.equal(refused.status, 409)
  assert.equal(refused.body.error, 'unpublish_first')
  assert.equal(fake.db.length, 1)

  await post({ action: 'unpublish', id: saved.id })
  assert.equal((await post({ action: 'delete', id: saved.id })).status, 200)
  assert.equal(fake.db.length, 0)
  assert.equal((await post({ action: 'delete', id: saved.id })).status, 404)
})

test('the mentor list shows drafts too, and one article can be opened with its text', async () => {
  setup({ rows: [row(1), row(2, { status: 'draft', published_at: null })] })
  const list = (await read(await post({ action: 'list' }))).body.articles
  assert.deepEqual(list.map(a => a.status).sort(), ['draft', 'published'])
  assert.ok(list.every(a => !('body' in a)))
  const draft = list.find(a => a.status === 'draft')
  const opened = await read(await post({ action: 'get', id: draft.id }))
  assert.equal(opened.status, 200)
  assert.ok(opened.body.article.body.includes('## The rule'))
  assert.equal((await post({ action: 'get', id: 'not-a-real-id' })).status, 404)
})

test('an id is checked before it goes anywhere near a query', async () => {
  const fake = setup({ rows: [row(1)] })
  for (const id of ['x', '1; drop table library_articles', '../..', '*']) {
    assert.equal((await post({ action: 'get', id })).status, 404)
    assert.equal((await post({ action: 'publish', id })).status, 404)
  }
  assert.ok(fake.calls.every(c => !/drop|\.\./i.test(c.path)))
})

test('a table that was never created is explained to the mentor', async () => {
  setup({ missingTable: true })
  const { status, body } = await read(await post({ action: 'list' }))
  assert.equal(status, 503)
  assert.equal(body.error, 'library_not_set_up')
  assert.match(body.message, /docs\/sql\/library\.sql/)
})
