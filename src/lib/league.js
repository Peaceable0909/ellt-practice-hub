// The weekly league: the rules, in one place (docs/LEAGUE.md).
//
// Students who join are put on a board of up to 30 people and ranked by the XP they earn between Monday 00:00 and Sunday 23:59 UTC.
// When the week ends the top of each board moves up a league and the bottom moves down, and everyone starts again from nothing.
//
// Everything here is plain code (no network, no browser, no clock unless a caller passes one), so the same rules run in the server, in
// the screens and in the tests. The weekly XP is worked out from the practice results the student already has, with the same
// rules as the level card (src/lib/game.js), so it cannot drift from them.
//
// Nothing a student types is ever shown to others except their nickname, and that goes through cleanNickname() first.
import { scoredRows, xpForRow } from './game.js'

/** The numbers the league runs on. Change one here and the server, the screens and the tests follow. */
export const LEAGUE = Object.freeze({
  groupSize: 30,    // the most people on one board
  promoteMax: 10,   // the top of a full board moves up (fewer on a smaller board, see promoteCount)
  demoteMax: 5,     // the bottom of a full board moves down
  minToMove: 50,    // XP needed to move up: a week of doing nothing never wins
  dailyCap: 1000,   // the most XP one day can add to the board (far above a real day; it stops a made-up row from winning)
  perTier: 15,      // students it takes to open each league: with 29 there is one league, with 30 there are two
  restAfter: 2,     // weeks in a row without any XP before someone is left off the boards until they practise again
  renameDays: 7,    // how often a nickname can be changed
  nameMin: 3,
  nameMax: 16,
  freshGapMs: 20000, // XP is looked up again at most this often for one student
})

/** The leagues, lowest first. They open one at a time as more students join (see openTiers). */
export const TIERS = Object.freeze([
  Object.freeze({ id: 1, name: 'Bronze',   color: '#cd7f32' }),
  Object.freeze({ id: 2, name: 'Silver',   color: '#9aa5b1' }),
  Object.freeze({ id: 3, name: 'Gold',     color: '#e8b923' }),
  Object.freeze({ id: 4, name: 'Sapphire', color: '#2f6fe0' }),
  Object.freeze({ id: 5, name: 'Ruby',     color: '#d6334a' }),
  Object.freeze({ id: 6, name: 'Emerald',  color: '#1fa971' }),
  Object.freeze({ id: 7, name: 'Diamond',  color: '#35c8e8' }),
])

const whole = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0)
export const tierId = v => Math.min(TIERS.length, Math.max(1, Math.floor(Number(v)) || 1))
export const tierOf = v => TIERS[tierId(v) - 1]

/** How many leagues are open for this many playing students: one, then one more for every `perTier`. */
export const openTiers = count => Math.min(TIERS.length, Math.max(1, Math.floor(whole(count) / LEAGUE.perTier)))

/** How many people on a board of n move up: a third of them, between 1 and 10. */
export const promoteCount = n => (whole(n) >= 1 ? Math.min(LEAGUE.promoteMax, Math.max(1, Math.ceil(whole(n) / 3))) : 0)

/** How many move down: a sixth, at most 5, and none on a small board where one bad week should not matter. */
export const demoteCount = n => (whole(n) >= 6 ? Math.min(LEAGUE.demoteMax, Math.floor(whole(n) / 6)) : 0)

// ── weeks ────────────────────────────────────────────────────────────────────────────────────────────────────────

const DAY_MS = 86400000
export const WEEK_MS = 7 * DAY_MS

const toMs = t => (typeof t === 'number' ? t : t instanceof Date ? t.getTime() : Date.parse(t))

/**
 * The Monday (00:00 UTC) of the week that holds this moment, as 'YYYY-MM-DD'. It names the week everywhere: in the database, in the
 * XP window and on the screen. '' when the time is not a time.
 */
export function weekKey(time = Date.now()) {
  const ms = toMs(time)
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms)
  const sinceMonday = (d.getUTCDay() + 6) % 7
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - sinceMonday)).toISOString().slice(0, 10)
}

/** When a week begins (ms), from its key. */
export const weekStart = key => Date.parse(`${key}T00:00:00Z`)
/** When a week ends and the next one begins (ms). */
export const weekEnd = key => weekStart(key) + WEEK_MS
/** The key of the week before (-1) or after (+1) this one. */
export const shiftWeek = (key, by) => weekKey(weekStart(key) + by * WEEK_MS)

