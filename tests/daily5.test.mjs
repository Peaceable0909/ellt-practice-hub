import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BANK, CATEGORIES } from '../src/data/daily5.js'
import { QUESTIONS, PER_DAY, questionsFor, questionById, isDateKey, grade, resultRow, playedDays, dailyStreak, shareText, prettyDate, todayOnDevice, savePlay, loadPlay, playedOnDevice, PLAY_PREFIX } from '../src/lib/daily5.js'
import { xpForRow, isDaily5 } from '../src/lib/game.js'
import { isGame, isELLT, activityDays } from '../src/lib/mentorInsights.js'
import { isTestResult, isGameResult, skillScores, weakestSkill } from '../src/lib/skillStats.js'

const DAY_MS = 86400000
const keyOf = n => new Date(n * DAY_MS).toISOString().slice(0, 10)
const numOf = k => Math.floor(Date.parse(`${k}T00:00:00Z`) / DAY_MS)

// ── the bank ─────────────────────────────────────────────────────────────────

test('every category in the list has questions, and a day takes exactly one from each', () => {
  assert.equal(PER_DAY, CATEGORIES.length)
  assert.equal(PER_DAY, 5)
  assert.deepEqual(Object.keys(BANK).sort(), CATEGORIES.map(c => c.key).sort())
  for (const c of CATEGORIES) assert.ok(BANK[c.key].length >= 20, `${c.key} has only ${BANK[c.key].length} questions, so the cycle would be short`)
})

test('every raw row has the right number of parts, all of them clean text', () => {
  for (const c of CATEGORIES) {
    BANK[c.key].forEach((row, i) => {
      const where = `${c.key} #${i + 1}`
      assert.equal(row.length, c.key === 'read' ? 7 : 6, `${where}: wrong number of parts`)
      for (const part of row) {
        assert.equal(typeof part, 'string', where)
        assert.ok(part.length > 0 && part === part.trim(), `${where}: empty or untrimmed text "${part}"`)
        assert.ok(!/\s{2,}|\n|\t/.test(part), `${where}: stray whitespace in "${part}"`)
        assert.ok(!/\.\.|\s[,.;:!?]/.test(part.replace(/\.{3}/g, '')), `${where}: odd punctuation in "${part}"`)
      }
    })
  }
})

test('every question has four different options, the marked answer is the written one, and an explanation', () => {
  const ids = new Set()
  for (const c of CATEGORIES) {
    QUESTIONS[c.key].forEach((q, i) => {
      assert.ok(/^[a-z]+-\d{2}$/.test(q.id) && !ids.has(q.id), `bad or repeated id ${q.id}`)
      ids.add(q.id)
      assert.equal(q.options.length, 4, q.id)
      assert.equal(new Set(q.options.map(o => o.trim().toLowerCase())).size, 4, `${q.id}: two options are the same`)
      const raw = BANK[c.key][i]
      const correct = c.key === 'read' ? raw[2] : raw[1]
      assert.equal(q.options[q.answer], correct, `${q.id}: the answer points at the wrong option`)
      assert.equal(q.options.filter(o => o === correct).length, 1, q.id)
      assert.ok(q.why.length >= 20 && q.why.length <= 260 && /[.)]$/.test(q.why), `${q.id}: explanation should be a sentence or two`)
      assert.ok(q.q.length <= 160, `${q.id}: question too long for a phone`)
      assert.ok(q.options.every(o => o.length <= 90), `${q.id}: an option is too long for a phone`)
      if (q.passage) assert.ok(q.passage.length >= 40 && q.passage.length <= 340, `${q.id}: passage length`)
      assert.equal(q.passage !== null, c.key === 'read', `${q.id}: only reading questions have a passage`)
    })
  }
  assert.equal(ids.size, CATEGORIES.reduce((n, c) => n + BANK[c.key].length, 0))
})

test('fill-in-the-blank questions have exactly one blank', () => {
  for (const key of ['vocab', 'words', 'grammar']) {
    for (const q of QUESTIONS[key]) assert.equal(q.q.split('______').length - 1, 1, `${q.id}: needs one ______`)
  }
})

