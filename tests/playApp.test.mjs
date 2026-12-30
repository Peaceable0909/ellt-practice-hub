// The Google Play app leaves out the practice material that belongs to the exam providers (docs/PLAY.md, "Exam-provider material").
// The website must not change at all. These tests hold both halves: how the app knows it is the app, which sets are the providers',
// what the study plan looks like in the app, and that every screen that lists a set goes through the same filter.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { PLAY_PACKAGE, PLAY_KEY, readPlayApp, inPlayApp, forgetPlayAppForTests } from '../src/lib/playApp.js'
import { PROVIDER_SET_IDS, SKILLS_WITH_OWN_SETS, looksLikeProviderSet } from '../src/data/providerSets.js'
import { openSets, isOpenSetId, openSkills, detOpen, mockOpen, defaultSetLabel, ALL_SKILLS } from '../src/lib/playContent.js'
import { buildPlan, PERIOD_CONFIG } from '../src/data/timetable.js'
import { STORAGE_ITEMS } from '../src/lib/trustData.js'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const APP = `android-app://${PLAY_PACKAGE}/`

// Every set in the practice data, by skill (each file exports several lists)
async function everySet() {
  const out = {}
  for (const skill of ALL_SKILLS) {
    const mod = await import(`../src/data/${skill}.js`)
    out[skill] = Object.values(mod).filter(Array.isArray).flat().filter(set => set && typeof set === 'object' && set.id)
  }
  return out
}

// Stand in for a browser tab: a page opened with this referrer and address, and a sessionStorage that may already hold the flag
function tab({ referrer = '', search = '', stored = null, storageThrows = false } = {}) {
  const data = new Map(stored == null ? [] : [[PLAY_KEY, stored]])
  const writes = []
  const sessionStorage = {
    getItem: k => { if (storageThrows) throw new Error('blocked'); return data.has(k) ? data.get(k) : null },
    setItem: (k, v) => { if (storageThrows) throw new Error('blocked'); writes.push(['set', k, v]); data.set(k, v) },
    removeItem: k => { if (storageThrows) throw new Error('blocked'); writes.push(['remove', k]); data.delete(k) },
  }
  globalThis.window = { sessionStorage, location: { search } }
  globalThis.document = { referrer }
  forgetPlayAppForTests()
  return { data, writes }
}
function leave() {
  delete globalThis.window
  delete globalThis.document
  forgetPlayAppForTests()
}
const inTab = (opts, fn) => { const t = tab(opts); try { return fn(t) } finally { leave() } }

// ── how the page knows it is the app ───────────────────────────────────────────────────────────────────────────

test('the app is recognised by the referrer Chrome gives the first page, and only by that app', () => {
  assert.equal(PLAY_PACKAGE, 'com.elltpulse.learning')
  assert.deepEqual(readPlayApp({ referrer: APP }), { play: true, store: 'remember' })
  assert.deepEqual(readPlayApp({ referrer: 'android-app://com.elltpulse.learning' }), { play: true, store: 'remember' })
  assert.deepEqual(readPlayApp({ referrer: ' android-app://com.elltpulse.learning/path?x=1 ' }), { play: true, store: 'remember' })
  for (const referrer of ['', '   ', 'https://www.google.com/', 'https://elltpulse.com/today', 'android-app://com.example.other/', 'android-app://com.google.android.googlequicksearchbox/', 'android-app://com.elltpulse.learning.fake/', 'android-app://com.elltpulse.app/', 'android-app://com.elltpulse.learnings', 'https://com.elltpulse.learning/', 'not a url', undefined, null, 42]) {
    assert.equal(readPlayApp({ referrer }).play, false, `${referrer} is not the app`)
  }
  assert.equal(readPlayApp({}).play, false)
  assert.equal(readPlayApp().play, false)
})

test('the app stays the app for the rest of the visit, even when a later page has an ordinary referrer', () => {
  assert.deepEqual(readPlayApp({ referrer: 'https://elltpulse.com/today', stored: '1' }), { play: true, store: null })
  assert.equal(readPlayApp({ referrer: '', stored: '0' }).play, false)
  assert.equal(readPlayApp({ referrer: '', stored: null }).play, false)
})

test('?play=1 turns the app view on for a tab and ?play=0 turns it off, whatever else is true', () => {
  assert.deepEqual(readPlayApp({ search: '?play=1' }), { play: true, store: 'remember' })
  assert.deepEqual(readPlayApp({ search: '?x=2&play=1' }), { play: true, store: 'remember' })
  assert.deepEqual(readPlayApp({ search: '?play=0', referrer: APP, stored: '1' }), { play: false, store: 'forget' })
  for (const search of ['?play=yes', '?play=', '?player=1', '', '?%', '?play']) assert.equal(readPlayApp({ search }).play, false, search)
})

