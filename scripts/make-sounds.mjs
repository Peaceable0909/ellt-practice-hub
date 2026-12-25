#!/usr/bin/env node
// Makes the sound files in src/lib/sound/files/ from the original recordings listed in src/lib/sound/sources.js.
//
//   node scripts/make-sounds.mjs --from <directory> [--only correct,wrong] [--dry]
//
// <directory> holds one folder per pack (the `folder` names in sources.js), each with the pack unpacked inside. For each sound it
//   1. cuts the part to keep, takes out any low thump (highpass), and fades the start and end so the cut does not click,
//   2. measures how loud that is and works out the gain that gives the loudness set for the sound (`lufs`, as heard through the player:
//      the player's master level is taken into account),
//   3. writes a small mono mp3 with that gain (no tags: nothing in it but sound), then decodes the mp3 it wrote and measures it again, so what is
//      checked is the real file.
// It needs ffmpeg. It stops with an error if a file ends up more than 0.7 LU away from its target. Nothing is downloaded: the packs are
// public domain (CC0), see docs/GAME.md ("The sound files") for where to get them.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SOUND_PACKS, SOUND_FILES } from '../src/lib/sound/sources.js'
import { MASTER_GAIN } from '../src/lib/sound/engine.js'

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../src/lib/sound/files')
const RATE = 44100
const TOLERANCE = 0.7                                    // LU
const MASTER_DB = 20 * Math.log10(MASTER_GAIN)           // the player turns everything down by this much (a little under 1 dB)
const KNEE_DB = 20 * Math.log10(0.6 / MASTER_GAIN)       // peaks above this reach the soft limiter in engine.js and get rounded
const LIMIT = 10 ** ((KNEE_DB - 0.1) / 20)               // the limit used here, a hair under it

function arg(name) {
  const i = process.argv.indexOf(`--${name}`)
  return i === -1 ? null : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true)
}

function ffmpeg(args) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 })
  if (r.error) throw new Error(`ffmpeg could not start: ${r.error.message}`)
  if (r.status !== 0) throw new Error(`ffmpeg failed (${args.slice(-1)[0]}):\n${r.stderr.split('\n').slice(-8).join('\n')}`)
  return r.stderr
}

/** Integrated loudness (LUFS) and true peak (dBFS) of a file as it is heard, with a second and a half of silence after it (silence is not counted), as in docs/GAME.md. */
function measure(path) {
  // The files are mono and the browser plays a mono sound on both speakers at full level, so it is measured that way: the same sound in the left
  // and the right channel, which a loudness meter counts 3 LU louder than the mono file on its own.
  const log = ffmpeg(['-i', path, '-af', 'pan=stereo|c0=c0|c1=c0,apad=whole_dur=1.5,ebur128=peak=true', '-f', 'null', '-'])
  const last = re => { const all = [...log.matchAll(re)]; return all.length ? parseFloat(all[all.length - 1][1]) : NaN }
  return { lufs: last(/^\s+I:\s+(-?[\d.]+) LUFS/gm), peak: last(/^\s+Peak:\s+(-?[\d.]+) dBFS/gm) }
}

function seconds(path) {
  const log = ffmpeg(['-i', path, '-f', 'null', '-'])
  const m = [...log.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].pop()
  return m ? (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]) : NaN
}

const from = arg('from')
if (!from || from === true) {
  console.error('usage: node scripts/make-sounds.mjs --from <directory with the downloaded packs> [--only correct,wrong] [--dry]')
  process.exit(2)
}
const only = typeof arg('only') === 'string' ? arg('only').split(',') : null
const dry = !!arg('dry')
const names = Object.keys(SOUND_FILES).filter(n => !only || only.includes(n))
if (only) for (const n of only) if (!SOUND_FILES[n]) { console.error(`unknown sound: ${n}`); process.exit(2) }

const work = mkdtempSync(join(tmpdir(), 'ellt-sounds-'))
mkdirSync(OUT, { recursive: true })
const rows = []
let failed = false
try {
  for (const name of names) {
    const s = SOUND_FILES[name]
    const pack = SOUND_PACKS[s.pack]
    const source = resolve(from, pack.folder, s.original)
    if (!existsSync(source)) throw new Error(`${name}: the original is missing: ${source}\n  Download "${pack.name}" (${pack.download}) and unpack it into ${join(from, pack.folder)}`)

    const cut = join(work, `${name}-cut.wav`)
    const chain = [
      s.highpass ? `highpass=f=${s.highpass}` : null,
      `afade=t=in:st=0:d=${s.fadeIn}`,
      `afade=t=out:st=${(s.length - s.fadeOut).toFixed(3)}:d=${s.fadeOut}`,
    ].filter(Boolean).join(',')
    ffmpeg(['-ss', String(s.start), '-t', String(s.length), '-i', source, '-af', chain, '-ac', '1', '-ar', String(RATE), '-c:a', 'pcm_f32le', cut])

    const before = measure(cut)
    const wanted = s.lufs - MASTER_DB                                  // the loudness the file itself needs, so that it is s.lufs after the master level
    // A sharp first note can need more gain than its peak allows: a soft limiter keeps the peaks under the level where the player's own limiter
    // starts (engine.js), and the gain is nudged until the finished mp3 measures right.
    const target = join(OUT, s.file)
    const encode = gain => ffmpeg(['-i', cut, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=${LIMIT.toFixed(3)}:attack=2:release=80:level=disabled`, '-ac', '1', '-ar', String(RATE), '-c:a', 'libmp3lame', '-q:a', '2', '-map_metadata', '-1', '-id3v2_version', '0', '-fflags', '+bitexact', '-flags:a', '+bitexact', target])
    let gain = wanted - before.lufs
    let check = { lufs: wanted, peak: before.peak + gain }
    if (!dry) {
      for (let pass = 0; pass < 5; pass++) {
        encode(gain)
        check = measure(target)
        const miss = wanted - check.lufs
        if (Math.abs(miss) < 0.15) break
        gain += miss
      }
    }
    const heard = check.lufs + MASTER_DB
    const off = heard - s.lufs
    if (!(Math.abs(off) <= TOLERANCE)) failed = true
    rows.push({
      sound: name, file: s.file, bytes: dry ? 0 : statSync(target).size, seconds: dry ? s.length : +seconds(target).toFixed(2),
      target: s.lufs, heard: +heard.toFixed(1), off: +off.toFixed(2), gain: +gain.toFixed(1), peak: +(check.peak).toFixed(1),
      limiter: check.peak > KNEE_DB + 0.2 ? 'rounds peaks' : 'untouched',
    })
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}
console.table(rows)
if (failed) { console.error(`\nA file is more than ${TOLERANCE} LU from its target. Move its start or length in src/lib/sound/sources.js and run again.`); process.exit(1) }