test('no question appears twice, and the right answers are spread over A to D', () => {
  for (const c of CATEGORIES) {
    const list = QUESTIONS[c.key]
    assert.equal(new Set(list.map(q => `${q.passage || ''}|${q.q}|${q.options[q.answer]}`)).size, list.length, `${c.key}: a question is repeated`)
    const spread = [0, 0, 0, 0]
    list.forEach(q => spread[q.answer]++)
    const fair = list.length / 4
    for (const n of spread) assert.ok(Math.abs(n - fair) <= 1.5, `${c.key}: answers are lopsided ${spread}`)
  }
})

test('the right answer is not usually the longest option (a giveaway for people who guess)', () => {
  for (const c of CATEGORIES) {
    const longest = QUESTIONS[c.key].filter(q => q.options[q.answer].length === Math.max(...q.options.map(o => o.length))).length
    assert.ok(longest / QUESTIONS[c.key].length <= 0.45, `${c.key}: the longest option is right ${longest} times in ${QUESTIONS[c.key].length}`)
  }
})

test('options are shuffled the same way every time', () => {
  const again = questionsFor('2026-03-10')
  assert.deepEqual(again.map(q => q.options), questionsFor('2026-03-10').map(q => q.options))
})

// ── a day's five ─────────────────────────────────────────────────────────────

test('a date gives five questions, one per category in the usual order, and the same five on every call', () => {
  const day = questionsFor('2026-03-10')
  assert.equal(day.length, 5)
  assert.deepEqual(day.map(q => q.cat), CATEGORIES.map(c => c.key))
  assert.deepEqual(questionsFor('2026-03-10'), day)
  assert.notDeepEqual(questionsFor('2026-03-11').map(q => q.id), day.map(q => q.id))
})

test('over one full round every question is asked exactly once', () => {
  for (const c of CATEGORIES) {
    const size = QUESTIONS[c.key].length
    const start = Math.floor(numOf('2026-03-10') / size) * size
    const seen = []
    for (let d = start; d < start + size; d++) seen.push(questionsFor(keyOf(d)).find(q => q.cat === c.key).id)
    assert.equal(new Set(seen).size, size, `${c.key} repeated something inside one round`)
  }
})

test('nothing repeats on two days running, across 1,000 days', () => {
  let previous = questionsFor(keyOf(numOf('2026-01-01')))
  for (let d = numOf('2026-01-01') + 1; d < numOf('2026-01-01') + 1000; d++) {
    const today = questionsFor(keyOf(d))
    today.forEach((q, i) => assert.notEqual(q.id, previous[i].id, `${q.id} came two days in a row on ${keyOf(d)}`))
    previous = today
  }
})

test('each round has its own order, so the sequence is not a simple loop', () => {
  const size = QUESTIONS.vocab.length
  const start = Math.floor(numOf('2026-03-10') / size) * size
  const orderOf = from => Array.from({ length: size }, (_, k) => questionsFor(keyOf(from + k))[0].id)
  assert.notDeepEqual(orderOf(start), orderOf(start + size))
})

test('dates are checked, and old and leap-year dates work', () => {
  for (const bad of ['2026-02-30', '2026-3-1', '10/03/2026', '', 'today', null, undefined, 20260310, '2026-13-01', '2026-03-10T00:00:00Z']) {
    assert.equal(isDateKey(bad), false, String(bad))
    assert.throws(() => questionsFor(bad), RangeError)
  }
  for (const good of ['2028-02-29', '1969-12-31', '2099-12-31']) {
    assert.equal(isDateKey(good), true)
    assert.equal(questionsFor(good).length, 5, good)
  }
})

// ── marking, saving, sharing ─────────────────────────────────────────────────

test('marking counts the right picks, and a question left blank is wrong', () => {
  const qs = questionsFor('2026-03-10')
  const all = grade(qs, qs.map(q => q.answer))
  assert.deepEqual([all.score, all.ok], [5, [true, true, true, true, true]])
  const some = grade(qs, [qs[0].answer, (qs[1].answer + 1) % 4, undefined, qs[3].answer])
  assert.deepEqual([some.score, some.ok], [2, [true, false, false, true, false]])
  assert.equal(grade(qs).score, 0)
})

