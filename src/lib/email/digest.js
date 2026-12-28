// The owner's morning summary, as a pure function: data in, { subject, html, text } out. Nothing here sends anything or reads anything
// (api/admin-jobs.js builds the data with digestData() from src/lib/adminInsights.js and hands the result to the mailer).
//
// House style, kept by tests/adminDigest.test.mjs and tests/emailStyle.test.mjs: plain wording, no emojis, no exclamation marks in the
// subject, only facts we really have, every piece of text that came from a person goes through esc(), and a person is named by first
// name only: an email address never appears, because email is not a private place. Times are UTC, and the email says so.
import { BRAND, FONT, cleanOrigin, esc, firstName } from './brand.js'
import { button, callout, heading, layout, para, stats } from './layout.js'
import { countOf, longDay } from './when.js'

const whole = v => Math.max(0, Math.floor(Number(v) || 0))
const people = n => countOf(n, 'person', 'people')

const linkStyle = `color:${BRAND.blue};font-weight:700;text-decoration:underline;`
const a = (href, label) => `<a href="${esc(href)}" target="_blank" style="${linkStyle}">${esc(label)}</a>`
const line = html => `<div style="margin:0 0 8px;font-family:${FONT};font-size:15px;line-height:23px;color:${BRAND.ink};">${html}</div>`
const sectionLabel = text => `<div style="margin:8px 0 8px;font-family:${FONT};font-size:12px;line-height:16px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:${BRAND.muted};">${esc(text)}</div>`

/** '07:00 UTC on Monday 28 December', or '' when the time is not a time. */
export function whenText(iso) {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const d = new Date(t)
  const hh = String(d.getUTCHours()).padStart(2, '0')
  const mm = String(d.getUTCMinutes()).padStart(2, '0')
  return `${hh}:${mm} UTC on ${longDay(d.toISOString().slice(0, 10))}`
}

