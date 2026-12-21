// The student's buddy, drawn as inline SVG from the parts in src/lib/avatar.js.
//
// Only ids from those lists reach this file (resolveAvatar looks every colour up), so nothing a student saved can inject markup
// or a colour. No ids, gradients or images are used, so any number of buddies can share a page, and they scale from 24px to 200px.
import { resolveAvatar, describeAvatar } from '../lib/avatar'

const INK = '#1a1f36'      // eyes, nose, mouth, glasses frames
const NAVY = '#26315f'     // caps, headphones
const LIME = '#58cc02'     // the brand green
const GOLD = '#ffcf2e'
const PINK = '#ffb3c1'     // inner ears, bunny and cat noses
const BLUSH = '#ff7a90'
const TAN = '#f6e0c3'      // the bear's muzzle
const SW = 3.2             // outline width, in drawing units (the picture is 100 wide)

const line = { strokeLinecap: 'round', strokeLinejoin: 'round' }

// ── ears: drawn first, so the head covers where they join ───────────────────
function Ears({ buddy, main, dark }) {
  const body = { fill: main, stroke: dark, strokeWidth: SW, strokeLinejoin: 'round' }
  if (buddy === 'bear') {
    return (
      <g>
        <circle cx="26" cy="34" r="11" {...body} /><circle cx="74" cy="34" r="11" {...body} />
        <circle cx="26" cy="34" r="5.2" fill={TAN} /><circle cx="74" cy="34" r="5.2" fill={TAN} />
      </g>
    )
  }
  if (buddy === 'bunny') {
    return (
      <g>
        <ellipse cx="36" cy="24" rx="8.5" ry="19" transform="rotate(-9 36 24)" {...body} />
        <ellipse cx="64" cy="24" rx="8.5" ry="19" transform="rotate(9 64 24)" {...body} />
        <ellipse cx="36.4" cy="25" rx="4.2" ry="13.5" transform="rotate(-9 36 24)" fill={PINK} />
        <ellipse cx="63.6" cy="25" rx="4.2" ry="13.5" transform="rotate(9 64 24)" fill={PINK} />
      </g>
    )
  }
  if (buddy === 'cat') {
    return (
      <g>
        <path d="M21.5 48 L22.5 21 Q23.5 17.5 27 19.5 L47 31 Z" {...body} />
        <path d="M78.5 48 L77.5 21 Q76.5 17.5 73 19.5 L53 31 Z" {...body} />
        <path d="M26 42 L26.4 26 L40 33.5 Z" fill={PINK} /><path d="M74 42 L73.6 26 L60 33.5 Z" fill={PINK} />
      </g>
    )
  }
  // husky: tall, pointed ears like the mascot's
  return (
    <g>
      <path d="M23 48 L21.5 13 Q22.5 9.5 26 12 L46 31 Z" {...body} />
      <path d="M77 48 L78.5 13 Q77.5 9.5 74 12 L54 31 Z" {...body} />
      <path d="M26.6 42 L25.6 20 L40.6 33 Z" fill={PINK} /><path d="M73.4 42 L74.4 20 L59.4 33 Z" fill={PINK} />
    </g>
  )
}