/** "2 days 4 hours", "5 hours 10 minutes", "20 minutes", "Ending now": how long is left, in a few words. */
export function timeLeftText(ms) {
  const left = Number(ms)
  if (!Number.isFinite(left) || left < 60000) return 'Ending now'
  const days = Math.floor(left / DAY_MS)
  const hours = Math.floor((left % DAY_MS) / 3600000)
  const minutes = Math.floor((left % 3600000) / 60000)
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
  if (days > 0) return hours > 0 ? `${plural(days, 'day')} ${plural(hours, 'hour')}` : plural(days, 'day')
  if (hours > 0) return minutes > 0 ? `${plural(hours, 'hour')} ${plural(minutes, 'minute')}` : plural(hours, 'hour')
  return plural(minutes, 'minute')
}

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th ... 21st. */
export function ordinal(n) {
  const v = whole(n)
  const last2 = v % 100
  if (last2 >= 11 && last2 <= 13) return `${v}th`
  return `${v}${({ 1: 'st', 2: 'nd', 3: 'rd' })[v % 10] || 'th'}`
}

// ── weekly XP ────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The XP a student earned in one league week, counted the way the league counts it:
 *   - only results finished from Monday 00:00 to Sunday 23:59 UTC of that week;
 *   - the same rules as the level card (a test counts once, by its latest attempt: so practising the same test again in the week does not add up);
 *   - at most `dailyCap` from any one day.
 * `rows` are result rows ({ skill, test_id, score, total, is_mock, mock_test_id, completed_at }).
 */
export function weeklyXp(rows, key) {
  const from = weekStart(key)
  if (!Number.isFinite(from)) return 0
  const to = from + WEEK_MS
  const inWeek = (Array.isArray(rows) ? rows : []).filter(r => { const t = Date.parse(r?.completed_at); return t >= from && t < to })
  const perDay = new Map()
  for (const r of scoredRows(inWeek)) {
    const day = new Date(Date.parse(r.completed_at)).toISOString().slice(0, 10)
    perDay.set(day, (perDay.get(day) || 0) + xpForRow(r))
  }
  let total = 0
  for (const xp of perDay.values()) total += Math.min(xp, LEAGUE.dailyCap)
  return total
}

// ── boards ───────────────────────────────────────────────────────────────────────────────────────────────────────

const stampOf = v => { const t = Date.parse(v); return Number.isFinite(t) ? t : Infinity }

/**
 * The order of a board: most XP first; when it is level, whoever got there first; then a fixed tie-break, so that everyone sees
 * the same order. Works on database rows ({ week_xp, xp_at, pid }).
 */
export function byRank(a, b) {
  const xp = whole(b.week_xp) - whole(a.week_xp)
  if (xp) return xp
  const at = stampOf(a.xp_at) - stampOf(b.xp_at)
  if (at && Number.isFinite(at)) return at
  return String(a.pid ?? a.user_id ?? '').localeCompare(String(b.pid ?? b.user_id ?? ''))
}

/**
 * One board in order, and what the end of the week would do to each person on it.
 *   members  the rows of one group ({ week_xp, xp_at, pid ... })
 *   tier     the league they play in
 *   open     how many leagues are open this week (nobody moves up from the top one)
 * Each answer: { member, rank, of, xp, move: 'up' | 'stay' | 'down', need } where `need` is the XP still missing for someone who is
 * high enough to move up but has not earned the minimum.
 */
export function rankBoard(members, { tier = 1, open = 1 } = {}) {
  const t = tierId(tier)
  const sorted = [...(Array.isArray(members) ? members : [])].sort(byRank)
  const n = sorted.length
  const up = t < whole(open) ? promoteCount(n) : 0
  const down = t > 1 ? demoteCount(n) : 0
  return sorted.map((member, i) => {
    const xp = whole(member.week_xp)
    let move = 'stay'
    let need = 0
    if (i < up) { if (xp >= LEAGUE.minToMove) move = 'up'; else need = LEAGUE.minToMove - xp }
    if (move !== 'up' && t > 1 && ((n >= 3 && xp === 0) || i >= n - down)) move = 'down'
    return { member, rank: i + 1, of: n, xp, move, need }
  })
}

