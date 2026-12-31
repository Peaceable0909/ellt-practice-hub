// The welcome, come-back and weekly emails, as pure functions: data in, { subject, html, text } out. Nothing here sends anything
// (api/email.js and api/send-lifecycle.js hand the result to the mailer), and nothing here decides who gets what (see lifecycle.js).
//
// House style, kept by tests/lifecycleEmails.test.mjs: plain, professional wording, no emojis or pictograms, no exclamation
// marks in subjects, no pressure ("you are falling behind"), only facts we really know (a number is left out when it is not known),
// every piece of text that came from a person goes through esc(), and every link is built from a checked https address.
import { BRAND, FONT, esc, firstName } from './brand.js'
import { button, callout, heading, layout, para, stats, steps } from './layout.js'
import { tipFor } from './templates.js'
import { countOf, longDay } from './when.js'

const joinNice = a => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)
const SAMPLE_NOTE = 'This is a sample with made-up details. Each student gets a message based on their own account and practice.'

/** The small print under the email: why it was sent, how to stop it, how to reply. Returns { html, text }. */
function smallPrint({ reason, unsubscribeUrl, replyable }) {
  const html = [
    esc(reason),
    unsubscribeUrl ? `<a href="${esc(unsubscribeUrl)}" target="_blank" style="color:${BRAND.muted};text-decoration:underline;">Unsubscribe from progress emails</a>` : '',
    replyable ? 'Questions? Just reply to this email.' : '',
  ].filter(Boolean).join('<br>')
  const text = [reason, unsubscribeUrl ? `Unsubscribe from progress emails: ${unsubscribeUrl}` : '', replyable ? 'Questions? Just reply to this email.' : ''].filter(Boolean)
  return { html, text }
}

function frame({ subject, preheader, label, body, sample, origin, print }) {
  const top = sample ? `<div style="margin:0 0 20px;">${callout('Sample email', esc(SAMPLE_NOTE), { edge: BRAND.amber, bg: BRAND.amberSoft, titleColor: BRAND.amber })}</div>` : ''
  return layout({ title: subject, preheader, label, top, body, footer: print.html, origin })
}

const cta = (origin, path, label) => (origin ? `<div style="margin:6px 0 4px;">${button(`${origin}${path}`, label)}</div>` : '')
const link = (origin, path) => (origin ? `${origin}${path}` : '')

// ── the welcome ──────────────────────────────────────────────────────────────

/**
 * Sent once, soon after a new student confirms their address and before they have practised.
 * unsubscribeUrl: the signed link from api/email.js (leave empty when links cannot be signed); replyable: replies reach a person.
 */
export function welcomeEmail({ name, origin = '', unsubscribeUrl = '', replyable = false, test = false } = {}) {
  const first = firstName(name)
  const named = first !== 'there'
  const subject = `${test ? '[Sample] ' : ''}Welcome to ELLTPulse${named ? `, ${first}` : ''}`
  const h = `Welcome${named ? `, ${first}` : ''}`
  const intro = 'Thank you for joining ELLTPulse. Your account is ready. ELLTPulse is free to start. It helps you practise for any English test, such as IELTS, the ELLT, the Duolingo English Test, Pearson PTE or TOEFL, and build the English underneath them.'
  const lead = 'Here is a simple way to begin:'
  const items = [
    { title: 'Take your first lesson', text: 'The Learn path teaches grammar, vocabulary and reading in short lessons. Every answer is explained, and the ones you miss come back for review.' },
    { title: 'Practise for your exam', text: 'Take a Listening, Reading, Writing or Speaking practice test in the style of the ELLT and IELTS. Your Writing and Speaking answers come with feedback.' },
    { title: 'Build a daily habit', text: 'Set up a study plan to see what to do each day, and choose whether you want a daily reminder email. The Daily 5 takes about two minutes.' },
  ]
  const close = 'Your results are saved to your account, so you can carry on from any phone or computer.'
  const wish = 'Good luck with your preparation.'
  const print = smallPrint({ reason: 'You are getting this once, because you have just created an ELLTPulse account.', unsubscribeUrl, replyable })

  const body = `${heading(h)}
${para(esc(intro))}
${para(esc(lead), { bottom: 14, weight: 700, color: BRAND.navy })}
${steps(items)}
${cta(origin, '/today', 'Start practising')}
${para(esc(close), { size: 15, color: BRAND.muted, bottom: 14 })}
${para(`${esc(wish)}<br><b>The ELLTPulse team</b>`, { bottom: 0 })}`
  const text = [
    h, '', intro, '', lead, '',
    ...items.map((it, i) => `${i + 1}. ${it.title}: ${it.text}`), '',
    link(origin, '/today') ? `Start practising: ${link(origin, '/today')}` : '', '',
    close, '', wish, 'The ELLTPulse team', '', ...print.text,
  ].filter((l, i, a) => !(l === '' && (a[i - 1] === '' || i === a.length - 1))).join('\n')

  return { subject, html: frame({ subject, preheader: 'Your account is ready. Here is the simplest way to start.', label: 'Welcome', body, sample: test, origin, print }), text }
}

