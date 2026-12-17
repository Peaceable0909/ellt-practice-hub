// Who may open what in Learn once payments are switched on (docs/PAYMENTS.md).
//
// Unit 1 is free. Every other unit needs the one-time unlock. The rule is OFF unless the server says payments are on, and it
// fails open: when the answer is missing (offline, a server error, a deploy without the payment endpoint) nobody is locked out.
//
// Pure code, shared by the screens, the route guard (plan.js) and the server, so there is one copy of the rule.
// This is a soft gate: the lesson text for later units is part of the app's files, so it keeps honest students honest and
// pays for the work. It is not copy protection (docs/PAYMENTS.md says how to make it hard if that ever matters).

export const FREE_UNITS = ['f1']
export const GRANT_PROVIDERS = ['stripe', 'paystack', 'flutterwave', 'mentor']      // who opened the full course: a payment provider, or a mentor as a gift

/** No gate: everything is open. Used while payments are off and whenever the server's answer is missing. */
export const GATE_OPEN = Object.freeze({ enabled: false, unlocked: false, exempt: false, loading: false })

/** What the server's `status` answer means for the screens. Anything unexpected means "no gate". */
export function gateFrom(data) {
  if (!data || data.ok !== true || data.enabled !== true) return GATE_OPEN
  return { enabled: true, unlocked: data.unlocked === true, exempt: data.exempt === true, loading: false }
}

/**
 * Can this student open a lesson (or the challenge) of this unit?
 *   'open'      yes
 *   'locked'    not until they unlock the full course
 *   'checking'  the server has not said yet whether payments are on (a moment, then it is one of the other two)
 */
export function unitAccess(gate, unitId, free = FREE_UNITS) {
  if (!gate || free.includes(unitId)) return 'open'
  if (gate.unlocked || gate.exempt) return 'open'
  if (gate.loading) return 'checking'
  return gate.enabled ? 'locked' : 'open'
}

// ── the record kept on the student's account ─────────────────────────────────

/**
 * `app_metadata.unlocks.learn` as the server writes it. It is read from places a student can influence (their own token), so
 * only known shapes pass: { at, provider, ref?, amount?, currency? }. Anything else is "not unlocked".
 */
export function readUnlock(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const t = typeof raw.at === 'string' ? Date.parse(raw.at) : NaN
  if (!Number.isFinite(t)) return null
  if (!GRANT_PROVIDERS.includes(raw.provider)) return null
  const out = { at: new Date(t).toISOString(), provider: raw.provider }
  if (raw.provider !== 'mentor') {
    if (typeof raw.ref === 'string' && /^[\w.:-]{1,100}$/.test(raw.ref)) out.ref = raw.ref
    const amount = Number(raw.amount)
    if (Number.isFinite(amount) && amount > 0 && amount < 1e6) out.amount = amount
    if (typeof raw.currency === 'string' && /^[A-Z]{3}$/.test(raw.currency)) out.currency = raw.currency
  }
  return out
}

/** The unlock on a user object from Supabase (null when there is none). */
export const unlockOf = user => readUnlock(user?.app_metadata?.unlocks?.learn)

/** "$1", "$1.50", "NGN 500": the price as a student reads it. Empty when the price is not usable. */
export function formatPrice(price) {
  const amount = Number(price?.amount)
  const currency = String(price?.currency || '').toUpperCase()
  if (!(amount > 0) || !/^[A-Z]{3}$/.test(currency)) return ''
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: Number.isInteger(amount) ? 0 : 2 }).format(amount)
  } catch {
    return `${amount} ${currency}`
  }
}