/** Splits a list into the fewest groups of at most `max`, with sizes as even as possible (31 people make 16 and 15, not 30 and 1). */
export function chunkEven(list, max = LEAGUE.groupSize) {
  const items = Array.isArray(list) ? list : []
  if (!items.length) return []
  const groups = Math.ceil(items.length / Math.max(1, max))
  const base = Math.floor(items.length / groups)
  const extra = items.length % groups
  const out = []
  let at = 0
  for (let g = 0; g < groups; g++) {
    const size = base + (g < extra ? 1 : 0)
    out.push(items.slice(at, at + size))
    at += size
  }
  return out
}

// A small seeded shuffle, so that the same week and the same people always make the same boards (and a test can check them)
function hashSeed(text) {
  let h = 1779033703 ^ text.length
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return (h ^= h >>> 16) >>> 0
  }
}
function randomFrom(seedText) {
  let a = hashSeed(seedText)()
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function shuffled(list, seedText, idOf = x => x) {
  const out = [...list].sort((a, b) => String(idOf(a)).localeCompare(String(idOf(b))))
  const rand = randomFrom(String(seedText))
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * Which board a new student sits on, among the boards of one league: the fullest one that still has room, so boards fill up before a
 * new one starts. `groups` is the board number of everyone in that league (null for those who are resting). Returns a number from 1.
 */
export function pickGroup(groups, size = LEAGUE.groupSize) {
  const counts = new Map()
  for (const g of Array.isArray(groups) ? groups : []) { const n = Math.floor(Number(g)); if (n >= 1) counts.set(n, (counts.get(n) || 0) + 1) }
  let best = 0
  for (const [g, count] of counts) {
    if (count >= size) continue
    if (!best || count > counts.get(best) || (count === counts.get(best) && g < best)) best = g
  }
  if (best) return best
  return counts.size ? Math.max(...counts.keys()) + 1 : 1
}

/**
 * The end of a week. Takes every member (database rows) and says where each one plays next:
 *   members  { user_id, pid, tier, grp, week_xp, xp_at, idle, hidden }
 *   week     the key of the week that is starting
 *   closing  the key of the week that just ended
 *   open     how many leagues were open during the week that ended
 * Returns { moves, open, summary } where `open` is how many leagues are open for the week that starts, and each move is
 * { user_id, tier, grp, idle, last_week } ready to be written back (grp is null for someone who is resting).
 */
export function settleWeek(members, { week, closing, open = 1 } = {}) {
  const list = (Array.isArray(members) ? members : []).filter(m => m && m.user_id && !m.hidden)
  const prepared = list.map(m => {
    const xp = whole(m.week_xp)
    const idle = xp > 0 ? 0 : whole(m.idle) + 1
    return { m, xp, idle, resting: idle >= LEAGUE.restAfter }
  })
  const nextOpen = openTiers(prepared.filter(p => !p.resting).length)

  // 1. who moves, board by board
  const boards = new Map()
  for (const p of prepared) if (Math.floor(Number(p.m.grp)) >= 1) {
    const key = `${tierId(p.m.tier)}:${Math.floor(Number(p.m.grp))}`
    if (!boards.has(key)) boards.set(key, [])
    boards.get(key).push(p.m)
  }
  const verdict = new Map()
  for (const [key, board] of boards) {
    const tier = Number(key.split(':')[0])
    for (const r of rankBoard(board, { tier, open })) verdict.set(r.member.user_id, r)
  }

  // 2. the league each person plays in next
  const placed = prepared.map(p => {
    const v = verdict.get(p.m.user_id)
    const from = tierId(p.m.tier)
    let to = from + (v?.move === 'up' ? 1 : v?.move === 'down' ? -1 : 0)
    to = Math.min(Math.max(1, to), nextOpen)
    return { ...p, v, from, to }
  })

  // 3. new boards: the people who are playing, mixed by a fixed shuffle, split evenly
  const moves = []
  for (const tier of TIERS) {
    const players = placed.filter(p => p.to === tier.id && !p.resting)
    chunkEven(shuffled(players, `${week}:${tier.id}`, p => p.m.user_id)).forEach((group, i) => {
      for (const p of group) moves.push(moveOf(p, i + 1, closing))
    })
  }
  for (const p of placed.filter(p => p.resting)) moves.push(moveOf(p, null, closing))

  const count = move => [...verdict.values()].filter(v => v.move === move).length
  return {
    moves,
    open: nextOpen,
    summary: { people: list.length, playing: prepared.filter(p => !p.resting).length, resting: prepared.filter(p => p.resting).length, up: count('up'), down: count('down'), boards: boards.size },
  }
}

function moveOf(p, grp, closing) {
  const lastWeek = p.v ? { week: closing || null, rank: p.v.rank, of: p.v.of, xp: p.xp, from: p.from, to: p.to, move: p.v.move } : null
  return { user_id: p.m.user_id, tier: p.to, grp, idle: p.idle, last_week: lastWeek }
}

// ── what a student sees ──────────────────────────────────────────────────────────────────────────────────────────

const plainWeek = last => {
  if (!last || typeof last !== 'object' || !Number.isFinite(Number(last.rank))) return null
  const from = tierId(last.from), to = tierId(last.to)
  return { week: typeof last.week === 'string' ? last.week : null, rank: whole(last.rank), of: whole(last.of), xp: whole(last.xp), from, to, move: ['up', 'down'].includes(last.move) ? last.move : 'stay', text: recapLine({ ...last, from, to }) }
}

/**
 * The answer to "show me my league", built from one board that has been ranked (rankBoard). Only what other students may see leaves
 * here: a nickname, a buddy (a few ids), a rank and this week's XP. Never an account number, a name or an address.
 *   member  the caller's own row     ranked  rankBoard(...) of their board (empty when they are resting)
 *   week    the key of this week      open   how many leagues are open      now  the time on the server (ms)
 */
export function boardView({ member, ranked = [], week, open = 1, now = Date.now(), avatarOf = a => a }) {
  const mine = ranked.find(r => r.member.pid === member.pid)
  const tier = tierOf(member.tier)
  const again = member.name_changed_at ? Date.parse(member.name_changed_at) + LEAGUE.renameDays * DAY_MS : 0
  return {
    week: { key: week, endsAt: weekEnd(week), now },
    open: tierId(open),
    rules: { size: LEAGUE.groupSize, promoteMax: LEAGUE.promoteMax, demoteMax: LEAGUE.demoteMax, minToMove: LEAGUE.minToMove, perTier: LEAGUE.perTier },
    me: {
      pid: member.pid,
      nickname: member.nickname,
      avatar: avatarOf(member.avatar),
      tier: tier.id, tierName: tier.name, tierColor: tier.color,
      rank: mine ? mine.rank : null, of: mine ? mine.of : 0, xp: whole(member.week_xp),
      move: mine ? mine.move : 'stay', need: mine ? mine.need : 0,
      resting: !(Math.floor(Number(member.grp)) >= 1),
      renameAt: Number.isFinite(again) && again > now ? again : 0,
      lastWeek: plainWeek(member.last_week),
    },
    board: ranked.map(r => ({ rank: r.rank, pid: r.member.pid, nickname: r.member.nickname, avatar: avatarOf(r.member.avatar), xp: r.xp, move: r.move, you: r.member.pid === member.pid })),
  }
}

/**
 * What the owner sees on the Admin League screen: everyone in the league (newest first), and the open reports grouped by the student they
 * are about, most reports first. `userId` is the account behind a name, so the owner can open that person: it is for the owner only and
 * never goes to a student. A report about someone who is no longer in the league is left out (there is nothing left to act on).
 *   members  rows of league_members     reports  open rows of league_reports ({ target, reason, created_at })     week  this week's key
 */
export function adminView({ members = [], reports = [], week = '', now = Date.now() } = {}) {
  const person = m => {
    const tier = tierOf(m.tier)
    return {
      userId: m.user_id, pid: m.pid, nickname: m.nickname, avatar: m.avatar || null,
      tier: tier.id, tierName: tier.name, tierColor: tier.color,
      xp: m.week === week ? whole(m.week_xp) : 0,
      resting: !(Math.floor(Number(m.grp)) >= 1) && !m.hidden, removed: !!m.hidden,
      joinedAt: m.joined_at || null, renamedAt: m.name_changed_at || null,
    }
  }
  const list = [...members].sort((a, b) => String(b.joined_at || '').localeCompare(String(a.joined_at || ''))).map(person)
  const byUser = new Map(list.map(p => [p.userId, p]))
  const groups = new Map()
  for (const r of reports) {
    const who = byUser.get(r.target)
    if (!who) continue
    const g = groups.get(r.target) || { ...who, count: 0, reasons: {}, firstAt: r.created_at, lastAt: r.created_at }
    g.count += 1
    g.reasons[r.reason] = (g.reasons[r.reason] || 0) + 1
    if (String(r.created_at) < String(g.firstAt)) g.firstAt = r.created_at
    if (String(r.created_at) > String(g.lastAt)) g.lastAt = r.created_at
    groups.set(r.target, g)
  }
  const labelOf = id => (REPORT_REASONS.find(x => x.id === id) || { label: 'Something else' }).label
  const reported = [...groups.values()]
    .map(g => ({ ...g, reasons: Object.entries(g.reasons).sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, label: labelOf(id), count })) }))
    .sort((a, b) => b.count - a.count || String(a.firstAt).localeCompare(String(b.firstAt)))
  return {
    week: { key: week, endsAt: week ? weekEnd(week) : null, now },
    members: list,
    reports: reported,
    totals: { members: list.length, removed: list.filter(p => p.removed).length, resting: list.filter(p => p.resting).length, reports: reports.filter(r => byUser.has(r.target)).length, reported: reported.length },
  }
}

