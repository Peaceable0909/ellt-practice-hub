// The signed-in user as the server has it right now. The copy stored in the browser can be days old
// (a mentor's note or an exam date saved on another device would be missing), so cards that show
// account data ask the server, at most once a minute, and share the answer.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'

const TTL_MS = 60000
let cache = { at: 0, id: null, user: null }
const listeners = new Set()

/** Tell every card about a newer copy of the user, for example right after saving the exam date. */
export function rememberUser(user) {
  if (!user?.id) return
  cache = { at: Date.now(), id: user.id, user }
  listeners.forEach(fn => fn(user))
}

const isFresh = id => cache.id === id && Date.now() - cache.at < TTL_MS

/** { user, fresh }: `fresh` is true once the server has answered (or an answer under a minute old is on hand). */
export function useFreshUser(sessionUser) {
  const id = sessionUser?.id || null
  const [user, setUser] = useState(() => (isFresh(id) ? cache.user : sessionUser))
  const [fresh, setFresh] = useState(() => isFresh(id))

  useEffect(() => {
    const onNew = u => { if (u?.id === id) { setUser(u); setFresh(true) } }
    listeners.add(onNew)
    return () => { listeners.delete(onNew) }
  }, [id])

  useEffect(() => {
    if (!id || isFresh(id)) return
    supabase.auth.getUser()
      .then(({ data }) => { if (data?.user?.id === id) rememberUser(data.user) })
      .catch(() => { /* offline: keep what we have, the cards stay hidden */ })
  }, [id])

  return { user, fresh }
}
