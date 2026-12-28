import { CalendarCheck, Dumbbell, ClipboardList, TrendingUp,
         Flame, Zap, Sun, Moon, LogOut, User, ChevronDown,
         Calendar, ShieldCheck, Gauge, Languages, Lock, GraduationCap, Smile, LifeBuoy, Trash2, Trophy } from 'lucide-react'
import { useState, useRef, useEffect, useMemo } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { signOut } from '../lib/supabase'
import { totalXp } from '../lib/game'
import { avatarOrDefault } from '../lib/avatar'
import Avatar from './Avatar'
import { FeedbackSwitches } from './game/SoundToggle'
import { InstallRow } from './InstallCard'
import { detOpen, mockOpen } from '../lib/playContent'

// The six destinations, same order in the desktop top nav and the mobile bottom bar.
// NavLink matches by path prefix, so Today stays highlighted on /today/plan,
// /today/plan/edit and /today/session/..., Learn on /learn/lesson/... and Practice on /practice/:skill.
const NAV_ITEMS = [
  { to: '/today',    icon: CalendarCheck, label: 'Today'    },
  { to: '/learn',    icon: GraduationCap, label: 'Learn'    },
  { to: '/practice', icon: Dumbbell,      label: 'Practice' },
  { to: '/mock',     icon: ClipboardList, label: 'Mock'     },
  { to: '/det',      icon: Languages,     label: 'DET'      },
  { to: '/progress', icon: TrendingUp,    label: 'Progress' },
]

