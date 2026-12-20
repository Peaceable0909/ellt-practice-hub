import { Link } from 'react-router-dom'
import { Check, Lock, LockKeyhole, Play, Star, Trophy } from 'lucide-react'
import { challengeSize, challengeNeed, challengeName } from '../../lib/learn/engine'

// One unit of the Learn path: its lessons and its challenge as round nodes on a winding trail.
// Styles for the nodes live in src/index.css (.learn-node); they carry the 3D edge, the pulse of the next lesson and the focus ring.

export const STAGE_W = 320            // the trail is drawn in a fixed 320px column and centred, so it looks the same on every phone
const ROW_H = 118
const TOP = 50                        // room above the first node for its START bubble
const NODE = 68
const BIG = 84                        // the unit challenge is larger
const LABEL_W = 132
const WAVE = [0, 46, 70, 46, 0, -46, -70, -46]   // how far each node sits from the centre; carried on from unit to unit

/** How many nodes a unit draws (its lessons and its challenge), so the next unit can carry the wave on. */
export const nodeCount = unit => unit.lessons.length + 1

/** How a screen reader names a unit's challenge: "Unit challenge, Can, must and should", or just "Checkpoint test". */
const challengeLabel = unit => (unit.challenge?.name ? challengeName(unit) : `${challengeName(unit)}, ${unit.title}`)

/** What a node of a unit behind the one-time payment shows: the work already done stays open, everything else leads to the unlock page. */
function paidNode(node, unit) {
  const name = node.kind === 'challenge' ? challengeLabel(unit) : `Lesson ${node.lesson.n}, ${node.lesson.title}`
  return { cls: 'learn-node-locked', icon: <LockKeyhole size={28} aria-hidden="true" />, sub: 'Full course', to: '/learn/unlock', aria: `${name}. Part of the full course. Opens the page to unlock it.` }
}

function nodeFor(node, unit, blocker, gated, adFirst) {
  const finished = node.kind === 'challenge' ? node.state === 'passed' : node.state === 'done'
  if (gated && !finished) return paidNode(node, unit)
  if (node.kind === 'challenge') {
    const size = challengeSize(unit), need = challengeNeed(unit), label = challengeLabel(unit)
    const tried = node.last && node.last.total > 0 ? ` Last try ${node.last.score} of ${node.last.total}.` : ''
    if (node.state === 'passed') return { cls: 'learn-node-gold', icon: <Trophy size={34} aria-hidden="true" />, sub: 'Passed', aria: `${label}. Passed. Every lesson in this unit counts as done.`, still: true }
    if (node.state === 'open') return { cls: 'learn-node-purple', icon: <Trophy size={34} aria-hidden="true" />, sub: node.last ? `Last try ${node.last.score}/${node.last.total}` : `${size} questions`, to: `/learn/challenge/${unit.id}`, aria: `${label}. ${size} questions. Get ${need} right and every lesson in this unit counts as done.${tried}` }
    return { cls: 'learn-node-locked', icon: <Lock size={28} aria-hidden="true" />, sub: `${size} questions`, aria: `${label}. Locked. Reach this unit to open it.`, notice: `The ${challengeName(unit).toLowerCase()} opens when you reach this unit.` }
  }
  const { lesson, rec } = node
  const name = `Lesson ${lesson.n}, ${lesson.title}`
  if (node.state === 'done') {
    const sub = rec ? `${rec.score}/${rec.total} right` : 'Tested out'
    return { cls: 'learn-node-done', icon: <Check size={32} strokeWidth={4} aria-hidden="true" />, sub, to: `/learn/lesson/${lesson.id}`, perfect: !!rec && rec.total > 0 && rec.score === rec.total,
      aria: `${name}. Finished${rec ? `, ${rec.score} of ${rec.total} right the first time` : ' by passing the unit challenge'}. Open it to practise again.` }
  }
  if (node.state === 'next') {
    return { cls: 'learn-node-next', icon: <Play size={30} fill="currentColor" aria-hidden="true" />, sub: adFirst ? 'Short ad first' : `${lesson.minutes} min`, to: `/learn/lesson/${lesson.id}`, start: true, aria: `${name}. Next lesson, about ${lesson.minutes} minutes.${adFirst ? ' A short ad comes first.' : ''}` }
  }
  const why = blocker ? `Finish "${blocker}" first.` : 'Finish the lessons before it first.'
  return { cls: 'learn-node-locked', icon: <Lock size={28} aria-hidden="true" />, sub: `${lesson.minutes} min`, aria: `${name}. Locked. ${why}`, notice: why }
}

