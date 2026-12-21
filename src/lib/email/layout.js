// The ELLTPulse email frame and the small building blocks every email is made from.
//
// Built the way email apps need: nested tables, inline styles, a light background that is spelled out
// everywhere (so dark-mode inversion has little to change), images with text fallbacks, and a hidden
// preview line. The widest part is 600px and everything stacks cleanly on a phone.
import { BRAND, FONT, esc } from './brand.js'

const px = n => `${n}px`

/** One paragraph of ordinary text. `html` must already be escaped. */
export const para = (html, { size = 16, color = BRAND.ink, bottom = 16, weight = 400 } = {}) =>
  `<p style="margin:0 0 ${px(bottom)};font-family:${FONT};font-size:${px(size)};line-height:${px(Math.round(size * 1.6))};font-weight:${weight};color:${color};">${html}</p>`

export const heading = (text, { size = 26 } = {}) =>
  `<h1 class="h1" style="margin:0 0 12px;font-family:${FONT};font-size:${px(size)};line-height:${px(Math.round(size * 1.25))};font-weight:800;letter-spacing:-0.4px;color:${BRAND.navy};">${esc(text)}</h1>`

/** A button that works in every mail app: a coloured table cell holding a link. `href` must be an https address. */
export const button = (href, label) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 4px;"><tr>
<td align="center" bgcolor="${BRAND.green}" style="background:${BRAND.green};border-radius:14px;border-bottom:4px solid ${BRAND.greenDark};">
<a href="${esc(href)}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:${FONT};font-size:16px;line-height:20px;font-weight:800;color:${BRAND.navy};text-decoration:none;border-radius:14px;">${esc(label)}</a>
</td></tr></table>`

/** A filled bar for progress. pct is 0 to 100. */
export function bar(pct) {
  const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)))
  const filled = p === 0 ? '' : `<td width="${p}%" style="width:${p}%;height:12px;line-height:12px;font-size:0;background:${BRAND.green};">&nbsp;</td>`
  const rest = p === 100 ? '' : `<td style="height:12px;line-height:12px;font-size:0;background:${BRAND.line};">&nbsp;</td>`
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-radius:99px;overflow:hidden;background:${BRAND.line};"><tr>${filled}${rest}</tr></table>`
}

/** A soft box with a coloured edge, used for tips and notes. `html` must already be escaped. */
export const callout = (title, html, { edge = BRAND.blue, bg = BRAND.blueSoft, titleColor = BRAND.blue } = {}) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 4px;"><tr>
<td style="background:${bg};border-left:4px solid ${edge};border-radius:4px 14px 14px 4px;padding:14px 18px;">
<div style="font-family:${FONT};font-size:12px;line-height:16px;font-weight:800;letter-spacing:0.8px;text-transform:uppercase;color:${titleColor};margin-bottom:5px;">${esc(title)}</div>
<div style="font-family:${FONT};font-size:15px;line-height:24px;color:${BRAND.ink};">${html}</div>
</td></tr></table>`

/** A row of plain number tiles: [{ value, label, bg?, color? }]. Text is escaped here. Two to four tiles fit a phone. */
export function stats(items) {
  const n = items.length
  const width = Math.floor(100 / n)
  const cells = items.map((it, i) => `<td width="${width}%" align="center" valign="top" style="width:${width}%;background:${it.bg || BRAND.soft};border-radius:14px;padding:16px 6px 14px;">
<div style="font-family:${FONT};font-size:24px;line-height:30px;font-weight:800;color:${it.color || BRAND.navy};">${esc(it.value)}</div>
<div style="font-family:${FONT};font-size:11px;line-height:14px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;color:${BRAND.muted};">${esc(it.label)}</div>
</td>${i < n - 1 ? '<td width="10" style="width:10px;">&nbsp;</td>' : ''}`).join('\n')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 20px;"><tr>
${cells}
</tr></table>`
}

