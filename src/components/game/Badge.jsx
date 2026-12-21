import { Footprints, BookOpen, Zap, Layers, ClipboardCheck, Languages, Flame, CalendarCheck, Star, Sparkles, Flag, Trophy, Medal, Target, Rocket, Award, Lock } from 'lucide-react'

// One drawing for each icon name in src/lib/achievements.js (BADGE_ICONS). A test fails if one is missing here.
const ICONS = {
  footprints: Footprints,
  book: BookOpen,
  zap: Zap,
  layers: Layers,
  clipboard: ClipboardCheck,
  languages: Languages,
  flame: Flame,
  calendar: CalendarCheck,
  star: Star,
  sparkles: Sparkles,
  flag: Flag,
  trophy: Trophy,
  medal: Medal,
  target: Target,
  rocket: Rocket,
  award: Award,
}

/**
 * The round picture of an achievement. Earned ones are coloured; the ones still to earn are grey with the same drawing, so a student can
 * see what they are working towards. It carries no words of its own: whatever shows it says the title next to it.
 */
export default function Badge({ icon, tone = 'green', earned = true, size = 44 }) {
  const Icon = ICONS[icon] || Award
  return (
    <span className={`badge-disc badge-${tone}${earned ? '' : ' badge-locked'}`} style={{ width: size, height: size }} aria-hidden="true">
      <Icon size={Math.round(size * 0.5)} strokeWidth={2.4} />
      {!earned && <Lock className="badge-lock" size={Math.max(11, Math.round(size * 0.28))} strokeWidth={3} />}
    </span>
  )
}