// ── the head and what sits on it (muzzle, cheeks) ───────────────────────────
function Head({ buddy, main, dark }) {
  return (
    <g>
      <ellipse cx="50" cy="58" rx="30" ry="27" fill={main} />
      {buddy === 'husky' && (
        <g fill="#fff">
          {/* the husky's mask: white from the cheeks down, with a scalloped edge, and a small spot above each eye */}
          <path d="M20.8 63 C23 80 36 85 50 85 C64 85 77 80 79.2 63 C74 57.5 66.5 58.5 62.5 63.5 C58.5 68 54 69.5 50 69.5 C46 69.5 41.5 68 37.5 63.5 C33.5 58.5 26 57.5 20.8 63 Z" />
          <ellipse cx="38" cy="45" rx="3.4" ry="2.1" /><ellipse cx="62" cy="45" rx="3.4" ry="2.1" />
        </g>
      )}
      {buddy === 'cat' && <ellipse cx="50" cy="69" rx="13" ry="9.5" fill="#fff" />}
      {buddy === 'bear' && <ellipse cx="50" cy="68" rx="14.5" ry="11.5" fill={TAN} />}
      {buddy === 'bunny' && <g fill="#fff"><ellipse cx="50" cy="69" rx="13" ry="9.5" /><ellipse cx="33" cy="68" rx="8" ry="6.5" /><ellipse cx="67" cy="68" rx="8" ry="6.5" /></g>}
      {buddy !== 'husky' && <g fill={BLUSH} opacity=".3"><ellipse cx="29.5" cy="64.5" rx="4.4" ry="3.2" /><ellipse cx="70.5" cy="64.5" rx="4.4" ry="3.2" /></g>}
      {buddy === 'cat' && (
        <g stroke={dark} strokeWidth="1.5" opacity=".55" fill="none" {...line}>
          <path d="M16 62 L31 65" /><path d="M15.5 69 L31 68.5" /><path d="M84 62 L69 65" /><path d="M84.5 69 L69 68.5" />
        </g>
      )}
      {buddy === 'husky' && <path d="M21 57 L13.5 61.5 L21.6 67 Z M79 57 L86.5 61.5 L78.4 67 Z" fill={main} stroke={dark} strokeWidth={SW - 0.6} strokeLinejoin="round" />}
      <ellipse cx="50" cy="58" rx="30" ry="27" fill="none" stroke={dark} strokeWidth={SW} />
    </g>
  )
}

// ── the face: eyes, nose, mouth ─────────────────────────────────────────────
function Eye({ cx, closed, wink }) {
  if (closed || wink) return <path d={`M${cx - 6} 55.5 Q${cx} 48.2 ${cx + 6} 55.5`} fill="none" stroke={INK} strokeWidth="3.1" {...line} />
  return (
    <g>
      <ellipse cx={cx} cy="54" rx="4.3" ry="5.5" fill={INK} />
      <circle cx={cx + 1.5} cy="52" r="1.6" fill="#fff" />
    </g>
  )
}

function Face({ buddy, face }) {
  const noseFill = buddy === 'cat' || buddy === 'bunny' ? '#ff8fab' : INK
  const big = buddy === 'bear'
  const mouthTop = 69.5
  return (
    <g>
      <Eye cx={38} closed={face === 'happy'} />
      <Eye cx={62} closed={face === 'happy'} wink={face === 'wink'} />
      <ellipse cx="50" cy="62.6" rx={big ? 5.6 : 4.8} ry={big ? 4 : 3.5} fill={noseFill} />
      <ellipse cx="48.6" cy="61.4" rx="1.5" ry=".9" fill="#fff" opacity=".7" />
      {face === 'grin' ? (
        <g>
          <path d={`M42 ${mouthTop - 1} Q50 ${mouthTop + 13} 58 ${mouthTop - 1} Z`} fill="#6b1230" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M45.4 77.4 Q50 72.6 54.6 77.4 Q50 81.2 45.4 77.4 Z" fill="#ff6f8f" />
        </g>
      ) : (
        <path d={`M50 66 L50 ${mouthTop + 0.5} M43 ${mouthTop} Q50 ${mouthTop + 6.5} 57 ${mouthTop}`} fill="none" stroke={INK} strokeWidth="2.6" {...line} />
      )}
    </g>
  )
}

// ── the Starry night backdrop (level 8): flat shapes only, drawn on top of the plain background colour ────────────────────
// A four-pointed sparkle with curved sides, centred on x y, r wide
const sparkle = (x, y, r) => `M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z`
const SPARKLES = [[14, 31, 4.6], [30, 11, 3.2], [88, 41, 3.8], [72, 9, 3], [8, 56, 2.8], [91, 66, 3.4], [58, 94, 3]]
const SPECKS = [[8, 49], [93, 53], [19, 85], [79, 89], [61, 4.5], [41, 4], [93, 24], [5, 40], [34, 95], [66, 96], [23, 21]]

