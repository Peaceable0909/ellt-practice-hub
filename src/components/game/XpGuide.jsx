import { useState } from 'react'
import { ChevronDown, Check, Lock } from 'lucide-react'
import Avatar from '../Avatar'
import { earnRows, levelRows, unlockWords, XP_EFFORT, XP_ONCE, XP_PROMISE } from '../../lib/xpGuide'

/**
 * "What is XP for?": a plain explanation that opens inside the level card. The words and numbers come from src/lib/xpGuide.js
 * (which reads the real rules), and the list of levels is drawn only while the panel is open, so Today stays light.
 * `level` is the student's level, `avatar` their buddy (each level row shows that buddy wearing what the level gives).
 */
export default function XpGuide({ level = 1, avatar }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="xp-guide" onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>
        <span>What is XP for?</span>
        <ChevronDown size={16} className="xp-chev" aria-hidden="true" />
      </summary>
      {open && (
        <div className="xp-guide-body">
          <p style={{ fontWeight: 800, color: 'var(--text)' }}>{XP_EFFORT}</p>

          <h3>How you earn XP</h3>
          <dl className="xp-earn">
            {earnRows().map(r => (
              <div key={r.key}>
                <dt>{r.what}</dt>
                <dd>+{r.xp} XP</dd>
              </div>
            ))}
          </dl>
          <p>{XP_ONCE}</p>

          <h3>What each level gives your buddy</h3>
          <ol className="xp-levels">
            {levelRows().map(r => {
              const here = r.level === level
              const part = r.unlocks[0]
              return (
                <li key={r.level} aria-current={here ? 'step' : undefined} data-here={here ? 'true' : undefined}>
                  <Avatar avatar={part ? { ...avatar, [part.key]: part.id } : avatar} size={36} />
                  <span className="xp-level-text">
                    <b>Level {r.level} · {r.name}{here && <>{' '}<em className="xp-here">You are here</em></>}</b>
                    <small><span className="xp-gives">{unlockWords(r)}</span> · {r.xp} XP</small>
                  </span>
                  {part && (r.level <= level
                    ? <Check size={18} strokeWidth={3} color="var(--greenT)" aria-label="unlocked" />
                    : <Lock size={16} color="var(--textM)" aria-label="locked" />)}
                </li>
              )
            })}
          </ol>

          <p className="xp-promise">{XP_PROMISE}</p>
        </div>
      )}
    </details>
  )
}
