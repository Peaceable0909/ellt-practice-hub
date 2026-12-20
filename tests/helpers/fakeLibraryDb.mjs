// A stand-in for the parts of Supabase that the library uses: the check of who is signed in, and the library table through
// PostgREST's address. It keeps the table in memory and behaves like the real thing where it matters to the tests: the public
// key sees published rows only, only the service key can write, an address (slug) can be used once, and a missing table
// answers the way PostgREST does.

export const URL_BASE = 'https://project.supabase.co'
export const ANON = 'anon-key-for-tests'
export const SERVICE = 'service-key-for-tests'

const reply = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/**
 * `users` maps an access token to the person it belongs to ({ id, email, email_confirmed_at }).
 * Options: rows (the table's starting rows), missingTable, down (every request fails like a lost connection).
 */
export function fakeLibraryDb({ rows = [], users = {}, missingTable = false, down = false } = {}) {
  const db = rows.map(r => ({ ...r }))
  const calls = []
  let counter = 0

  const project = (row, select) => {
    if (!select || select === '*') return { ...row }
    return Object.fromEntries(select.split(',').filter(c => c in row).map(c => [c, row[c]]))
  }

  async function fetchFn(input, init = {}) {
    const url = new URL(typeof input === 'string' ? input : input.url)
    const method = String(init.method || 'GET').toUpperCase()
    const headers = new Headers(init.headers || {})
    const bearer = (headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
    calls.push({ method, path: `${url.pathname}${url.search}`, key: bearer })
    if (down) throw new TypeError('network down')

    if (url.pathname === '/auth/v1/user') {
      const user = users[bearer]
      return user ? reply(200, user) : reply(401, { message: 'invalid token' })
    }
    if (url.pathname !== '/rest/v1/library_articles') return reply(404, { message: 'not found' })
    if (missingTable) return reply(404, { code: 'PGRST205', message: "Could not find the table 'public.library_articles' in the schema cache" })
    if (headers.get('apikey') !== bearer || (bearer !== ANON && bearer !== SERVICE)) return reply(401, { message: 'Invalid API key' })
    const service = bearer === SERVICE

    const filters = []
    for (const [key, value] of url.searchParams) {
      if (['select', 'order', 'limit'].includes(key)) continue
      const m = /^eq\.(.*)$/.exec(value)
      if (m) filters.push([key, m[1]])
    }
    // Row-level security: the public key sees published articles only
    const visible = db.filter(r => service || r.status === 'published')
    const matching = visible.filter(r => filters.every(([k, v]) => String(r[k]) === v))
    const select = url.searchParams.get('select')

    if (method === 'GET') {
      let out = [...matching]
      const order = url.searchParams.get('order')
      if (order) {
        const [col, dir] = order.split('.')
        out.sort((a, b) => String(a[col] ?? '').localeCompare(String(b[col] ?? '')) * (dir === 'desc' ? -1 : 1))
      }
      const limit = Number(url.searchParams.get('limit'))
      if (limit > 0) out = out.slice(0, limit)
      return reply(200, out.map(r => project(r, select)))
    }

    if (!service) return reply(401, { code: '42501', message: 'new row violates row-level security policy' })

    if (method === 'POST') {
      const body = JSON.parse(init.body)
      if (db.some(r => r.slug === body.slug)) return reply(409, { code: '23505', message: 'duplicate key value violates unique constraint "library_articles_slug_key"' })
      counter += 1
      const now = new Date().toISOString()
      const row = {
        id: `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`, status: 'draft', published_at: null, created_at: now, updated_at: now, word_count: 0, ...body,
      }
      db.push(row)
      return reply(201, [project(row, select)])
    }

    if (method === 'PATCH') {
      const patch = JSON.parse(init.body)
      if (patch.slug && db.some(r => r.slug === patch.slug && !matching.includes(r))) return reply(409, { code: '23505', message: 'duplicate key value violates unique constraint' })
      for (const row of matching) Object.assign(row, patch, { updated_at: new Date(Date.now() + (counter += 1)).toISOString() })
      return reply(200, matching.map(r => project(r, select)))
    }

    if (method === 'DELETE') {
      for (const row of matching) db.splice(db.indexOf(row), 1)
      return reply(204)
    }
    return reply(405, { message: 'method not allowed' })
  }

  return { fetch: fetchFn, db, calls }
}
