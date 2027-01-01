// A small, honest brake for the handlers in api/: it counts hits per key inside a time window, in memory.
//
// "In memory" is the catch. A Cloudflare Worker or a Vercel edge function may run as several copies at once and is restarted from time to
// time, so the count belongs to one copy and starts again at zero after a restart. That is enough to slow down a loop that asks again and
// again; it is not a quota and not a ledger. A limit that must hold everywhere belongs in Cloudflare's rate-limiting rules
// (docs/CLOUDFLARE.md) or in the database. The number of keys kept is capped too, so that a flood of different keys cannot fill the memory.

/** windowMs: how long a hit counts. maxKeys: how many different keys are remembered at most (the least recently used go first). */
export function createLimiter({ windowMs, maxKeys = 5000 }) {
  const hits = new Map()   // key -> times of the hits still inside the window, oldest first; the Map keeps the keys in order of last use

  function sweep(now) {
    for (const [key, times] of hits) {
      if (!times.length || times[times.length - 1] <= now - windowMs) hits.delete(key)
    }
    // Still too many (they were all used a moment ago): forget the ones used longest ago
    for (const key of hits.keys()) {
      if (hits.size <= maxKeys) break
      hits.delete(key)
    }
  }

  return {
    /** Counts one hit for `key`. { ok: true } when at most `max` hits (this one included) fall inside the window, else { ok: false, retryAfter } in seconds. */
    hit(key, max, now = Date.now()) {
      const k = String(key)
      const recent = (hits.get(k) || []).filter(t => t > now - windowMs)
      hits.delete(k)   // put it back at the end: the most recently used
      if (recent.length >= max) {
        hits.set(k, recent)
        return { ok: false, retryAfter: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)) }
      }
      recent.push(now)
      hits.set(k, recent)
      if (hits.size > maxKeys) sweep(now)
      return { ok: true }
    },
    /** How many keys are remembered right now. */
    size: () => hits.size,
  }
}
