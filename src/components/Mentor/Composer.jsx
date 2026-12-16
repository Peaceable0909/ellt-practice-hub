// The message window: pick a template, edit it, then send it however suits the student.
import { useEffect, useRef, useState } from 'react'
import { X, Copy, Check, Mail, MessageCircle, Send, Pin } from 'lucide-react'
import { callMentor } from '../../lib/mentorApi'
import { TEMPLATES, TEMPLATE_ORDER, draftFor } from './templates'
import { Btn, Avatar, fieldStyle, sectionLabel } from './ui'

const NOTE_MAX = 400

export default function Composer({ student, initialTemplate = 'blank', mentor, onClose, onNoteSaved }) {
  const [tpl, setTpl] = useState(initialTemplate)
  const [draft, setDraft] = useState(() => draftFor(initialTemplate, student, mentor.name))
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(null)       // 'send' | 'pin'
  const [copied, setCopied] = useState(false)
  const [status, setStatus] = useState(null)   // { tone: 'ok' | 'bad', text }
  const area = useRef(null)
  const wide = typeof window !== 'undefined' && window.innerWidth >= 640

  useEffect(() => {
    area.current?.focus()
    const onKey = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])

  // An untouched draft follows the signing name; one the mentor has edited is left alone.
  const signedAs = useRef(mentor.name)
  useEffect(() => {
    if (signedAs.current === mentor.name) return
    signedAs.current = mentor.name
    if (!dirty) setDraft(draftFor(tpl, student, mentor.name))
  }, [mentor.name]) // eslint-disable-line react-hooks/exhaustive-deps

  function choose(key) {
    if (key === tpl) return
    if (dirty && !window.confirm('Replace what you have written with this template?')) return
    setTpl(key); setDraft(draftFor(key, student, mentor.name)); setDirty(false); setStatus(null)
  }
  const edit = patch => { setDraft(d => ({ ...d, ...patch })); setDirty(true); setStatus(null) }

  async function copy() {
    try { await navigator.clipboard.writeText(draft.body) }
    catch { area.current?.select(); document.execCommand?.('copy') }
    setCopied(true); setTimeout(() => setCopied(false), 1800)
  }

  async function send() {
    setBusy('send'); setStatus(null)
    const res = await callMentor('broadcast', { userIds: [student.id], subject: draft.subject, message: draft.body })
    setBusy(null)
    setStatus(res.ok && res.sent === 1 ? { tone: 'ok', text: `Emailed ${student.name.split(' ')[0]}.` } : { tone: 'bad', text: res.problemMessage || res.message || 'The email could not be sent. Try WhatsApp or copy the message.' })
  }

  async function pin() {
    setBusy('pin'); setStatus(null)
    const res = await callMentor('note', { userId: student.id, focus: student.mentor?.focus || '', note: draft.body.slice(0, NOTE_MAX) })
    setBusy(null)
    if (res.ok) { setStatus({ tone: 'ok', text: 'Pinned. They will see it on their Today screen.' }); onNoteSaved?.(res.mentor) }
    else setStatus({ tone: 'bad', text: res.message || 'Could not save the note.' })
  }

  const text = encodeURIComponent(draft.body)
  const tooLong = draft.body.length > NOTE_MAX

  return (
    <div onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,.55)', display: 'flex', alignItems: wide ? 'center' : 'flex-end', justifyContent: 'center', padding: wide ? 16 : 0, animation: 'fadeIn .15s ease-out' }}>
      <div role="dialog" aria-modal="true" aria-label={`Message ${student.name}`}
        style={{ width: '100%', maxWidth: 560, maxHeight: '92vh', overflowY: 'auto', background: 'var(--bg)', border: '2px solid var(--border)', borderBottom: wide ? '2px solid var(--border)' : 'none', borderRadius: wide ? 22 : '22px 22px 0 0', padding: '16px 16px 22px', animation: 'slideUp .2s ease-out' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <Avatar name={student.name} avatar={student.avatar} size={36} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 900, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Message {student.name}</div>
            <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600 }}>Pick a starting point, then make it yours.</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: 'none', background: 'transparent', color: 'var(--textM)', cursor: 'pointer', padding: 8 }}><X size={20} /></button>
        </div>

        <div role="group" aria-label="Templates" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {TEMPLATE_ORDER.map(k => (
            <button key={k} type="button" onClick={() => choose(k)} aria-pressed={tpl === k}
              style={{ padding: '6px 11px', borderRadius: 99, fontSize: 12, fontWeight: 800, fontFamily: 'Nunito, sans-serif', cursor: 'pointer', border: `2px solid ${tpl === k ? 'var(--blue)' : 'var(--border)'}`, background: tpl === k ? 'var(--blueBg)' : 'var(--bg2)', color: tpl === k ? 'var(--blueT)' : 'var(--textM)' }}>
              {TEMPLATES[k].label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>
          <label htmlFor="mentor-sign">Signing as</label>
          <input id="mentor-sign" value={mentor.customName} maxLength={30} placeholder={mentor.name} onChange={e => mentor.setName(e.target.value)}
            style={{ ...fieldStyle, width: 170, padding: '6px 10px', fontSize: 13 }} />
        </div>

        <label style={{ ...sectionLabel, display: 'block', marginBottom: 5 }} htmlFor="mentor-msg">Message</label>
        <textarea id="mentor-msg" ref={area} value={draft.body} onChange={e => edit({ body: e.target.value })} rows={7} style={{ ...fieldStyle, resize: 'vertical', lineHeight: 1.55 }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: tooLong ? 'var(--amberT)' : 'var(--textM)', fontWeight: 700, margin: '5px 2px 12px' }}>
          <span>{draft.body.length} characters</span>
          {tooLong && mentor.canNote && <span>Pinned notes are cut at {NOTE_MAX}.</span>}
        </div>

        {mentor.canBroadcast && (
          <>
            <label style={{ ...sectionLabel, display: 'block', marginBottom: 5 }} htmlFor="mentor-subj">Email subject</label>
            <input id="mentor-subj" value={draft.subject} onChange={e => edit({ subject: e.target.value })} maxLength={120} style={{ ...fieldStyle, marginBottom: 12 }} />
          </>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Btn tone="blue" onClick={copy}>{copied ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy</>}</Btn>
          <Btn href={`https://wa.me/?text=${text}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> WhatsApp</Btn>
          {student.email && <Btn href={`mailto:${student.email}?subject=${encodeURIComponent(draft.subject)}&body=${text}`}><Mail size={15} /> Email app</Btn>}
          {mentor.canBroadcast && <Btn tone="green" disabled={busy || !draft.body.trim()} onClick={send}><Send size={15} /> {busy === 'send' ? 'Sending...' : 'Send from ELLTPulse'}</Btn>}
          {mentor.canNote && <Btn disabled={busy || !draft.body.trim()} onClick={pin} title="Shows on their Today screen"><Pin size={15} /> {busy === 'pin' ? 'Pinning...' : 'Pin on their Today'}</Btn>}
        </div>
        {!mentor.canBroadcast && !mentor.canNote && (
          <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600, marginTop: 10, lineHeight: 1.5 }}>
            Sending from ELLTPulse and pinning notes switch on once the mentor settings are added (see the setup card on the Today tab).
          </div>
        )}
        <div aria-live="polite" style={{ minHeight: 22, marginTop: 10, fontSize: 13, fontWeight: 800, color: status?.tone === 'bad' ? 'var(--coralT)' : 'var(--greenT)' }}>{status?.text}</div>
      </div>
    </div>
  )
}