/** What last week did to someone, in one sentence ('' when there is nothing to say). */
export function recapLine(last) {
  if (!last || !Number.isFinite(Number(last.rank))) return ''
  const where = `${ordinal(last.rank)} of ${whole(last.of)}`
  const to = tierOf(last.to).name
  if (last.to > last.from) return `Last week you finished ${where} and moved up to ${to}.`
  if (last.to < last.from) return `Last week you finished ${where} and moved down to ${to}.`
  return `Last week you finished ${where} in ${to}.`
}

// ── names ────────────────────────────────────────────────────────────────────────────────────────────────────────
//
// A nickname is the only thing a student types that other students see, so it is checked. The checks are a first line, not a promise:
// every board has a "Report this name" button, and the owner can reset or remove any name from the Admin area.
//
// The word lists work in two ways, so that ordinary names are not caught by accident (a famous example is the town of Scunthorpe):
//   BLOCKED_PARTS  words that are never part of a normal name: they are looked for anywhere inside the name
//   BLOCKED_WORDS  words that sit inside real names ("Shittu", "Nazir", "Pornchai", "Cassandra"): only blocked when they stand alone
// Letters swapped for numbers or signs (f*ck, sh1t), repeated letters (fuuuck) and spaced-out letters (f u c k) are looked through.

