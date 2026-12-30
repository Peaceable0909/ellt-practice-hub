// Browser side of /api/chat (docs/CHAT.md): opens a chat with one friend, keeps it fresh while it is open, and sends and reports.
//
// The server decides everything (who may chat, what may be written, what is kept); this only asks. Nothing is kept on the device: the
// messages live in memory while the chat is open, and are gone when it closes. A call that fails never throws.
//
// Looking for new messages is kept gentle, because every look is a call the free hosting plan counts: it looks soon after something happened
// and less and less often while nothing does (CHAT.poll), it stops while the page is hidden, and it stops after CHAT.idleStopMs without the
// student touching the page. Touching the page again (or coming back to it) looks straight away.
import { useCallback, useEffect, useRef, useState } from 'react'
import { callApi } from './leagueApi'
import { CHAT, pollDelay } from './chat'

/** POST an action to /api/chat. Always resolves: { ok: true, ... } or { ok: false, error, message, status }. */
export const callChat = (action, params = {}) => callApi('/api/chat', action, params)

/** What a refused send means for the chat: the reason the student cannot write (src/lib/chat.js gateText) from the server's error. */
const WHY = { chat_banned: 'banned', chat_off: 'i_off', they_off: 'they_off', not_friends: 'not_friends' }

const blank = Object.freeze({ status: 'loading', who: null, messages: [], last: 0, can: true, why: '', text: '' })

/** The messages already on the screen plus the new ones, oldest first, each once. */
export function mergeMessages(have, incoming) {
  const seen = new Set(have.map(m => m.id))
  const fresh = (Array.isArray(incoming) ? incoming : []).filter(m => {
    if (!m || !Number.isFinite(m.id) || seen.has(m.id)) return false
    seen.add(m.id)                   // a message that comes twice in one answer counts once
    return true
  })
  return fresh.length ? [...have, ...fresh].sort((a, b) => a.id - b.id) : have
}

/**
 * One chat with one friend (by public id): { status: 'loading' | 'ready' | 'failed' | 'off', who, messages, last, can, why, text, send, retry }.
 *   who       { pid, nickname, avatar } of the friend, once the server has said (not for a student who is not a friend)
 *   messages  oldest first: { id, mine, text, at }
 *   can       whether the two may chat right now; when not, `why` ('banned' | 'i_off' | 'they_off' | 'not_friends') and `text` say so in words
 *   send      (text) sends one message; resolves with the server's answer ({ ok: true, message } or { ok: false, message, error, reason })
 * `onSeen(pid)` is called once the chat has been opened, so the screen can clear the "new message" mark. Looking stops while `enabled` is false.
 */
export function useThread(pid, { enabled = true, onSeen } = {}) {
  const [state, setState] = useState(blank)
  const alive = useRef(true)
  const timer = useRef(0)
  const quiet = useRef(0)             // looks in a row that found nothing new
  const busy = useRef(false)          // a look is on its way
  const paused = useRef(false)        // looking stopped (page hidden, or nobody there): the next touch starts it again
  const touched = useRef(Date.now())  // when the student last did something on the page
  const last = useRef(0)              // the newest message the screen has
  const current = useRef(pid)
  const seen = useRef(onSeen)
  seen.current = onSeen

  const look = useCallback(async first => {
    const asked = current.current
    if (!asked || busy.current) return
    busy.current = true
    const res = await callChat('thread', { pid: asked, ...(first ? {} : { after: last.current }) })
    busy.current = false
    if (!alive.current || asked !== current.current) return
    if (!res.ok) {
      if (first) setState({ ...blank, status: 'failed' })    // a later look that fails leaves the chat as it is and tries again
      return
    }
    if (res.ready === false) { setState(s => ({ ...s, status: 'off' })); return }
    const incoming = Array.isArray(res.messages) ? res.messages : []
    const found = first ? incoming.length : incoming.filter(m => m.id > last.current).length
    quiet.current = found > 0 ? 0 : quiet.current + 1
    if (Number.isFinite(res.last) && res.last > last.current) last.current = res.last
    setState(s => {
      const who = res.pid ? { pid: res.pid, nickname: res.nickname, avatar: res.avatar } : s.who
      const base = { ...s, status: 'ready', who }
      if (res.can === false) {
        // the friendship ended: what was said is gone with it. Anything else (a friend turned chat off) leaves what is already on screen
        return { ...base, can: false, why: String(res.why || ''), text: String(res.text || ''), messages: res.why === 'not_friends' || first ? [] : s.messages }
      }
      return { ...base, can: true, why: '', text: '', messages: first ? incoming : mergeMessages(s.messages, incoming), last: last.current }
    })
    if (first && res.can !== false && seen.current) seen.current(asked)
  }, [])

  const schedule = useCallback(() => {
    clearTimeout(timer.current)
    if (!alive.current || !current.current) return
    timer.current = setTimeout(async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') { paused.current = true; return }
      if (Date.now() - touched.current > CHAT.idleStopMs) { paused.current = true; return }
      await look(false)
      schedule()
    }, pollDelay(quiet.current))
  }, [look])

  // a different friend (or none): start again from nothing
  useEffect(() => {
    alive.current = true
    current.current = pid
    last.current = 0
    quiet.current = 0
    paused.current = false
    touched.current = Date.now()
    busy.current = false
    setState(blank)
    if (!pid || !enabled) return undefined
    let cancelled = false
    ;(async () => { await look(true); if (!cancelled) schedule() })()
    return () => { cancelled = true; alive.current = false; clearTimeout(timer.current) }
  }, [pid, enabled, look, schedule])

  // the student touches the page, or comes back to it: if looking had stopped, it starts again straight away
  useEffect(() => {
    if (!pid || !enabled || typeof window === 'undefined') return undefined
    const wake = () => {
      touched.current = Date.now()
      if (!paused.current || document.visibilityState !== 'visible') return
      paused.current = false
      quiet.current = 0
      look(false).then(() => schedule())
    }
    const events = ['pointerdown', 'keydown', 'touchstart', 'visibilitychange']
    for (const ev of events) (ev === 'visibilitychange' ? document : window).addEventListener(ev, wake, { passive: true })
    return () => { for (const ev of events) (ev === 'visibilitychange' ? document : window).removeEventListener(ev, wake) }
  }, [pid, enabled, look, schedule])

  const send = useCallback(async text => {
    touched.current = Date.now()
    const asked = current.current
    const res = await callChat('send', { pid: asked, text })
    if (!alive.current || asked !== current.current) return res
    if (res.ok && res.ready === false) { setState(s => ({ ...s, status: 'off' })); return res }
    if (res.ok && res.message) {
      last.current = Math.max(last.current, res.message.id)
      quiet.current = 0
      setState(s => ({ ...s, messages: mergeMessages(s.messages, [res.message]), last: last.current }))
      if (paused.current) { paused.current = false; schedule() }
    } else if (res.error && WHY[res.error]) {
      setState(s => ({ ...s, can: false, why: WHY[res.error], text: res.message || s.text }))
    }
    return res
  }, [schedule])

  const retry = useCallback(() => { setState(blank); look(true).then(() => schedule()) }, [look, schedule])

  return { ...state, send, retry }
}