// ── the come-back notes ──────────────────────────────────────────────────────

const STAGE_WORDS = { 1: 'three days', 2: 'a week', 3: 'two weeks' }
const AGO = { 3: 'three days ago', 7: 'a week ago', 14: 'two weeks ago' }
const ago = n => AGO[n] || `${n} days ago`

/** The wording for each variant and stage. `recap` is a sentence about their last session, or ''. */
function comeBackCopy({ variant, stage, first, recap, idle, canStop }) {
  const last = ['We will not send any more reminders for now.', canStop ? 'If you would rather not receive progress emails at all, you can unsubscribe below.' : ''].filter(Boolean).join(' ')
  if (variant === 'start') {
    const since = ago(idle)
    if (stage === 1) return {
      subject: 'Your first ELLTPulse session takes only a few minutes',
      preheader: 'Your account is ready. The first step is easy.',
      heading: `Hi ${first}, your account is ready`,
      paras: [`You joined ELLTPulse ${since} and have not started yet. The first step is easy, and you do not need any preparation.`],
      lead: 'Choose whichever suits you:',
      steps: [
        { title: 'Take a Learn lesson', text: 'A short guided lesson with the rule explained first, then questions that explain every answer.' },
        { title: 'Play the Daily 5', text: 'Five quick questions, about two minutes.' },
        { title: 'Try a practice test', text: 'Listening, Reading, Writing or Speaking, in the style of the ELLT and IELTS.' },
      ],
      button: 'Start my first lesson', path: '/learn',
    }
    if (stage === 2) return {
      subject: 'Not sure where to start? Here is a simple way in',
      preheader: 'Pick the option that fits your goal.',
      heading: `Hi ${first}, here is a simple way to begin`,
      paras: ['Many people are unsure where to start, so here is a short guide. Choose the line that sounds like you:'],
      steps: [
        { title: 'I want to build my English', text: 'Follow the Learn path, one short lesson at a time.' },
        { title: 'I am preparing for an exam', text: 'Take a Listening, Reading, Writing or Speaking practice test and see where you are.' },
        { title: 'I only have a few minutes', text: 'Play the Daily 5. It takes about two minutes.' },
      ],
      after: ['If you would like a daily schedule, set up a study plan. You can add your exam date and switch on a daily reminder email.'],
      button: 'Open ELLTPulse', path: '/today',
    }
    return {
      subject: 'Your ELLTPulse account is ready when you are',
      preheader: 'Your first session takes only a few minutes.',
      heading: `Hi ${first}, your account is waiting`,
      paras: [`You created your ELLTPulse account ${since}. It is free to start, and your first session takes only a few minutes whenever you are ready.`, last],
      button: 'Start my first lesson', path: '/learn',
    }
  }
  if (stage === 1) return {
    subject: 'A short session today keeps your progress going',
    preheader: `It has been ${STAGE_WORDS[1]} since your last session.`,
    heading: `Hi ${first}, it has been ${STAGE_WORDS[1]}`,
    paras: [recap, 'Regular practice matters more than long sessions. Even ten minutes today will keep your skills fresh and your progress moving.'],
    callout: ['A good place to start', 'Pick up with one short Learn lesson or play the Daily 5. Either takes only a few minutes.'],
    tip: true, button: 'Continue practising', path: '/today',
  }
  if (stage === 2) return {
    subject: 'Ready to pick up where you left off?',
    preheader: 'A small, steady routine is easier to keep than a big one.',
    heading: `Hi ${first}, it has been ${STAGE_WORDS[2]}`,
    paras: [recap, 'If your schedule has changed, aim for less, not nothing. Practising three days a week is easy to keep and still makes a real difference.', 'On your Today page you can choose a weekly goal of 3, 5 or 7 practice days, and set up a study plan with an optional daily reminder email.'],
    tip: true, button: 'Open my Today page', path: '/today',
  }
  return {
    subject: 'Your ELLTPulse progress is saved',
    preheader: 'Return whenever you are ready.',
    heading: `Hi ${first}, your progress is saved`,
    paras: [recap, 'Everything you have done is saved to your account, so you can continue exactly where you stopped.', last],
    button: 'Return to ELLTPulse', path: '/today',
  }
}

