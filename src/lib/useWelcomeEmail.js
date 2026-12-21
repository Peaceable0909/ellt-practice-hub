// Browser side of the welcome email: once per page load, a student who has just joined is reported to the server, which decides
// whether to send the welcome (api/email.js). Nothing is stored in the browser, and nothing here can show an error.
import { useEffect } from 'react'
import { supabase } from './supabase'
import { shouldAskForWelcome } from './welcomeAsk'

const asked = new Set()   // ids asked about during this page load, so a re-render never asks twice

/** Asks the server about the welcome. Always resolves; true when the server answered. */
export async function askForWelcome(user, now = Date.now()) {
  if (!shouldAskForWelcome(user, now) || asked.has(user.id)) return false
  asked.add(user.id)
  try {
    const { data } = await supabase.auth.getSession()
    const token = data?.session?.access_token
    if (!token) return false
    const res = await fetch('/api/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: 'welcome' }),
    })
    return res.ok
  } catch {
    return false   // offline, or no server behind this address (a preview): the next visit tries again
  }
}

export function useWelcomeEmail(user) {
  const id = user?.id
  useEffect(() => { if (id) askForWelcome(user) }, [id])   // eslint-disable-line react-hooks/exhaustive-deps
}
