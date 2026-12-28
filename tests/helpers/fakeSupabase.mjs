// A small in-memory stand-in for Supabase Auth + PostgREST + an Apps Script mail endpoint,
// good enough to exercise api/mentor.js end to end. It enforces the same rule the real database
// does: the service key sees every row, an ordinary user token sees only that user's rows
// (unless `adminPolicy` gives one user extra read access, as a custom policy might).

export const URL_BASE = 'https://sb.test'
export const GAS_URL = 'https://script.test/exec'
export const SERVICE = 'service-key-secret'
export const ANON = 'anon-key'

export function makeBackend({ tokens = {}, users = [], schedules = [], results = [], profiles = [], adminPolicy = null, gasFails = [], gasVersion = 3, gasSecret = 'gas-secret-xyz', gasQuota = 1000, adminWriteFails = false, adminLog = null, scheduled = null, visits = null, league = null, deleteFails = false } = {}) {
  const calls = []        // every request, for assertions
  const mail = []         // emails the "Apps Script" accepted, one entry per recipient
  const gasCalls = []     // every request body the "Apps Script" received (one per call, however many emails it carried)
  const state = { users: users.map(u => ({ ...u, app_metadata: { ...(u.app_metadata || {}) } })) }
  const keys = new Set()  // message keys the version 3 script has already sent (it remembers them for three days)

  // Like the database: a missing value is never greater or smaller than anything, and numbers compare as numbers
  const NUMBER = /^-?\d+(\.\d+)?$/
  const compare = (a, b) => {
    if (a === null || a === undefined) return null
    const x = String(a), y = String(b)
    if (NUMBER.test(x) && NUMBER.test(y)) return Number(x) - Number(y)
    return x < y ? -1 : x > y ? 1 : 0
  }

  const pick = (rows, params) => {
    let out = rows
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'offset'].includes(k)) continue
      if (v.startsWith('eq.')) out = out.filter(r => String(r[k]) === v.slice(3))
      else if (v.startsWith('gte.')) out = out.filter(r => { const c = compare(r[k], v.slice(4)); return c !== null && c >= 0 })
      else if (v.startsWith('lt.')) out = out.filter(r => { const c = compare(r[k], v.slice(3)); return c !== null && c < 0 })
      else if (v.startsWith('lte.')) out = out.filter(r => { const c = compare(r[k], v.slice(4)); return c !== null && c <= 0 })
      else if (v.startsWith('gt.')) out = out.filter(r => { const c = compare(r[k], v.slice(3)); return c !== null && c > 0 })
      else if (v.startsWith('in.(')) { const set = v.slice(4, -1).split(','); out = out.filter(r => set.includes(r[k])) }
      else if (v.startsWith('not.like.')) { const p = v.slice(9).replace('*', ''); out = out.filter(r => !String(r[k]).startsWith(p)) }
      else if (v.startsWith('like.')) { const p = v.slice(5).replace('*', ''); out = out.filter(r => String(r[k]).startsWith(p)) }
    }
    const orders = (params.get('order') || '').split(',').map(o => /^([a-z_]+)\.(asc|desc)$/.exec(o.trim())).filter(Boolean)
    if (orders.length) {
      out = [...out].sort((a, b) => {
        for (const [, col, dir] of orders) {
          const x = a[col], y = b[col]
          const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
          if (c) return dir === 'desc' ? -c : c
        }
        return 0
      })
    }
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

    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const fn = url.pathname.split('/')[4]
      // The league's week change (docs/sql/league.sql): it does something only for the first call of a new week, and says whether it did. Service key only.
      if (fn === 'league_apply_week') {
        if (!league) return reply(404, { message: 'function not found' })
        if (!isService) return reply(401, { message: 'jwt' })
        const { p_week, p_open, p_moves } = JSON.parse(init.body)
        const st = league.state[0]
        if (!st || st.week === p_week) return reply(200, false)
        st.week = p_week; st.open = Math.max(1, p_open); st.closed_at = new Date().toISOString()
        const at = new Date().toISOString()
        for (const x of p_moves) {
          const m = league.members.find(r => r.user_id === x.user_id)
          if (m) Object.assign(m, { tier: x.tier, grp: x.grp, idle: x.idle, last_week: x.last_week, week: p_week, week_xp: 0, xp_at: at })
        }
        for (const m of league.members) if (m.week !== p_week) Object.assign(m, { week: p_week, week_xp: 0, xp_at: at })
        return reply(200, true)
      }
      // The visit counter's function: it adds a visit to the day's counts (docs/sql/admin.sql). Service key only.
      if (fn !== 'count_visit' || !visits) return reply(404, { message: 'function not found' })
      if (!isService) return reply(401, { message: 'jwt' })
      const { p_day, p_pairs, p_load } = JSON.parse(init.body)
      if (!p_day || !Array.isArray(p_pairs) || p_pairs.length > 12) return new Response(null, { status: 204 })
      for (const [d0, v0] of p_pairs) {
        const dim = String(d0 ?? '').slice(0, 12)
        let value = String(v0 ?? '').slice(0, 40)
        if (!dim || !value) continue
        const same = visits.filter(r => r.day === p_day && r.dim === 'tag')
        if (dim === 'tag' && !same.some(r => r.value === value) && same.length >= 60) value = 'other'
        let row = visits.find(r => r.day === p_day && r.dim === dim && r.value === value)
        if (!row) { row = { day: p_day, dim, value, views: 0, loads: 0 }; visits.push(row) }
        row.views += 1
        if (p_load) row.loads += 1
      }
      return new Response(null, { status: 204 })
    }

    if (url.pathname.startsWith('/rest/v1/')) {
      const table = url.pathname.split('/')[3]
      const data = {
        student_schedules: schedules, ellt_test_results: results, profiles, ...(adminLog ? { admin_log: adminLog } : {}),
        ...(scheduled ? { admin_scheduled: scheduled } : {}), ...(visits ? { site_visits: visits } : {}), library_articles: [],
        ...(league ? { league_state: league.state, league_members: league.members, league_reports: league.reports } : {}),
      }[table]
      if (!data) return reply(404, { message: 'no table' })
      // Tables that only the server may touch (row security on, nothing granted to the browser's roles)
      if (!isService && ['admin_log', 'admin_scheduled', 'site_visits', 'league_state', 'league_members', 'league_reports'].includes(table)) return reply(401, { message: 'jwt' })
      const wantRows = String(headers.prefer || '').includes('return=representation')
      if (init.method === 'POST') {
        if (!isService) return reply(401, { message: 'jwt' })
        const row = JSON.parse(init.body)
        const now = new Date().toISOString()
        const clash = (name, cols) => reply(409, { code: '23505', message: `duplicate key value violates unique constraint "${name}"`, details: `Key (${cols}) already exists.` })
        if (table === 'league_state' && data.some(r => r.id === row.id)) return headers.prefer?.includes('ignore-duplicates') ? reply(201, []) : clash('league_state_pkey', 'id')
        if (table === 'league_state') { data.push({ ...row }); return reply(201, []) }
        if (table === 'league_members') {
          for (const col of ['user_id', 'pid', 'nick_key']) if (data.some(r => r[col] === row[col])) return clash(col === 'user_id' ? 'league_members_pkey' : `league_members_${col}_key`, col)
          data.push({ synced_at: null, last_week: null, hidden: false, name_changed_at: null, idle: 0, joined_at: now, ...row })
          return reply(201, [])
        }
        if (table === 'league_reports') {
          if (data.some(r => r.reporter === row.reporter && r.target === row.target && r.status === 'open')) return clash('league_reports_once_idx', 'reporter, target')
          const made = { id: data.length + 1, created_at: now, status: 'open', ...row }
          data.push(made)
          return reply(201, wantRows ? [made] : [])
        }
        const made = table === 'admin_scheduled'
          ? { id: globalThis.crypto.randomUUID(), created_at: new Date().toISOString(), status: 'pending', next: 0, sent: 0, skipped: 0, failed: 0, tries: 0, last_run: null, note: null, ...row }
          : { id: data.length + 1, at: new Date().toISOString(), ...row }
        data.push(made)
        return reply(201, wantRows ? [made] : [])
      }
      if (init.method === 'PATCH') {
        if (!isService) return reply(401, { message: 'jwt' })
        const rows = pick(data, url.searchParams)
        const patch = JSON.parse(init.body)
        if (table === 'league_members' && patch.nick_key && data.some(r => r.nick_key === patch.nick_key && !rows.includes(r))) {
          return reply(409, { code: '23505', message: 'duplicate key value violates unique constraint "league_members_nick_key_key"' })
        }
        for (const r of rows) Object.assign(r, patch)
        return wantRows ? reply(200, rows) : new Response(null, { status: 204 })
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
