// A message from the site's owner to the people who have an account: news, a thank-you, a nudge, a new feature.
// Pure function, data in and { subject, html, text } out. Nothing here sends anything (api/admin.js hands the result to the mailer).
//
// Unlike a mentor's note to one student, this one is sent to many people, so it always carries the small print a bulk email needs:
// why they are getting it and a signed link to stop it (the same "unsubscribe" choice the come-back and weekly emails use, see
// unsubscribe.js). Every piece of text that came from a person goes through esc(), and every link is built from the site's own
// https address plus a path that was checked first: a button can open a page of ELLTPulse, never another website.
import { BRAND, FONT, esc, firstName, textToHtml } from './brand.js'
import { button, callout, heading, layout } from './layout.js'

/** A page of the site itself: starts with one slash, plain path characters only, no second slash, no "..". */
export const validButtonPath = v => typeof v === 'string'
  && /^\/[A-Za-z0-9\-._~/%]{0,120}(\?[A-Za-z0-9\-._~/%=&]{0,120})?$/.test(v)
  && !v.includes('//') && !v.includes('..')

/** The words on the button: 1 to 40 characters of plain text. Returns the cleaned label, or '' when it is not usable. */
export const cleanButtonLabel = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 40) : '')

/** Pages a button may open (the server accepts any path that passes validButtonPath; these are the ones the screen offers). */
export const BUTTON_PAGES = [
  { path: '/today', label: 'Today' },
  { path: '/learn', label: 'Learn' },
  { path: '/practice', label: 'Practice tests' },
  { path: '/det', label: 'Duolingo practice' },
  { path: '/library', label: 'Learning Library' },
  { path: '/profile', label: 'My buddy' },
]

/**
 * `message` may contain {name}, which becomes the person's first name. `button` is { label, path } or null.
 * `unsubscribeUrl` is the signed link from unsubscribe.js ('' when links cannot be signed); `replyable` says replies reach a person.
 * With test: true the email is marked as a test, so nobody mistakes it for the real thing.
 */
export function announcementEmail({ subject, message, name, origin = '', unsubscribeUrl = '', replyable = false, button: cta = null, test = false } = {}) {
  const first = firstName(name)
  const text = String(message || '').replace(/\{name\}/gi, first).trim()
  const subj = String(subject || '').trim()
  const label = cta ? cleanButtonLabel(cta.label) : ''
  const link = origin && cta && label && validButtonPath(cta.path) ? `${origin}${cta.path}` : ''
  const preheader = text.replace(/\s+/g, ' ').slice(0, 110)

  const top = test
    ? `<div style="margin:0 0 20px;">${callout('Test email', 'This is a test. Only you received it. Each person will see their own first name where you typed {name}.', { edge: BRAND.amber, bg: BRAND.amberSoft, titleColor: BRAND.amber })}</div>`
    : ''
  const body = `${heading(subj)}
${textToHtml(text)}
${link ? `<div style="margin:6px 0 22px;">${button(link, label)}</div>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:8px;"><tr>
<td style="border-top:1px solid ${BRAND.line};padding-top:18px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="52" valign="middle" style="width:52px;"><div style="width:42px;height:42px;border-radius:21px;background:${BRAND.greenSoft};color:${BRAND.greenText};font-family:${FONT};font-size:18px;line-height:42px;font-weight:800;text-align:center;">E</div></td>
<td valign="middle"><div style="font-family:${FONT};font-size:15px;line-height:20px;font-weight:800;color:${BRAND.navy};">The ELLTPulse team</div>
<div style="font-family:${FONT};font-size:13px;line-height:18px;color:${BRAND.muted};">ELLTPulse</div></td>
</tr></table>
</td></tr></table>`

  const reason = 'You are getting this email from the ELLTPulse team because you have an ELLTPulse account.'
  const footer = [
    esc(reason),
    unsubscribeUrl ? `<a href="${esc(unsubscribeUrl)}" target="_blank" style="color:${BRAND.muted};text-decoration:underline;">Unsubscribe from progress emails and news</a>` : '',
    replyable ? 'Questions? Just reply to this email.' : '',
  ].filter(Boolean).join('<br>')

  return {
    subject: test ? `[Test] ${subj}` : subj,
    html: layout({ title: subj, preheader, label: 'News from ELLTPulse', top, body, footer, origin }),
    text: [
      subj, '', text, '',
      link ? `${label}: ${link}\n` : '',
      'The ELLTPulse team', '',
      reason,
      unsubscribeUrl ? `Unsubscribe from progress emails and news: ${unsubscribeUrl}` : '',
      replyable ? 'Questions? Just reply to this email.' : '',
    ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n'),
  }
}