/**
 * A note to a student who has paused. variant 'return': they have practised before; 'start': they joined and never began.
 * stage 1, 2 or 3 is the 1st, 2nd or 3rd note (after three days, a week, two weeks). lastKind is words such as "Reading practice".
 */
export function comeBackEmail({ name, variant = 'return', stage = 1, idle, lastDay = '', lastKind = '', origin = '', unsubscribeUrl = '', replyable = false, test = false } = {}) {
  const first = firstName(name)
  const st = [1, 2, 3].includes(stage) ? stage : 1
  const days = idle ?? [0, 3, 7, 14][st]
  const v = variant === 'start' ? 'start' : 'return'
  const day = longDay(lastDay)
  const recap = lastKind && day ? `Your last session was ${lastKind} on ${day}.` : 'Everything you have done so far is saved in your account.'
  const c = comeBackCopy({ variant: v, stage: st, first, recap, idle: days, canStop: !!unsubscribeUrl })
  const reason = v === 'start'
    ? `You are getting this because you created an ELLTPulse account ${ago(days)} and have not started yet.`
    : `You are getting this because you have an ELLTPulse account and have not practised for ${STAGE_WORDS[st]}.`
  const print = smallPrint({ reason, unsubscribeUrl, replyable })
  const subject = `${test ? '[Sample] ' : ''}${c.subject}`

  const body = [
    heading(c.heading),
    ...c.paras.filter(Boolean).map(p => para(esc(p))),
    c.lead ? para(esc(c.lead), { bottom: 14, weight: 700, color: BRAND.navy }) : '',
    c.steps ? steps(c.steps) : '',
    ...(c.after || []).map(p => para(esc(p))),
    c.callout ? `<div style="margin:4px 0 18px;">${callout(c.callout[0], esc(c.callout[1]), { edge: BRAND.green, bg: BRAND.greenSoft, titleColor: BRAND.greenText })}</div>` : '',
    cta(origin, c.path, c.button),
    c.tip ? `<div style="margin-top:22px;">${callout('Study tip', esc(tipFor(days + st)))}</div>` : '',
  ].filter(Boolean).join('\n')

  const text = [
    c.heading, '',
    ...c.paras.filter(Boolean).flatMap(p => [p, '']),
    ...(c.lead ? [c.lead, ''] : []),
    ...(c.steps ? [...c.steps.map((s, i) => `${i + 1}. ${s.title}: ${s.text}`), ''] : []),
    ...(c.after || []).flatMap(p => [p, '']),
    ...(c.callout ? [`${c.callout[0]}: ${c.callout[1]}`, ''] : []),
    link(origin, c.path) ? `${c.button}: ${link(origin, c.path)}` : '', '',
    ...(c.tip ? [`Study tip: ${tipFor(days + st)}`, ''] : []),
    ...print.text,
  ].filter((l, i, a) => !(l === '' && (a[i - 1] === '' || i === a.length - 1))).join('\n')

  return { subject, html: frame({ subject, preheader: c.preheader, label: 'A note from ELLTPulse', body, sample: test, origin, print }), text }
}

// ── the weekly summary ───────────────────────────────────────────────────────

const PRACTISED = [
  ['learn', 'Learn lesson', 'Learn lessons'], ['daily5', 'Daily 5 game', 'Daily 5 games'],
  ['listening', 'Listening test', 'Listening tests'], ['reading', 'Reading test', 'Reading tests'],
  ['writing', 'Writing test', 'Writing tests'], ['speaking', 'Speaking test', 'Speaking tests'],
  ['mock', 'mock test', 'mock tests'], ['det', 'DET practice session', 'DET practice sessions'],
]
/** "3 Learn lessons, 2 Daily 5 games and 1 Reading test", or '' when there is nothing to list. */
export const practisedLine = kinds => joinNice(PRACTISED.filter(([k]) => Number(kinds?.[k]) > 0).map(([k, one, many]) => `${kinds[k]} ${kinds[k] === 1 ? one : many}`))

function nextStep(week) {
  if (week.focus) return `You did not take a ${cap(week.focus)} practice test this week. A short one keeps that skill from slipping.`
  if (week.daysActive >= 5) return 'Excellent consistency. Keep the same rhythm this week.'
  if (week.daysActive >= 3) return 'A solid week. Adding one more day of practice would turn it into a habit.'
  return 'A good start. Try to practise on a second day early this week, even for ten minutes.'
}