export default function Nav({ dark, setDark, user, profile, results = [], streak = 0, isMentor = false, isAdmin = false }) {
  // The Google Play app leaves out the Duolingo area and the mock tests (src/lib/playContent.js)
  const items = useMemo(() => NAV_ITEMS.filter(i => (i.to !== '/det' || detOpen()) && (i.to !== '/mock' || mockOpen())), [])
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const dropRef = useRef(null)
  const triggerRef = useRef(null)

  // XP follows the game rules (src/lib/game.js): the same number the level card and the reminder email use
  const xp = useMemo(() => totalXp(results), [results])
  const displayName = profile?.full_name || user?.email?.split('@')[0] || 'Student'
  const avatar = useMemo(() => avatarOrDefault(user?.user_metadata?.avatar), [user])

  useEffect(() => {
    function handleClick(e) {
      if (dropRef.current && !dropRef.current.contains(e.target)) setDropdownOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  // Escape closes the menu and hands focus back to the button that opened it (closing unmounts
  // the focused menu link, which would otherwise drop focus to the page body)
  useEffect(() => {
    if (!dropdownOpen) return
    const onKey = e => {
      if (e.key !== 'Escape') return
      setDropdownOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [dropdownOpen])

  return (
    <>
      <nav aria-label="Header" style={{ background: 'var(--bg2)', borderBottom: '1.5px solid var(--border)', boxShadow: 'var(--shadow)', position: 'sticky', top: 0, zIndex: 100 }}>
        <div style={{ maxWidth: 1100, margin: '0 auto', padding: '0 16px', display: 'flex', alignItems: 'center', height: 62, gap: 8 }}>

          {/* Logo */}
          <Link to="/today" aria-label="ELLTPulse, go to Today" style={{ display: 'flex', alignItems: 'center', gap: 8, marginRight: 16, cursor: 'pointer', flexShrink: 0, textDecoration: 'none' }}>
            <img src="/brand/mascot.webp" alt="" width="45" height="36" style={{ display: 'block', width: 45, height: 36 }} />
            <span style={{ fontWeight: 900, fontSize: 16, color: 'var(--text)', letterSpacing: '-0.3px' }} className="hide-mobile">ELLT<span style={{ color: 'var(--green)' }}>P</span>ulse</span>
          </Link>

          {/* Desktop nav */}
          <div style={{ display: 'flex', gap: 2, flex: 1 }} className="hide-mobile">
            {items.map(({ to, icon: Icon, label }) => (
              <NavLink key={to} to={to} style={({ isActive }) => ({
                padding: '7px 12px', borderRadius: 10, border: 'none',
                background: isActive ? 'var(--greenBg)' : 'transparent',
                color: isActive ? 'var(--greenT)' : 'var(--textM)',
                fontWeight: isActive ? 800 : 700, fontSize: 13,
                cursor: 'pointer', fontFamily: 'Nunito, sans-serif',
                borderBottom: '2px solid transparent', textDecoration: 'none',
                display: 'flex', alignItems: 'center', gap: 6, transition: 'all .15s',
              })}>
                <Icon size={14} />
                {label}
              </NavLink>
            ))}


          </div>

          <div style={{ flex: 1 }} className="show-mobile-only" />

          {/* Stats */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Link to="/progress" aria-label={`Streak: ${streak} ${streak === 1 ? 'day' : 'days'}`} style={{ display: 'flex', alignItems: 'center', gap: 4, minHeight: 36, padding: '0 2px', cursor: 'pointer', textDecoration: 'none' }}>
              <Flame size={18} color="var(--streak)" fill="var(--streak)" />
              <span style={{ fontWeight: 900, fontSize: 14, color: 'var(--amberT)' }}>{streak}</span>
            </Link>
            <Link to="/progress" aria-label={`${xp} XP`} style={{ display: 'flex', alignItems: 'center', gap: 4, minHeight: 36, padding: '0 2px', cursor: 'pointer', textDecoration: 'none' }}>
              <Zap size={16} color="var(--xp)" fill="var(--xp)" />
              <span style={{ fontWeight: 900, fontSize: 14, color: 'var(--purpleT)' }}>{xp}</span>
            </Link>

            <button onClick={() => setDark(d => !d)} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} style={{ width: 36, height: 36, borderRadius: 10, border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)', background: 'var(--bg3)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--textM)', flexShrink: 0 }}>
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {/* Avatar dropdown */}
            <div ref={dropRef} style={{ position: 'relative' }}
              onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setDropdownOpen(false) }}>
              <button ref={triggerRef} onClick={() => setDropdownOpen(o => !o)} aria-expanded={dropdownOpen} aria-label="Account menu" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px 4px 4px', borderRadius: 12, border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)', background: 'var(--bg3)', cursor: 'pointer', fontFamily: 'Nunito, sans-serif' }}>
                <Avatar avatar={avatar} size={30} style={{ border: '2px solid var(--borderB)' }} />
                <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text)', maxWidth: 70, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} className="hide-mobile">{displayName.split(' ')[0]}</span>
                <ChevronDown size={12} color="var(--textM)" style={{ transform: dropdownOpen ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform .2s' }} />
              </button>
              {dropdownOpen && (
                <div style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, minWidth: 200, background: 'var(--bg2)', border: '2px solid var(--border)', borderBottom: '4px solid var(--borderB)', borderRadius: 14, overflow: 'hidden', boxShadow: '0 8px 24px rgba(0,0,0,0.12)', zIndex: 200 }}>
                  <div style={{ padding: '14px 16px', borderBottom: '2px solid var(--border)', background: 'var(--bg3)' }}>
                    <div style={{ fontSize: 14, fontWeight: 900, color: 'var(--text)' }}>{displayName}</div>
                    <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600, marginTop: 2 }}>{user?.email}</div>
                  </div>
                  {[
                    { icon: User,     label: 'My Profile',   to: '/progress' },
                    { icon: Smile,    label: 'My Buddy',     to: '/profile' },
                    { icon: Trophy,   label: 'Weekly League', to: '/league' },
                    { icon: Calendar, label: 'Edit My Plan', to: '/today/plan/edit' },
                    { icon: LifeBuoy, label: 'Help',         to: '/help' },
                    { icon: Lock,     label: 'Privacy',      to: '/privacy' },
                    { icon: Trash2,   label: 'Delete my account', to: '/delete-account' },
                  ].map(({ icon: Icon, label, to }) => (
                    <Link key={label} to={to} onClick={() => setDropdownOpen(false)} style={{ width: '100%', boxSizing: 'border-box', padding: '12px 16px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', fontFamily: 'Nunito, sans-serif', fontSize: 14, fontWeight: 700, color: 'var(--text)', borderBottom: '1px solid var(--border)', textAlign: 'left', textDecoration: 'none', transition: 'background .15s' }}
                      onMouseEnter={e => e.currentTarget.style.background = 'var(--bg3)'}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <Icon size={15} color="var(--textM)" />{label}
                    </Link>
                  ))}
                  {isMentor && (
                    <Link to="/mentor" onClick={() => setDropdownOpen(false)}
                      style={{ width:'100%', boxSizing:'border-box', padding:'12px 16px', border:'none', background:'transparent', display:'flex', alignItems:'center', gap:10, cursor:'pointer', fontFamily:'Nunito, sans-serif', fontSize:14, fontWeight:700, color:'var(--purple)', borderBottom:'1px solid var(--border)', textAlign:'left', textDecoration:'none', transition:'background .15s' }}
                      onMouseEnter={e => e.currentTarget.style.background='var(--bg3)'}
                      onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                      <ShieldCheck size={15} color="var(--purple)" style={{marginRight:6}}/> Mentor tools
                    </Link>
                  )}
                  {isAdmin && (
                    <Link to="/admin" onClick={() => setDropdownOpen(false)}
                      style={{ width:'100%', boxSizing:'border-box', padding:'12px 16px', border:'none', background:'transparent', display:'flex', alignItems:'center', gap:10, cursor:'pointer', fontFamily:'Nunito, sans-serif', fontSize:14, fontWeight:700, color:'var(--blueT)', borderBottom:'1px solid var(--border)', textAlign:'left', textDecoration:'none', transition:'background .15s' }}
                      onMouseEnter={e => e.currentTarget.style.background='var(--bg3)'}
                      onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                      <Gauge size={15} color="var(--blue)" style={{marginRight:6}}/> Admin
                    </Link>
                  )}
                  <InstallRow onDone={() => setDropdownOpen(false)} />
                  <FeedbackSwitches />
                  <button onClick={() => { setDropdownOpen(false); signOut() }} style={{ width: '100%', padding: '12px 16px', border: 'none', background: 'transparent', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', fontFamily: 'Nunito, sans-serif', fontSize: 14, fontWeight: 800, color: 'var(--coral)', textAlign: 'left', transition: 'background .15s' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'var(--coralBg)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                    <LogOut size={15} />Log Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile bottom nav */}
      <nav aria-label="Main" className="bottom-nav" style={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 200, background: 'var(--bg2)', borderTop: '2px solid var(--border)', display: 'flex', height: 64, paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {items.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} style={({ isActive }) => ({ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: 'Nunito, sans-serif', textDecoration: 'none', color: isActive ? 'var(--greenT)' : 'var(--textD)', borderTop: isActive ? '3px solid var(--green)' : '3px solid transparent', transition: 'all .15s' })}>
            {({ isActive }) => (
              <>
                <Icon size={20} strokeWidth={isActive ? 2.5 : 1.8} />
                <span style={{ fontSize: 10, fontWeight: isActive ? 900 : 600, letterSpacing: '0.3px', textTransform: 'uppercase' }}>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <style>{`
        .hide-mobile { display: inline-flex; }
        .show-mobile-only { display: none; }
        .bottom-nav { display: flex; }
        /* The top nav (six tabs, streak, XP, theme and account) needs about 960px, more with a long first name, so the bottom bar stays until 1000px (keep in step with index.css) */
        @media (min-width: 1000px) {
          .hide-mobile { display: inline-flex !important; }
          .show-mobile-only { display: none !important; }
          .bottom-nav { display: none !important; }
        }
        @media (max-width: 999px) {
          .hide-mobile { display: none !important; }
          .show-mobile-only { display: flex !important; }
        }
        /* Six labels in the bottom bar: on the narrowest phones squeeze the spacing, then the size, so PRACTICE and PROGRESS are never clipped */
        @media (max-width: 380px) { .bottom-nav span { letter-spacing: 0 !important; } }
        @media (max-width: 340px) { .bottom-nav span { font-size: 9px !important; } }
      `}</style>
    </>
  )
}
