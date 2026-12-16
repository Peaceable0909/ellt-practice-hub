// What a Learn address opens, or why it cannot be opened (docs/LEARN.md, "Unlocking rules"). The route is the last line of defence:
// the path already shows a locked lesson as locked, but anyone can type /learn/lesson/f3-l4 into the address bar.
// Pure code: the screens pass the student's rows and the date.

import { INDEX, REVIEW_DAYS, learnSummary, lessonTestId, challengeTestId, reviewTestId, fixTestId } from './engine.js'
import { CONCEPTS } from './outline.js'

const knownConcept = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(CONCEPTS, id)

/**
 * kind     'lesson' | 'challenge' | 'review' | 'fix'
 * params   { id } | { unit } | { lesson, stage } | { concept }   (what the address says)
 * rows     the student's Learn rows (saved and waiting to upload)
 *
 * Returns { ok: true, ... } with everything the runner needs, or { ok: false, reason, next } where `reason` is
 *   'unknown'      there is no such lesson, unit or idea
 *   'locked'       an earlier lesson has to be finished first
 *   'passed'       the unit challenge was already passed (it cannot be taken again, so a pass is never lost)
 *   'needs-lesson' reviews and weak-spot practice come after the lesson they are about
 *   'done'         that review was already done
 * `next` is the lesson the student should do instead (or null when the whole path is finished).
 *
 * `practice: true` means the student finished this one before: it can be played again, but nothing is saved, so replaying can
 * never lower the XP of the first time.
 */
export function planFor(kind, params = {}, rows = [], { todayKey, tz = 0, index = INDEX } = {}) {
  const { progress, path } = learnSummary(rows, { todayKey, tz, index })
  const saved = testId => (rows || []).some(r => r?.test_id === testId)
  const no = (reason, extra = {}) => ({ ok: false, reason, next: path.next, ...extra })

  if (kind === 'lesson') {
    const entry = index.lessons.get(params.id)
    if (!entry) return no('unknown')
    if (path.status[entry.id] === 'locked') return no('locked', { lesson: entry })
    const unit = index.byUnit.get(entry.unit)
    return {
      ok: true, kind, key: `lesson:${entry.id}`,
      testId: lessonTestId(entry.id), title: `Lesson: ${entry.title}`, heading: entry.title,
      label: `Unit ${unit.n} · Lesson ${entry.n}`, minutes: entry.minutes,
      units: [entry.unit], lessonId: entry.id, concept: entry.concept,
      practice: !!progress.lessons[entry.id],
      extra: {},
    }
  }

  if (kind === 'challenge') {
    const unit = index.byUnit.get(params.unit)
    if (!unit) return no('unknown')
    const state = path.units.find(u => u.id === unit.id)
    if (state.challenge === 'passed') return no('passed', { unit })
    if (state.challenge === 'locked') return no('locked', { unit })
    return {
      ok: true, kind, key: `challenge:${unit.id}`,
      testId: challengeTestId(unit.id), title: `Unit challenge: ${unit.title}`, heading: unit.title,
      label: `Unit ${unit.n} challenge`, minutes: unit.challenge?.minutes ?? 5,
      units: [unit.id], unitId: unit.id,
      practice: false,
      extra: { unit: unit.id },
    }
  }

  if (kind === 'review') {
    const entry = index.lessons.get(params.lesson)
    if (!entry) return no('unknown')
    if (!progress.lessons[entry.id]) return no('needs-lesson', { lesson: entry })
    const stage = Number(params.stage)
    const wanted = REVIEW_DAYS.map((_, i) => i + 1).find(s => !progress.reviews[entry.id]?.[s])
    if (!wanted || stage !== wanted) return no('done', { lesson: entry })
    return {
      ok: true, kind, key: `review:${entry.id}:${stage}`,
      testId: reviewTestId(entry.id, stage), title: `Review: ${entry.title}`, heading: entry.title,
      label: 'Quick review', minutes: 3,
      units: [entry.unit], lessonId: entry.id, stage,
      practice: false,
      extra: { lesson: entry.id, stage },
    }
  }

  if (kind === 'fix') {
    if (!knownConcept(params.concept)) return no('unknown')
    const concept = params.concept
    const home = index.lessons.get(CONCEPTS[concept].lesson)
    if (!home || !progress.done.has(home.id)) return no('needs-lesson', { lesson: home || null })
    const testId = fixTestId(concept, todayKey)
    // Questions come only from lessons the student has finished (or tested out of)
    const units = [...new Set([...progress.done].map(id => index.lessons.get(id).unit))]
    return {
      ok: true, kind, key: `fix:${concept}`,
      testId, title: `Practice: ${CONCEPTS[concept].label}`, heading: CONCEPTS[concept].label,
      label: 'Weak-spot practice', minutes: 3,
      units, only: [...progress.done], concept,
      practice: saved(testId),
      extra: { concept },
    }
  }

  return no('unknown')
}
