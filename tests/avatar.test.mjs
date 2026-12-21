import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BUDDIES, FURS, FACES, GEARS, BACKGROUNDS, PARTS, PART_KEYS, DEFAULT_AVATAR, AVATAR_VERSION,
  readAvatar, avatarOrDefault, sameAvatar, randomAvatar, lockedParts, describeAvatar, resolveAvatar, isUnlocked, levelNeeded,
  UNLOCKABLE, unlocksAt, unlocksBetween, nextUnlock,
} from '../src/lib/avatar.js'
import { LEVEL_NAMES } from '../src/lib/game.js'
import { renderPage } from './helpers/render.mjs'

// ── the lists ────────────────────────────────────────────────────────────────

test('every part has a unique id, a label, and the first choice is free', () => {
  for (const key of PART_KEYS) {
    const list = PARTS[key]
    assert.ok(list.length >= 4, `${key} should offer a real choice`)
    assert.equal(new Set(list.map(p => p.id)).size, list.length, `${key} ids must be unique`)
    for (const p of list) {
      assert.match(p.id, /^[a-z]+$/, `${key}.${p.id}`)
      assert.ok(typeof p.label === 'string' && p.label.length > 0, `${key}.${p.id} needs a label`)
    }
    assert.equal(levelNeeded(list[0]), 1, `${key}: the first choice must be free`)
  }
})

