// The DET question types: metadata (from the official booklet's "Key information" boxes) and the
// code that builds a practice session out of the bundled question data.
import { sample, shuffle } from './text'

export const SKILL_META = {
  reading:   { label: 'Reading',   color: 'var(--amber)',  bg: 'var(--amberBg)',  text: 'var(--amberT)'  },
  listening: { label: 'Listening', color: 'var(--blue)',   bg: 'var(--blueBg)',   text: 'var(--blueT)'   },
  writing:   { label: 'Writing',   color: 'var(--purple)', bg: 'var(--purpleBg)', text: 'var(--purpleT)' },
  speaking:  { label: 'Speaking',  color: 'var(--coral)',  bg: 'var(--coralBg)',  text: 'var(--coralT)'  },
}

// ai: graded by the AI examiner (needs a signed-in user); otherwise graded instantly in the browser.
// picker: lets the student choose a numbered item instead of getting a random batch.
export const DET_TYPES = [
  {
    id: 'read-complete', title: 'Read and Complete', skill: 'reading', icon: 'Type', time: '3:00 per passage', batch: '2 passages',
    how: 'You see a passage where some words are unfinished: the second half of each word is missing. Type the missing letters.',
    tips: 'Use the topic, the grammar and the spelling to work out each word. Read the whole sentence before you type.',
  },
  {
    id: 'read-select', title: 'Read and Select', skill: 'reading', icon: 'ListChecks', time: '5 seconds per word', batch: '20 words',
    how: 'You see one word at a time and decide whether it is a real English word. You have five seconds for each.',
    tips: 'Only choose "real" for words you know. Words that look real but are not are the trap, so do not guess.',
  },
  {
    id: 'fill-blanks', title: 'Fill in the Blanks', skill: 'reading', icon: 'PenLine', time: '0:20 per sentence', batch: '6 sentences',
    how: 'You see a sentence with one unfinished word. Type the missing letters to complete it.',
    tips: 'Check the part of speech first (is a noun, verb or adjective missing?), then use the letters you can see.',
  },
  {
    id: 'interactive-reading', title: 'Interactive Reading', skill: 'reading', icon: 'BookOpen', time: '7-8 minutes per passage', batch: '1 passage, 6 tasks', picker: true,
    how: 'One passage, six tasks: Complete the Sentences, Complete the Passage, two Highlight the Answer questions, Identify the Idea and Title the Passage.',
    tips: 'For Highlight the Answer, select only the words that answer the question. For Complete the Passage, check the sentences before and after the gap.',
  },
  {
    id: 'listen-type', title: 'Listen and Type', skill: 'listening', icon: 'Keyboard', time: '1:00 per sentence', batch: '6 sentences',
    how: 'You hear a sentence and type exactly what you hear. You can listen up to three times.',
    tips: 'On the first listen, focus on the meaning. Then type what you remember and use the replays to check spelling and small words like "a" and "the".',
  },
  {
    id: 'interactive-listening', title: 'Interactive Listening', skill: 'listening', icon: 'MessageSquare', time: '4:00 + 1:15 summary', batch: '1 conversation', picker: true, ai: 'optional',
    how: 'You follow a conversation between two people and choose the best reply each time it is your turn. Then you summarise the conversation in writing.',
    tips: 'Think about who you are talking to (a classmate or a professor) and what was just said. The best reply answers the last thing the other person said.',
  },
  {
    id: 'read-aloud', title: 'Read Aloud', skill: 'speaking', icon: 'Volume2', time: '0:20 per sentence', batch: '5 sentences', ai: 'speech',
    how: 'You see a sentence and say it out loud. Your browser listens and shows which words it heard.',
    tips: 'Read it silently first, then speak at a natural pace, clearly enough to be heard.',
  },
  {
    id: 'listen-speak', title: 'Listen Then Speak', skill: 'speaking', icon: 'Headphones', time: '1:30 answer', batch: '1 question', picker: true, ai: true,
    how: 'You hear a question (up to three times in 20 seconds), then speak about it for up to 90 seconds.',
    tips: 'Remember the question. Once the recording starts you cannot hear it again, so note the key words in your head.',
  },
  {
    id: 'read-speak', title: 'Read Then Speak', skill: 'speaking', icon: 'Mic', time: '1:30 answer', batch: '1 question', picker: true, ai: true,
    how: 'You read a question, get 20 seconds to prepare, then speak about it for up to 90 seconds. The question stays on screen.',
    tips: 'Keep looking at the question as you talk so you answer every part of it.',
  },
  {
    id: 'photo-speak', title: 'Speak About the Photo', skill: 'speaking', icon: 'Image', time: '1:30 answer', batch: '1 photo', picker: true, ai: true,
    how: 'You see a photo, get 20 seconds to plan, then speak about it for up to 90 seconds.',
    tips: 'Go beyond naming objects. Say where things are in relation to each other and what might be happening.',
  },
  {
    id: 'speaking-sample', title: 'Speaking Sample', skill: 'speaking', icon: 'Mic', time: '3:00 answer', batch: '1 question', picker: true, ai: true,
    how: 'You get 30 seconds to plan, then speak about a question for up to three minutes. Universities can hear this answer.',
    tips: 'If you are not sure what to say, use a general phrase to avoid a long pause, for example "This is an interesting question. I have not thought about it before, but...".',
  },
  {
    id: 'photo-write', title: 'Write About the Photo', skill: 'writing', icon: 'Image', time: '1:00', batch: '1 photo', picker: true, ai: true,
    how: 'You see a photo and have one minute to describe it in writing. The photo stays on screen.',
    tips: 'Focus on the main objects and write as many relevant words as you can to describe the image.',
  },
  {
    id: 'interactive-writing', title: 'Interactive Writing', skill: 'writing', icon: 'FileText', time: '5:00 + 3:00', batch: '1 question + follow-up', picker: true, ai: true,
    how: 'You answer a question in five minutes, then answer a follow-up question in three minutes.',
    tips: 'Use formal writing. Leave time to check spelling and grammar, and make sure you answer every part of each question.',
  },
  {
    id: 'writing-sample', title: 'Writing Sample', skill: 'writing', icon: 'FileText', time: '5:00', batch: '1 question', picker: true, ai: true,
    how: 'You get 30 seconds to plan, then write about a question for up to five minutes. Universities can read this answer.',
    tips: 'Use formal writing conventions and leave a minute to check your spelling and grammar.',
  },
]

