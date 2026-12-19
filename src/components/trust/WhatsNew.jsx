import { Page, p } from './Doc'
import { WHATS_NEW } from '../../lib/trustData'
import { quietCard } from '../PlanBits'

// The changes people can see, newest first. The list is WHATS_NEW in src/lib/trustData.js: add a line there when you ship something a student would notice.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** '2026-12-19' becomes '19 December 2026'. */
const longDate = key => { const [y, m, d] = key.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}` }

export default function WhatsNew(props) {
  const days = [...new Set(WHATS_NEW.map(e => e.date))]
  return (
    <Page {...props} title="What's new"
      meta="What has changed on ELLTPulse lately: new units, new practice, and fixes you can see."
      lead="The changes you can see, newest first.">
      <div style={{ display: 'grid', gap: 12, marginTop: 8 }}>
        {days.map(day => (
          <section key={day} aria-label={longDate(day)} style={{ ...quietCard, padding: '14px 16px' }}>
            <h2 style={{ fontSize: 13, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--textM)', margin: '0 0 8px' }}>
              <time dateTime={day}>{longDate(day)}</time>
            </h2>
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {WHATS_NEW.filter(e => e.date === day).map(e => <li key={e.title} style={{ ...p, margin: '0 0 6px' }}>{e.title}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </Page>
  )
}
