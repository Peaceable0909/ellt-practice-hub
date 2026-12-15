// Shared state for the mentor screens: the roster, who the mentor is, and the message window.
import { createContext, useContext } from 'react'

export const Ctx = createContext(null)

/** { students, cohort, meta, mentor, reload, refreshing, patchStudent, openComposer } */
export const useMentor = () => useContext(Ctx)