test('the saved row looks like the other practice rows and stays out of exam statistics', () => {
  const qs = questionsFor('2026-03-10')
  const row = { ...resultRow('2026-03-10', qs, qs.map(q => q.answer)), completed_at: '2026-03-10T09:00:00Z' }
  assert.equal(row.skill, 'reading')
  assert.equal(row.test_id, 'game:daily5:2026-03-10')
  assert.equal(row.test_title, 'Daily 5, 10 Mar')
  assert.deepEqual([row.score, row.total], [5, 5])
  assert.deepEqual(row.answers, { game: true, type: 'daily5', ids: qs.map(q => q.id), ok: [true, true, true, true, true] })
  assert.ok(!('band_score' in row), 'no band: it is not an exam score')
  assert.ok(isDaily5(row) && isGame(row), 'recognised as a game row')
  assert.equal(isELLT(row), false, 'mentor exam statistics ignore it')
  assert.equal(xpForRow(row), 10 + 10 + 10, 'attempt + five right + perfect bonus')
  assert.ok(activityDays([row], null, 0).has('2026-03-10'), 'it still counts as a day of practice')
})

test('streaks count days in a row, ignore bad ids, and forgive a day that is still in progress', () => {
  const row = d => ({ test_id: `game:daily5:${d}` })
  const rows = ['2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10', 'game:daily5:junk', '2026-03-02'].map(row)
  rows.push({ test_id: 'game:daily5:' }, { test_id: 'det:x' }, null)
  const days = playedDays(rows)
  assert.deepEqual([...days].sort(), ['2026-03-02', '2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10'])
  assert.equal(dailyStreak(days, '2026-03-10'), 4)
  assert.equal(dailyStreak(days, '2026-03-11'), 4, 'nothing yet today does not break it')
  assert.equal(dailyStreak(days, '2026-03-12'), 0, 'a whole day missed does')
  assert.equal(dailyStreak(new Set(), '2026-03-10'), 0)
})

test('the share text is a row of squares, the score, the streak when there is one, and the link', () => {
  const ok = [true, true, true, false, true]
  assert.equal(shareText({ dateKey: '2026-12-15', ok, streak: 3, url: 'https://example.org/play' }),
    'ELLTPulse Daily 5 · 15 Dec\n🟩🟩🟩🟥🟩 4/5\n🔥 3-day streak\nhttps://example.org/play')
  assert.equal(shareText({ dateKey: '2026-03-05', ok: [false, false, false, false, false], streak: 1 }), 'ELLTPulse Daily 5 · 5 Mar\n🟥🟥🟥🟥🟥 0/5')
  assert.equal(prettyDate('2026-01-31'), '31 Jan')
})

test('a question can be looked up by its id', () => {
  assert.equal(questionById('vocab-01'), QUESTIONS.vocab[0])
  assert.equal(questionById('read-26'), QUESTIONS.read[25])
  assert.equal(questionById('vocab-99'), undefined)
  assert.equal(questionById(undefined), undefined)
})

test('the date on the device is written the way the Daily 5 expects', () => {
  assert.equal(todayOnDevice(new Date(2026, 11, 15, 23, 59)), '2026-12-15')
  assert.equal(todayOnDevice(new Date(2027, 0, 1, 0, 0)), '2027-01-01')
  assert.equal(todayOnDevice(new Date(2028, 1, 29)), '2028-02-29')
  assert.ok(isDateKey(todayOnDevice()))
})

// A stand-in for localStorage, with the same methods the browser has
const fakeStorage = (start = {}) => {
  const data = new Map(Object.entries(start))
  return {
    get length() { return data.size },
    key: i => [...data.keys()][i] ?? null,
    getItem: k => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)) },
    removeItem: k => data.delete(k),
  }
}

test('a Daily 5 played without an account is kept on the device and read back', () => {
  const store = fakeStorage()
  const ids = questionsFor('2026-03-10').map(q => q.id)
  const ok = [true, false, true, true, false]
  assert.equal(loadPlay(store, '2026-03-10'), null)
  assert.equal(savePlay(store, '2026-03-10', ids, ok), true)
  assert.deepEqual(loadPlay(store, '2026-03-10'), { ids, ok })
  assert.equal(loadPlay(store, '2026-03-11'), null)
  assert.ok(store.getItem(`${PLAY_PREFIX}2026-03-10`).includes('"ok"'))
})

