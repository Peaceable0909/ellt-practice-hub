import test from 'node:test'
import assert from 'node:assert/strict'
import { esc, cleanOrigin, siteOrigin, firstName, displayName, textToHtml, FALLBACK_SITE } from '../src/lib/email/brand.js'
import { DEFAULT_ORIGIN } from '../src/lib/seo.js'
import { bar } from '../src/lib/email/layout.js'
import { mentorMessage, dailyReminder, sampleReminder, tipFor } from '../src/lib/email/templates.js'

const ORIGIN = 'https://learn.example.org'
const slots = [
  { label: 'Morning', time: '09:00', title: 'Listening + Reading', tasks: ['Listening Test', 'Reading Passage'], minutes: 120 },
  { label: 'Afternoon', time: '13:00', title: 'Reading & Strategy', tasks: ['Exam <b>Strategy</b>'], minutes: 90 },
  { label: 'Evening', time: '19:00', title: 'Writing + Speaking', tasks: [], minutes: 0 },
]

// ── safety helpers ───────────────────────────────────────────────────────────

test('esc makes text safe for HTML text and quoted attributes', () => {
  assert.equal(esc(`<a href="x" onclick='y'>&`), '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;')
  assert.equal(esc(null), ''); assert.equal(esc(undefined), ''); assert.equal(esc(5), '5')
})

test('only a plain https address is ever used as the site address', () => {
  assert.equal(cleanOrigin('https://Learn.Example.org/'), 'https://learn.example.org')
  assert.equal(cleanOrigin('https://learn.example.org:8443'), 'https://learn.example.org:8443')
  for (const bad of ['http://learn.example.org', 'javascript:alert(1)', '//evil.test', 'https://user:pw@evil.test', 'https://a.test/path', 'https://a.test?x=1', 'https://exa mple.test', 'https://', '', null, undefined, 'https://-bad.test/', 'https://a.test"onmouseover="x']) {
    assert.equal(cleanOrigin(bad), '', String(bad))
  }
})

test('the site address comes from SITE_URL, then the visitor, then the real address (elltpulse.com)', () => {
  assert.equal(siteOrigin({ SITE_URL: 'https://a.example.org/' }, 'https://c.example.org/x'), 'https://a.example.org')
  assert.equal(siteOrigin({}, 'https://c.example.org/api/mentor'), 'https://c.example.org')
  assert.equal(siteOrigin({}), FALLBACK_SITE, 'a job with no visitor falls back to the real address')
  assert.equal(FALLBACK_SITE, 'https://elltpulse.com')
  assert.equal(FALLBACK_SITE, DEFAULT_ORIGIN, 'the same address the search engine pages and sitemap use')
  for (const unusable of ['https://cron.invalid/api/send-reminder', 'http://localhost:3000/x', 'https://192.168.1.5/x', 'https://x.internal/y', '', 'not a url']) {
    assert.equal(siteOrigin({}, unusable), FALLBACK_SITE, unusable)
  }
  assert.equal(siteOrigin({ SITE_URL: 'http://insecure.example.org' }, ''), FALLBACK_SITE, 'an http SITE_URL is ignored')
})

test('a SITE_URL that holds a host\'s temporary address is ignored: a link there leads to a website the reader is not signed in to', () => {
  const temporary = 'https://my-site.someone.workers.dev'
  assert.equal(siteOrigin({ SITE_URL: temporary }, ''), FALLBACK_SITE, 'a job with no visitor uses the real address')
  assert.equal(siteOrigin({ SITE_URL: temporary }), FALLBACK_SITE)
  assert.equal(siteOrigin({ SITE_URL: temporary }, 'https://c.example.org/x'), 'https://c.example.org', 'the address a mentor is really on still counts')
  for (const t of ['https://a.vercel.app', 'https://a.pages.dev', 'https://a.netlify.app:8443']) assert.equal(siteOrigin({ SITE_URL: t }, ''), FALLBACK_SITE, t)
  assert.equal(siteOrigin({ SITE_URL: 'https://learn.example.org' }, ''), 'https://learn.example.org', 'a real domain still wins')
  assert.equal(cleanOrigin(temporary), temporary, 'cleanOrigin only checks the shape: "is it set" questions are unchanged')
})

