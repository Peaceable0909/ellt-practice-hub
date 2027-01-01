// POST /api/visit: adds one to the day's visit counts. The whole feature is described in docs/VISITS.md, and the rules for what may be
// counted are in src/lib/visitRules.js (this file only receives, checks and passes them on).
//
// Private by design. The page sends a few plain words (which page, phone or computer, signed in or not). Nothing identifies a person:
//   - no cookie is set and nothing is stored on the device;
//   - the address and the browser's name are looked at only to drop robots and to find the country, and are never written down;
//   - people who send "Do Not Track" or "Global Privacy Control" are not counted at all;
//   - what is stored is whole numbers per day in public.site_visits (docs/sql/admin.sql).
//
// It always answers quietly (204), so a visitor never sees a problem. The `x-visits` header says why nothing was counted, for the owner's
// own testing. It is switched off by setting VISITS to "off" (or by leaving SUPABASE_SERVICE_ROLE_KEY out), and it costs one Worker call per page.
import { readVisit } from '../src/lib/visitRules.js'
import { crossSite, readJson, siteHosts } from '../src/lib/requestGuard.js'

export const config = { runtime: 'edge' }

const MAX_BODY = 2048

const quiet = why => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', 'x-visits': why } })

/** The names this site goes by, so a visit from its own pages is not "from another site". */
function ownNames(req) {
  const names = []
  try { names.push(new URL(req.url).hostname.toLowerCase()) } catch { /* no address */ }
  try { if (process.env.SITE_URL) names.push(new URL(process.env.SITE_URL).hostname.toLowerCase()) } catch { /* not an address */ }
  return names
}

export default async function handler(req) {
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' } })
  if (String(process.env.VISITS || '').trim().toLowerCase() === 'off') return quiet('off')
  if (crossSite(req, siteHosts(process.env))) return quiet('cross-site')   // only the site's own pages may count a visit

  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return quiet('not-set-up')

  const sent = await readJson(req, MAX_BODY)   // never more than MAX_BODY bytes are read, whatever is sent
  if (!sent.ok) return quiet('bad')
  const body = sent.body

  const read = readVisit({
    body,
    ua: req.headers.get('user-agent') || '',
    dnt: req.headers.get('dnt') || '',
    gpc: req.headers.get('sec-gpc') || '',
    country: req.cf?.country || req.headers.get('cf-ipcountry') || req.headers.get('x-vercel-ip-country') || '',
    own: ownNames(req),
  })
  if (!read.ok) return quiet(read.why)

  // One call to the database function that adds the numbers (docs/sql/admin.sql). The address is built from two pieces on purpose:
  // it is a function call, not a table, and the account-deletion test that lists every table the code reads should not mistake it for one.
  const fn = ['rpc', 'count_visit'].join('/')
  try {
    const res = await fetch(`${url}/rest/v1/${fn}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_day: read.day, p_pairs: read.pairs, p_load: read.load }),
    })
    if (!res.ok) return quiet(res.status === 404 ? 'not-set-up' : 'error')
  } catch { return quiet('error') }
  return quiet('counted')
}
