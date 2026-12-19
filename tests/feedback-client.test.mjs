// The writing and speaking screens ask /api/feedback for a grade and save it as a result. Two things must stay true:
//   1. A refusal ("Daily AI feedback limit reached.", "Please sign in...", "Upload at most 3 images.") is shown to the
//      student but never saved as a result. The server words a refusal in the same shape as a grade, so a screen that
//      only reads the text used to save it with a made-up band. See src/lib/feedbackReply.js.
//   2. Photos of handwriting fit what the server takes, and only the redrawn copy is sent. See src/lib/image.js.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readReply } from '../src/lib/feedbackReply.js'
import { MAX_PAGES, MAX_BASE64, fitWithin } from '../src/lib/image.js'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
/** Source text without comments, so that a note saying "never postFeedback" cannot fail a test. */
const code = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1')
const answer = (status, body) => () => Promise.resolve(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }))

// ── reading the reply ───────────────────────────────────────────────────────────────────────────────────────────

test('a real grade comes back as ok, with its text untouched', async () => {
  const text = 'BAND: B2\nSCORE: 70\n\nSTRENGTHS:\n- clear'
  assert.deepEqual(await readReply(answer(200, { content: [{ type: 'text', text }] })), { ok: true, text })
})

test('a refusal is never ok, and the student still gets the sentence the server wrote', async () => {
  const refusals = [
    [401, 'Please sign in to get AI feedback.'],
    [413, 'Upload at most 3 images.'],
    [429, 'Daily AI feedback limit reached. Try again tomorrow.'],
    [502, 'The AI service could not grade this. Please try again.'],
  ]
  for (const [status, text] of refusals) {
    assert.deepEqual(await readReply(answer(status, { error: 'x', content: [{ type: 'text', text }] })), { ok: false, text }, `status ${status}`)
  }
})

test('odd answers are not grades either: a gateway page, an empty reply, no connection', async () => {
  const unavailable = await readReply(answer(502, '<html>Bad gateway</html>'))
  assert.equal(unavailable.ok, false)
  assert.match(unavailable.text, /unavailable|try again/i)

  for (const body of [{ content: [{ type: 'text', text: '' }] }, { content: [{ type: 'text', text: '   ' }] }, { content: [] }, {}]) {
    assert.equal((await readReply(answer(200, body))).ok, false, `an empty 200 reply ${JSON.stringify(body)} is not a grade`)
  }

  const offline = await readReply(() => Promise.reject(new TypeError('Failed to fetch')))
  assert.equal(offline.ok, false)
  assert.match(offline.text, /connection/i)
})

test('every refusal the server can send has an error status, because the screens trust the status', () => {
  const server = code(read('api/feedback.js'))
  const statuses = [...server.matchAll(/\bjson\((\d{3}),/g)].map(m => Number(m[1]))
  assert.ok(statuses.length >= 8, 'expected the refusals and the answer to be sent with json(status, ...)')
  assert.equal(statuses.filter(s => s === 200).length, 1, 'exactly one reply is a success: the grade')
  for (const s of statuses.filter(s => s !== 200)) assert.ok(s >= 400, `a refusal with status ${s} would be taken for a grade`)
})

// ── the screens ─────────────────────────────────────────────────────────────────────────────────────────────────

test('the screens that save a result save only after the reply was a real grade', () => {
  for (const file of ['src/components/Practice/WritingHub.jsx', 'src/components/Practice/SpeakingHub.jsx']) {
    const src = code(read(file))
    assert.ok(!/\bpostFeedback\b/.test(src), `${file} must use askForFeedback, which tells a grade from a refusal`)
    const saves = [...src.matchAll(/\bsaveResult\(/g)].map(m => m.index)
    assert.ok(saves.length > 0, `${file} no longer saves a result: update this test`)
    for (const at of saves) {
      const before = src.slice(0, at)
      const asked = Math.max(before.lastIndexOf('askForFeedback('), before.lastIndexOf('gradeSpeaking('))
      assert.ok(asked >= 0, `${file}: a result is saved without asking for feedback first`)
      assert.match(before.slice(asked), /\bif \((reply\.)?ok\)/, `${file}: a result is saved without checking that the reply was a real grade`)
    }
  }
})

// ── photos of handwriting ───────────────────────────────────────────────────────────────────────────────────────

test('the photo limits fit what the server takes', () => {
  const server = code(read('api/feedback.js'))
  const number = name => Number(new RegExp(`const ${name}\\s*=\\s*([\\d_]+)`).exec(server)?.[1].replace(/_/g, ''))
  assert.equal(MAX_PAGES, number('MAX_IMAGES'), 'the app lets a student add a different number of pages than the server accepts')
  assert.ok(MAX_BASE64 <= number('MAX_IMAGE_B64'), 'a redrawn photo may be bigger than the server accepts')
})

test('fitWithin shrinks the longest side, keeps the shape and never enlarges', () => {
  assert.deepEqual(fitWithin(4000, 3000, 2048), { width: 2048, height: 1536 })
  assert.deepEqual(fitWithin(3000, 4000, 2048), { width: 1536, height: 2048 })
  assert.deepEqual(fitWithin(800, 600, 2048), { width: 800, height: 600 })
  assert.deepEqual(fitWithin(2048, 2048, 2048), { width: 2048, height: 2048 })
  assert.deepEqual(fitWithin(10000, 10, 2048), { width: 2048, height: 2 })
  assert.deepEqual(fitWithin(0, 0, 2048), { width: 1, height: 1 })
  assert.deepEqual(fitWithin(NaN, undefined, 2048), { width: 1, height: 1 })
})

test('handwriting photos go out only as the redrawn copy, and the screen says the true number of pages', () => {
  const hub = code(read('src/components/Practice/WritingHub.jsx'))
  assert.ok(/\bprepareImage\(/.test(hub), 'photos must go through prepareImage')
  assert.ok(!/FileReader|readAsDataURL/.test(hub), 'the writing screen must not read a photo file straight into the request')
  assert.ok(!/slice\(0,\s*6\)|up to 6|< 6\b/.test(hub), 'the screen offers more pages than the server takes')
  assert.ok(/MAX_PAGES/.test(hub))

  const image = code(read('src/lib/image.js'))
  const reads = [...image.matchAll(/\bblobToBase64\(([^)]*)\)/g)].map(m => m[1].trim())
  assert.ok(reads.length >= 2 && reads.every(a => a === 'blob'), `only the redrawn copy may be read for sending, found blobToBase64(${reads.join('), blobToBase64(')})`)
  assert.equal([...image.matchAll(/readAsDataURL\(/g)].length, 1, 'the photo is read in one place only')
  assert.ok(/canvas\.toBlob\(/.test(image) && /image\/jpeg/.test(image), 'photos are redrawn as JPEG')

  // the AI page tells students this, so it has to stay true
  assert.ok(read('src/components/trust/AiUse.jsx').includes('redraws each photo smaller'))
})