test('a domain Vercel lists for the project is never trusted: it may not be connected to the site yet', () => {
  const env = { VERCEL_PROJECT_PRODUCTION_URL: 'www.parked.example' }
  assert.equal(siteOrigin(env, ''), FALLBACK_SITE)
  assert.equal(siteOrigin(env), FALLBACK_SITE)
  assert.equal(siteOrigin(env, 'https://c.example.org/x'), 'https://c.example.org', 'the address the mentor is really on still wins')
})

test('greetings use a first name only, and anything that is not a name becomes "there"', () => {
  assert.equal(firstName('Amina Yusuf'), 'Amina')
  assert.equal(firstName("  O'Neil  Smith"), "O'Neil")
  assert.equal(firstName('Ọlá Ṣọla'), 'Ọlá')
  for (const none of ['', '   ', null, undefined, '123', '<>']) assert.equal(firstName(none), 'there', String(none))
  assert.ok(firstName('A'.repeat(200)).length <= 30)
})

test('a sender name cannot carry an address, quotes or line breaks', () => {
  assert.equal(displayName('Coach "Ada" <ada@x.com>\r\nBcc: y'), 'Coach Ada ada x.com Bcc y')
  assert.equal(displayName(''), ''); assert.equal(displayName(null), '')
  assert.ok(displayName('x'.repeat(100)).length <= 40)
})

