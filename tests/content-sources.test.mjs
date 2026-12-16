import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

// content-sources/ holds openly licensed material for building practice content. These checks keep the
// licence records honest: every file is listed with its source and checksum, nothing carries a
// non-commercial licence, and the filters that kept agency stories and unreviewed licences out still hold.
const DIR = fileURLToPath(new URL('../content-sources/', import.meta.url))
const manifest = JSON.parse(readFileSync(join(DIR, 'SOURCES.json'), 'utf8'))
const json = rel => JSON.parse(readFileSync(join(DIR, rel), 'utf8'))
const sha256 = path => createHash('sha256').update(readFileSync(path)).digest('hex')

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

test('every file in SOURCES.json exists and matches its checksum', () => {
  assert.ok(manifest.sources.length >= 4)
  for (const s of manifest.sources) {
    assert.ok(s.files.length > 0, `${s.id} lists no files`)
    for (const f of s.files) {
      const path = join(DIR, f.path)
      assert.equal(statSync(path).size, f.bytes, `${f.path} changed size`)
      assert.equal(sha256(path), f.sha256, `${f.path} changed`)
    }
  }
})

test('every file in content-sources/ is listed in SOURCES.json', () => {
  const listed = new Set(manifest.sources.flatMap(s => s.files.map(f => f.path)))
  const own = new Set(['README.md', 'CREDITS.md', 'SOURCES.json'])
  const unlisted = walk(DIR).map(p => relative(DIR, p).split(sep).join('/')).filter(p => !listed.has(p) && !own.has(p))
  assert.deepEqual(unlisted, [])
})

test('every source names its licence, terms, origin, retrieval date and credit line', () => {
  for (const s of manifest.sources) {
    for (const key of ['name', 'licence', 'licence_url', 'source_url', 'credit', 'retrieved']) assert.ok(s[key], `${s.id} is missing ${key}`)
    assert.match(s.retrieved, /^\d{4}-\d{2}-\d{2}$/)
  }
})

test('no source uses a non-commercial or no-derivatives licence', () => {
  for (const s of manifest.sources) assert.doesNotMatch(s.licence, /\bN[CD]\b|non-?commercial|no-?deriv/i, s.id)
})

test('CREDITS.md has a section for every source', () => {
  const credits = readFileSync(join(DIR, 'CREDITS.md'), 'utf8')
  for (const needle of ['VOA Learning English', 'OneStopEnglish', 'Browne, C., Culligan, B.', 'CEFR-J Wordlist Version 1.6', 'Tatoeba']) assert.ok(credits.includes(needle), needle)
})

test('VOA articles carry no wire-agency material and keep their credit', () => {
  const { articles } = json('voa-learning-english/articles.json')
  assert.ok(articles.length > 0)
  const agency = /Associated Press|Reuters|Agence France|\bAFP\b|\(AP\)|\bAP\b/
  for (const a of articles) {
    assert.doesNotMatch(a.paragraphs.join(' ') + ' ' + a.credit, agency, a.url)
    assert.ok(a.url.startsWith('https://learningenglish.voanews.com/'), a.url)
    assert.ok(a.paragraphs.length > 0 && a.words > 0, a.url)
    if (a.audio.file) assert.ok(a.audio.sha256 && a.audio.bytes > 0, a.url)
  }
})

test('OneStopEnglish has three clean levels for every article', () => {
  const { articles, licence } = json('onestopenglish/onestopenglish.json')
  assert.equal(licence, 'CC BY-SA 4.0')
  assert.equal(articles.length, 189)
  const damage = /[ÕÒÔÐÛ¬ﬁﬂﬀﬃﬄ]|[\u0000-\u0008\u000b-\u001f]/
  for (const a of articles) {
    for (const level of ['ele', 'int', 'adv']) {
      const { paragraphs, words } = a.levels[level]
      assert.ok(paragraphs.length > 0 && words > 100, `${a.id} ${level}`)
      assert.doesNotMatch(paragraphs.join('\n'), damage, `${a.id} ${level}`)
    }
  }
})

test('Tatoeba clips are CC BY 4.0 recordings with a known sentence licence', () => {
  const { clips } = json('tatoeba/clips.json')
  assert.ok(clips.length > 100)
  for (const c of clips) {
    assert.equal(c.audio_licence, 'CC BY 4.0', c.sentence_id)
    assert.ok(['CC BY 2.0 FR', 'CC0 1.0'].includes(c.text_licence), c.sentence_id)
    assert.ok(c.audio_speaker && c.sentence_author, c.sentence_id)
    assert.ok(c.duration_seconds > 0 && c.duration_seconds <= 15, c.sentence_id)
  }
})
