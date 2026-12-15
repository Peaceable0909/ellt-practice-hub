// The emails ELLTPulse sends, as pure functions: data in, { subject, html, text } out.
// Nothing here sends anything. api/mentor.js and api/send-reminder.js hand the result to the mailer.
//
// Every piece of text that came from a person (a name, a message) goes through esc() before it
// reaches the HTML, and every link is built from an https address that was checked first.
import { BRAND, FONT, esc, firstName, textToHtml } from './brand.js'
import { bar, button, callout, heading, layout, para } from './layout.js'

const TIPS = [
  'For listening, read the questions BEFORE the audio starts. You will know exactly what to listen for.',
  "In reading, scan for the keywords in the question first. Don't read the whole passage before you know what is asked.",
  'For writing, spend 5 minutes planning before you write. A clear plan means a better structure.',
  'When speaking, use linking phrases like "Furthermore", "On the other hand" and "To conclude" to sound more academic.',
  "True / False / Not Given: NOT GIVEN means the information simply isn't in the text.",
  'For Band 7 and above, vary your sentence structures. Mix simple, compound and complex sentences.',
  'In a mock test, if you are stuck on a question, move on and come back. Never spend too long on one question.',
  'Vocabulary tip: learn words in families, like achieve, achievement, achievable and unachievable.',
  'Reading inference questions: the answer is suggested, not stated. Think about what the author implies.',
  'Speaking tip: pace yourself. People who speak too fast make more mistakes. Aim for about 130 words a minute.',
]
export const tipFor = day => TIPS[(Math.max(1, Number(day) || 1) - 1) % TIPS.length]

const PERIOD_LABEL = { '1_week': '1-week', '2_weeks': '2-week', '3_weeks': '3-week', '1_month': '1-month' }

const minutesText = m => {
  const n = Number(m)
  if (!(n > 0)) return ''
  const h = Math.floor(n / 60), r = n % 60
  return [h ? `${h} ${h === 1 ? 'hour' : 'hours'}` : '', r ? `${r} min` : ''].filter(Boolean).join(' ')
}
const joinNice = a => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

// ── a message from a mentor ──────────────────────────────────────────────────

/**
 * A mentor writing to a student. `message` may contain {name}, which becomes the student's first name.
 * With test: true the email is marked as a test, so nobody mistakes it for the real thing.
 */
export function mentorMessage({ subject, message, name, mentorName = '', origin = '', test = false }) {
  const first = firstName(name)
  const text = String(message || '').replace(/\{name\}/gi, first).trim()
  const signer = String(mentorName || '').trim()
  const initial = (signer.match(/\p{L}/u) || ['M'])[0].toUpperCase()
  const link = origin ? `${origin}/today` : ''
  const preheader = text.replace(/\s+/g, ' ').slice(0, 110)

  const top = test
    ? `<div style="margin:0 0 20px;">${callout('Test email', 'This is a test. Only you received it. Students will see their own first name where you typed {name}.', { edge: BRAND.amber, bg: BRAND.amberSoft, titleColor: BRAND.amber })}</div>`
    : ''
  const body = `${heading(subject)}
${textToHtml(text)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:8px;"><tr>
<td style="border-top:1px solid ${BRAND.line};padding-top:18px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="52" valign="middle" style="width:52px;"><div style="width:42px;height:42px;border-radius:21px;background:${BRAND.greenSoft};color:${BRAND.greenText};font-family:${FONT};font-size:18px;line-height:42px;font-weight:800;text-align:center;">${esc(initial)}</div></td>
<td valign="middle"><div style="font-family:${FONT};font-size:15px;line-height:20px;font-weight:800;color:${BRAND.navy};">${esc(signer || 'Your mentor')}</div>
<div style="font-family:${FONT};font-size:13px;line-height:18px;color:${BRAND.muted};">Your mentor on ELLTPulse</div></td>
</tr></table>
</td></tr></table>
${link ? `<div style="margin-top:22px;">${button(link, 'Open ELLTPulse')}</div>` : ''}`

  const footer = `You are getting this because you have an ELLTPulse account.<br>Just reply to this email to answer your mentor.`
  const subj = String(subject || '').trim()
  return {
    subject: test ? `[Test] ${subj}` : subj,
    html: layout({ title: subj, preheader, label: 'From your mentor', top, body, footer, origin }),
    text: [`${subj}`, '', text, '', (signer ? `${signer}, your mentor on ELLTPulse` : 'Your mentor on ELLTPulse'), link ? `\nOpen ELLTPulse: ${link}` : '', '', 'You are getting this because you have an ELLTPulse account. Just reply to this email to answer your mentor.'].join('\n'),
  }
}

