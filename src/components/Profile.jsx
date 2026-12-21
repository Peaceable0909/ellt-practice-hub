// "Your buddy": the student's profile picture. They pick a character and its look from a fixed set of parts; the choice is saved in
// their account (user_metadata.avatar, see src/lib/avatar.js) and shows in the header, on Today and Progress, and to their mentor.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Check, Dices, Lock, RotateCcw } from 'lucide-react'
import Avatar from './Avatar'
import { supabase } from '../lib/supabase'
import { rememberUser, useFreshUser } from '../lib/freshUser'
import {
  PARTS, avatarOrDefault, sameAvatar, randomAvatar, isUnlocked, levelNeeded, lockedParts, describeAvatar,
} from '../lib/avatar'
import { levelFor, totalXp, LEVEL_NAMES } from '../lib/game'
import { quietCard, sectionLabel } from './PlanBits'

// How each group is shown: as little pictures of the whole buddy with that part swapped in, or as colour swatches
const GROUPS = [
  { key: 'buddy', title: 'Buddy',         show: 'picture' },
  { key: 'fur',   title: 'Fur colour',    show: 'swatch', color: p => p.main },
  { key: 'face',  title: 'Face',          show: 'picture' },
  { key: 'gear',  title: 'Gear',          show: 'picture' },
  { key: 'bg',    title: 'Background',    show: 'swatch', color: p => p.color },
]

// A flat colour cannot say "starry", so the Starry night swatch gets a few stars
const SWATCH_STARS = {
  galaxy: 'radial-gradient(circle at 26% 30%, #fff 0 1.6px, transparent 2.2px), radial-gradient(circle at 68% 24%, #ffe9a8 0 1.3px, transparent 2px), radial-gradient(circle at 58% 70%, #fff 0 1.6px, transparent 2.2px), radial-gradient(circle at 24% 72%, #ffe9a8 0 1.1px, transparent 1.8px)',
}

const lockText = (part, level) => `${part.label} unlocks at level ${levelNeeded(part)} (${LEVEL_NAMES[levelNeeded(part) - 1]}). You are level ${level}.`