test('inPlayApp remembers the app for the tab, and writes nothing at all for the website', () => {
  inTab({ referrer: APP }, t => {
    assert.equal(inPlayApp(), true)
    assert.deepEqual(t.writes, [['set', PLAY_KEY, '1']])
  })
  inTab({ referrer: 'https://elltpulse.com/today', stored: '1' }, t => {
    assert.equal(inPlayApp(), true, 'a later page of the same visit')
    assert.deepEqual(t.writes, [])
  })
  inTab({ referrer: 'https://www.google.com/' }, t => {
    assert.equal(inPlayApp(), false)
    assert.deepEqual(t.writes, [], 'a website visit must not touch the storage')
  })
  inTab({ search: '?play=0', stored: '1' }, t => {
    assert.equal(inPlayApp(), false)
    assert.deepEqual(t.writes, [['remove', PLAY_KEY]])
  })
})

test('blocked storage does not break the page: the first page still counts, and a website visit is still the website', () => {
  inTab({ referrer: APP, storageThrows: true }, () => assert.equal(inPlayApp(), true))
  inTab({ referrer: '', storageThrows: true }, () => assert.equal(inPlayApp(), false))
})

test('on the server and in a plain Node run there is no app', () => {
  leave()
  assert.equal(typeof window, 'undefined')
  assert.equal(inPlayApp(), false)
  assert.equal(detOpen(), true)
  assert.equal(mockOpen(), true)
  assert.equal(defaultSetLabel(), 'Oxford ELLT')
  assert.deepEqual(openSkills(), ALL_SKILLS)
})

// ── which sets are the providers' ──────────────────────────────────────────────────────────────────────────────

test('the list of provider sets is exactly the sets the rule finds in the real data', async () => {
  const sets = await everySet()
  const found = Object.values(sets).flat().filter(looksLikeProviderSet).map(s => s.id).sort()
  assert.deepEqual([...PROVIDER_SET_IDS].sort(), found,
    'src/data/providerSets.js and the practice data disagree: a set labelled IELTS or Cambridge IELTS, or whose recording plays from oxfordellt.com, must be listed there (and nothing else)')
  assert.equal(new Set(PROVIDER_SET_IDS).size, PROVIDER_SET_IDS.length, 'an id is listed twice')
})

test('set ids are unique across the data, so an id can stand for one set', async () => {
  const all = Object.values(await everySet()).flat().map(s => s.id)
  assert.equal(new Set(all).size, all.length)
})

test('the skills the app keeps are the skills that still have a set written for the site', async () => {
  const sets = await everySet()
  const own = ALL_SKILLS.filter(skill => sets[skill].some(s => !PROVIDER_SET_IDS.includes(s.id)))
  assert.deepEqual(SKILLS_WITH_OWN_SETS, own, 'update SKILLS_WITH_OWN_SETS in src/data/providerSets.js')
})

test('the rule recognises the known cases and leaves site-written sets alone', () => {
  assert.equal(looksLikeProviderSet({ source: 'Cambridge IELTS 17' }), true)
  assert.equal(looksLikeProviderSet({ source: 'IELTS Academic' }), true)
  assert.equal(looksLikeProviderSet({ source: 'IELTS Official Sample — Task 1' }), true)
  assert.equal(looksLikeProviderSet({ stage: 'IELTS Speaking Part 2' }), true)
  assert.equal(looksLikeProviderSet({ audio: 'https://oxfordellt.com/wp-content/uploads/2025/11/a.mp3' }), true)
  assert.equal(looksLikeProviderSet({ audio: 'https://www.oxfordellt.com/x.mp3' }), true)
  assert.equal(looksLikeProviderSet({ audio: '/audio/cam17-t1-p1.mp3', source: 'Cambridge IELTS 17' }), true)
  assert.equal(looksLikeProviderSet({ id: 'r6', title: 'The Science of Sleep' }), false)
  assert.equal(looksLikeProviderSet({ stage: 'Stage 2', source: 'Apple will make fewer iPhone Air phones after poor sales.' }), false)
  assert.equal(looksLikeProviderSet({ source: 'Several major museums, including the British Museum, are under pressure.' }), false)
  assert.equal(looksLikeProviderSet({ audio: '/audio/own-recording.mp3' }), false)
  assert.equal(looksLikeProviderSet(null), false)
})