test('plain text becomes paragraphs and links, with everything else escaped', () => {
  const html = textToHtml('Hi <b>Ada</b>,\nread https://ex.com/a?b=1&c=2. Then javascript:alert(1) and http://ok.test/x).\n\nSecond "paragraph"')
  assert.equal((html.match(/<p /g) || []).length, 2)
  assert.ok(html.includes('Hi &lt;b&gt;Ada&lt;/b&gt;,<br>read'))
  assert.ok(html.includes('<a href="https://ex.com/a?b=1&amp;c=2" '), 'the address keeps its & as &amp;')
  assert.ok(html.includes('</a>.'), 'the full stop stays outside the link')
  assert.ok(html.includes('<a href="http://ok.test/x" ') && html.includes('</a>).'))
  assert.ok(!/href="javascript/i.test(html), 'only web addresses become links')
  assert.ok(html.includes('&quot;paragraph&quot;'))
  assert.ok(!/<b>|<script/i.test(html))
})

// ── a message from a mentor ──────────────────────────────────────────────────

test('a mentor message escapes everything a person typed', () => {
  const m = mentorMessage({ subject: 'Hi <script>alert(1)</script> "x"', message: 'Hello {NAME}, <img src=x onerror=alert(1)> & more', name: 'Kofi <b>Mensah</b>', origin: ORIGIN })
  for (const bad of ['<script', '<img src=x', '<b>Mensah', '<i>']) assert.ok(!m.html.includes(bad), `html contains ${bad}`)
  assert.ok(m.html.includes('Hello Kofi,'), 'only the first name is used, as plain text')
  assert.ok(m.html.includes('&lt;img src=x onerror=alert(1)&gt; &amp; more'))
  assert.equal(m.subject, 'Hi <script>alert(1)</script> "x"', 'the subject line is plain text; mail apps escape it themselves')
  assert.ok(!m.text.includes('<b>'))
})

test('{name} is replaced in any letter case, and an unknown name reads "there"', () => {
  assert.match(mentorMessage({ subject: 's', message: 'Hi {name} and {Name} and {NAME}', name: 'Amina Yusuf', origin: ORIGIN }).text, /Hi Amina and Amina and Amina/)
  assert.match(mentorMessage({ subject: 's', message: 'Hi {name},', name: '', origin: ORIGIN }).text, /Hi there,/)
  assert.ok(!mentorMessage({ subject: 's', message: 'Hi {name}', name: 'A', origin: ORIGIN }).html.includes('{name}'))
})

test('a mentor message has a plain-text version, a signature, a button and a logo', () => {
  const m = mentorMessage({ subject: 'Well done', message: 'Great week.\n\nSee https://x.test/y', name: 'Amina', mentorName: 'Coach Ada', origin: ORIGIN })
  assert.match(m.text, /^Well done\n\nGreat week\.\n\nSee https:\/\/x\.test\/y\n\nThe ELLTPulse team/)
  assert.ok(!/Coach|Ada/.test(m.html + m.text), 'a mentor name passed in is ignored: the team signs every message')
  assert.ok(m.text.includes(`Open ELLTPulse: ${ORIGIN}/today`))
  assert.ok(!/<[a-z]/i.test(m.text), 'the text version has no HTML')
  assert.ok(m.html.includes(`href="${ORIGIN}/today"`) && m.html.includes('Open ELLTPulse'))
  assert.ok(m.html.includes(`src="${ORIGIN}/brand/mascot-email.png"`))
  assert.ok(m.html.includes('>E</div>') && m.html.includes('The ELLTPulse team'), 'the signature is the team\'s')
})

test('without a site address there is no button or logo image, and nothing breaks', () => {
  const m = mentorMessage({ subject: 's', message: 'm', name: 'A', origin: '' })
  assert.ok(!m.html.includes('<img') && !m.html.includes('Open ELLTPulse'))
  assert.ok(m.html.includes('ELLT<span'), 'the wordmark is live text, so it shows even when images are blocked')
})

test('a test email is clearly marked and a normal one is not', () => {
  const t = mentorMessage({ subject: 'Tips', message: 'm', name: 'Me', origin: ORIGIN, test: true })
  assert.equal(t.subject, '[Test] Tips')
  assert.ok(t.html.includes('Test email') && t.html.includes('Only you received it'))
  const n = mentorMessage({ subject: 'Tips', message: 'm', name: 'Me', origin: ORIGIN })
  assert.equal(n.subject, 'Tips'); assert.ok(!n.html.includes('Only you received it'))
})

// ── the daily reminder ───────────────────────────────────────────────────────

const rem = (over = {}) => dailyReminder({ name: 'Amina', dayNum: 6, totalDays: 30, period: '1_month', slots, streak: 5, daysPracticed: 6, sessionsDone: 9, origin: ORIGIN, ...over })

test('the headline changes with how far through the plan the student is', () => {
  assert.match(rem({ dayNum: 1 }).text, /^Your journey starts today, Amina!/)
  assert.match(rem({ dayNum: 6 }).text, /^Hi Amina, day 6 is ready\nDay 6 of your 1-month plan\./)
  assert.match(rem({ dayNum: 15 }).text, /^Halfway through, Amina!/)
  assert.match(rem({ dayNum: 24 }).text, /^You are almost there, Amina!\nOnly 6 days left/)
  assert.match(rem({ dayNum: 29 }).text, /Only 1 day left/)
  assert.match(rem({ dayNum: 30 }).text, /^Final day, Amina!/)
  assert.match(rem({ dayNum: 30 }).html, /This is the last day/)
})

test('the subject lists the real times, however many sessions there are', () => {
  assert.equal(rem().subject, 'Day 6 of 30: your sessions are at 09:00, 13:00 and 19:00')
  assert.equal(rem({ slots: slots.slice(0, 1) }).subject, 'Day 6 of 30: your sessions are at 09:00')
  assert.equal(rem({ slots: [slots[0], slots[2]] }).subject, 'Day 6 of 30: your sessions are at 09:00 and 19:00')
  assert.equal(rem({ slots: [] }).subject, 'Day 6 of 30')
})

test('streak wording is honest: real streak, no streak, or unknown', () => {
  assert.match(rem({ streak: 5 }).html, /5-day streak\. Practise today to keep it alive\./)
  assert.match(rem({ streak: 1 }).html, /start a streak/)
  assert.match(rem({ streak: 0 }).html, /start a new streak/)
  const unknown = rem({ streak: null })
  assert.ok(!/streak/i.test(unknown.html.replace(/<style[\s\S]*?<\/style>/, '')) && !/streak/i.test(unknown.text), 'nothing is shown when the streak is unknown')
})

test('XP in the last 7 days is shown when known, and left out when not (like the streak)', () => {
  const r = rem({ weekXp: 126 })
  assert.ok(r.html.includes('<br>126 XP in the last 7 days.'))
  assert.match(r.text, /^XP: 126 XP in the last 7 days\.$/m)
  assert.ok(rem({ weekXp: 0 }).html.includes('<br>0 XP in the last 7 days.'), 'zero is a real answer')
  for (const none of [null, undefined, NaN]) {
    const x = rem({ weekXp: none })
    assert.ok(!/XP/.test(x.html.replace(/<style[\s\S]*?<\/style>/, '')) && !/XP/.test(x.text), `nothing is printed for ${none}`)
  }
  const noStats = rem({ streak: null, weekXp: 50 })
  assert.ok(!/XP/.test(noStats.html.replace(/<style[\s\S]*?<\/style>/, '')) && !/XP/.test(noStats.text), 'no stats block, no XP line')
})

test('sessions are shown with their tasks and duration, and everything is escaped', () => {
  const r = rem()
  assert.ok(r.html.includes('Reading &amp; Strategy'))
  assert.ok(r.html.includes('Exam &lt;b&gt;Strategy&lt;/b&gt; · 1 hour 30 min'))
  assert.ok(r.html.includes('Listening Test · Reading Passage · 2 hours'))
  assert.ok(!r.html.includes('<b>Strategy'))
  assert.match(r.text, /- Afternoon 13:00: Reading & Strategy \(Exam <b>Strategy<\/b>, 1 hour 30 min\)/)
  assert.ok(!rem({ slots: [] }).html.includes("Today's sessions"))
})

test('links point at the site, and the turn-off link goes to the plan settings', () => {
  const r = rem()
  assert.ok(r.html.includes(`href="${ORIGIN}/today"`) && r.html.includes(`href="${ORIGIN}/today/plan/edit"`))
  assert.ok(r.text.includes(`Start today's practice: ${ORIGIN}/today`) && r.text.includes(`Turn them off: ${ORIGIN}/today/plan/edit`))
})

test('the progress bar is valid at 0, in between and full', () => {
  assert.ok(!bar(0).includes('width="0%"'))
  assert.ok(bar(20).includes('width="20%"'))
  assert.ok(!bar(100).includes('background:#E2E8F0;">&nbsp;'), 'no empty remainder when finished')
  assert.ok(bar(150).includes('width="100%"') && bar(-5).includes('<tr></tr>') === false)
  assert.ok(bar('abc').length > 50)
})

test('tips rotate by day and never run out', () => {
  assert.notEqual(tipFor(1), tipFor(2))
  assert.equal(tipFor(1), tipFor(11))
  assert.ok(tipFor(0) && tipFor(-3) && tipFor('x'))
})

test('the sample reminder is clearly a sample', () => {
  const s = sampleReminder({ name: 'Ada', origin: ORIGIN })
  assert.match(s.subject, /^\[Sample\] Day 6 of 30/)
  assert.ok(s.html.includes('Sample email') && s.html.includes('made-up numbers'))
  assert.ok(s.html.includes('126 XP in the last 7 days'), 'the sample shows the XP line too')
})

// ── what every email has in common ───────────────────────────────────────────

test('every email is built the way mail apps need', () => {
  const all = [
    mentorMessage({ subject: 'Hi', message: 'Hello', name: 'A', origin: ORIGIN }).html,
    rem().html, sampleReminder({ origin: ORIGIN }).html,
  ]
  for (const html of all) {
    assert.match(html, /^<!DOCTYPE html>/)
    assert.ok(html.includes('<html lang="en">') && html.includes('name="color-scheme" content="light only"'))
    assert.ok(html.includes('mso-hide:all'), 'a hidden preview line')
    assert.ok(!/<script|<link |@import|<form|<iframe|javascript:|\son\w+=/i.test(html))
    assert.ok(!/url\(\s*['"]?https?:/i.test(html), 'no remote images in styles')
    for (const t of html.match(/<table[^>]*>/g)) assert.ok(/role="presentation"/.test(t), t)
    for (const img of html.match(/<img[^>]*>/g) || []) assert.ok(/alt=/.test(img) && /width=/.test(img) && /height=/.test(img), img)
    const urls = [...html.matchAll(/(?:href|src)="([^"]*)"/g)].map(m => m[1])
    assert.ok(urls.length >= 1)
    for (const u of urls) assert.ok(u.startsWith(ORIGIN) || /^https:\/\//.test(u), `unexpected address: ${u}`)
    assert.ok(html.length < 40000, 'Gmail cuts off emails near 102 KB; these stay far below')
  }
})

test('every text colour in the emails has enough contrast on its background', () => {
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
  const pairs = [['#06256E', '#58CC02', 'button label'], ['#06256E', '#FFFFFF', 'headings'], ['#1E293B', '#FFFFFF', 'body'], ['#64748B', '#FFFFFF', 'muted text'], ['#2F7D00', '#EAF8DC', 'green on soft green'], ['#3464DC', '#EEF3FF', 'tip title'], ['#B45309', '#FFF4E5', 'test notice'], ['#C2410C', '#FFF1E6', 'streak number']]
  for (const [fg, bg, what] of pairs) assert.ok(ratio(fg, bg) >= 4.5, `${what}: ${ratio(fg, bg).toFixed(2)}`)
})