function Option({ group, part, draft, level, selected, onPick }) {
  const locked = !isUnlocked(part, level)
  const name = locked ? `${part.label}, unlocks at level ${levelNeeded(part)}` : part.label
  const ring = selected ? 'var(--green)' : 'var(--border)'
  if (group.show === 'swatch') {
    return (
      <button type="button" onClick={() => onPick(group.key, part)} aria-pressed={selected} aria-label={name} title={name} aria-disabled={locked || undefined} data-part={`${group.key}:${part.id}`}
        style={{ position: 'relative', width: 44, height: 44, borderRadius: '50%', cursor: 'pointer', padding: 0, background: group.color(part), backgroundImage: SWATCH_STARS[part.id], border: `3px solid ${ring}`, boxShadow: selected ? '0 0 0 3px var(--greenBg)' : 'none', opacity: locked ? 0.5 : 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
        {selected && <Check size={20} strokeWidth={4} aria-hidden="true" style={{ filter: 'drop-shadow(0 1px 1px rgba(0,0,0,.5))' }} />}
        {locked && <Lock size={16} aria-hidden="true" style={{ filter: 'drop-shadow(0 1px 1px rgba(0,0,0,.6))' }} />}
      </button>
    )
  }
  return (
    <button type="button" onClick={() => onPick(group.key, part)} aria-pressed={selected} aria-label={name} aria-disabled={locked || undefined} data-part={`${group.key}:${part.id}`}
      style={{ position: 'relative', width: 78, padding: '6px 4px 5px', borderRadius: 16, cursor: 'pointer', fontFamily: 'Nunito, sans-serif', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
        border: `3px solid ${ring}`, background: selected ? 'var(--greenBg)' : 'var(--bg2)', color: 'var(--text)' }}>
      <span style={{ display: 'block', opacity: locked ? 0.4 : 1, filter: locked ? 'grayscale(1)' : 'none' }}>
        <Avatar avatar={{ ...draft, [group.key]: part.id }} size={52} />
      </span>
      <span style={{ fontSize: 11, fontWeight: 800, lineHeight: 1.2, color: locked ? 'var(--textM)' : 'var(--text)' }}>{part.label}</span>
      {locked && (
        <span aria-hidden="true" style={{ position: 'absolute', top: 4, right: 4, display: 'inline-flex', alignItems: 'center', gap: 2, padding: '2px 5px', borderRadius: 99, background: 'var(--bg3)', border: '1.5px solid var(--borderB)', fontSize: 10, fontWeight: 900, color: 'var(--textM)' }}>
          <Lock size={10} /> {levelNeeded(part)}
        </span>
      )}
    </button>
  )
}

export default function Profile({ user: sessionUser, results = [], profile }) {
  const { user, fresh } = useFreshUser(sessionUser)
  const saved = useMemo(() => avatarOrDefault(user?.user_metadata?.avatar), [user])
  const lv = useMemo(() => levelFor(totalXp(results)), [results])
  const level = lv.level

  const [draft, setDraft] = useState(saved)
  const [base, setBase] = useState(saved)
  const touched = useRef(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null)              // { kind: 'ok' | 'bad' | 'hint', text }
  const [wasFresh, setWasFresh] = useState(fresh)

  // The first copy of the account can be a few days old. When the server's copy arrives, use it, unless the student already started choosing.
  useEffect(() => {
    if (fresh && !wasFresh) {
      setWasFresh(true)
      setBase(saved)
      if (!touched.current) setDraft(saved)
    }
  }, [fresh, wasFresh, saved])

  // "Try it on" from the level-up message arrives here with the new part named in the address state: put it on, once
  const location = useLocation()
  const navigate = useNavigate()
  const tryOn = location.state?.tryOn
  useEffect(() => {
    if (!tryOn) return
    const part = PARTS[tryOn.key]?.find(p => p.id === tryOn.id)
    navigate(location.pathname, { replace: true, state: null })          // used once: a refresh or the back button must not put it on again
    if (!part || !isUnlocked(part, level)) return
    touched.current = true
    setDraft(d => ({ ...d, [tryOn.key]: part.id }))
    setNote({ kind: 'hint', text: `You are trying on: ${part.label}. Tap Save to keep it.` })
  }, [tryOn, level, navigate, location.pathname])

  const dirty = !sameAvatar(draft, base)
  const stuck = lockedParts(draft, level)           // a look that uses parts the student has not unlocked cannot be saved
  const statusText = note?.text || (stuck.length ? 'This look uses something you have not unlocked yet, so it cannot be saved.' : '')
  const displayName = profile?.full_name?.trim().split(' ')[0] || user?.email?.split('@')[0] || 'You'
  const nextUnlocks = useMemo(() => Object.values(PARTS).flat().filter(p => levelNeeded(p) > level).sort((a, b) => levelNeeded(a) - levelNeeded(b)).slice(0, 3), [level])

  function pick(key, part) {
    if (!isUnlocked(part, level)) { setNote({ kind: 'hint', text: lockText(part, level) }); return }
    touched.current = true
    setNote(null)
    setDraft(d => ({ ...d, [key]: part.id }))
  }

  function surprise() {
    touched.current = true
    setNote(null)
    setDraft(randomAvatar(level))
  }

  function undo() {
    setDraft(base)
    setNote(null)
  }

  async function save() {
    if (!dirty || stuck.length || busy) return
    setBusy(true); setNote(null)
    try {
      const { data, error } = await supabase.auth.updateUser({ data: { avatar: { ...draft } } })
      if (error) throw error
      rememberUser(data?.user)
      setBase(draft)
      setNote({ kind: 'ok', text: 'Saved. This is your buddy now.' })
    } catch {
      setNote({ kind: 'bad', text: 'Could not save. Check your connection and try again.' })
    }
    setBusy(false)
  }

  return (
    <div className="app-container fade-up" style={{ maxWidth: 640 }}>
      <h1 style={{ fontSize: 24, fontWeight: 900, color: 'var(--text)', lineHeight: 1.2, margin: 0 }}>Your buddy</h1>
      <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)', margin: '4px 0 14px', lineHeight: 1.5 }}>Pick a look for your profile picture. You and your mentor will see it.</p>

      <section aria-label="Preview" style={{ ...quietCard, padding: '16px', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
        <Avatar avatar={draft} size={132} title data-testid="profile-preview" style={{ border: '4px solid var(--border)' }} />
        <div style={{ flex: '1 1 150px', minWidth: 0 }}>
          <div style={{ fontSize: 20, fontWeight: 900, color: 'var(--text)', lineHeight: 1.2, overflowWrap: 'anywhere' }}>{displayName}</div>
          <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--purpleT)', marginTop: 4 }}>Level {level} · {lv.name}</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', marginTop: 6, lineHeight: 1.45 }}>
            {nextUnlocks.length
              ? <>Still to unlock: {nextUnlocks.map(p => `${p.label} (level ${levelNeeded(p)})`).join(', ')}. Every lesson and practice earns XP.</>
              : 'You have unlocked everything.'}
          </div>
        </div>
        <button type="button" className="duo-btn duo-btn-outline" onClick={surprise} style={{ padding: '10px 14px', fontSize: 12, width: 'auto' }}><Dices size={16} aria-hidden="true" /> Surprise me</button>
      </section>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 18 }}>
        {GROUPS.map(g => (
          <section key={g.key} aria-labelledby={`pg-${g.key}`}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
              <h2 id={`pg-${g.key}`} style={{ ...sectionLabel, margin: 0 }}>{g.title}</h2>
              <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)' }}>{PARTS[g.key].find(p => p.id === draft[g.key])?.label}</span>
            </div>
            <div role="group" aria-labelledby={`pg-${g.key}`} style={{ display: 'flex', flexWrap: 'wrap', gap: g.show === 'swatch' ? 10 : 8 }}>
              {PARTS[g.key].map(p => <Option key={p.id} group={g} part={p} draft={draft} level={level} selected={draft[g.key] === p.id} onPick={pick} />)}
            </div>
          </section>
        ))}
      </div>

      {/* The Save bar stays in view while the options scroll, so the message about saving lives in it: a failure is seen wherever the student has scrolled to */}
      <div className="profile-bar">
        <div role="status" aria-live="polite" style={{ flex: '1 0 100%', fontSize: 13, fontWeight: 800, lineHeight: 1.4, marginBottom: statusText ? 8 : 0, color: note?.kind === 'ok' ? 'var(--greenT)' : note?.kind === 'bad' ? 'var(--coral)' : 'var(--textD)' }}>
          {statusText}
        </div>
        <Avatar avatar={draft} size={44} />
        <div className="profile-bar-btns">
          {dirty && <button type="button" className="duo-btn duo-btn-outline" onClick={undo} style={{ padding: '10px 14px', fontSize: 12 }}><RotateCcw size={15} aria-hidden="true" /> Undo</button>}
          <button type="button" className="duo-btn duo-btn-green profile-bar-save" onClick={save} disabled={!dirty || busy || stuck.length > 0} style={{ padding: '10px 18px', fontSize: 13 }}>
            {busy ? 'Saving…' : <><Check size={16} strokeWidth={3} aria-hidden="true" /> Save</>}
          </button>
        </div>
      </div>

      <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', margin: '14px 0 0', textAlign: 'center' }}>
        <Link to="/today" style={{ color: 'var(--blueT)', fontWeight: 800 }}>Back to Today</Link>
        <span aria-hidden="true"> · </span>
        <span>{describeAvatar(draft)}</span>
      </p>
    </div>
  )
}