/**
 * Last week at a glance. `week` comes from weekStats in lifecycle.js:
 * { from, to, daysActive, items, xp, lastXp, streak, kinds, focus }. Numbers that are not known are simply not printed.
 */
export function weeklySummaryEmail({ name, week, origin = '', unsubscribeUrl = '', replyable = false, test = false } = {}) {
  const first = firstName(name)
  const days = Math.max(0, Math.min(7, Number(week?.daysActive) || 0))
  const items = Math.max(0, Number(week?.items) || 0)
  const xp = Math.max(0, Number(week?.xp) || 0)
  const lastXp = Number(week?.lastXp) > 0 ? Number(week.lastXp) : 0
  const streak = Number(week?.streak) || 0
  const range = week?.from && week?.to ? `${longDay(week.from)} to ${longDay(week.to)}` : ''
  const subject = `${test ? '[Sample] ' : ''}Your week on ELLTPulse: ${countOf(days, 'day')} of practice`
  const practised = practisedLine(week?.kinds)
  const lines = [
    `Hi ${first}, here is how last week went.`,
    practised ? `You completed ${practised}.` : '',
    xp > 0 ? (lastXp > 0 ? `You earned ${xp} XP, compared with ${lastXp} XP the week before.` : `You earned ${xp} XP.`) : '',
    streak >= 2 ? `You finished the week on a ${streak}-day streak.` : '',
  ].filter(Boolean)
  const step = nextStep(week || {})
  const dayLabel = days === 1 ? 'Day practised' : 'Days practised'
  const print = smallPrint({ reason: 'You are getting this summary because you practised on ELLTPulse last week. We send one only after a week you practised.', unsubscribeUrl, replyable })

  const body = `${heading('Your week in review')}
${range ? para(esc(range), { color: BRAND.muted, bottom: 18 }) : ''}
${stats([
    { value: days, label: dayLabel, bg: BRAND.greenSoft, color: BRAND.greenText },
    { value: items, label: 'Lessons and tests', bg: BRAND.blueSoft, color: BRAND.blue },
    { value: xp, label: 'XP earned', bg: BRAND.soft, color: BRAND.navy },
  ])}
${lines.map(l => para(esc(l))).join('\n')}
<div style="margin:4px 0 18px;">${callout('Next step', esc(step), { edge: BRAND.green, bg: BRAND.greenSoft, titleColor: BRAND.greenText })}</div>
${cta(origin, '/today', 'Continue practising')}`

  const text = [
    'Your week in review', range, '',
    `${dayLabel}: ${days}   Lessons and tests: ${items}   XP earned: ${xp}`, '',
    ...lines.flatMap(l => [l, '']),
    `Next step: ${step}`, '',
    link(origin, '/today') ? `Continue practising: ${link(origin, '/today')}` : '', '',
    ...print.text,
  ].filter((l, i, a) => !(l === '' && (a[i - 1] === '' || i === a.length - 1))).join('\n')

  return { subject, html: frame({ subject, preheader: `${range ? `${range}. ` : ''}${xp} XP earned.`.trim(), label: 'Weekly summary', body, sample: test, origin, print }), text }
}

// ── made-up examples, for the mentor's "send me a sample" buttons ────────────

const DEMO = { from: '2026-12-14', to: '2026-12-20' }
export const sampleWelcome = ({ name = 'there', origin = '', unsubscribeUrl = '', replyable = false } = {}) =>
  welcomeEmail({ name, origin, unsubscribeUrl, replyable, test: true })

export const sampleComeBack = ({ name = 'there', variant = 'return', stage = 1, origin = '', unsubscribeUrl = '', replyable = false } = {}) =>
  comeBackEmail({ name, variant, stage, lastDay: DEMO.to, lastKind: 'Reading practice', origin, unsubscribeUrl, replyable, test: true })

export const sampleWeekly = ({ name = 'there', origin = '', unsubscribeUrl = '', replyable = false } = {}) =>
  weeklySummaryEmail({
    name, origin, unsubscribeUrl, replyable, test: true,
    week: { ...DEMO, daysActive: 4, items: 9, xp: 180, lastXp: 120, streak: 3, focus: 'speaking', kinds: { learn: 4, daily5: 3, reading: 1, listening: 1, writing: 0, speaking: 0, mock: 0, det: 0 } },
  })
