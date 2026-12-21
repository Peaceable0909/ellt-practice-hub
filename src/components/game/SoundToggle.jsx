import { useState } from 'react'
import { Volume2, VolumeX, Vibrate, VibrateOff } from 'lucide-react'
import useFeedback from './useFeedback'
import { setFeedback, sfx, buzz, canVibrate } from '../../lib/feedback'

// The two switches. SoundToggle is the small speaker button in a lesson or the Daily 5 (where a student wants it quick, in a quiet room);
// FeedbackSwitches are the Sounds and Vibration rows in the account menu. Turning one on plays a sample, so the student hears what it is.

/** Switch sounds, playing a sample when they come on. */
export function switchSound(on) {
  setFeedback('sound', on)
  if (on) sfx('correct')
}

/** Switch vibration, buzzing a sample when it comes on. */
export function switchHaptics(on) {
  setFeedback('haptics', on)
  if (on) buzz('wrong')
}

export default function SoundToggle() {
  const on = useFeedback().sound
  return (
    <button type="button" role="switch" aria-checked={on} aria-label="Sounds" title={on ? 'Sounds are on. Tap to turn them off.' : 'Sounds are off. Tap to turn them on.'}
      onClick={() => switchSound(!on)} data-testid="sound-toggle"
      style={{ width: 40, height: 40, borderRadius: 12, border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)', background: 'var(--bg2)', color: on ? 'var(--text)' : 'var(--textM)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, padding: 0 }}>
      {on ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
    </button>
  )
}

function Row({ icon: Icon, label, on, onChange, testid }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onChange} data-testid={testid}
      style={{ width: '100%', boxSizing: 'border-box', padding: '12px 16px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', fontFamily: 'Nunito, sans-serif', fontSize: 14, fontWeight: 700, color: 'var(--text)', textAlign: 'left' }}
      onMouseEnter={e => { e.currentTarget.style.background = 'var(--bg3)' }} onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}>
      <Icon size={15} color="var(--textM)" aria-hidden="true" />
      <span style={{ flex: 1 }}>{label}</span>
      <span aria-hidden="true" style={{ fontSize: 12, fontWeight: 900, padding: '3px 10px', borderRadius: 99, border: `2px solid ${on ? 'var(--green)' : 'var(--border)'}`, background: on ? 'var(--greenBg)' : 'var(--bg3)', color: on ? 'var(--greenT)' : 'var(--textM)' }}>{on ? 'On' : 'Off'}</span>
    </button>
  )
}

/** The rows for the account menu. The vibration row only shows on a phone or tablet that can vibrate. */
export function FeedbackSwitches() {
  const f = useFeedback()
  const [vibrates] = useState(() => typeof window !== 'undefined' && typeof navigator !== 'undefined' && canVibrate(window, navigator))
  return (
    <div role="group" aria-label="Sounds and vibration" style={{ borderTop: '2px solid var(--border)' }}>
      <Row icon={f.sound ? Volume2 : VolumeX} label="Sounds" on={f.sound} onChange={() => switchSound(!f.sound)} testid="menu-sound" />
      {vibrates && <Row icon={f.haptics ? Vibrate : VibrateOff} label="Vibration" on={f.haptics} onChange={() => switchHaptics(!f.haptics)} testid="menu-haptics" />}
    </div>
  )
}
