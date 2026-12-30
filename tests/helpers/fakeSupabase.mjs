// A small in-memory stand-in for Supabase Auth + PostgREST + an Apps Script mail endpoint,
// good enough to exercise api/mentor.js end to end. It enforces the same rule the real database
// does: the service key sees every row, an ordinary user token sees only that user's rows
// (unless `adminPolicy` gives one user extra read access, as a custom policy might).

export const URL_BASE = 'https://sb.test'
export const GAS_URL = 'https://script.test/exec'
export const SERVICE = 'service-key-secret'
export const ANON = 'anon-key'

export function makeBackend({ tokens = {}, users = [], schedules = [], results = [], profiles = [], adminPolicy = null, gasFails = [], gasVersion = 3, gasSecret = 'gas-secret-xyz', gasQuota = 1000, adminWriteFails = false, adminLog = null, scheduled = null, visits = null, league = null, deleteFails = false, friends = null, chat = null } = {}) {
  const calls = []        // every request, for assertions
  const mail = []         // emails the "Apps Script" accepted, one entry per recipient
  const gasCalls = []     // every request body the "Apps Script" received (one per call, however many emails it carried)
  const state = { users: users.map(u => ({ ...u, app_metadata: { ...(u.app_metadata || {}) } })) }
  const keys = new Set()  // message keys the version 3 script has already sent (it remembers them for three days)
  // The friend tables (docs/sql/friends.sql): the key that makes a row unique, the columns that must be in the league, and the checks
  const FRIEND_TABLES = {
    friend_links: { key: ['a', 'b'], refs: ['a', 'b'], ok: r => typeof r.a === 'string' && typeof r.b === 'string' && r.a < r.b },
    friend_requests: { key: ['from_user', 'to_user'], refs: ['from_user', 'to_user'], ok: r => r.from_user !== r.to_user },
    friend_blocks: { key: ['blocker', 'blocked'], refs: ['blocker'], ok: r => r.blocker !== r.blocked },   // "blocked" points at the account, not the league member
    friend_prefs: { key: ['user_id'], refs: ['user_id'], ok: () => true },
  }

  // Like the database: a missing value is never greater or smaller than anything, and numbers compare as numbers
  const NUMBER = /^-?\d+(\.\d+)?$/
  const compare = (a, b) => {
    if (a === null || a === undefined) return null
    const x = String(a), y = String(b)
    if (NUMBER.test(x) && NUMBER.test(y)) return Number(x) - Number(y)
    return x < y ? -1 : x > y ? 1 : 0
  }

  // Does one row pass one filter ("eq.5", "in.(a,b)", "is.null" ...)? A filter this stand-in does not know is an error, never a silent "yes".
  const passes = (r, k, v) => {
    if (v.startsWith('eq.')) return String(r[k]) === v.slice(3)
    if (v.startsWith('neq.')) return String(r[k]) !== v.slice(4)
    if (v.startsWith('gte.')) { const c = compare(r[k], v.slice(4)); return c !== null && c >= 0 }
    if (v.startsWith('lte.')) { const c = compare(r[k], v.slice(4)); return c !== null && c <= 0 }
    if (v.startsWith('gt.')) { const c = compare(r[k], v.slice(3)); return c !== null && c > 0 }
    if (v.startsWith('lt.')) { const c = compare(r[k], v.slice(3)); return c !== null && c < 0 }
    if (v.startsWith('in.(')) return v.slice(4, -1).split(',').includes(r[k])
    if (v.startsWith('not.like.')) return !String(r[k]).startsWith(v.slice(9).replace('*', ''))
    if (v.startsWith('like.')) return String(r[k]).startsWith(v.slice(5).replace('*', ''))
    if (v === 'is.null') return r[k] === null || r[k] === undefined
    if (v === 'not.is.null') return !(r[k] === null || r[k] === undefined)
    throw new Error(`the fake backend does not know the filter ${k}=${v}`)
  }

  const pick = (rows, params) => {
    let out = rows
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(k)) continue
      if (k === 'or') {
        // or=(a.eq.X,b.eq.X): each part is column.filter, and a row passes when any part does (no nesting, which nothing here needs)
        const parts = v.replace(/^\(|\)$/g, '').split(',').map(part => { const dot = part.indexOf('.'); return [part.slice(0, dot), part.slice(dot + 1)] })
        out = out.filter(r => parts.some(([col, f]) => passes(r, col, f)))
      } else {
        out = out.filter(r => passes(r, k, v))
      }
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
        ...(league && friends ? { friend_links: friends.links, friend_requests: friends.requests, friend_blocks: friends.blocks, friend_prefs: friends.prefs } : {}),
        ...(league && friends && chat ? { chat_prefs: chat.prefs, chat_messages: chat.messages, chat_threads: chat.threads, chat_reports: chat.reports } : {}),
      }[table]
      if (!data) return reply(404, { message: 'no table' })
      // Tables that only the server may touch (row security on, nothing granted to the browser's roles)
      if (!isService && ['admin_log', 'admin_scheduled', 'site_visits', 'league_state', 'league_members', 'league_reports', 'friend_links', 'friend_requests', 'friend_blocks', 'friend_prefs', 'chat_prefs', 'chat_messages', 'chat_threads', 'chat_reports'].includes(table)) return reply(401, { message: 'jwt' })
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
        if (table === 'chat_prefs' || table === 'chat_messages' || table === 'chat_threads' || table === 'chat_reports') {
          // docs/sql/chat.sql: the checks, the foreign keys and the function that keeps the thread row and the newest 100 messages
          const bad = (status, code, message) => reply(status, { code, message })
          const fk = name => bad(409, '23503', `insert or update on table "${table}" violates foreign key constraint "${table}_${name}_fkey"`)
          if (table === 'chat_prefs') {
            for (const one of Array.isArray(row) ? row : [row]) {
              if (!league.members.some(m => m.user_id === one.user_id)) return fk('user_id')
              const same = data.find(r => r.user_id === one.user_id)
              if (same) {
                if (String(headers.prefer || '').includes('ignore-duplicates')) continue
                if (String(headers.prefer || '').includes('merge-duplicates')) { Object.assign(same, one); continue }
                return clash('chat_prefs_pkey', 'user_id')
              }
              data.push({ enabled: false, banned: false, updated_at: now, ...one })
            }
            return reply(201, [])
          }
          if (table === 'chat_threads') return bad(403, '42501', 'chat_threads is kept by the function in chat.sql')
          if (table === 'chat_reports') {
            if (typeof row.reason !== 'string' || !row.reason || row.snapshot === undefined || row.snapshot === null) return bad(400, '23502', 'null value in column violates not-null constraint')
            if (data.some(r => r.reporter === row.reporter && r.target === row.target && r.status === 'open')) return clash('chat_reports_once_idx', 'reporter, target')
            chat.nextReport = (chat.nextReport || 0) + 1
            const made = { id: chat.nextReport, created_at: now, status: 'open', ...row }
            data.push(made)
            return reply(201, wantRows ? [made] : [])
          }
          // chat_messages
          if (!friends.links.some(l => l.a === row.a && l.b === row.b)) return fk('a_b')
          if (row.sender !== row.a && row.sender !== row.b) return bad(400, '23514', 'new row for relation "chat_messages" violates check constraint "chat_messages_check"')
          if (typeof row.body !== 'string' || [...row.body].length < 1 || [...row.body].length > 300) return bad(400, '23514', 'new row for relation "chat_messages" violates check constraint "chat_messages_check1"')
          chat.nextMessage = (chat.nextMessage || 1000) + 1
          const made = { id: chat.nextMessage, created_at: now, ...row }
          data.push(made)
          const same = chat.threads.find(t => t.a === made.a && t.b === made.b)
          if (same) {
            same.last_at = made.created_at; same.last_from = made.sender
            if (made.sender === made.a) same.a_seen = made.created_at; else same.b_seen = made.created_at
          } else {
            chat.threads.push({ a: made.a, b: made.b, last_at: made.created_at, last_from: made.sender, a_seen: made.sender === made.a ? made.created_at : null, b_seen: made.sender === made.b ? made.created_at : null })
          }
          const pair = data.filter(r => r.a === made.a && r.b === made.b).sort((x, y) => x.id - y.id)
          for (const old of pair.slice(0, Math.max(0, pair.length - 100))) data.splice(data.indexOf(old), 1)
          return reply(201, wantRows ? [made] : [])
        }
        if (FRIEND_TABLES[table]) {
          const spec = FRIEND_TABLES[table]
          const bad = (status, code, message) => reply(status, { code, message })
          for (const one of Array.isArray(row) ? row : [row]) {
            if (!spec.ok(one)) return bad(400, '23514', `new row for relation "${table}" violates check constraint "${table}_check"`)
            for (const col of spec.refs) if (!league.members.some(m => m.user_id === one[col])) return bad(409, '23503', `insert or update on table "${table}" violates foreign key constraint "${table}_${col}_fkey"`)
            const same = data.find(r => spec.key.every(c => r[c] === one[c]))
            if (same) {
              if (String(headers.prefer || '').includes('ignore-duplicates')) continue
              if (String(headers.prefer || '').includes('merge-duplicates')) { Object.assign(same, one); continue }
              return clash(`${table}_pkey`, spec.key.join(', '))
            }
            data.push({ created_at: now, ...one })
          }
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
        if (![...url.searchParams.keys()].some(k => !['select', 'limit', 'offset'].includes(k))) return reply(400, { message: 'DELETE requires a WHERE clause' })
        const gone = pick(data, url.searchParams)
        for (const r of gone) data.splice(data.indexOf(r), 1)
        // the chat of a pair goes with their friendship ("on delete cascade" from friend_links), and a chat setting goes with the league member
        const dropChat = pairs => {
          if (!chat) return
          const same = r => pairs.some(l => l.a === r.a && l.b === r.b)
          for (const rows of [chat.messages, chat.threads]) for (let i = rows.length - 1; i >= 0; i--) if (same(rows[i])) rows.splice(i, 1)
        }
        if (table === 'friend_links') dropChat(gone)
        if (table === 'league_members' && friends) {   // the friend tables point at the league member with "on delete cascade"
          const ids = new Set(gone.map(r => r.user_id))
          const cut = friends.links.filter(l => ids.has(l.a) || ids.has(l.b))
          const drop = (rows, cols) => { for (let i = rows.length - 1; i >= 0; i--) if (cols.some(c => ids.has(rows[i][c]))) rows.splice(i, 1) }
          drop(friends.links, ['a', 'b']); drop(friends.requests, ['from_user', 'to_user']); drop(friends.blocks, ['blocker']); drop(friends.prefs, ['user_id'])
          dropChat(cut)
          if (chat) drop(chat.prefs, ['user_id'])
        }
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
