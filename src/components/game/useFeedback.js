import { useSyncExternalStore } from 'react'
import { getFeedback, serverFeedback, subscribeFeedback } from '../../lib/feedback'

/** { sound, haptics }: what the student has switched on. Re-draws when either changes, here or anywhere else on the page. */
export default function useFeedback() {
  return useSyncExternalStore(subscribeFeedback, getFeedback, serverFeedback)
}
