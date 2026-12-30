// One thing a student does about a friend (send a request, accept, block ...): runs it once at a time and keeps the sentence to show.
import { useCallback, useRef, useState } from 'react'
import { resultText } from '../../lib/friends'

/**
 * `onFriend(op, params)` resolves with the server's answer. `run(key, op, params)` returns that answer, and sets `note` to
 * { tone: 'good' | 'bad', text } for the screen. `busy` is the key of what is running now ('' when nothing is).
 */
export default function useFriendAction(onFriend) {
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState(null)
  const working = useRef(false)
  const run = useCallback(async (key, op, params = {}) => {
    if (working.current) return null
    working.current = true
    setBusy(key); setNote(null)
    let res
    try { res = await onFriend(op, params) } finally { working.current = false; setBusy('') }
    if (res && res.ok && res.ready === false) setNote({ tone: 'bad', text: 'Friends are not open yet. Please try again later.' })
    else if (res && res.ok) setNote({ tone: 'good', text: resultText(res.result, res.name) })
    else setNote({ tone: 'bad', text: res?.message || 'That did not work. Please try again.' })
    return res
  }, [onFriend])
  const clear = useCallback(() => setNote(null), [])
  return { busy, note, run, clear }
}
