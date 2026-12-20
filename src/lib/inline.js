// A tiny markup for the text of the study guides (src/components/topics/): **bold** and [a link](/page) or [a link](https://site).
// Nothing else, so the guides cannot contain HTML. Pure code, so a test can read every link a guide holds.

const PATTERN = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g

/** The pieces of a text: { type: 'text' | 'bold' | 'link', text, href? }. */
export function tokens(text) {
  const source = String(text ?? '')
  const out = []
  let last = 0
  for (const m of source.matchAll(PATTERN)) {
    if (m.index > last) out.push({ type: 'text', text: source.slice(last, m.index) })
    if (m[1] !== undefined) out.push({ type: 'bold', text: m[1] })
    else out.push({ type: 'link', text: m[2], href: m[3] })
    last = m.index + m[0].length
  }
  if (last < source.length) out.push({ type: 'text', text: source.slice(last) })
  return out
}

/** The text with the markup taken out, for counting words. */
export const plain = text => tokens(text).map(t => t.text).join('')

/** Every link in a text, as written: '/page' or 'https://…'. */
export const linksIn = text => tokens(text).filter(t => t.type === 'link').map(t => t.href)