// ── what the app shows ─────────────────────────────────────────────────────────────────────────────────────────

test('on the website every set is listed, untouched; in the app the provider sets are gone', async () => {
  const sets = await everySet()
  leave()
  for (const skill of ALL_SKILLS) assert.equal(openSets(sets[skill]), sets[skill], `${skill}: the website must get the very same list`)
  assert.equal(isOpenSetId('li1'), true)
  inTab({ referrer: APP }, () => {
    for (const skill of ALL_SKILLS) {
      const shown = openSets(sets[skill])
      assert.ok(shown.every(s => !PROVIDER_SET_IDS.includes(s.id) && !looksLikeProviderSet(s)), `${skill}: a provider set is still listed`)
      assert.equal(shown.length, sets[skill].filter(s => !PROVIDER_SET_IDS.includes(s.id)).length)
    }
    assert.equal(openSets(sets.listening).length, 0, 'every Listening set belongs to an exam provider')
    assert.deepEqual(openSets(sets.reading).map(s => s.id), ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'r9', 'r10', 'r11', 'r12', 'r13'])
    assert.deepEqual(openSets(sets.writing).map(s => s.id), ['w1', 'w2', 'w3', 'w4', 'w5'])
    assert.equal(openSets(sets.speaking).length, 13)
    assert.equal(isOpenSetId('li1'), false)
    assert.equal(isOpenSetId('lc17t1p1'), true, 'an id that is not on the list is not hidden by it')
    assert.equal(isOpenSetId('r1'), true)
  })
})

test('the app has no Listening tab, no Duolingo area, no mock tests, and does not borrow the exam name for its own sets', () => {
  inTab({ referrer: APP }, () => {
    assert.deepEqual(openSkills(), ['reading', 'writing', 'speaking'])
    assert.equal(detOpen(), false)
    assert.equal(mockOpen(), false)
    assert.equal(defaultSetLabel(), 'ELLTPulse')
  })
  inTab({ referrer: 'https://www.google.com/' }, () => {
    assert.deepEqual(openSkills(), ALL_SKILLS)
    assert.equal(detOpen(), true)
    assert.equal(mockOpen(), true)
    assert.equal(defaultSetLabel(), 'Oxford ELLT')
  })
})

test('the study plan in the app never names a provider set, a Listening task or a mock test, and every task opens a real set', async () => {
  const sets = await everySet()
  const byId = new Map(Object.entries(sets).flatMap(([skill, list]) => list.map(s => [s.id, skill])))
  let tasks = 0
  for (const period of Object.keys(PERIOD_CONFIG)) {
    const plan = buildPlan(period, '2026-12-28', { play: true })
    assert.equal(plan.length, PERIOD_CONFIG[period].days, 'the plan keeps its length')
    for (const day of plan) {
      assert.ok(!['mock', 'mock_prep'].includes(day.dayType), `${period} day ${day.day}: ${day.dayType} has no place in the app`)
      for (const slot of [day.morning, day.noon, day.evening].filter(Boolean)) {
        assert.ok(slot.tasks.length > 0, `${period} day ${day.day}: a session with nothing in it`)
        assert.ok(slot.duration >= 30 && slot.duration % 15 === 0, `${period} day ${day.day}: odd length ${slot.duration}`)
        assert.ok(!/listen|mock/i.test(`${slot.label} ${slot.type}`), `${period} day ${day.day}: "${slot.label}"`)
        assert.ok(!slot.testId || !PROVIDER_SET_IDS.includes(slot.testId))
        for (const t of slot.tasks) {
          tasks++
          assert.ok(t.skill !== 'listening' && t.skill !== 'mock', `${period} day ${day.day}: a ${t.skill} task`)
          if (t.testId) {
            assert.ok(!PROVIDER_SET_IDS.includes(t.testId), `${period} day ${day.day} names ${t.testId}`)
            assert.equal(byId.get(t.testId), t.skill, `${t.testId} is not a ${t.skill} set`)
          }
        }
      }
    }
  }
  assert.ok(tasks > 200)
})

