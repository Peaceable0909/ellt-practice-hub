// A small in-memory stand-in for Supabase Auth + PostgREST + an Apps Script mail endpoint,
// good enough to exercise api/mentor.js end to end. It enforces the same rule the real database
// does: the service key sees every row, an ordinary user token sees only that user's rows
// (unless `adminPolicy` gives one user extra read access, as a custom policy might).

export const URL_BASE = 'https://sb.test'
export const GAS_URL = 'https://script.test/exec'
export const SERVICE = 'service-key-secret'
export const ANON = 'anon-key'

export function makeBackend({ tokens = {}, users = [], schedules = [], results = [], profiles = [], adminPolicy = null, gasFails = [], gasVersion = 3, gasSecret = 'gas-secret-xyz', gasQuota = 1000, adminWriteFails = false, adminLog = null, deleteFails = false } = {}) {
  const calls = []        // every request, for assertions
  const mail = []         // emails the "Apps Script" accepted, one entry per recipient
  const gasCalls = []     // every request body the "Apps Script" received (one per call, however many emails it carried)
  const state = { users: users.map(u => ({ ...u, app_metadata: { ...(u.app_metadata || {}) } })) }
  const keys = new Set()  // message keys the version 3 script has already sent (it remembers them for three days)

  const pick = (rows, params) => {
    let out = rows
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'offset'].includes(k)) continue
      if (v.startsWith('eq.')) out = out.filter(r => String(r[k]) === v.slice(3))
      else if (v.startsWith('gte.')) out = out.filter(r => String(r[k]) >= v.slice(4))
      else if (v.startsWith('lt.')) out = out.filter(r => String(r[k]) < v.slice(3))
      else if (v.startsWith('in.(')) { const set = v.slice(4, -1).split(','); out = out.filter(r => set.includes(r[k])) }
      else if (v.startsWith('not.like.')) { const p = v.slice(9).replace('*', ''); out = out.filter(r => !String(r[k]).startsWith(p)) }
      else if (v.startsWith('like.')) { const p = v.slice(5).replace('*', ''); out = out.filter(r => String(r[k]).startsWith(p)) }
    }
    if (params.get('order')?.startsWith('at.desc')) out = [...out].sort((a, b) => String(b.at).localeCompare(String(a.at)))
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
      gasCalls.push(b)
      if (b.secret !== gasSecret) return reply(200, gasVersion === 2 ? { ok: false, error: 'unauthorized' } : { error: 'Unauthorized' })
      if (gasVersion === 1) {   // the original script: one message, { to: [address] }, no per-message results
        if (!Array.isArray(b.to)) return reply(200, { error: "TypeError: Cannot read properties of undefined (reading 'join')" })
        if (gasFails.includes(b.to[0])) return reply(200, { error: 'quota' })
        mail.push({ secret: b.secret, to: b.to, subject: b.subject, html: b.html })
        return reply(200, { success: true })
      }
      // version 2: a list of messages, one result each. Version 3 also refuses to send the same `key` twice.
      const results = b.messages.map(m => {
        if (gasVersion >= 3 && m.key && keys.has(m.key)) return { ok: true, duplicate: true }
        if (gasFails.includes(m.to)) return { ok: false, error: 'send_failed' }
        if (gasQuota - mail.length < 1) return { ok: false, error: 'quota' }
        mail.push({ secret: b.secret, to: [m.to], subject: m.subject, html: m.html, text: m.text, name: m.name, replyTo: m.replyTo, key: m.key })
        if (gasVersion >= 3 && m.key) keys.add(m.key)
        return { ok: true }
      })
      const repeats = results.filter(r => r.duplicate).length
      const okCount = results.filter(r => r.ok && !r.duplicate).length
      return reply(200, { ok: true, version: gasVersion, sent: okCount, failed: results.length - okCount - repeats, ...(gasVersion >= 3 ? { duplicates: repeats } : {}), remaining: gasQuota - mail.length, results })
    }

    if (url.pathname === '/auth/v1/user') {
      const u = tokens[bearer]
      if (!u) return reply(401, { message: 'invalid' })
      // Like the real service, the answer comes from the database: what an admin wrote to app_metadata since sign-in is already there
      const fresh = state.users.find(x => x.id === u.id)
      return reply(200, fresh ? { ...u, app_metadata: fresh.app_metadata } : u)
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
        if (adminWriteFails) return reply(500, { message: 'boom' })
        const patch = JSON.parse(init.body)
        for (const [k, v] of Object.entries(patch.app_metadata || {})) { if (v === null) delete u.app_metadata[k]; else u.app_metadata[k] = v }
        if (patch.ban_duration) u.banned_until = patch.ban_duration === 'none' ? null : new Date(Date.now() + 876000 * 3600000).toISOString()
        if (patch.email_confirm) u.email_confirmed_at = new Date().toISOString()
        return reply(200, u)
      }
      if (init.method === 'DELETE') {
        if (deleteFails) return reply(500, { message: 'boom' })
        state.users = state.users.filter(x => x.id !== id)
        return reply(200, {})
      }
      return reply(200, u)
    }

    if (url.pathname.startsWith('/rest/v1/')) {
      const table = url.pathname.split('/')[3]
      const data = { student_schedules: schedules, ellt_test_results: results, profiles, ...(adminLog ? { admin_log: adminLog } : {}), library_articles: [] }[table]
      if (!data) return reply(404, { message: 'no table' })
      if (init.method === 'POST') {
        if (!isService) return reply(401, { message: 'jwt' })
        const row = JSON.parse(init.body)
        data.push({ id: data.length + 1, at: new Date().toISOString(), ...row })
        return reply(201, [])
      }
      if (init.method === 'DELETE') {
        if (!isService) return reply(401, { message: 'jwt' })
        if (deleteFails) return reply(500, { message: 'boom' })
        const col = [...url.searchParams.keys()][0]
        const want = url.searchParams.get(col).slice(3)
        for (let i = data.length - 1; i >= 0; i--) if (String(data[i][col]) === want) data.splice(i, 1)
        return new Response(null, { status: 204 })
      }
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

  return { fetch: fetchImpl, calls, mail, gasCalls, state, keys }
}

export const iso = (daysAgo, hour = 10) => new Date(Date.parse(new Date().toISOString().slice(0, 10) + 'T00:00:00Z') - daysAgo * 86400000 + hour * 3600000).toISOString()