/** A short numbered list, for things that really are in order: [{ title, text }]. Text is escaped here. */
export function steps(items) {
  return items.map((it, i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;"><tr>
<td width="44" valign="top" style="width:44px;padding-top:1px;"><div style="width:32px;height:32px;border-radius:16px;background:${BRAND.greenSoft};color:${BRAND.greenText};font-family:${FONT};font-size:15px;line-height:32px;font-weight:800;text-align:center;">${i + 1}</div></td>
<td valign="top"><div style="font-family:${FONT};font-size:16px;line-height:22px;font-weight:800;color:${BRAND.navy};">${esc(it.title)}</div>
<div style="font-family:${FONT};font-size:15px;line-height:23px;color:${BRAND.ink};">${esc(it.text)}</div></td>
</tr></table>`).join('')
}

/**
 * The whole email.
 *  title      browser/tab title (also read by some mail apps)
 *  preheader  the grey preview line next to the subject in the inbox
 *  label      small coloured line above the headline ("Daily plan")
 *  top        optional HTML above that line (used for the "this is a test" notice)
 *  body       HTML for the main part, built from the helpers above
 *  footer     HTML for the small print under the card (already escaped)
 *  origin     https address of the site, used for the logo image
 */
export function layout({ title, preheader = '', label = '', top = '', body, footer = '', origin = '' }) {
  const logo = origin
    ? `<td width="66" valign="middle" style="width:66px;padding-right:10px;"><img src="${esc(origin)}/brand/mascot-email.png" width="56" height="45" alt="" style="display:block;width:56px;height:45px;border:0;"></td>`
    : ''
  const eyebrow = label
    ? `<div style="margin:0 0 10px;font-family:${FONT};font-size:12px;line-height:16px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:${BRAND.greenText};">${esc(label)}</div>`
    : ''
  // Spaces after the preview text stop mail apps from pulling the first words of the email into the preview.
  const hidden = `${esc(preheader)}${'&nbsp;&zwnj;'.repeat(60)}`
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${esc(title)}</title>
<style>
body{margin:0;padding:0;background:${BRAND.page};-webkit-text-size-adjust:100%;}
table{border-spacing:0;mso-table-lspace:0pt;mso-table-rspace:0pt;}
img{border:0;outline:none;text-decoration:none;}
a{color:${BRAND.blue};}
@media (max-width:620px){
  .wrap{width:100%!important;}
  .px{padding-left:22px!important;padding-right:22px!important;}
  .h1{font-size:24px!important;line-height:30px!important;}
}
</style>
</head>
<body style="margin:0;padding:0;background:${BRAND.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${BRAND.page};font-size:1px;line-height:1px;mso-hide:all;">${hidden}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.page}" style="background:${BRAND.page};"><tr><td align="center" style="padding:24px 12px 32px;">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">
<tr><td style="background:#FFFFFF;border:1px solid ${BRAND.line};border-radius:22px;overflow:hidden;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td bgcolor="${BRAND.green}" style="height:6px;line-height:6px;font-size:0;background:${BRAND.green};">&nbsp;</td></tr>
<tr><td class="px" style="padding:20px 32px 6px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
${logo}<td valign="middle" style="font-family:${FONT};font-size:24px;line-height:28px;font-weight:800;letter-spacing:-0.5px;color:${BRAND.navy};white-space:nowrap;">ELLT<span style="color:${BRAND.green};">P</span>ulse</td>
</tr></table>
</td></tr>
<tr><td class="px" style="padding:18px 32px 30px;">
${top}${eyebrow}${body}
</td></tr>
</table>
</td></tr>
<tr><td class="px" align="center" style="padding:18px 28px 0;font-family:${FONT};font-size:12px;line-height:19px;color:${BRAND.muted};">
${footer}
<div style="margin-top:10px;color:${BRAND.faint};">ELLTPulse is an independent English exam practice site.</div>
</td></tr>
</table>
</td></tr></table>
</body>
</html>`
}
