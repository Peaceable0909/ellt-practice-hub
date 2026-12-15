// Pure helpers for the DET drills: normalising text, aligning typed words against a target
// sentence, scoring highlighted spans, and a few array utilities. No React in here.

/** Lower-case letters and digits only, so "Don’t" and "dont" compare equal. */
export const normWord = w => String(w).toLowerCase().replace(/[^a-z0-9]/g, '')

/** Words of a sentence (keeps apostrophes and inner hyphens: "don’t", "well-known"). */
export const wordsOf = s => String(s || '').match(/[A-Za-z0-9’']+(?:-[A-Za-z0-9]+)*/g) || []

export const wordCount = s => wordsOf(s).length

function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i])
  for (let j = 1; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
  }
  return dp[a.length][b.length]
}

/**
 * Align the words someone typed (or the speech recogniser heard) against the target sentence.
 * Levenshtein over whole words. Returns per-word ops for display and a 0..1 score:
 *   ok     word matches
 *   near   one-letter slip in a word of 4+ letters (half credit)
 *   sub    a different word
 *   miss   a target word that was not typed
 *   extra  a typed word that is not in the target
 * score = (ok + 0.5 * near) / max(target words, typed words)
 */
export function alignWords(target, typed) {
  const T = wordsOf(target), U = wordsOf(typed)
  const tn = T.map(normWord), un = U.map(normWord)
  const n = tn.length, m = un.length
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0))
  for (let i = 0; i <= n; i++) dp[i][0] = i
  for (let j = 0; j <= m; j++) dp[0][j] = j
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      dp[i][j] = Math.min(dp[i - 1][j - 1] + (tn[i - 1] === un[j - 1] ? 0 : 1), dp[i - 1][j] + 1, dp[i][j - 1] + 1)
    }
  }
  const ops = []
  let i = n, j = m
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + (tn[i - 1] === un[j - 1] ? 0 : 1)) {
      if (tn[i - 1] === un[j - 1]) ops.push({ t: 'ok', w: T[i - 1] })
      else {
        const near = tn[i - 1].length >= 4 && editDistance(tn[i - 1], un[j - 1]) <= 1
        ops.push({ t: near ? 'near' : 'sub', w: T[i - 1], u: U[j - 1] })
      }
      i--; j--
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      ops.push({ t: 'miss', w: T[i - 1] }); i--
    } else {
      ops.push({ t: 'extra', u: U[j - 1] }); j--
    }
  }
  ops.reverse()
  const ok = ops.filter(o => o.t === 'ok').length
  const near = ops.filter(o => o.t === 'near').length
  const denom = Math.max(n, m) || 1
  return { ops, ok, near, targetLen: n, typedLen: m, score: m === 0 ? 0 : (ok + 0.5 * near) / denom }
}

/**
 * Score a highlighted word range against the answer range (both [start, end], inclusive).
 * F1 of word overlap: highlighting everything or only one word of a long answer both lose points.
 */
export function spanScore(sel, ans) {
  if (!sel || !ans) return 0
  const lo = Math.max(sel[0], ans[0]), hi = Math.min(sel[1], ans[1])
  const overlap = Math.max(0, hi - lo + 1)
  if (!overlap) return 0
  const p = overlap / (sel[1] - sel[0] + 1)
  const r = overlap / (ans[1] - ans[0] + 1)
  return (2 * p * r) / (p + r)
}

export function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Shuffle options and carry the index of the right one along. */
export function shuffleOptions(options, answer) {
  const order = shuffle(options.map((_, i) => i))
  return { options: order.map(i => options[i]), answer: order.indexOf(answer) }
}

export const sample = (arr, n) => shuffle(arr).slice(0, n)
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)

export function fmtTime(s) {
  s = Math.max(0, Math.round(s))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