function Backdrop({ bg }) {
  if (bg !== 'galaxy') return null
  return (
    <g>
      <circle cx="20" cy="88" r="30" fill="#7c4dff" opacity=".38" />
      <circle cx="90" cy="20" r="27" fill="#ff6ec7" opacity=".2" />
      <circle cx="84" cy="84" r="25" fill="#3ec6ff" opacity=".2" />
      {SPECKS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.5 : 1} fill="#fff" opacity={i % 2 ? 0.8 : 0.95} />)}
      {SPARKLES.map(([x, y, r], i) => <path key={i} d={sparkle(x, y, r)} fill={i % 3 === 1 ? '#ffe9a8' : '#fff'} />)}
      <path d="M18 68 A9 9 0 1 0 27 80 A7.2 7.2 0 1 1 18 68 Z" fill="#ffe9a8" />
    </g>
  )
}

// ── the parts that sit behind the buddy: the cape (level 4) and the halo (level 10) ──────────────────────────────────────
function Back({ gear }) {
  if (gear === 'cape') {
    return (
      <g strokeLinejoin="round" strokeLinecap="round">
        <path d="M23 62 C13 70 4 86 1 103 L99 103 C96 86 87 70 77 62 Z" fill="#e5383b" stroke="#7d1620" strokeWidth={SW} />
        <path d="M13 92 Q16 80 23 71 M87 92 Q84 80 77 71 M30 99 Q31 92 34 86 M70 99 Q69 92 66 86" fill="none" stroke="#a61e2b" strokeWidth="2.2" opacity=".7" />
      </g>
    )
  }
  if (gear === 'halo') {
    return (
      <g fill="none">
        <ellipse cx="50" cy="13" rx="20" ry="5.6" stroke="#b87400" strokeWidth="8" />
        <ellipse cx="50" cy="13" rx="20" ry="5.6" stroke={GOLD} strokeWidth="4.6" />
        <path d="M33.5 11.2 Q40 8 47 7.9" stroke="#fff" strokeWidth="1.6" opacity=".75" strokeLinecap="round" />
      </g>
    )
  }
  return null
}

// Laurel: two small branches follow the head's outline up from the cheeks. The leaves are worked out once, on the left side, and the right side mirrors them.
const LAUREL = (() => {
  const RX = 31.5, RY = 28.8, CX = 50, CY = 58
  const at = a => [CX - RX * Math.cos(a), CY - RY * Math.sin(a)]
  const r1 = n => Math.round(n * 10) / 10
  const leaves = []
  const steps = 9
  for (let i = 0; i < steps; i++) {
    const a = -0.3 + (i / (steps - 1)) * 1.62
    const [x, y] = at(a)
    const travel = Math.atan2(-RY * Math.cos(a), RX * Math.sin(a)) * 180 / Math.PI
    leaves.push({ x: r1(x), y: r1(y), deg: r1(travel - 42), tone: i % 2 })
    if (i < steps - 1) {
      const [x2, y2] = at(a + 0.81 / (steps - 1))
      leaves.push({ x: r1(x2), y: r1(y2), deg: r1(travel + 46), tone: (i + 1) % 2, small: true })
    }
  }
  const stem = Array.from({ length: 14 }, (_, i) => at(-0.3 + (i / 13) * 1.62)).map(([x, y], i) => `${i ? 'L' : 'M'}${r1(x)} ${r1(y)}`).join(' ')
  const [bx, by] = at(-0.32)
  return { leaves, stem, berries: [[r1(bx + 1.4), r1(by + 3)], [r1(bx + 5.4), r1(by + 6.2)]] }
})()
const LEAF = 'M0 0 C2.8 -3.7 8 -3.7 11.5 0 C8 3.7 2.8 3.7 0 0 Z'
const LEAF_SMALL = 'M0 0 C2.2 -2.9 6.2 -2.9 9 0 C6.2 2.9 2.2 2.9 0 0 Z'

