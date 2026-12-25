// What the Google Play app shows. The website is not touched by any of this: every function here returns the full answer unless the
// page is open inside the app (src/lib/playApp.js).
//
// The app leaves out the practice material that belongs to the exam providers (src/data/providerSets.js): the sets taken from their sample
// tests and from published IELTS books, the whole Duolingo English Test area, and the full mock tests (their Listening part plays Oxford's
// recordings). What is written for this site stays: Learn, the Daily 5, the Reading, Writing and Speaking sets that carry no provider label.

import { inPlayApp } from './playApp.js'
import { PROVIDER_SET_IDS, SKILLS_WITH_OWN_SETS } from '../data/providerSets.js'

const PROVIDER_IDS = new Set(PROVIDER_SET_IDS)
export const ALL_SKILLS = ['listening', 'reading', 'writing', 'speaking']

/** The sets a screen may list or open: all of them on the website, only the ones written for this site in the app. */
export function openSets(list) {
  return inPlayApp() ? list.filter(set => !PROVIDER_IDS.has(set.id)) : list
}

/** The same for the ids a plan task carries. */
export function isOpenSetId(id) {
  return !inPlayApp() || !PROVIDER_IDS.has(id)
}

/** The four skills that have something to practise here, in the usual order. */
export function openSkills() {
  return inPlayApp() ? ALL_SKILLS.filter(skill => SKILLS_WITH_OWN_SETS.includes(skill)) : ALL_SKILLS
}

/** The Duolingo English Test area (its questions are Duolingo's own). */
export const detOpen = () => !inPlayApp()

/** The full mock tests (the Listening part plays Oxford's recordings). */
export const mockOpen = () => !inPlayApp()

/** The label on a set that names no source. The website calls these "Oxford ELLT"; the app does not borrow the exam's name for them. */
export const defaultSetLabel = () => (inPlayApp() ? 'ELLTPulse' : 'Oxford ELLT')
