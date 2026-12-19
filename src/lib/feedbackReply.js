// What the feedback service said, in a form a screen can trust.
//
// /api/feedback words a refusal ("Daily AI feedback limit reached.", "Please sign in to get AI feedback.",
// "Upload at most 3 images.") in the same shape as a grade: { content: [{ text }] }. A screen that only reads
// the text would show the refusal as if it were the grade and save it in the student's results with a made-up band.
//
// readReply turns the answer into { ok, text }. ok is true only for a real grade. text is the grade, or a plain
// sentence to show the student. It never throws, so a dropped connection comes back as ok: false as well.
// Save a result only when ok is true.

const UNAVAILABLE = 'Feedback is unavailable right now. Please try again.'
const EMPTY = 'No feedback came back. Please try again.'
const OFFLINE = 'Could not reach the feedback service. Check your connection and try again.'

/** @param {() => Promise<Response>} request  sends the request (so a failure to send is caught here too) */
export async function readReply(request) {
  try {
    const res = await request()
    const data = await res.json().catch(() => ({}))
    const text = typeof data?.content?.[0]?.text === 'string' ? data.content[0].text : ''
    if (!res.ok) return { ok: false, text: text.trim() || UNAVAILABLE }
    if (!text.trim()) return { ok: false, text: EMPTY }
    return { ok: true, text }
  } catch {
    return { ok: false, text: OFFLINE }
  }
}
