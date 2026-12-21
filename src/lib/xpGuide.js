// The words that explain XP to a student, built from the real rules (XP_RULES, the levels, the buddy parts) so they cannot disagree
// with how the app works. The "What is XP for?" panel and the Help page both read this file; tests/xpGuide.test.mjs fails when a rule
// is added to game.js without being explained here. Pure code: no React, no browser.

import { XP_RULES, LEARN_PASS, LEVEL_NAMES, xpToReach } from './game.js'
import { unlocksAt } from './avatar.js'

/** What XP means, in the order the panel says it. */
export const XP_EFFORT = 'XP shows how much you practise. It does not measure how good your English is.'
export const XP_ONCE = 'Each test counts once, by your latest try. If you take it again, the new try replaces the old one.'
export const XP_PROMISE = 'XP is just for fun and for your buddy. It never costs anything, and it never unlocks lessons or exam material.'

// How each rule in XP_RULES is put to a student. Every rule must be here once (a test checks), so a new rule has to be explained.
const WORDS = {
  attempt: 'Finish a lesson, practice or test',
  perCorrect: 'Each right answer',
  perfectLesson: 'A lesson with every answer right the first time',
  challengePass: `Pass a unit challenge (${Math.round(LEARN_PASS * 100)}% right)`,
  perfectDaily5: '5 out of 5 in the Daily 5',
  writing: 'A written answer',
  speaking: 'A spoken answer',
  mock: 'A mock test section',
}
const ORDER = ['attempt', 'perCorrect', 'perfectLesson', 'challengePass', 'perfectDaily5', 'writing', 'speaking', 'mock']

/** The ways to earn XP: [{ key, what, xp }], the main one first. */
export const earnRows = () => ORDER.map(key => ({ key, what: WORDS[key], xp: XP_RULES[key] }))

/** Every level with the XP it takes to reach it and what it gives the buddy: [{ level, name, xp, unlocks: [part] }]. */
export const levelRows = () => LEVEL_NAMES.map((name, i) => ({ level: i + 1, name, xp: xpToReach(i + 1), unlocks: unlocksAt(i + 1) }))

/** The words for what a level gives, for a list: "Explorer hat", or a plain line for the first level (nothing to unlock yet). */
export const unlockWords = row => (row.unlocks.length ? row.unlocks.map(u => u.name).join(', ') : 'Your first buddy')

/** Only the keys the rules and the words agree on, for the test. */
export const explainedRules = () => ORDER.filter(k => typeof WORDS[k] === 'string' && WORDS[k].length > 3)