function Laurel() {
  const branch = (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d={LAUREL.stem} fill="none" stroke="#2f6a16" strokeWidth="2.2" />
      {LAUREL.leaves.map((l, i) => (
        <path key={i} d={l.small ? LEAF_SMALL : LEAF} transform={`translate(${l.x} ${l.y}) rotate(${l.deg})`}
          fill={l.tone ? '#6cc331' : '#4aa11f'} stroke="#2f6a16" strokeWidth="1.3" />
      ))}
      {LAUREL.berries.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.1" fill={GOLD} stroke="#9a6a00" strokeWidth="1.1" />)}
    </g>
  )
  return <g>{branch}<g transform="translate(100 0) scale(-1 1)">{branch}</g></g>
}

// ── gear ────────────────────────────────────────────────────────────────────
function Gear({ gear }) {
  switch (gear) {
    case 'explorer':
      return (
        <g strokeLinejoin="round">
          <ellipse cx="50" cy="40.5" rx="38" ry="8" fill="#e8c987" stroke="#7a5a1e" strokeWidth="2.4" />
          <path d="M29 39 C28 22 36 13.5 50 13.5 C64 13.5 72 22 71 39 Q50 46.5 29 39 Z" fill="#d8b46a" stroke="#7a5a1e" strokeWidth="2.4" />
          <path d="M28.7 33.4 Q50 41.2 71.2 33.4 L71 39 Q50 46.5 29 39 Z" fill="#8a5a2b" stroke="#4a2c0e" strokeWidth="1.8" />
          <path d="M40 20 Q45 16.5 51 16.2" fill="none" stroke="#fff" strokeWidth="2" opacity=".5" strokeLinecap="round" />
          <circle cx="50" cy="39.4" r="2.5" fill={GOLD} stroke="#9a6a00" strokeWidth="1.2" />
        </g>
      )
    case 'cape':
      return (
        <g strokeLinejoin="round">
          <path d="M24 79.5 Q50 98 76 79.5 L79.5 87 Q50 106 20.5 87 Z" fill="#c1121f" stroke="#7d1620" strokeWidth="2.4" />
          <circle cx="50" cy="92.6" r="4.4" fill={GOLD} stroke="#9a6a00" strokeWidth="1.6" />
          <circle cx="48.8" cy="91.4" r="1.2" fill="#fff" opacity=".7" />
        </g>
      )
    case 'laurel':
      return <Laurel />
    case 'wizard':
      return (
        <g strokeLinejoin="round">
          <ellipse cx="50" cy="40.5" rx="38" ry="8" fill="#5a2ca0" stroke="#2d1166" strokeWidth="2.4" />
          <path d="M29 39 C33 27 40 14 50 7.5 Q56.5 3.6 64 7.6 Q58.6 8.6 57.6 14.5 C60 24 66 32 71 39 Q50 46.5 29 39 Z" fill="#7c4dd6" stroke="#2d1166" strokeWidth="2.4" />
          <path d="M30.2 33.8 Q50.5 41.4 68 34.3 L71 39 Q50 46.5 29 39 Z" fill={GOLD} stroke="#9a6a00" strokeWidth="1.8" />
          <path d={sparkle(44, 24, 3.6)} fill="#ffe9a8" /><circle cx="53" cy="31" r="1.3" fill="#ffe9a8" /><circle cx="39" cy="31.5" r="1" fill="#ffe9a8" />
        </g>
      )
    case 'glasses':
      return (
        <g fill="#fff" fillOpacity=".3" stroke={INK} strokeWidth="2.6" {...line}>
          <circle cx="38" cy="54" r="10" /><circle cx="62" cy="54" r="10" />
          <path d="M48 53 Q50 50.5 52 53" fill="none" />
        </g>
      )
    case 'shades':
      return (
        <g>
          <rect x="26.5" y="47.5" width="22" height="14" rx="6" fill={INK} /><rect x="51.5" y="47.5" width="22" height="14" rx="6" fill={INK} />
          <rect x="47" y="50" width="6" height="2.6" fill={INK} />
          <path d="M30.5 52 L35.5 52 M55.5 52 L60.5 52" stroke="#fff" strokeWidth="1.8" opacity=".55" {...line} />
        </g>
      )
    case 'headphones':
      return (
        <g>
          <path d="M21 57 C20 21 80 21 79 57" fill="none" stroke={NAVY} strokeWidth="5.5" {...line} />
          <rect x="13.5" y="48" width="12" height="22" rx="6" fill={LIME} stroke={NAVY} strokeWidth="2.6" />
          <rect x="74.5" y="48" width="12" height="22" rx="6" fill={LIME} stroke={NAVY} strokeWidth="2.6" />
        </g>
      )
    case 'cap':
      return (
        <g strokeLinejoin="round">
          <path d="M22.5 44 Q22 20 50 20 Q78 20 77.5 44 Z" fill={NAVY} stroke={INK} strokeWidth="2.4" />
          <path d="M19 44.5 Q50 35.5 81 44.5 Q81 50.5 50 48.5 Q19 50.5 19 44.5 Z" fill={LIME} stroke={INK} strokeWidth="2.4" />
          <circle cx="50" cy="20" r="3" fill={LIME} stroke={INK} strokeWidth="1.8" />
        </g>
      )
    case 'headband':
      return (
        <g strokeLinejoin="round">
          <path d="M21 43 Q50 34 79 43 L79.6 49.5 Q50 40.5 20.4 49.5 Z" fill={LIME} stroke={INK} strokeWidth="2.4" />
          <path d="M26 44.6 Q50 37.6 74 44.6" fill="none" stroke="#fff" strokeWidth="1.8" opacity=".7" strokeLinecap="round" />
        </g>
      )
    case 'gradcap':
      return (
        <g strokeLinejoin="round">
          <path d="M33 31 V41 Q50 48.5 67 41 V31 Z" fill={NAVY} stroke={INK} strokeWidth="2.2" />
          <path d="M17 27 L50 14 L83 27 L50 40 Z" fill={INK} stroke={INK} strokeWidth="2" />
          <path d="M50 27 L76 29.4 V43" fill="none" stroke={GOLD} strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="50" cy="27" r="2.6" fill={GOLD} /><circle cx="76" cy="45" r="3" fill={GOLD} stroke="#9a6a00" strokeWidth="1.2" />
        </g>
      )
    case 'crown':
      return (
        <g strokeLinejoin="round">
          <path d="M30.5 32 L32.5 13 L42 22.5 L50 9.5 L58 22.5 L67.5 13 L69.5 32 Z" fill={GOLD} stroke="#9a6a00" strokeWidth="2.4" />
          <rect x="30.5" y="28" width="39" height="6.5" rx="2" fill="#ffb800" stroke="#9a6a00" strokeWidth="2" />
          <circle cx="32.5" cy="13" r="2.4" fill="#ff4b4b" /><circle cx="50" cy="9.5" r="2.6" fill="#1cb0f6" /><circle cx="67.5" cy="13" r="2.4" fill="#ff4b4b" />
        </g>
      )
    default:
      return null
  }
}

/**
 * <Avatar avatar={saved value or null} size={40} />
 * `title` makes it an image with that text; without it the picture is decoration (hidden from screen readers), which is right when a
 * name or a button label sits next to it. `shape`: 'circle' (default) or 'square' (rounded corners).
 */
export default function Avatar({ avatar, size = 40, shape = 'circle', title, style, className, 'data-testid': testId }) {
  const a = resolveAvatar(avatar)
  const { main, dark } = a.furColors
  const label = title === true ? `Your buddy: ${describeAvatar(avatar)}` : title
  return (
    <svg
      viewBox="0 0 100 100" width={size} height={size} className={className}
      style={{ display: 'block', flexShrink: 0, borderRadius: shape === 'circle' ? '50%' : '22%', overflow: 'hidden', ...style }}
      role={label ? 'img' : undefined} aria-label={label || undefined} aria-hidden={label ? undefined : 'true'} focusable="false"
      data-avatar={`${a.buddy}-${a.fur}-${a.face}-${a.gear}-${a.bg}`} data-testid={testId}
    >
      <rect width="100" height="100" fill={a.bgColor} />
      <Backdrop bg={a.bg} />
      <Back gear={a.gear} />
      <Ears buddy={a.buddy} main={main} dark={dark} />
      <Head buddy={a.buddy} main={main} dark={dark} />
      <Face buddy={a.buddy} face={a.face} />
      <Gear gear={a.gear} />
    </svg>
  )
}