// Numbered question sets: id prefix in the data and how many there are (ids run prefix1..prefixN)
const NUMBERED = {
  'interactive-reading': ['ir', 40], 'interactive-listening': ['il', 40], 'interactive-writing': ['iw', 40],
  'read-speak': ['rts', 40], 'listen-speak': ['lts', 40], 'writing-sample': ['ws', 41], 'speaking-sample': ['ss', 40],
  'photo-write': ['wap', 40], 'photo-speak': ['sap', 40],
}
DET_TYPES.forEach(t => { if (NUMBERED[t.id]) { [t.prefix, t.count] = NUMBERED[t.id] } })

export const typeById = id => DET_TYPES.find(t => t.id === id)

// ---- data loading (each file is its own chunk, fetched when a drill starts) ----
const LOADERS = {
  'read-complete': () => import('../../data/det/readComplete.js'),
  'read-select': () => import('../../data/det/readSelect.js'),
  'fill-blanks': () => import('../../data/det/fillBlanks.js'),
  'interactive-reading': () => import('../../data/det/interactiveReading.js'),
  'listen-type': () => import('../../data/det/listenType.js'),
  'interactive-listening': () => import('../../data/det/interactiveListening.js'),
  'read-aloud': () => import('../../data/det/readAloud.js'),
  'listen-speak': () => import('../../data/det/listenThenSpeak.js'),
  'read-speak': () => import('../../data/det/readThenSpeak.js'),
  'photo-speak': () => import('../../data/det/photos.js').then(m => ({ default: m.default.sap })),
  'speaking-sample': () => import('../../data/det/speakingSample.js'),
  'photo-write': () => import('../../data/det/photos.js').then(m => ({ default: m.default.wap })),
  'interactive-writing': () => import('../../data/det/interactiveWriting.js'),
  'writing-sample': () => import('../../data/det/writingSample.js'),
}

const cache = new Map()
export async function loadPool(typeId) {
  if (!cache.has(typeId)) {
    const loader = LOADERS[typeId]
    if (!loader) throw new Error('Unknown DET type: ' + typeId)
    cache.set(typeId, loader().then(m => m.default))
  }
  return cache.get(typeId)
}

