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

// ── gear ────────────────────────────────────────────────────────────────────
function Gear({ gear }) {
  switch (gear) {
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
      <Ears buddy={a.buddy} main={main} dark={dark} />
      <Head buddy={a.buddy} main={main} dark={dark} />
      <Face buddy={a.buddy} face={a.face} />
      <Gear gear={a.gear} />
    </svg>
  )
}