test('colours are real hex colours and every fur has a darker outline', () => {
  const lum = hex => { const n = parseInt(hex.slice(1), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) }
  for (const f of FURS) {
    assert.match(f.main, /^#[0-9a-f]{6}$/i, f.id)
    assert.match(f.dark, /^#[0-9a-f]{6}$/i, f.id)
    assert.ok(lum(f.dark) < lum(f.main), `${f.id}: the outline must be darker than the fur`)
  }
  for (const b of BACKGROUNDS) assert.match(b.color, /^#[0-9a-f]{6}$/i, b.id)
})

test('unlock levels are real levels, and the default buddy needs no unlocking', () => {
  for (const key of PART_KEYS) for (const p of PARTS[key]) {
    assert.ok(levelNeeded(p) >= 1 && levelNeeded(p) <= LEVEL_NAMES.length, `${key}.${p.id} asks for a level that does not exist`)
  }
  for (const key of PART_KEYS) assert.equal(isUnlocked(PARTS[key].find(p => p.id === DEFAULT_AVATAR[key]), 1), true, key)
  assert.ok(GEARS.some(g => levelNeeded(g) > 1) && FURS.some(f => levelNeeded(f) > 1), 'something is left to unlock')
})

test('the default buddy is made of known parts and is frozen', () => {
  assert.equal(DEFAULT_AVATAR.v, AVATAR_VERSION)
  for (const key of PART_KEYS) assert.ok(PARTS[key].some(p => p.id === DEFAULT_AVATAR[key]), key)
  assert.ok(Object.isFrozen(DEFAULT_AVATAR))
})

// ── reading what an account says ─────────────────────────────────────────────

test('a saved buddy is read back exactly', () => {
  const saved = { v: 1, buddy: 'cat', fur: 'teal', face: 'grin', gear: 'glasses', bg: 'sun' }
  assert.deepEqual(readAvatar(saved), saved)
})

test('nothing saved, or something that is not a buddy, reads as null so the default can be used', () => {
  for (const raw of [undefined, null, 0, 1, 'husky', true, [], ['cat'], () => {}]) assert.equal(readAvatar(raw), null, String(raw))
  assert.equal(readAvatar({ v: 2, buddy: 'cat' }), null, 'a newer format is not guessed at')
  assert.deepEqual(avatarOrDefault(null), { ...DEFAULT_AVATAR })
})

test('unknown or hostile values never get through: each part falls back on its own', () => {
  const read = readAvatar({
    v: 1, buddy: '<script>alert(1)</script>', fur: { main: 'red' }, face: 'grin', gear: '__proto__', bg: 'url(javascript:alert(1))',
    extra: 'ignored', constructor: 'x',
  })
  assert.deepEqual(read, { v: 1, buddy: DEFAULT_AVATAR.buddy, fur: DEFAULT_AVATAR.fur, face: 'grin', gear: DEFAULT_AVATAR.gear, bg: DEFAULT_AVATAR.bg })
  assert.deepEqual(Object.keys(read).sort(), ['bg', 'buddy', 'face', 'fur', 'gear', 'v'])
  // ids that name things every object has must not be mistaken for parts
  for (const id of ['toString', 'constructor', 'hasOwnProperty', '__proto__', 'length']) {
    assert.equal(readAvatar({ buddy: id }).buddy, DEFAULT_AVATAR.buddy, id)
  }
})

test('reading does not change what was passed in, and returns a new object each time', () => {
  const saved = Object.freeze({ v: 1, buddy: 'bear' })
  const a = readAvatar(saved), b = readAvatar(saved)
  assert.notEqual(a, b)
  assert.equal(a.buddy, 'bear')
  assert.equal(a.fur, DEFAULT_AVATAR.fur)
})

test('sameAvatar compares the picture, not the object', () => {
  assert.equal(sameAvatar({ ...DEFAULT_AVATAR }, DEFAULT_AVATAR), true)
  assert.equal(sameAvatar({ ...DEFAULT_AVATAR, gear: 'crown' }, DEFAULT_AVATAR), false)
  assert.equal(sameAvatar(null, DEFAULT_AVATAR), false)
})

// ── levels ───────────────────────────────────────────────────────────────────

test('parts unlock at their level and not before', () => {
  const crown = GEARS.find(g => g.id === 'crown'), cap = GEARS.find(g => g.id === 'gradcap')
  assert.equal(isUnlocked(crown, 5), false)
  assert.equal(isUnlocked(crown, levelNeeded(crown)), true)
  assert.equal(isUnlocked(cap, 2), false)
  assert.equal(isUnlocked(cap, 3), true)
  assert.equal(isUnlocked(GEARS[0], 1), true)
  assert.equal(isUnlocked(crown, NaN), false, 'a broken level counts as level 1')
})

test('lockedParts lists what a buddy uses that its owner has not unlocked yet', () => {
  const fancy = { v: 1, buddy: 'husky', fur: 'gold', face: 'wink', gear: 'crown', bg: 'lime' }
  assert.deepEqual(lockedParts(fancy, 1).map(p => `${p.key}:${p.id}:${p.level}`), ['fur:gold:5', 'gear:crown:6'])
  assert.deepEqual(lockedParts(fancy, 5).map(p => p.key), ['gear'])
  assert.deepEqual(lockedParts(fancy, 6), [])
  assert.deepEqual(lockedParts(null, 1), [])
})

test('a random buddy only uses parts that are unlocked at that level', () => {
  const seq = n => { let i = 0; return () => ((i++ * 0.37 + n * 0.11) % 1) }
  for (const level of [1, 2, 3, 5, 6, 10]) {
    for (let n = 0; n < 60; n++) {
      const a = randomAvatar(level, seq(n))
      assert.deepEqual(lockedParts(a, level), [], `level ${level}`)
      assert.deepEqual(readAvatar(a), a, 'a random buddy is a valid buddy')
    }
  }
})

test('the random buddy can reach every free part, and never reaches a locked one at level 1', () => {
  const seen = { buddy: new Set(), fur: new Set(), face: new Set(), gear: new Set(), bg: new Set() }
  for (let i = 0; i < 400; i++) {
    const a = randomAvatar(1, () => i / 400)
    for (const k of PART_KEYS) seen[k].add(a[k])
    assert.ok(a.fur !== 'gold' && a.gear !== 'crown' && a.gear !== 'gradcap')
  }
  for (const k of PART_KEYS) {
    const free = PARTS[k].filter(p => levelNeeded(p) === 1).map(p => p.id)
    assert.deepEqual([...seen[k]].sort(), free.sort(), k)
  }
})

test('random does not break on odd random numbers', () => {
  for (const bad of [() => 1, () => 0, () => -1, () => NaN, () => undefined, () => 7]) {
    const a = randomAvatar(1, bad)
    assert.deepEqual(readAvatar(a), a)
  }
})

// ── words and colours for the drawing ────────────────────────────────────────

test('the description names the fur, the buddy and the gear', () => {
  assert.equal(describeAvatar({ buddy: 'husky', fur: 'blue', gear: 'glasses' }), 'blue husky wearing glasses')
  assert.equal(describeAvatar({ buddy: 'bunny', fur: 'amber', gear: 'none' }), 'orange bunny')
  assert.equal(describeAvatar({ buddy: 'cat', fur: 'pink', gear: 'gradcap' }), 'pink cat wearing a graduation cap')
  assert.equal(describeAvatar(null), describeAvatar(DEFAULT_AVATAR))
})

test('resolving a buddy looks colours up in the lists, whatever the saved value says', () => {
  const r = resolveAvatar({ buddy: 'bear', fur: 'purple', bg: 'sky', furColors: 'evil', bgColor: 'evil' })
  assert.equal(r.furColors.main, FURS.find(f => f.id === 'purple').main)
  assert.equal(r.bgColor, BACKGROUNDS.find(b => b.id === 'sky').color)
  assert.equal(resolveAvatar(undefined).buddy, DEFAULT_AVATAR.buddy)
  assert.ok(BUDDIES.some(b => b.id === r.buddy) && FACES.some(f => f.id === r.face))
})

// ── every level gives something ──────────────────────────────────────────────

test('every level from 2 up to the last one opens something for the buddy, and level 1 opens nothing', () => {
  assert.equal(unlocksAt(1).length, 0, 'level 1 is where everyone starts')
  for (let level = 2; level <= LEVEL_NAMES.length; level++) {
    assert.ok(unlocksAt(level).length >= 1, `level ${level} (${LEVEL_NAMES[level - 1]}) opens nothing yet`)
  }
  assert.equal(unlocksAt(LEVEL_NAMES.length + 1).length, 0, 'there is no level past the last')
})

test('the unlock list holds exactly the parts that need a level, in level order, with words for each', () => {
  const real = []
  for (const key of PART_KEYS) for (const p of PARTS[key]) if (levelNeeded(p) > 1) real.push(`${key}:${p.id}:${levelNeeded(p)}`)
  assert.deepEqual(UNLOCKABLE.map(u => `${u.key}:${u.id}:${u.level}`).sort(), real.sort())
  for (let i = 1; i < UNLOCKABLE.length; i++) assert.ok(UNLOCKABLE[i - 1].level <= UNLOCKABLE[i].level, 'lowest level first')
  for (const u of UNLOCKABLE) {
    assert.ok(u.label.length > 2 && u.name.length > 2, `${u.key}.${u.id}`)
    assert.ok(PARTS[u.key].some(p => p.id === u.id))
  }
})

test('what a level opens, what a jump opens, and what is next', () => {
  assert.deepEqual(unlocksAt(4).map(u => u.id), ['cape'])
  assert.deepEqual(unlocksBetween(1, 3).map(u => u.id), ['explorer', 'gradcap'])
  assert.deepEqual(unlocksBetween(3, 3), [], 'no jump, nothing new')
  assert.deepEqual(unlocksBetween(5, 3), [], 'going down opens nothing')
  assert.equal(unlocksBetween(1, 99).length, UNLOCKABLE.length)
  assert.equal(nextUnlock(1).level, 2)
  assert.equal(nextUnlock(5).id, 'crown')
  assert.equal(nextUnlock(LEVEL_NAMES.length), null, 'everything is open at the top')
  assert.equal(nextUnlock(NaN).level, 2, 'a broken level counts as level 1')
  assert.equal(nextUnlock(2).level > 2, true)
})

test('every unlock has a name a student can use in a sentence', () => {
  const byId = Object.fromEntries(UNLOCKABLE.map(u => [u.id, u.name]))
  assert.equal(byId.gold, 'Gold fur', 'a fur says it is fur')
  assert.equal(byId.galaxy, 'Starry night background', 'a background says it is a background')
  assert.equal(byId.cape, 'Super learner cape')
  assert.equal(byId.halo, 'Golden halo')
})

test('gear that needs a level can be described for a screen reader', () => {
  assert.equal(describeAvatar({ buddy: 'cat', fur: 'slate', gear: 'cape' }), 'grey cat wearing a super learner cape')
  assert.equal(describeAvatar({ buddy: 'husky', fur: 'blue', gear: 'halo' }), 'blue husky wearing a golden halo')
  for (const g of GEARS.slice(1)) assert.ok(g.phrase.length > 2, g.id)
})

test('a new part is on the list but is not handed out before its level', () => {
  for (const u of UNLOCKABLE) {
    const part = PARTS[u.key].find(p => p.id === u.id)
    assert.equal(isUnlocked(part, u.level - 1), false, `${u.id} one level early`)
    assert.equal(isUnlocked(part, u.level), true, `${u.id} on its level`)
    const wearing = { ...DEFAULT_AVATAR, [u.key]: u.id }
    assert.deepEqual(lockedParts(wearing, u.level - 1).map(p => p.id), [u.id])
    assert.deepEqual(lockedParts(wearing, u.level), [])
  }
})

// ── every part really is drawn ───────────────────────────────────────────────

const draw = async avatar => renderPage('src/components/Avatar.jsx', { props: { avatar, size: 64 } })

test('every gear and every background changes the picture, so a part cannot be listed without a drawing', async () => {
  const plain = await draw({ ...DEFAULT_AVATAR })
  for (const buddy of BUDDIES) {
    const bare = await draw({ ...DEFAULT_AVATAR, buddy: buddy.id })
    for (const g of GEARS.slice(1)) assert.notEqual(await draw({ ...DEFAULT_AVATAR, buddy: buddy.id, gear: g.id }), bare, `${buddy.id} + ${g.id}`)
  }
  for (const b of BACKGROUNDS.filter(b => b.id !== DEFAULT_AVATAR.bg)) assert.notEqual(await draw({ ...DEFAULT_AVATAR, bg: b.id }), plain, b.id)
  assert.notEqual(await draw({ ...DEFAULT_AVATAR, bg: 'galaxy' }), await draw({ ...DEFAULT_AVATAR, bg: 'midnight' }), 'the starry night is more than a colour')
})

test('drawings use no ids, gradients, filters or images, so any number of buddies can share a page', async () => {
  for (const g of GEARS) for (const bg of ['lime', 'galaxy']) {
    const svg = await draw({ ...DEFAULT_AVATAR, buddy: 'bunny', gear: g.id, bg })
    assert.doesNotMatch(svg, /\sid=|url\(|<(linearGradient|radialGradient|filter|image|mask|clipPath|use|foreignObject|script)\b/i, `${g.id} on ${bg}`)
  }
})
