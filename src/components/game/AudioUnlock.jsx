import { useEffect } from 'react'
import { installUnlock } from '../../lib/feedback'

/** Draws nothing. While it is on the page, the first tap or key press wakes the sound maker, so sounds can play (src/lib/feedback.js). */
export default function AudioUnlock() {
  useEffect(() => installUnlock(), [])
  return null
}
