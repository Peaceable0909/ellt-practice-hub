// Browser speech helpers for the DET drills. Everything degrades: when speech recognition or
// speech synthesis is missing (Firefox, some in-app browsers) the callers fall back to typing
// and to showing text, so no drill depends on them.
import { useCallback, useEffect, useRef, useState } from 'react'

const getRecognition = () => (typeof window === 'undefined' ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null)

/**
 * Live speech-to-text. start() begins listening, stop() resolves with the final transcript.
 * Chrome ends a "continuous" session by itself after a pause, so it is restarted while wanted.
 */
export function useSpeechRecognition({ lang = 'en-US' } = {}) {
  const supported = !!getRecognition()
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')            // '' | 'denied' | 'network' | 'unsupported'
  const recRef = useRef(null)
  const wantRef = useRef(false)
  const textRef = useRef('')
  const interimRef = useRef('')
  const endResolvers = useRef([])

  const finish = useCallback(() => {
    const text = (textRef.current + ' ' + interimRef.current).replace(/\s+/g, ' ').trim()
    endResolvers.current.splice(0).forEach(r => r(text))
    return text
  }, [])

  const start = useCallback(() => {
    const Rec = getRecognition()
    if (!Rec) { setError('unsupported'); return false }
    setError('')
    textRef.current = ''; interimRef.current = ''
    setTranscript(''); setInterim('')
    wantRef.current = true
    const r = new Rec()
    r.continuous = true
    r.interimResults = true
    r.lang = lang
    r.onresult = e => {
      let fin = '', tmp = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const piece = e.results[i][0].transcript
        if (e.results[i].isFinal) fin += piece + ' '
        else tmp += piece
      }
      if (fin) { textRef.current = (textRef.current + ' ' + fin).replace(/\s+/g, ' ').trim(); setTranscript(textRef.current) }
      interimRef.current = tmp
      setInterim(tmp)
    }
    r.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { wantRef.current = false; setError('denied') }
      else if (e.error === 'network') { wantRef.current = false; setError('network') }
      // 'no-speech' and 'aborted' are normal pauses: onend restarts below
    }
    r.onend = () => {
      if (wantRef.current) { try { r.start(); return } catch { /* fall through to finish */ } }
      setListening(false)
      finish()
    }
    try { r.start() } catch { setError('unsupported'); return false }
    recRef.current = r
    setListening(true)
    return true
  }, [lang, finish])

  const stop = useCallback(() => new Promise(resolve => {
    wantRef.current = false
    const r = recRef.current
    if (!r) { resolve(finish()); return }
    endResolvers.current.push(resolve)
    try { r.stop() } catch { /* already stopped */ }
    // Safety net: some browsers never fire onend after stop()
    setTimeout(() => { setListening(false); finish() }, 1500)
    recRef.current = null
  }), [finish])

  const reset = useCallback(() => {
    textRef.current = ''; interimRef.current = ''
    setTranscript(''); setInterim(''); setError('')
  }, [])

  useEffect(() => () => {
    wantRef.current = false
    try { recRef.current?.abort() } catch { /* ignore */ }
  }, [])

  return { supported, listening, transcript, interim, error, start, stop, reset }
}

/** Text-to-speech for the Interactive Listening conversations. */
export function useTTS() {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null
  const [voices, setVoices] = useState(() => (synth ? synth.getVoices() : []))
  const [speaking, setSpeaking] = useState(false)

  useEffect(() => {
    if (!synth) return
    const load = () => setVoices(synth.getVoices())
    load()
    synth.addEventListener?.('voiceschanged', load)
    return () => { synth.removeEventListener?.('voiceschanged', load); synth.cancel() }
  }, [synth])

  const english = voices.filter(v => /^en[-_]/i.test(v.lang))
  const supported = !!synth && english.length > 0

  const speak = useCallback((text, { voice = 0, rate = 0.95 } = {}) => new Promise(resolve => {
    if (!synth || !english.length) { resolve(); return }
    synth.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.voice = english[voice % english.length]
    u.lang = u.voice.lang
    u.rate = rate
    u.onend = () => { setSpeaking(false); resolve() }
    u.onerror = () => { setSpeaking(false); resolve() }
    setSpeaking(true)
    synth.speak(u)
  }), [synth, english.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = useCallback(() => { synth?.cancel(); setSpeaking(false) }, [synth])
  return { supported, speaking, speak, cancel }
}

/**
 * An audio clip with a play limit (the real test allows 3 plays of a Listen and Type clip).
 * `plays` counts started plays; `unlimited` lifts the cap after a question is answered.
 */
export function useLimitedAudio(src, maxPlays = 3) {
  const audioRef = useRef(null)
  const [plays, setPlays] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setPlays(0); setPlaying(false); setFailed(false)
    if (!src) { audioRef.current = null; return undefined }   // nothing to play for this item
    const a = new Audio()
    a.preload = 'auto'
    a.src = src
    a.onended = () => setPlaying(false)
    a.onpause = () => setPlaying(false)
    a.onplay = () => setPlaying(true)
    a.onerror = () => { setFailed(true); setPlaying(false) }
    audioRef.current = a
    return () => { a.pause(); a.removeAttribute('src'); a.load() }
  }, [src])

  const play = useCallback((unlimited = false) => {
    const a = audioRef.current
    if (!a || playing) return
    if (!unlimited && plays >= maxPlays) return
    a.currentTime = 0
    a.play().then(() => { if (!unlimited) setPlays(p => p + 1) }).catch(() => setFailed(true))
  }, [plays, playing, maxPlays])

  const stop = useCallback(() => { audioRef.current?.pause() }, [])
  return { play, stop, plays, left: Math.max(0, maxPlays - plays), playing, failed }
}