const BLOCKED_PARTS = [
  'fuck', 'cunt', 'bitch', 'whore', 'pussy', 'asshole', 'bastard', 'dildo', 'blowjob', 'handjob', 'masturb', 'vagina',
  'nigg', 'faggot', 'retard', 'hitler', 'cocksuck', 'jerkoff', 'shitface', 'bullshit', 'shithead', 'dickhead',
]
const BLOCKED_WORDS = [
  'shit', 'shits', 'shitty', 'sex', 'sexy', 'dick', 'dicks', 'cock', 'cocks', 'penis', 'ass', 'arse', 'anus', 'tit', 'tits', 'boob', 'boobs',
  'slut', 'sluts', 'wank', 'wanker', 'twat', 'porn', 'porno', 'nazi', 'rape', 'rapes', 'rapist', 'rapists', 'horny', 'nude', 'nudes',
  'fap', 'milf', 'kkk', 'fag', 'fags',
]
// Names that would make a student look like the site or its staff, or like another place to contact them
const BLOCKED_STAFF = ['admin', 'moderator', 'elltpulse', 'official', 'support', 'staff', 'mentor', 'teacher']
const BLOCKED_CONTACT = ['http', 'www', 'dotcom', 'whatsapp', 'telegram', 'snapchat', 'instagram']

// Each run of one letter in a listed word may be longer when typed: "fuuuck" and "asss" are caught, but "bob" is not "boob" and "as" is not "ass"
const spread = word => word.replace(/(.)\1*/g, (run, ch) => `${ch}{${run.length},}`)
const ANYWHERE = new RegExp([...BLOCKED_PARTS, ...BLOCKED_STAFF, ...BLOCKED_CONTACT].map(spread).join('|'))
const ALONE = new RegExp(`^(?:${BLOCKED_WORDS.map(spread).join('|')})$`)

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '+': 't' }
const lookThrough = text => text.toLowerCase().replace(/[0-9@$!+]/g, c => LEET[c] || c)

