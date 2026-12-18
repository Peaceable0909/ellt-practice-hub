// The ad before a new unit (docs/ADS.md). Off unless the owner says yes.
//
// A student who is about to start a new unit sees one short message first: a picture, a video or a few lines the owner chose,
// clearly marked "Advertisement", with a countdown. There is no ad network and no script from anyone else. The owner writes the
// message in the hosting settings (ADS_ENABLED and AD_*), the server hands it to signed-in students (api/unlock.js, `status`), and
// the page shows it (src/components/learn/AdBreak.jsx).
//
// Pure code, shared by the server (adConfig reads process.env) and the browser (adsFrom checks what the server sent), the same way
// access.js is. Like the paywall it is a soft gate that keeps honest students honest, and it fails open: a message that cannot
// load never traps a student.

import { cleanText, httpsUrl, imageUrl } from '../sponsor.js'

export const AD_LIMITS = Object.freeze({ title: 80, text: 240, sponsor: 40, alt: 160 })
export const AD_SECONDS = Object.freeze({ min: 3, max: 30, fallback: 8 })

/** What students see when ads are on and the owner has not set a message of their own: a plain invitation to share the site. */
export const HOUSE_AD = Object.freeze({
  title: 'Know someone preparing for an English exam?',
  text: 'Tell them about ELLTPulse. It is free: short lessons, practice tests and a new Daily 5 every day.',
})

const clean = v => String(v ?? '').trim()

/** The wait in seconds: a whole number from 3 to 30. Anything else is the default (8) when it is not a number, or the nearest end. */
export function clampSeconds(value) {
  const raw = clean(value)
  const n = raw === '' ? NaN : Number(raw)
  if (!Number.isFinite(n)) return AD_SECONDS.fallback
  return Math.min(AD_SECONDS.max, Math.max(AD_SECONDS.min, Math.round(n)))
}

/**
 * One ad as students are shown it, or null when there is nothing to show. Used on both sides: the server cleans what the owner
 * typed, and the browser cleans what the server sent, so a page never trusts a web address it has not checked.
 *   { seconds, sponsor, title, text, alt, image, video, link, house }
 * image and video are an https address or a file of this site ("/promo/unit.jpg"); link is https only.
 */
export function cleanAd(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const ad = {
    seconds: clampSeconds(raw.seconds),
    sponsor: cleanText(raw.sponsor, AD_LIMITS.sponsor),
    title: cleanText(raw.title, AD_LIMITS.title),
    text: cleanText(raw.text, AD_LIMITS.text),
    alt: cleanText(raw.alt, AD_LIMITS.alt),
    image: imageUrl(raw.image),
    video: imageUrl(raw.video),
    link: httpsUrl(raw.link),
    house: raw.house === true,
  }
  if (!ad.image && !ad.video && !ad.title && !ad.text) return null
  return ad
}

/** What the browser makes of the server's `ads` field: an ad to show, or null (no ads). */
export const adsFrom = cleanAd

/**
 * What the server knows about ads, read from its environment (pass `process.env`).
 *
 *   ADS_ENABLED     the switch: "true" turns the ad on (nothing else does)
 *   AD_IMAGE_URL    a picture: an https address, or a file of this site such as /promo/unit.jpg
 *   AD_VIDEO_URL    a short video (mp4 or webm), same kinds of address; AD_IMAGE_URL then becomes its cover picture
 *   AD_TITLE        a headline (80 characters at most)
 *   AD_TEXT         a line or two under it (240 at most)
 *   AD_LINK_URL     where a tap on the ad goes (https only)
 *   AD_SPONSOR      who the ad is from (40 at most)
 *   AD_ALT          what the picture shows, for students who cannot see it (160 at most)
 *   AD_SECONDS      how long to watch, 3 to 30 (default 8)
 *
 * Returns { enabled, custom, ad, seconds, switchedOn, problems }:
 *   enabled   ads are on
 *   custom    the owner set a message of their own (otherwise the built-in ELLTPulse message is used)
 *   ad        what students see, or null while ads are off
 *   problems  plain-language things to fix, for the mentor's setup screen
 */
export function adConfig(env = {}) {
  const problems = []
  const rawSwitch = clean(env.ADS_ENABLED)
  const on = /^(true|1|on|yes)$/i.test(rawSwitch)
  if (rawSwitch && !on && !/^(false|0|off|no)$/i.test(rawSwitch)) problems.push(`ADS_ENABLED "${rawSwitch.slice(0, 12)}" is not true or false, so ads stay off.`)

  const address = (name, check, what) => {
    const raw = clean(env[name])
    if (!raw) return null
    const ok = check(raw)
    if (!ok) problems.push(`${name} is not ${what}, so it is ignored.`)
    return ok
  }
  const words = (name, max) => {
    const raw = clean(env[name])
    if (!raw) return ''
    if (cleanText(raw, 100000).length > max) problems.push(`${name} is longer than ${max} characters, so the end is cut off.`)
    return cleanText(raw, max)
  }

  const image = address('AD_IMAGE_URL', imageUrl, 'an https address or a file of this site such as /promo/unit.jpg')
  const video = address('AD_VIDEO_URL', imageUrl, 'an https address or a file of this site such as /promo/unit.mp4')
  const link = address('AD_LINK_URL', httpsUrl, 'a full https address')
  const title = words('AD_TITLE', AD_LIMITS.title)
  const text = words('AD_TEXT', AD_LIMITS.text)
  const sponsor = words('AD_SPONSOR', AD_LIMITS.sponsor)
  const alt = words('AD_ALT', AD_LIMITS.alt)

  const rawSeconds = clean(env.AD_SECONDS)
  const seconds = clampSeconds(rawSeconds)
  if (rawSeconds && !(Number.isFinite(Number(rawSeconds)) && Math.round(Number(rawSeconds)) === seconds)) {
    problems.push(Number.isFinite(Number(rawSeconds))
      ? `AD_SECONDS ${rawSeconds.slice(0, 8)} is outside ${AD_SECONDS.min} to ${AD_SECONDS.max}, so ${seconds} is used.`
      : `AD_SECONDS "${rawSeconds.slice(0, 8)}" is not a number, so ${AD_SECONDS.fallback} is used.`)
  }

  const custom = cleanAd({ seconds, sponsor, title, text, alt, image, video, link })
  if (!custom && (link || sponsor || alt)) problems.push('AD_LINK_URL, AD_SPONSOR and AD_ALT only work with a picture, video or words of your own (AD_IMAGE_URL, AD_VIDEO_URL, AD_TITLE or AD_TEXT).')
  if (custom && (custom.image || custom.video) && !custom.alt) problems.push('Add AD_ALT, a few words that say what the picture or video shows, for students who use a screen reader.')

  const ad = custom || cleanAd({ ...HOUSE_AD, seconds, house: true })
  return { enabled: on, custom: !!custom, ad: on ? ad : null, seconds, switchedOn: on, problems }
}
