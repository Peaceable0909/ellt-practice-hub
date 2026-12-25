// The sound files, as web addresses. src/lib/sound/sources.js says where each one comes from and how it was made.
//
// Written out one by one, with the path as plain text inside `new URL(..., import.meta.url)`: that is the form the build looks for. It
// copies each file into /assets/ with a code in its name (so a browser keeps it for good, and the offline copy in public/sw.js keeps it
// too) and puts that address here. In Node (the tests, the page builder) the same line gives the path of the file on disk.
// tests/sound.test.mjs fails if a sound has no file here, or a file here has no sound.
export const SAMPLE_URLS = Object.freeze({
  correct: new URL('./files/correct.mp3', import.meta.url).href,
  wrong: new URL('./files/wrong.mp3', import.meta.url).href,
  done: new URL('./files/done.mp3', import.meta.url).href,
  complete: new URL('./files/complete.mp3', import.meta.url).href,
  win: new URL('./files/win.mp3', import.meta.url).href,
  levelUp: new URL('./files/levelUp.mp3', import.meta.url).href,
  achievement: new URL('./files/achievement.mp3', import.meta.url).href,
  goal: new URL('./files/goal.mp3', import.meta.url).href,
  pop: new URL('./files/pop.mp3', import.meta.url).href,
})

/** Fetch one sound file as bytes, ready to be decoded. Rejects if the file could not be had. */
export async function fetchSample(url, fetcher = typeof fetch === 'function' ? fetch : null) {
  if (!fetcher) throw new Error('no fetch')
  const res = await fetcher(url)
  if (!res || !res.ok) throw new Error(`sound file not available (${res && res.status})`)
  return res.arrayBuffer()
}