// ── the daily reminder ───────────────────────────────────────────────────────

function headlineFor({ first, dayNum, totalDays, daysLeft, pct, period }) {
  if (dayNum === 1) return { h: `Your journey starts today, ${first}!`, sub: `Day 1 of ${totalDays}. Every expert was once a beginner.` }
  if (dayNum >= totalDays) return { h: `Final day, ${first}!`, sub: `Day ${totalDays} of ${totalDays}. Finish strong, you have earned it.` }
  if (pct >= 75) return { h: `You are almost there, ${first}!`, sub: `Only ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left. You have come too far to stop now.` }
  if (pct >= 50) return { h: `Halfway through, ${first}!`, sub: `Day ${dayNum} of ${totalDays}, with ${daysLeft} to go. Keep going.` }
  return { h: `Hi ${first}, day ${dayNum} is ready`, sub: `Day ${dayNum} of your ${PERIOD_LABEL[period] || ''} plan.`.replace('your  plan', 'your plan') }
}

const tile = (emoji, value, label, bg, color) =>
  `<td width="33%" align="center" valign="top" style="width:33%;background:${bg};border-radius:14px;padding:14px 6px 12px;">
<div style="font-size:20px;line-height:24px;">${emoji}</div>
<div style="font-family:${FONT};font-size:24px;line-height:30px;font-weight:800;color:${color};">${esc(value)}</div>
<div style="font-family:${FONT};font-size:11px;line-height:14px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;color:${BRAND.muted};">${esc(label)}</div>
</td>`

/**
 * The daily study reminder.
 *   slots: today's sessions in time order: [{ label: 'Morning', time: '09:00', title: 'Listening + Reading', tasks: ['Listening Test'], minutes: 120 }]
 */