// ---- "seen" tracking, so a new session prefers questions the student has not done ----
const SEEN_KEY = 'det-seen-v1'
const readSeen = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || {} } catch { return {} } }
export const getSeen = typeId => new Set(readSeen()[typeId] || [])
export function markSeen(typeId, ids) {
  try {
    const all = readSeen()
    all[typeId] = [...new Set([...(all[typeId] || []), ...ids])]
    localStorage.setItem(SEEN_KEY, JSON.stringify(all))
  } catch { /* private mode: seen tracking is a nicety */ }
}

/** Pick n items, unseen first; when fewer than n are unseen, start the cycle again. */
function pick(pool, n, typeId, filter = () => true) {
  const seen = getSeen(typeId)
  const eligible = pool.filter(filter)
  const fresh = eligible.filter(x => !seen.has(x.id))
  return sample(fresh.length >= n ? fresh : eligible, n)
}

/** One item from each of the given levels (1 easy .. 3 hard), in that order. */
function pickByLevel(pool, levels, typeId) {
  const seen = getSeen(typeId)
  const used = new Set()
  return levels.map(lvl => {
    const eligible = pool.filter(x => x.lvl === lvl && !used.has(x.id))
    const fresh = eligible.filter(x => !seen.has(x.id))
    const chosen = sample(fresh.length ? fresh : eligible, 1)[0]
    used.add(chosen.id)
    return chosen
  })
}

/** A Read and Select round: half real words, half fake, spread across the difficulty bands. */
function selectRound(words, n) {
  const seen = getSeen('read-select')
  const items = words.map(([w, real], i) => ({ id: 'rs' + i, w, real: !!real, band: Math.min(5, Math.floor(i / 100) + 1) }))
  const half = Math.floor(n / 2)
  const take = (isReal, count) => {
    const out = []
    for (let b = 0; out.length < count; b = (b + 1) % 5) {
      const bandPool = items.filter(x => x.real === isReal && x.band === b + 1 && !out.includes(x))
      if (!bandPool.length) { if (b === 4 && !items.some(x => x.real === isReal && !out.includes(x))) break; continue }
      const fresh = bandPool.filter(x => !seen.has(x.id))
      out.push(sample(fresh.length ? fresh : bandPool, 1)[0])
    }
    return out
  }
  return shuffle([...take(true, half), ...take(false, n - half)])
}

/**
 * Build the steps of a session. A step is { type, item }; the runner renders one item component
 * per step. setIndex (0-based) picks a specific item for the "choose a number" types.
 */
export async function buildPlaylist(typeId, { setIndex = null } = {}) {
  if (typeId === 'quick') return buildQuick()
  const pool = await loadPool(typeId)
  const mk = items => items.map(item => ({ type: typeId, item }))
  switch (typeId) {
    case 'read-complete': return mk(pick(pool, 2, typeId))
    case 'read-select': return mk([{ id: 'round', words: selectRound(pool, 20) }])
    case 'fill-blanks': return mk(pickByLevel(pool, [1, 1, 2, 2, 3, 3], typeId))
    case 'listen-type': return mk(pickByLevel(pool, [1, 1, 2, 2, 3, 3], typeId))
    case 'read-aloud': return mk(pickByLevel(pool, [1, 1, 2, 2, 3], typeId))
    default:
      return mk(setIndex != null && pool[setIndex] ? [pool[setIndex]] : pick(pool, 1, typeId))
  }
}

/** The Quick Check: the auto-graded types, in the order a DET session tends to open. */
async function buildQuick() {
  const [rc, rs, lt, fb, ir] = await Promise.all(['read-complete', 'read-select', 'listen-type', 'fill-blanks', 'interactive-reading'].map(loadPool))
  return [
    { type: 'read-complete', item: pick(rc, 1, 'read-complete')[0] },
    { type: 'read-select', item: { id: 'round', words: selectRound(rs, 12) } },
    ...pickByLevel(lt, [1, 2, 3], 'listen-type').map(item => ({ type: 'listen-type', item })),
    ...pickByLevel(fb, [1, 2, 3], 'fill-blanks').map(item => ({ type: 'fill-blanks', item })),
    { type: 'interactive-reading', item: pick(ir, 1, 'interactive-reading')[0] },
  ]
}

/** How many numbered items a picker type offers (for the choose-a-number grid). */
export async function poolSize(typeId) { return (await loadPool(typeId)).length }