const inDays = n => (n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`)

/** How a new person is described: when they joined, and whether they have started. */
function newPersonWords(p, today) {
  const when = String(p.joinedAt || '').slice(0, 10) === today ? 'today' : 'yesterday'
  const how = !p.confirmed ? ', but has not confirmed the email address yet' : p.practised ? ' and has already practised' : ' and has not started yet'
  return { name: firstName(p.name), text: `joined ${when}${how}` }
}

/**
 * data       digestData() of the overview
 * scheduled  the emails written ahead of time that matter today: [{ subject, at, status: 'pending'|'sending'|'done'|'missed', people, sent, note }]
 * name       the owner's name (first name is used)
 * offUrl     the signed link that stops the morning summary ('' when links cannot be signed)
 * origin     the site's address, for the links
 */
export function digestEmail({ name = '', data = {}, scheduled = [], origin = '', offUrl = '', test = false } = {}) {
  const site = cleanOrigin(origin)
  const to = path => (site ? `${site}${path}` : '')
  const first = firstName(name)
  const y = data.yesterday || {}
  const week = data.week || {}
  const look = data.look || {}
  const recent = Array.isArray(data.recent) ? data.recent : []
  const exams = Array.isArray(data.examSoon) ? data.examSoon : []
  const upcoming = (Array.isArray(scheduled) ? scheduled : []).slice(0, 6)
  const day = longDay(y.day)
  const newN = whole(y.signups), activeN = whole(y.active), triesN = whole(y.attempts)

  const subject = `${test ? '[Test] ' : ''}ELLTPulse this morning: ${countOf(newN, 'new person', 'new people')}, ${activeN} practised`
  const heads = first === 'there' ? 'Good morning' : `Good morning, ${first}`
  const intro = `Here is how ELLTPulse did yesterday${day ? `, ${day}` : ''}. Times in this email are UTC.`
  const weekLine = `Over the last 7 days: ${countOf(whole(week.signups), 'new person', 'new people')}, ${people(whole(week.active))} practised, ${countOf(whole(week.attempts), 'lesson or test', 'lessons and tests')} done. ${countOf(whole(data.learners), 'person has', 'people have')} an account.`

  // new people
  const shown = recent.slice(0, 8).map(p => newPersonWords(p, data.day))
  const moreNew = Math.max(0, recent.length - shown.length)
  const newHtml = shown.length
    ? shown.map(p => line(`<b>${esc(p.name)}</b> ${esc(p.text)}.`)).join('') + (moreNew ? line(esc(`And ${countOf(moreNew, 'more person', 'more people')}.`)) : '')
    : line('Nobody new joined yesterday.')

  // who may need a nudge
  const nudges = [
    { n: whole(look.notStarted), words: n => `${countOf(n, 'person signed', 'people signed')} up but ${n === 1 ? 'has' : 'have'} not started`, see: '/admin/users?filter=notstarted', write: '/admin/email?audience=notstarted' },
    { n: whole(look.quiet), words: n => `${countOf(n, 'person has', 'people have')} gone quiet (no practice for 7 days or more)`, see: '/admin/users?filter=quiet', write: '/admin/email?audience=quiet' },
    { n: whole(look.unconfirmed), words: n => `${countOf(n, 'person has', 'people have')} not confirmed their email address`, see: '/admin/users?filter=unconfirmed', write: '' },
  ].filter(x => x.n > 0)
  const nudgeHtml = nudges.length
    ? nudges.map(x => line(`<b>${esc(x.words(x.n))}.</b>${site ? ` ${a(to(x.see), 'See who')}${x.write ? ` &nbsp;·&nbsp; ${a(to(x.write), 'Write to them')}` : ''}` : ''}`)).join('')
    : line('Nobody needs a nudge right now.')

  // exams this week
  const examWords = exams.slice(0, 8).map(p => `${firstName(p.name)} (${inDays(whole(p.days))})`)
  const examHtml = exams.length
    ? line(`${esc(examWords.join(', '))}${exams.length > 8 ? esc(` and ${exams.length - 8} more`) : ''}.${site ? ` ${a(to('/admin/email?audience=exam7'), 'Send a good-luck note')}` : ''}`)
    : ''

  // emails written ahead of time
  const aheadLines = upcoming.map(s => {
    const title = `"${String(s.subject || '').slice(0, 80)}"`
    if (s.status === 'done') return `${title} went out to ${people(whole(s.sent))}.`
    if (s.status === 'missed') return `${title} did not go out${s.note ? ` (${s.note})` : ''}. Open the Email screen to write it again.`
    if (s.status === 'sending') return `${title} is going out now: ${whole(s.sent)} of ${whole(s.people)} so far.`
    return `${title} goes out at ${whenText(s.at)} to ${people(whole(s.people))}.`
  })
  const aheadHtml = aheadLines.map(t => line(esc(t))).join('')

  const reason = 'You are getting this because your address is on the ELLTPulse admin list.'
  const stop = offUrl ? `<a href="${esc(offUrl)}" target="_blank" style="color:${BRAND.muted};text-decoration:underline;">Stop the morning summary</a>` : 'To stop it, open the Email screen in the Admin area.'
  const footer = `${esc(reason)}<br>${stop}`

  const body = `${heading(heads)}
${para(esc(intro), { color: BRAND.muted, bottom: 18 })}
${stats([
    { value: newN, label: 'New people', bg: BRAND.greenSoft, color: BRAND.greenText },
    { value: activeN, label: 'People practised', bg: BRAND.blueSoft, color: BRAND.blue },
    { value: triesN, label: 'Lessons and tests', bg: BRAND.soft, color: BRAND.navy },
  ])}
${para(esc(weekLine), { size: 15, color: BRAND.muted, bottom: 18 })}
${sectionLabel('New since yesterday')}
${newHtml}
<div style="height:12px;line-height:12px;font-size:0;">&nbsp;</div>
${callout('Who may need a nudge', nudgeHtml, { edge: BRAND.amber, bg: BRAND.amberSoft, titleColor: BRAND.amber })}
${examHtml ? `<div style="height:12px;line-height:12px;font-size:0;">&nbsp;</div>${callout('Exams this week', examHtml, { edge: BRAND.green, bg: BRAND.greenSoft, titleColor: BRAND.greenText })}` : ''}
${aheadHtml ? `<div style="height:12px;line-height:12px;font-size:0;">&nbsp;</div>${callout('Emails you wrote ahead of time', aheadHtml)}` : ''}
<div style="height:14px;line-height:14px;font-size:0;">&nbsp;</div>
${site ? button(to('/admin'), 'Open the Admin area') : ''}`

  const textLines = [
    heads, '', intro, '',
    `New people: ${newN}   People practised: ${activeN}   Lessons and tests: ${triesN}`, weekLine, '',
    'New since yesterday:',
    ...(shown.length ? shown.map(p => `- ${p.name} ${p.text}.`) : ['- Nobody new joined yesterday.']),
    ...(moreNew ? [`- And ${countOf(moreNew, 'more person', 'more people')}.`] : []), '',
    'Who may need a nudge:',
    ...(nudges.length ? nudges.map(x => `- ${x.words(x.n)}.${site ? ` See who: ${to(x.see)}${x.write ? `  Write to them: ${to(x.write)}` : ''}` : ''}`) : ['- Nobody needs a nudge right now.']), '',
    ...(exams.length ? ['Exams this week:', `- ${examWords.join(', ')}.${site ? ` Send a good-luck note: ${to('/admin/email?audience=exam7')}` : ''}`, ''] : []),
    ...(aheadLines.length ? ['Emails you wrote ahead of time:', ...aheadLines.map(t => `- ${t}`), ''] : []),
    site ? `Open the Admin area: ${to('/admin')}` : '', '',
    reason, offUrl ? `Stop the morning summary: ${offUrl}` : 'To stop it, open the Email screen in the Admin area.',
  ].filter((l, i, all) => !(l === '' && (all[i - 1] === '' || i === all.length - 1)))

  const top = test ? `<div style="margin:0 0 20px;">${callout('Sent on request', esc('You asked for this one. The real summary comes each morning while it is switched on.'), { edge: BRAND.amber, bg: BRAND.amberSoft, titleColor: BRAND.amber })}</div>` : ''
  return {
    subject,
    html: layout({ title: subject, preheader: `${countOf(triesN, 'lesson or test', 'lessons and tests')} yesterday. ${nudges.length ? 'A few people may need a nudge.' : 'Nobody needs a nudge.'}`, label: 'Morning summary', top, body, footer, origin: site }),
    text: textLines.join('\n'),
  }
}