export function dailyReminder({ name, dayNum, totalDays, period = '', slots = [], streak = null, daysPracticed = 0, sessionsDone = 0, weekXp = null, origin = '', test = false }) {
  const first = firstName(name)
  const pct = Math.max(0, Math.min(100, Math.round((dayNum / totalDays) * 100)))
  const daysLeft = Math.max(0, totalDays - dayNum)
  const { h, sub } = headlineFor({ first, dayNum, totalDays, daysLeft, pct, period })
  const times = joinNice(slots.map(s => s.time).filter(Boolean))
  const hasStats = Number.isFinite(streak)   // null means we could not read the student's activity, so say nothing rather than guess
  const streakLine = !hasStats ? '' : streak >= 2 ? `${streak}-day streak. Practise today to keep it alive.` : streak === 1 ? 'You practised recently. Do it again today and start a streak.' : 'Practise today to start a new streak.'
  const xpLine = hasStats && Number.isFinite(weekXp) ? `${weekXp} XP in the last 7 days.` : ''   // like the streak: left out when unknown
  const link = origin ? `${origin}/today` : ''
  const settings = origin ? `${origin}/today/plan/edit` : ''

  const sessionRows = slots.map(s => {
    const meta = [...(s.tasks || []).filter(Boolean), minutesText(s.minutes)].filter(Boolean).join(' · ')
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px;background:${BRAND.soft};border:1px solid ${BRAND.line};border-radius:14px;"><tr>
<td width="92" valign="middle" style="width:92px;padding:14px 0 14px 18px;">
<div style="font-family:${FONT};font-size:11px;line-height:14px;font-weight:800;letter-spacing:0.7px;text-transform:uppercase;color:${BRAND.muted};">${esc(s.label)}</div>
<div style="font-family:${FONT};font-size:24px;line-height:30px;font-weight:800;color:${BRAND.navy};">${esc(s.time)}</div>
</td>
<td valign="middle" style="padding:14px 18px 14px 8px;">
<div style="font-family:${FONT};font-size:16px;line-height:22px;font-weight:800;color:${BRAND.ink};">${esc(s.title)}</div>
${meta ? `<div style="font-family:${FONT};font-size:13px;line-height:19px;color:${BRAND.muted};">${esc(meta)}</div>` : ''}
</td></tr></table>`
  }).join('')

  const top = test
    ? `<div style="margin:0 0 20px;">${callout('Sample email', 'This is a sample with made-up numbers. Each student gets their own plan, times and streak.', { edge: BRAND.amber, bg: BRAND.amberSoft, titleColor: BRAND.amber })}</div>`
    : ''
  const body = `${heading(h)}
${para(esc(sub), { color: BRAND.muted, bottom: 20 })}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;background:${BRAND.greenSoft};border-radius:16px;"><tr><td style="padding:16px 18px 18px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:12px;"><tr>
<td valign="bottom"><div style="font-family:${FONT};font-size:22px;line-height:26px;font-weight:800;color:${BRAND.navy};">Day ${dayNum} of ${totalDays}</div>
<div style="font-family:${FONT};font-size:13px;line-height:18px;color:${BRAND.greenText};font-weight:700;">${daysLeft === 0 ? 'This is the last day' : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to go`}</div></td>
<td align="right" valign="bottom"><span style="font-family:${FONT};font-size:22px;line-height:26px;font-weight:800;color:${BRAND.greenText};">${pct}%</span></td>
</tr></table>
${bar(pct)}
</td></tr></table>
${slots.length ? `<div style="font-family:${FONT};font-size:12px;line-height:16px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:${BRAND.muted};margin:0 0 10px;">Today's sessions</div>
${sessionRows}` : ''}
${hasStats ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:12px 0 6px;"><tr>
${tile('🔥', streak, 'Day streak', '#FFF1E6', '#C2410C')}<td width="10" style="width:10px;">&nbsp;</td>
${tile('📅', daysPracticed, 'Days practised', BRAND.blueSoft, BRAND.blue)}<td width="10" style="width:10px;">&nbsp;</td>
${tile('✅', sessionsDone, 'Sessions done', BRAND.greenSoft, BRAND.greenText)}
</tr></table>
<div style="font-family:${FONT};font-size:13px;line-height:19px;color:${BRAND.muted};text-align:center;margin:0 0 20px;">${esc(streakLine)}${xpLine ? `<br>⚡ ${esc(xpLine)}` : ''}</div>` : '<div style="height:8px;line-height:8px;font-size:0;">&nbsp;</div>'}
${callout('Study tip', esc(tipFor(dayNum)))}
${link ? `<div style="margin-top:22px;">${button(link, "Start today's practice")}</div>` : ''}`

  const footer = `You are getting this because email reminders are on in your study plan.${settings ? `<br><a href="${esc(settings)}" target="_blank" style="color:${BRAND.muted};text-decoration:underline;">Turn reminders off</a> in Edit my plan, or just reply if something looks wrong.` : ''}`
  const subject = `${test ? '[Sample] ' : ''}Day ${dayNum} of ${totalDays}${times ? `: your sessions are at ${times}` : ''}`

  const textLines = [
    h, sub, '',
    `Day ${dayNum} of ${totalDays} (${pct}%), ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to go`, '',
    ...(slots.length ? ["Today's sessions", ...slots.map(s => `- ${s.label} ${s.time}: ${s.title}${s.tasks?.length ? ` (${s.tasks.join(', ')}${s.minutes ? `, ${minutesText(s.minutes)}` : ''})` : ''}`), ''] : []),
    hasStats ? `Day streak: ${streak}   Days practised: ${daysPracticed}   Sessions done: ${sessionsDone}` : '',
    xpLine ? `XP: ${xpLine}` : '', '',
    `Study tip: ${tipFor(dayNum)}`, '',
    link ? `Start today's practice: ${link}` : '',
    '', 'You are getting this because email reminders are on in your study plan.',
    settings ? `Turn them off: ${settings}` : '',
  ].filter((l, i, a) => !(l === '' && a[i - 1] === ''))

  return {
    subject,
    html: layout({ title: subject, preheader: `${sub} ${streakLine}`.trim().slice(0, 110), label: 'Daily plan', top, body, footer, origin }),
    text: textLines.join('\n'),
  }
}

/** A made-up reminder, for the mentor's "send me a sample" button. */
export function sampleReminder({ name = 'there', origin = '' } = {}) {
  return dailyReminder({
    name, dayNum: 6, totalDays: 30, period: '1_month', streak: 5, daysPracticed: 6, sessionsDone: 9, weekXp: 126, origin, test: true,
    slots: [
      { label: 'Morning', time: '09:00', title: 'Listening + Reading', tasks: ['Listening Test', 'Reading Passage'], minutes: 120 },
      { label: 'Evening', time: '19:00', title: 'Writing + Speaking', tasks: ['Writing Task', 'Speaking Practice'], minutes: 120 },
    ],
  })
}