test('the study plan on the website is the full one: Listening, the IELTS sets and the mock day', () => {
  leave()
  for (const period of Object.keys(PERIOD_CONFIG)) {
    const plan = buildPlan(period, '2026-12-28')
    assert.deepEqual(plan, buildPlan(period, '2026-12-28', { play: false }))
    const tasks = plan.flatMap(d => [d.morning, d.noon, d.evening].filter(Boolean).flatMap(s => s.tasks))
    assert.ok(tasks.some(t => t.skill === 'listening' && t.testId), `${period}: no Listening task`)
    assert.ok(tasks.some(t => t.skill === 'mock'), `${period}: no mock test`)
    assert.ok(plan.some(d => d.dayType === 'mock'), `${period}: no mock day`)
  }
  const week = buildPlan('1_week', '2026-12-28')
  assert.equal(week[0].morning.label, 'Listening · Reading · Vocab', 'the website keeps its wording')
  assert.equal(week[0].morning.tasks[0].testId, 'l1')
})

test('the plan builder follows the page it runs in when it is not told', () => {
  inTab({ referrer: APP }, () => assert.deepEqual(buildPlan('1_week', '2026-12-28'), buildPlan('1_week', '2026-12-28', { play: true })))
  inTab({ referrer: '' }, () => assert.deepEqual(buildPlan('1_week', '2026-12-28'), buildPlan('1_week', '2026-12-28', { play: false })))
})

// ── every screen goes through the filter ────────────────────────────────────────────────────────────────────────

test('every screen that lists or opens a set goes through openSets, and the menu and the routes follow the app rules', () => {
  for (const file of ['ListeningHub', 'ReadingHub', 'WritingHub', 'SpeakingHub']) {
    assert.ok(/openSets\(\[/.test(read(`src/components/Practice/${file}.jsx`)), `${file} lists sets without openSets`)
  }
  const study = read('src/components/StudySession.jsx')
  for (const name of ['ALL_L', 'ALL_R', 'ALL_W', 'ALL_S']) assert.ok(new RegExp(`const ${name} = openSets\\(\\[`).test(study), `StudySession's ${name} is not filtered`)
  assert.ok(/detOpen\(\)/.test(read('src/components/Nav.jsx')) && /mockOpen\(\)/.test(read('src/components/Nav.jsx')), 'the menu must follow detOpen and mockOpen')
  const app = read('src/App.jsx')
  assert.ok(/path="\/mock" element=\{mockOpen\(\)/.test(app), 'the /mock route must follow mockOpen')
  assert.ok(/path="\/det\/:type\?" element=\{!detOpen\(\)/.test(app), 'the /det route must follow detOpen')
  assert.ok(/detOpen\(\)/.test(read('src/components/Progress.jsx')), 'Progress links to the Duolingo area')
  assert.ok(/mockOpen\(\)/.test(read('src/components/Today.jsx')), 'Today links to the mock test')
  // the plan builder must not read the practice data (it is part of the first download)
  assert.ok(!/data\/(listening|reading|writing|speaking)/.test(read('src/data/timetable.js')))
  assert.ok(!/data\/(listening|reading|writing|speaking)/.test(read('src/lib/playContent.js')))
})

test('no file in the Practice area or the plan puts a provider set in front of the app by another road', () => {
  // Any other place that imports the practice data would need the same filter: list the importers so a new one is noticed
  const importers = []
  const walk = dir => {
    for (const f of readdirSync(new URL(dir, root), { withFileTypes: true })) {
      if (f.isDirectory()) walk(`${dir}${f.name}/`)
      else if (/\.(jsx?|mjs)$/.test(f.name) && /from ['"][^'"]*data\/(listening|reading|writing|speaking)['"]/.test(read(`${dir}${f.name}`))) importers.push(`${dir}${f.name}`)
    }
  }
  walk('src/')
  assert.deepEqual(importers.sort(), [
    'src/components/FullMockTest.jsx',        // the mock tests: not shown in the app (detOpen / mockOpen)
    'src/components/Practice/ListeningHub.jsx',
    'src/components/Practice/ReadingHub.jsx',
    'src/components/Practice/SpeakingHub.jsx',
    'src/components/Practice/WritingHub.jsx',
    'src/components/Progress.jsx',             // names for the results a student already has, never a list to open
    'src/components/StudySession.jsx',
  ])
})

test('the flag is listed on the Cookies and storage page as a session item, and the guide says how to see the app view', () => {
  const item = STORAGE_ITEMS.find(i => i.key === PLAY_KEY)
  assert.ok(item, 'list the flag in src/lib/trustData.js')
  assert.equal(item.kind, 'session')
  assert.equal(item.file, 'src/lib/playApp.js')
  const guide = read('docs/PLAY.md')
  assert.ok(guide.includes('?play=1'), 'docs/PLAY.md must say how to see the app view in a browser')
  assert.ok(guide.includes('src/data/providerSets.js'), 'docs/PLAY.md must say where the list is')
})
