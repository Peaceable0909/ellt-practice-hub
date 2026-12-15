// A small in-memory stand-in for Supabase Auth + PostgREST + an Apps Script mail endpoint,
// good enough to exercise api/mentor.js end to end. It enforces the same rule the real database
// does: the service key sees every row, an ordinary user token sees only that user's rows
// (unless `adminPolicy` gives one user extra read access, as a custom policy might).

export const URL_BASE = 'https://sb.test'
export const GAS_URL = 'https://script.test/exec'
export const SERVICE = 'service-key-secret'
export const ANON = 'anon-key'

export function makeBackend({ tokens = {}, users = [], schedules = [], results = [], profiles = [], adminPolicy = null, gasFails = [] } = {}) {
  const calls = []        // every request, for assertions
  const mail = []         // emails the "Apps Script" accepted
  const state = { users: users.map(u => ({ ...u, app_metadata: { ...(u.app_metadata || {}) } })) }

  const pick = (rows, params) => {
    let out = rows
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'offset'].includes(k)) continue
      if (v.startsWith('eq.')) out = out.filter(r => String(r[k]) === v.slice(3))
      else if (v.startsWith('gte.')) out = out.filter(r => String(r[k]) >= v.slice(4))
      else if (v.startsWith('in.(')) { const set = v.slice(4, -1).split(','); out = out.filter(r => set.includes(r[k])) }
      else if (v.startsWith('not.like.')) { const p = v.slice(9).replace('*', ''); out = out.filter(r => !String(r[k]).startsWith(p)) }
      else if (v.startsWith('like.')) { const p = v.slice(5).replace('*', ''); out = out.filter(r => String(r[k]).startsWith(p)) }
    }
    if (params.get('order')?.startsWith('completed_at.desc')) out = [...out].sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at)))
    const offset = Number(params.get('offset') || 0)
    const limit = Number(params.get('limit') || 1000)
    return out.slice(offset, offset + limit)
  }

  async function fetchImpl(input, init = {}) {
    const url = new globalThis.URL(typeof input === 'string' ? input : input.url)
    const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]))
    const bearer = String(headers.authorization || '').replace(/^Bearer\s+/i, '')
    const isService = bearer === SERVICE && headers.apikey === SERVICE
    calls.push({ method: init.method || 'GET', url: url.href, path: url.pathname, bearer, apikey: headers.apikey, isService, body: init.body })
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

    if (url.origin === new globalThis.URL(GAS_URL).origin) {
      const b = JSON.parse(init.body)
      if (gasFails.includes(b.to[0])) return reply(200, { error: 'quota' })
      mail.push(b)
      return reply(200, { ok: true })
    }

    if (url.pathname === '/auth/v1/user') {
      const u = tokens[bearer]
      return u ? reply(200, u) : reply(401, { message: 'invalid' })
    }

    if (url.pathname.startsWith('/auth/v1/admin/users')) {
      if (!isService) return reply(401, { message: 'not allowed' })
      const id = url.pathname.split('/')[5]
      if (!id) {
        const page = Number(url.searchParams.get('page') || 1)
        const per = Number(url.searchParams.get('per_page') || 50)
        return reply(200, { users: state.users.slice((page - 1) * per, page * per), aud: 'authenticated' })
      }
      const u = state.users.find(x => x.id === id)
      if (!u) return reply(404, { message: 'not found' })
      if (init.method === 'PUT') {
        const patch = JSON.parse(init.body)
        for (const [k, v] of Object.entries(patch.app_metadata || {})) { if (v === null) delete u.app_metadata[k]; else u.app_metadata[k] = v }
        return reply(200, u)
      }
      return reply(200, u)
    }

    if (url.pathname.startsWith('/rest/v1/')) {
      const table = url.pathname.split('/')[3]
      const data = { student_schedules: schedules, ellt_test_results: results, profiles }[table]
      if (!data) return reply(404, { message: 'no table' })
      let visible = data
      if (!isService) {
        const owner = tokens[bearer]?.id
        if (!owner) return reply(401, { message: 'jwt' })
        if (owner !== adminPolicy) visible = data.filter(r => (r.user_id || r.id) === owner)   // row-level security
      }
      return reply(200, pick(visible, url.searchParams))
    }
    return reply(404, { message: 'unknown route' })
  }

  return { fetch: fetchImpl, calls, mail, state }
}

export const iso = (daysAgo, hour = 10) => new Date(Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z') - daysAgo * 86400000 + hour * 3600000).toISOString()
