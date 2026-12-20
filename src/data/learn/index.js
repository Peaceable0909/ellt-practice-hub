// Where the lesson text lives. Each unit is its own file, fetched only when a student opens one of its lessons, so the main
// app does not carry hundreds of exercises. To add a unit: write src/data/learn/<id>.js, add it here and to
// src/lib/learn/outline.js (docs/LEARN.md has the steps).

const LOADERS = {
  f1: () => import('./f1.js'),
  f2: () => import('./f2.js'),
  f3: () => import('./f3.js'),
  f4: () => import('./f4.js'),
  f5: () => import('./f5.js'),
  f6: () => import('./f6.js'),
  f7: () => import('./f7.js'),
}

/** The units that have lesson text written, in path order. */
export const UNIT_IDS = Object.keys(LOADERS)

/** The text of one unit ({ id, lessons: [...] }), or null for a unit that does not exist. */
export async function loadUnit(unitId) {
  const load = LOADERS[unitId]
  return load ? (await load()).default : null
}

/** Every unit, for the screens that draw on all of them (weak-spot practice). */
export const loadAllUnits = () => Promise.all(UNIT_IDS.map(loadUnit))

/** The unit a lesson, challenge or review belongs to: 'f2-l3' and 'f2-c' both belong to 'f2'. */
export const unitOf = id => (typeof id === 'string' ? (/^([a-z]\d+)-(?:l\d+|c)$/.exec(id)?.[1] ?? null) : null)
