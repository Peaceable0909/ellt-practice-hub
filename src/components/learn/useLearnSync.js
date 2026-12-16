import { useCallback, useEffect, useRef, useState } from 'react'
import { saveResult } from '../../lib/supabase'
import { loadPending, addPending, flushPending } from '../../lib/learn/pending'
import { deviceStorage } from '../game/parts'

/**
 * Lessons that could not be saved wait on the device (src/lib/learn/pending.js) and are uploaded again when the app opens,
 * when the connection comes back, or when the student asks. One copy of this lives in App and is handed to the Learn screens.
 *   pending  the waiting entries ({ row, at })
 *   queue    keep a finished row for later; returns false if the device would not store it
 *   flush    try to upload what is waiting now
 */
export default function useLearnSync(userId, addResult) {
  const [pending, setPending] = useState([])
  const [syncing, setSyncing] = useState(false)
  const busy = useRef(false)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const refresh = useCallback(() => { if (alive.current) setPending(loadPending(deviceStorage(), userId)) }, [userId])

  const queue = useCallback(row => {
    const ok = addPending(deviceStorage(), userId, row)
    refresh()
    return ok
  }, [userId, refresh])

  const flush = useCallback(async () => {
    if (!userId || busy.current) return
    if (!loadPending(deviceStorage(), userId).length) return
    busy.current = true
    if (alive.current) setSyncing(true)
    try { await flushPending({ storage: deviceStorage(), userId, save: saveResult, onSaved: addResult }) }
    finally { busy.current = false; if (alive.current) setSyncing(false); refresh() }
  }, [userId, addResult, refresh])

  useEffect(() => {
    refresh()
    if (!userId) return undefined
    flush()
    const online = () => flush()
    window.addEventListener('online', online)
    return () => window.removeEventListener('online', online)
  }, [userId, flush, refresh])

  return { pending, queue, flush, syncing }
}