test('anything on the device that does not look like a finished Daily 5 counts as not played', () => {
  const bad = [
    'not json', '{}', 'null', '[]', '{"ok":[true,true,true,true]}', '{"ok":[true,true,true,true,true,true]}',
    '{"ok":[1,0,1,0,1]}', '{"ok":["true","true","true","true","true"]}', '{"ids":["a"],"ok":[true]}',
  ]
  for (const raw of bad) assert.equal(loadPlay(fakeStorage({ [`${PLAY_PREFIX}2026-03-10`]: raw }), '2026-03-10'), null, raw)
  // Missing or damaged ids do not stop the squares from showing; they only mean there is nothing to review
  assert.deepEqual(loadPlay(fakeStorage({ [`${PLAY_PREFIX}2026-03-10`]: '{"ids":"x","ok":[true,true,true,true,true]}' }), '2026-03-10'), { ids: [], ok: [true, true, true, true, true] })
})

test('a browser that blocks storage never breaks the page', () => {
  const blocked = {
    get length() { throw new Error('blocked') },
    key() { throw new Error('blocked') },
    getItem() { throw new Error('blocked') },
    setItem() { throw new Error('blocked') },
  }
  assert.equal(savePlay(blocked, '2026-03-10', [], []), false)
  assert.equal(loadPlay(blocked, '2026-03-10'), null)
  assert.deepEqual([...playedOnDevice(blocked)], [])
  assert.equal(loadPlay(undefined, '2026-03-10'), null)
  assert.equal(savePlay(undefined, '2026-03-10', [], []), false)
  assert.deepEqual([...playedOnDevice(undefined)], [])
})

test('the days played on this device give a streak, and other keys in storage are ignored', () => {
  const ok = [true, true, true, true, true]
  const store = fakeStorage({ 'ellt-theme': 'dark', 'sb-token': '{}', [`${PLAY_PREFIX}junk`]: JSON.stringify({ ok }), [`${PLAY_PREFIX}2026-03-09`]: '{"ok":[true]}' })
  for (const d of ['2026-03-07', '2026-03-08', '2026-03-10']) savePlay(store, d, [], ok)
  assert.deepEqual([...playedOnDevice(store)].sort(), ['2026-03-07', '2026-03-08', '2026-03-10'])
  assert.equal(dailyStreak(playedOnDevice(store), '2026-03-10'), 1, 'the 9th was missed')
  savePlay(store, '2026-03-09', [], ok)
  assert.equal(dailyStreak(playedOnDevice(store), '2026-03-10'), 4)
})

test('the pieces that do not need the question bank stay out of the bank file, so the main app does not download it', () => {
  const source = readFileSync(new URL('../src/lib/daily5Days.js', import.meta.url), 'utf8')
  assert.ok(!/from\s+['"][^'"]*data\/daily5/.test(source), 'daily5Days.js must not import the question bank')
  assert.ok(!/from\s+['"]\.\/daily5\.js['"]/.test(source), 'daily5Days.js must not import daily5.js')
})

test('game rows stay out of the exam numbers the student sees (Progress, Practice recommendations, plan sessions)', () => {
  const qs = questionsFor('2026-03-10')
  const game = { ...resultRow('2026-03-10', qs, qs.map(q => q.answer)), completed_at: '2026-03-10T09:00:00Z' }
  const exam = { skill: 'reading', test_id: 'cam17-reading-1', score: 5, total: 10, band_score: 5, completed_at: '2026-03-10T10:00:00Z' }
  assert.equal(isGameResult(game), true)
  assert.equal(isGameResult(exam), false)
  assert.equal(isGameResult({ test_id: 'det:read:1' }), false)
  assert.equal(isGameResult(null), false)
  assert.equal(isTestResult(game), false, 'not a test attempt')
  assert.equal(isTestResult(exam), true)
  // a perfect Daily 5 must not lift the reading average or turn reading into the strongest skill
  const scores = skillScores([game, exam])
  assert.deepEqual(scores.map(s => [s.skill, s.count, s.band, s.pct]), [['reading', 1, 5, 50]])
  assert.equal(weakestSkill([game, exam, { skill: 'listening', test_id: 'l1', score: 9, total: 10, band_score: 8, completed_at: '2026-03-10T11:00:00Z' }])?.skill, 'reading')
})
