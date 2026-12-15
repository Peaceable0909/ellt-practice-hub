// AI feedback for the DET writing and speaking drills. Goes through the signed-in
// /api/feedback endpoint (see lib/ai.js), never directly to a model.
import { postFeedback } from '../ai'
import { wordCount } from './text'

// Duolingo publishes this alignment between DET scores (10-160) and CEFR levels.
export const CEFR_FOR = score =>
  score >= 160 ? 'C2' : score >= 120 ? 'C1' : score >= 90 ? 'B2' : score >= 60 ? 'B1' : score >= 30 ? 'A2' : 'A1'

/** DET score (10-160) onto the 0-9 band scale the rest of the app stores. */
export const detToBand = score => Math.round((Math.min(160, Math.max(10, score)) / 160) * 9 * 10) / 10

const RUBRIC = `You are an experienced rater for the Duolingo English Test (DET). Score the response the way DET raters do:
- Task: does it fully answer every part of the prompt, with enough detail for the time allowed?
- Organisation: logical order, linking words, clear start and finish.
- Vocabulary: range, precision, natural collocations.
- Grammar: range of structures and accuracy.
DET scores run 10-160 in steps of 5. Alignment with CEFR: 10-55 A1-A2, 60-85 B1, 90-115 B2, 120-155 C1, 160 C2.
Reference points: a clear, accurate, well-organised response with varied grammar and some less common vocabulary scores 150-160. A relevant response with a few errors and limited linking scores about 120. A short, simple, or partly off-task response scores 90 or lower. Do not inflate scores. Be encouraging but honest.`

const KINDS = {
  'write-photo': { what: 'WRITE ABOUT THE PHOTO. The test taker saw a photo and had one minute to describe it in writing. Good answers name the main objects, say where things are relative to each other, and add a detail or two.', unit: 'written description', speech: false },
  'interactive-writing': { what: 'INTERACTIVE WRITING. Two linked questions: a 5-minute answer to the first, then a 3-minute answer to a follow-up. Judge both answers together.', unit: 'written answers', speech: false },
  'writing-sample': { what: 'WRITING SAMPLE. A 5-minute written answer sent to universities. Aim for several developed sentences with reasons and examples, in a fairly formal register.', unit: 'written answer', speech: false },
  'summarize': { what: 'SUMMARIZE THE CONVERSATION. After a conversation, the test taker had about 75 seconds to summarise it. Check that the main facts are right and that it is written in their own words.', unit: 'written summary', speech: false },
  'speak-photo': { what: 'SPEAK ABOUT THE PHOTO. The test taker saw a photo and spoke about it for up to 90 seconds. Good answers describe what is there, where things are, and what might be happening.', unit: 'spoken answer (speech-to-text transcript)', speech: true },
  'read-then-speak': { what: 'READ THEN SPEAK. The test taker read a question and spoke about it for up to 90 seconds. Good answers address every part of the question with reasons and examples.', unit: 'spoken answer (speech-to-text transcript)', speech: true },
  'listen-then-speak': { what: 'LISTEN THEN SPEAK. The test taker heard a question and spoke about it for up to 90 seconds. Good answers address every part of the question with reasons and examples.', unit: 'spoken answer (speech-to-text transcript)', speech: true },
  'speaking-sample': { what: 'SPEAKING SAMPLE. A 3-minute spoken answer that universities can hear. Good answers are developed, organised and use examples.', unit: 'spoken answer (speech-to-text transcript)', speech: true },
}

const FORMAT = `Reply in EXACTLY this format and nothing else:
SCORE: <number 10-160, a multiple of 5>
LEVEL: <A1|A2|B1|B2|C1|C2>
TASK: <one sentence: did they fully answer the task?>
STRENGTHS:
- <specific strength>
- <specific strength>
IMPROVE:
- <specific fix that quotes the test taker's own words>
- <specific fix that quotes the test taker's own words>
UPGRADE: <rewrite ONE weaker sentence from their response so it sounds stronger>
NEXT STEP: <one concrete thing to practise next, one sentence>`

/**
 * Build the grading prompt. `parts` is a list of [label, text, isResponse] entries shown to the
 * rater; the entries flagged isResponse are the test taker's own words (used for the word count).
 */
export function buildPrompt(kind, parts, { typed = false } = {}) {
  const k = KINDS[kind]
  const body = parts.map(([label, text]) => `${label}:\n"""\n${text}\n"""`).join('\n\n')
  const words = parts.filter(p => p[2]).reduce((n, p) => n + wordCount(p[1]), 0)
  const speechNote = k.speech && typed
    ? '\nThis speaking task was answered by typing, because the test taker could not use a microphone. Judge it as the content of a spoken answer (organisation, vocabulary, grammar) and ignore punctuation and capitalisation.'
    : k.speech
    ? '\nThis is an automatic speech-to-text transcript. You cannot hear pronunciation, pauses or intonation, so do not comment on them, and ignore missing punctuation and capitalisation. Judge content, organisation, vocabulary and grammar only.'
    : ''
  return `${RUBRIC}\n\nTask type: ${k.what}${speechNote}\n\n${body}\n\nThe ${k.unit} is ${words} words long.\n\n${FORMAT}`
}

/** Parse the structured reply. Everything is optional; the raw text is always kept. */
export function parseFeedback(text) {
  const grab = label => {
    const m = text.match(new RegExp('^' + label + ':\\s*(.+)$', 'mi'))
    return m ? m[1].trim() : ''
  }
  const list = label => {
    const m = text.match(new RegExp('^' + label + ':\\s*\\n((?:\\s*[-•*].+\\n?)+)', 'mi'))
    return m ? m[1].split('\n').map(l => l.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean) : []
  }
  const raw = parseInt((grab('SCORE').match(/\d+/) || [])[0], 10)
  const score = Number.isFinite(raw) ? Math.min(160, Math.max(10, Math.round(raw / 5) * 5)) : null
  const level = (grab('LEVEL').match(/[ABC][12]/) || [])[0] || (score ? CEFR_FOR(score) : '')
  return { score, level, task: grab('TASK'), strengths: list('STRENGTHS'), improve: list('IMPROVE'), upgrade: grab('UPGRADE'), next: grab('NEXT STEP'), raw: text }
}

/** Fetch a bundled photo as base64 so the grader can see what the test taker saw. */
export async function imageToBase64(url) {
  const blob = await (await fetch(url)).blob()
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve({ data: String(r.result).split(',')[1], mimeType: blob.type || 'image/jpeg' })
    r.onerror = reject
    r.readAsDataURL(blob)
  })
}

/** Grade a response. Resolves to { ok, text, parsed } and never throws. */
export async function gradeResponse(kind, parts, { imageUrl, typed = false } = {}) {
  try {
    const body = { messages: [{ role: 'user', content: buildPrompt(kind, parts, { typed }) }] }
    if (imageUrl) {
      try { body.images = [await imageToBase64(imageUrl)] } catch { /* grade without the photo */ }
    }
    const res = await postFeedback(body)
    const data = await res.json().catch(() => ({}))
    const text = data?.content?.[0]?.text || ''
    if (!res.ok) return { ok: false, text: text || 'Feedback is unavailable right now. Please try again.', parsed: null }
    const parsed = parseFeedback(text)
    return { ok: true, text, parsed }
  } catch {
    return { ok: false, text: 'Could not reach the feedback service. Check your connection and try again.', parsed: null }
  }
}
