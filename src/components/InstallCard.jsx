// Putting ELLTPulse on a home screen. Two small pieces, both reading src/lib/install.js:
//   InstallCard  a card on Today, shown once the student has done something (a lesson or a practice) and has not said "Not now" lately
//   InstallRow   a row in the account menu, always there while installing is possible
// Neither shows when the app is already installed or the browser cannot install it. On an iPhone or iPad there is no install button
// to press (Safari only offers it in the Share menu), so both show the steps instead.
import { useState } from 'react'
import { Download, Share, Smartphone } from 'lucide-react'
import useInstall from './useInstall'
import { install } from '../lib/install'
import { quietCard } from './PlanBits'

const btn = primary => ({
  minHeight: 38, padding: '7px 14px', borderRadius: 12, fontFamily: 'Nunito, sans-serif', fontWeight: 900, fontSize: 13, cursor: 'pointer',
  border: `2px solid ${primary ? 'var(--green)' : 'transparent'}`, borderBottom: `4px solid ${primary ? 'var(--greenD)' : 'transparent'}`,
  background: primary ? 'var(--green)' : 'transparent', color: primary ? '#fff' : 'var(--textM)',
})

/** The steps for an iPhone or iPad, which have no install button. */
function IosSteps() {
  return (
    <>
      Tap the Share button <Share size={13} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> in Safari, then choose "Add to Home Screen".
    </>
  )
}

export default function InstallCard({ engaged = true }) {
  const s = useInstall()
  if (!engaged || !s.show) return null
  const ios = s.platform === 'ios'
  const phone = ios || s.platform === 'android'
  return (
    <section aria-label="Install the app" data-testid="install-card"
      style={{ ...quietCard, padding: '12px 14px', borderColor: 'var(--green)', background: 'var(--greenBg)', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <Smartphone size={22} color="var(--greenT)" style={{ flexShrink: 0 }} aria-hidden="true" />
      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>{phone ? 'Put ELLTPulse on your home screen' : 'Install ELLTPulse'}</div>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.5 }}>
          {ios
            ? <><IosSteps /> It then opens full screen, like any other app.</>
            : phone
              ? 'Open it in one tap, full screen, like any other app. It is free and takes a few seconds.'
              : 'Open it in its own window, like any other app. It is free and takes a few seconds.'}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        {!ios && <button type="button" onClick={() => { install.prompt() }} style={btn(true)} data-testid="install-go">Install app</button>}
        <button type="button" onClick={() => install.snooze()} style={btn(ios)} data-testid="install-later">{ios ? 'Got it' : 'Not now'}</button>
      </div>
    </section>
  )
}

/** The row for the account menu. `onDone` closes the menu when the browser's own question is about to open. */
export function InstallRow({ onDone }) {
  const s = useInstall()
  const [steps, setSteps] = useState(false)
  if (!s.available) return null
  const showSteps = s.platform === 'ios' && !s.canPrompt
  const tap = () => {
    if (showSteps) { setSteps(open => !open); return }
    onDone?.()
    install.prompt()
  }
  return (
    <div style={{ borderBottom: '1px solid var(--border)' }}>
      <button type="button" onClick={tap} aria-expanded={showSteps ? steps : undefined} data-testid="menu-install"
        style={{ width: '100%', boxSizing: 'border-box', padding: '12px 16px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', fontFamily: 'Nunito, sans-serif', fontSize: 14, fontWeight: 700, color: 'var(--text)', textAlign: 'left', transition: 'background .15s' }}
        onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg3)' }} onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}>
        <Download size={15} color="var(--textM)" aria-hidden="true" />{showSteps ? 'Add to Home Screen' : 'Install app'}
      </button>
      {showSteps && steps && (
        <div style={{ padding: '0 16px 12px 43px', fontSize: 12, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.5 }}><IosSteps /></div>
      )}
    </div>
  )
}