/**
 * `unit` is an entry of the outline index, `unitState` the unit's line from pathState, `progress` and `status` come from the
 * student's rows. `blocker` is the title of the lesson that has to be finished before the locked ones open.
 * `gated`: the unit is behind the one-time payment and this student has not paid, so what they have not finished leads to the unlock page.
 * `adFirst`: the unit starts with a short ad (it is the one the student is about to start): the next lesson says so, and opening it leads to the ad.
 */
export default function UnitPath({ unit, unitState, progress, status, wave0 = 0, blocker, onLocked, gated = false, adFirst = false }) {
  const nodes = [
    ...unit.lessons.map(l => ({ kind: 'lesson', lesson: l, state: status[l.id], rec: progress.lessons[l.id] })),
    { kind: 'challenge', state: unitState.challenge, last: unitState.lastChallenge },
  ]
  const pts = nodes.map((n, i) => ({ x: STAGE_W / 2 + WAVE[(wave0 + i) % WAVE.length], y: TOP + i * ROW_H + BIG / 2, size: n.kind === 'challenge' ? BIG : NODE }))
  const height = pts[pts.length - 1].y + BIG / 2 + 30

  // Dotted trail between neighbours; green where the student has already walked it
  const trail = pts.slice(1).map((p, i) => {
    const a = pts[i]
    const walked = nodes[i].state === 'done' && (nodes[i + 1].state === 'done' || nodes[i + 1].state === 'next')
    const mid = (a.y + p.y) / 2
    return { d: `M ${a.x} ${a.y} C ${a.x} ${mid}, ${p.x} ${mid}, ${p.x} ${p.y}`, walked }
  })

  return (
    <div style={{ display: 'flex', justifyContent: 'center', overflow: 'visible' }}>
      <ol aria-label={`${unit.title}: lessons and challenge`} style={{ position: 'relative', width: STAGE_W, height, margin: 0, padding: 0, listStyle: 'none', flexShrink: 0 }}>
        <svg aria-hidden="true" width={STAGE_W} height={height} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
          {trail.map((t, i) => (
            <path key={i} d={t.d} fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray="0.1 17"
              stroke={t.walked ? 'var(--green)' : 'var(--borderB)'} />
          ))}
        </svg>

        {nodes.map((node, i) => {
          const { x, y, size } = pts[i]
          const v = nodeFor(node, unit, blocker, gated, adFirst)
          const side = x > STAGE_W / 2 + 1 ? 'left' : 'right'       // the label goes to the side the trail is not heading to
          const edge = side === 'right' ? x + size / 2 + 10 : x - size / 2 - 10
          const width = Math.min(LABEL_W, side === 'right' ? STAGE_W - edge : edge)
          const nodeStyle = { left: x - size / 2, top: y - size / 2, width: size, height: size }
          const id = node.kind === 'challenge' ? unit.challenge.id : node.lesson.id
          const props = { className: `learn-node ${v.cls}`, style: nodeStyle, 'data-node': id, 'data-state': node.state, 'aria-label': v.aria }
          return (
            <li key={id} style={{ position: 'absolute', left: 0, top: 0, width: STAGE_W, height: 0 }}>
              {v.to
                ? <Link to={v.to} {...props}>{v.icon}</Link>
                : v.still
                  ? <div role="img" {...props} style={{ ...nodeStyle, cursor: 'default' }}>{v.icon}</div>
                  : <button type="button" aria-disabled="true" {...props} onClick={() => onLocked?.(v.notice)}>{v.icon}</button>}
              {v.perfect && (
                <span aria-hidden="true" title="Everything right the first time" style={{ position: 'absolute', left: x + size / 2 - 22, top: y - size / 2 - 6, width: 26, height: 26, borderRadius: '50%', background: 'var(--amber)', border: '3px solid var(--bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                  <Star size={13} fill="currentColor" strokeWidth={0} />
                </span>
              )}
              {v.start && (
                <span aria-hidden="true" className="learn-start" style={{ position: 'absolute', left: x - 36, top: y - size / 2 - 38, width: 72 }}>START</span>
              )}
              <div aria-hidden="true" style={{ position: 'absolute', top: y - 22, left: side === 'right' ? edge : edge - width, width, textAlign: side === 'right' ? 'left' : 'right', pointerEvents: 'none' }}>
                <div style={{ fontSize: 14, fontWeight: 900, lineHeight: 1.25, color: node.state === 'locked' || (node.kind === 'challenge' && node.state === 'locked') ? 'var(--textM)' : 'var(--text)' }}>
                  {node.kind === 'challenge' ? challengeName(unit) : node.lesson.title}
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2, color: 'var(--textM)' }}>{v.sub}</div>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
