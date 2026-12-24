import { useSyncExternalStore } from 'react'
import { install, NOTHING } from '../lib/install'

/** What the screens need to know about installing the app (see src/lib/install.js). Re-draws when it changes. */
export default function useInstall() {
  return useSyncExternalStore(install.subscribe, install.get, () => NOTHING)
}