/** True when a name should not be allowed because of what it says (not because of how it is written). */
export function blockedName(name) {
  const text = String(name ?? '').normalize('NFKC').toLowerCase()
  const read = lookThrough(text)
  // inside the name, with the spaces and signs taken out: "f u c k" and "f*ck" are looked through too
  if (ANYWHERE.test(read.replace(/[^a-z]/g, ''))) return true
  // as a word of its own, as typed and with look-alike characters read as letters
  for (const t of [text, read]) {
    for (const word of t.split(/[^a-z0-9@$!+]+/).filter(Boolean)) if (ALONE.test(word) || ALONE.test(lookThrough(word))) return true
  }
  // letters spelled out one at a time ("s h i t") make a whole word as well
  const spelled = text.split(/[\s_-]+/).filter(Boolean)
  if (spelled.length >= 3 && spelled.every(s => [...s].length === 1) && ALONE.test(lookThrough(spelled.join('')))) return true
  return false
}

const NAME_MESSAGES = {
  short: `Use at least ${LEAGUE.nameMin} characters.`,
  long: `Use at most ${LEAGUE.nameMax} characters.`,
  chars: 'Use letters, numbers, spaces, - and _ only.',
  letters: 'Add at least two letters.',
  digits: 'Use at most 4 numbers. Please do not put a phone number in your name.',
  repeat: 'Please do not repeat the same character four times in a row.',
  edges: 'A name cannot start or end with a space, - or _.',
  blocked: 'That name is not allowed here. Please try another one.',
}

/**
 * Checks a nickname. { ok: true, name, key } with the name tidied up (and the `key` two names are compared by, so "Amina K" and
 * "amina_k" count as the same name), or { ok: false, reason, message }.
 */
export function cleanNickname(input) {
  const fail = reason => ({ ok: false, reason, message: NAME_MESSAGES[reason] })
  if (typeof input !== 'string') return fail('short')
  const name = input.normalize('NFKC').replace(/\s+/g, ' ').trim()
  const length = [...name].length
  if (length < LEAGUE.nameMin) return fail('short')
  if (length > LEAGUE.nameMax) return fail('long')
  if (!/^[\p{Script=Latin}0-9 _-]+$/u.test(name)) return fail('chars')
  if (/^[ _-]|[ _-]$/.test(name)) return fail('edges')
  if ((name.match(/[0-9]/g) || []).length > 4) return fail('digits')
  if ((name.match(/\p{L}/gu) || []).length < 2) return fail('letters')
  if (/(.)\1{3,}/u.test(name)) return fail('repeat')
  if (blockedName(name)) return fail('blocked')
  return { ok: true, name, key: nameKey(name) }
}

/** Is this the public id of a league member? Eight letters and numbers from a fixed list (no 0, 1, i, l or o, so it is easy to read out loud). */
export const validPid = p => typeof p === 'string' && /^[a-hj-km-np-z2-9]{8}$/.test(p)

/** What two names are compared by: no capitals, spaces, - or _. */
export const nameKey = name => String(name ?? '').normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, '')

const ADJECTIVES = ['Swift', 'Brave', 'Bright', 'Calm', 'Clever', 'Happy', 'Lucky', 'Quick', 'Sharp', 'Sunny', 'Witty', 'Bold', 'Cool', 'Keen', 'Kind', 'Neat', 'Proud', 'Smart', 'Wise', 'Zesty', 'Eager', 'Merry', 'Noble', 'Jolly']
const ANIMALS = ['Husky', 'Cat', 'Bear', 'Bunny', 'Otter', 'Panda', 'Koala', 'Eagle', 'Falcon', 'Fox', 'Lion', 'Tiger', 'Zebra', 'Heron', 'Parrot', 'Robin', 'Gecko', 'Whale', 'Lynx', 'Owl', 'Seal', 'Swan', 'Wolf', 'Crane']
export const NAME_WORDS = Object.freeze({ adjectives: ADJECTIVES, animals: ANIMALS })

/** A friendly nickname to start from, like "Brave Husky 42". `rand` returns a number from 0 up to (not including) 1. */
export function suggestName(rand = Math.random) {
  const pick = list => list[Math.min(list.length - 1, Math.floor(Math.max(0, Number(rand()) || 0) * list.length))]
  return `${pick(ADJECTIVES)} ${pick(ANIMALS)} ${10 + Math.min(89, Math.floor(Math.max(0, Number(rand()) || 0) * 90))}`
}

/** The reasons a student can give when reporting a name. */
export const REPORT_REASONS = Object.freeze([
  { id: 'rude', label: 'Rude or offensive' },
  { id: 'staff', label: 'Pretending to be the ELLTPulse team' },
  { id: 'personal', label: 'Shows personal details or contact information' },
  { id: 'other', label: 'Something else' },
])
export const REPORT_REASON_IDS = REPORT_REASONS.map(r => r.id)
