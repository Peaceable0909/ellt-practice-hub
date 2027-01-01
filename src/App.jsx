import { useState, useEffect, useCallback, useMemo, lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { supabase, loadResults, loadLearnRows, onAuthChange, getProfile } from './lib/supabase'
import Auth from './components/Auth'
import Nav from './components/Nav'
import Today from './components/Today'
import Plan, { PlanEdit } from './components/Plan'
import SessionReminder from './components/SessionReminder'
import Celebrate from './components/game/Celebrate'
import AudioUnlock from './components/game/AudioUnlock'
import { useScheduleStore, ScheduleProvider } from './lib/useSchedule'
import { useMentorAccess } from './lib/mentorApi'
import { useWelcomeEmail } from './lib/useWelcomeEmail'
import { useUnlock } from './lib/unlockApi'
import { mergeLearnRows } from './lib/learn/engine'
import { avatarOrDefault } from './lib/avatar'
import { pendingRows } from './lib/learn/pending'
import { todayOnDevice } from './lib/daily5Days'
import { showsLanding } from './lib/landing'
import { canShowAtOnce } from './lib/boot'
import { Landing, LibraryArticle, LibraryIndex, NotFound, Play, Privacy, TrustPage, topicPages } from './lib/pages'
import { TRUST_PATHS } from './lib/trust'
import { TOPIC_PATHS } from './lib/topics'
import { libraryKind } from './lib/libraryCore'
import { detOpen, mockOpen } from './lib/playContent'
import { applyHead, buildHead, cleanPath, isAppPath, siteOrigin } from './lib/seo'
import useVisitCounter from './lib/useVisitCounter'
import { forgetLeagueAnswer, useLeagueSync } from './lib/leagueApi'
import useLearnSync from './components/learn/useLearnSync'
import lazyPage from './lib/lazyPage'

// The four big screens (a lesson from the plan, Practice, the mock tests and Progress) bring the charts library and all the test questions with
// them, so they load on first visit and add nothing to the first load of the home page and the other public pages. A signed-in student gets
// them in the background once the app is up (preloadBigScreens), so opening one is still instant.
const TodaySession = lazyPage(() => import('./components/TodaySession'))
const Practice = lazyPage(() => import('./components/Practice'))
const MockTests = lazyPage(() => import('./components/MockTests'))
const Progress = lazyPage(() => import('./components/Progress'))
function preloadBigScreens() {
  // A phone set to save data keeps its data: each screen then loads when it is opened
  if (navigator.connection?.saveData) return undefined
  const run = () => [TodaySession, Practice, MockTests, Progress].forEach(page => page.preload().catch(() => {}))
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout: 8000 })
    return () => window.cancelIdleCallback(id)
  }
  const timer = window.setTimeout(run, 3000)
  return () => window.clearTimeout(timer)
}

// The DET practice area and the mentor tools load on first visit, so they add nothing to the first page load
const DET = lazy(() => import('./components/DET'))
const Mentor = lazy(() => import('./components/Mentor'))
const AdminGate = lazy(() => import('./components/Admin/Gate'))   // the owner's Admin area (docs/ADMIN.md)
// Learn (lessons, unit challenges, reviews) loads on first visit too; only its small Today card is part of the app itself
const LearnArea = lazy(() => import('./components/learn'))
// The buddy editor loads when someone opens it; the picture itself is part of the app (the header shows it)
const Profile = lazy(() => import('./components/Profile'))
// The weekly league page (docs/LEAGUE.md) loads on first visit; only its small Today card is part of the app itself
const League = lazy(() => import('./components/League'))
// The pages anyone can open without signing in (Landing, Play, Privacy, TrustPage, the study guides, the library, NotFound) are in src/lib/pages.js:
// they load on their own, so they add nothing to the app itself, and signed-in students never download the home page.
const PUBLIC_PAGES = ['/play', '/privacy', ...TRUST_PATHS, ...TOPIC_PATHS]
// The address the site is really at, for the canonical link (vite.config.js)
const ORIGIN = siteOrigin(typeof __SITE_ORIGIN__ === 'string' ? __SITE_ORIGIN__ : '')

// Redirect that keeps ?query and #hash so Supabase auth callbacks
// (#access_token=..., ?code=...) survive the hop to the landing route.
function RedirectTo({ to }) {
  const { search, hash } = useLocation()
  return <Navigate to={{ pathname: to, search, hash }} replace />
}

// /admin is only for the site owner. The server decides who that is (api/admin.js); the gate inside asks it and shows the answer.
function AdminRoute({ user }) {
  const note = { textAlign: 'center', color: 'var(--textM)', fontWeight: 700, fontSize: 14, paddingTop: 60 }
  return (
    <Suspense fallback={<div className="app-container" style={note}>Loading the Admin area...</div>}>
      <AdminGate user={user} />
    </Suspense>
  )
}

// /mentor is only for mentors. The server decides who that is (see api/mentor.js); this just waits for its answer.
function MentorGate({ access, user }) {
  const note = { textAlign: 'center', color: 'var(--textM)', fontWeight: 700, fontSize: 14, paddingTop: 60 }
  if (access.status === 'checking') return <div className="app-container" style={note}>Checking access…</div>
  if (access.status === 'student') return <RedirectTo to="/today" />
  if (access.status === 'error') return (
    <div className="app-container" style={note}>
      <div style={{ color: 'var(--text)', fontWeight: 900, fontSize: 16 }}>Could not check your access</div>
      <div style={{ margin: '6px 0 16px' }}>Check your connection and try again.</div>
      <button type="button" className="duo-btn duo-btn-outline" style={{ maxWidth: 220 }} onClick={access.retry}>Try again</button>
    </div>
  )
  return (
    <Suspense fallback={<div className="app-container" style={note}>Loading mentor tools…</div>}>
      <Mentor user={user} info={access.info} />
    </Suspense>
  )
}

// New URL = new screen: start at the top instead of keeping the old scroll offset.
function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  // A browser that blocks storage (some privacy modes) must not stop the page from opening: dark is the default theme
  const [dark, setDark] = useState(() => { try { return localStorage.getItem('ellt-theme') !== 'light' } catch { return true } })
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [results, setResults] = useState([])
  const [loadingResults, setLoadingResults] = useState(false)
  const [resultsReady, setResultsReady] = useState(false)      // the first load for this sign-in has finished (Learn must not draw an empty path before it)
  const [authReady, setAuthReady] = useState(false)
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(false)
  // A public page that came ready-made in the HTML must not be covered by a loading screen while we find out whether someone is
  // signed in, so a visitor with no stored sign-in sees it at once. Decided once, when the app starts (src/lib/boot.js).
  const [atOnce] = useState(() => { try { return canShowAtOnce(location, window.localStorage) } catch { return canShowAtOnce(location, null) } })
  const publicPath = location.pathname.replace(/\/+$/, '')
  // The library (/library and /library/<address>): its articles come from the database, so it is not in the fixed list above
  const libraryRoute = libraryKind(publicPath)
  const isPublicPage = PUBLIC_PAGES.includes(publicPath) || !!libraryRoute
  const isHome = publicPath === ''
  // The study plan (student_schedules) is loaded once here and shared with
  // Today, Plan and the session runner through <ScheduleProvider>.
  const scheduleStore = useScheduleStore(session?.user?.id, session?.user?.email, !isPasswordRecovery)
  // Asked once per sign-in. Everyone gets a quiet answer; only mentors see the tools.
  const mentorAccess = useMentorAccess(isPasswordRecovery ? null : session?.user?.id)
  // A student who has just joined and not started is sent one welcome email (the server decides; this only mentions them once per page load).
  useWelcomeEmail(isPasswordRecovery ? null : session?.user)
  // A private count of visits (docs/VISITS.md): which kind of page, phone or computer, signed in or not. No cookie, no name, nothing kept on the device.
  useVisitCounter(location.pathname, authReady, !!session)

  // The title, description, canonical link, share tags and "noindex" follow the address (the pages came with theirs; this keeps
  // them right when the app moves from one page to another without loading a new document)
  useEffect(() => {
    const path = cleanPath(location.pathname)
    // The library's pages say their own head, from the article they show (src/components/library): the server sent the same, and the app
    // must never contradict it (a page that is listed must not turn into "noindex" because the app took over).
    if (libraryKind(path)) return
    applyHead(document, buildHead(path, ORIGIN, { notFound: path !== '/' && !PUBLIC_PAGES.includes(path) && !isAppPath(path) }))
  }, [location.pathname])

  useEffect(() => {
    document.body.className = dark ? 'dark' : ''
    try { localStorage.setItem('ellt-theme', dark ? 'dark' : 'light') } catch { /* the choice just will not be remembered */ }
  }, [dark])

  // Legacy deep link: https://host/#admin  ->  /mentor
  useEffect(() => {
    if (location.hash === '#admin') navigate('/mentor', { replace: true })
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: { subscription } } = onAuthChange((sess, event) => {
      if (event === 'PASSWORD_RECOVERY') { setIsPasswordRecovery(true); setSession(sess); setAuthReady(true); return }
      if (event === 'SIGNED_IN' && isPasswordRecovery) setIsPasswordRecovery(false)
      setSession(sess)
      if (!sess) { setResults([]); setProfile(null); setIsPasswordRecovery(false); setResultsReady(false); forgetLeagueAnswer() }
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session?.user?.id || isPasswordRecovery) return
    setLoadingResults(true)
    // The newest 500 results, plus every Learn row on its own so a student who keeps learning never loses their early lessons
    Promise.all([loadResults(), loadLearnRows()])
      .then(([recent, learn]) => setResults(mergeLearnRows(recent, learn)))
      .finally(() => { setLoadingResults(false); setResultsReady(true) })
    getProfile(session.user.id).then(p => {
      setProfile(p?.full_name ? p : session.user.user_metadata?.full_name
        ? { full_name: session.user.user_metadata.full_name } : null)
    })
  }, [session?.user?.id, isPasswordRecovery])

  // A retake replaces the earlier attempt of the same test. Mock rows are kept apart: a mock
  // section never replaces (or is replaced by) a plan or practice result for the same test,
  // only a retake of the same mock run replaces its own row.
  const addResult = useCallback(row => {
    const sameAttempt = r =>
      r.test_id === row.test_id && r.skill === row.skill &&
      !!r.is_mock === !!row.is_mock &&
      (!row.is_mock || r.mock_test_id === row.mock_test_id)
    setResults(prev => [
      { ...row, completed_at: new Date().toISOString() },
      ...prev.filter(r => !sameAttempt(r)),
    ])
  }, [])

  // Finished lessons that could not be saved wait on the device and upload later. They already count on the Learn path (not toward XP until uploaded).
  const learnSync = useLearnSync(session?.user?.id, addResult)
  const learnRows = useMemo(() => mergeLearnRows(results, pendingRows(learnSync.pending)), [results, learnSync.pending])
  // Whether the full Learn course needs paying for (and whether this student has), and whether a short ad comes before each new unit.
  // Both are off unless the server says they are on. It takes the Learn rows so that a unit the student has already begun never asks for the ad.
  const unlock = useUnlock(isPasswordRecovery ? null : session?.user, learnRows)
  // After practice, tells the weekly league (docs/LEAGUE.md) so that other students see the XP. Does nothing for someone who has not joined.
  useLeagueSync(isPasswordRecovery ? null : session?.user?.id, results, resultsReady, session?.user?.user_metadata?.avatar)
  // Once a signed-in student's data is in, the four big screens come down in the background
  useEffect(() => {
    if (!session?.user?.id || !resultsReady || isPasswordRecovery) return undefined
    return preloadBigScreens()
  }, [session?.user?.id, resultsReady, isPasswordRecovery])

  // Loading screen (not over a public page that is already there: see atOnce)
  if (!authReady && !atOnce) return (
    <div style={{ minHeight:'100vh', background:'var(--bg)', display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:14 }}>
      <div style={{ width:48, height:48, borderRadius:14, background:'var(--green)', border:'4px solid var(--greenD)', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:900, fontSize:22, color:'#fff' }}>E</div>
      <div style={{ color:'var(--textM)', fontSize:14, fontWeight:700 }}>{isPublicPage || isHome ? 'Loading...' : 'Loading your plan...'}</div>
      <div style={{ width:160, height:6, background:'var(--bg3)', borderRadius:99, overflow:'hidden', border:'2px solid var(--border)' }}>
        <div style={{ height:'100%', background:'var(--green)', borderRadius:99, animation:'ind 1.4s ease-in-out infinite' }} />
      </div>
      <style>{`@keyframes ind { 0%{transform:translateX(-100%);width:40%} 50%{width:60%} 100%{transform:translateX(250%);width:40%} }`}</style>
    </div>
  )

  if (isPasswordRecovery) return <Auth isPasswordRecovery={true} />

  // The public Daily 5, the privacy page, the information pages, the study guides and the library need no account. Someone who is already signed in has the Daily 5 on Today instead.
  if (isPublicPage) {
    const Guide = topicPages[publicPath]
    const page = publicPath === '/privacy'
      ? <Privacy loggedIn={!!session} dark={dark} setDark={setDark} />
      : TRUST_PATHS.includes(publicPath)
        ? <TrustPage path={publicPath} loggedIn={!!session} user={session?.user} dark={dark} setDark={setDark} />
        : Guide
          ? <Guide loggedIn={!!session} dark={dark} setDark={setDark} />
          : libraryRoute === 'index'
            ? <LibraryIndex loggedIn={!!session} dark={dark} setDark={setDark} />
            : libraryRoute === 'article'
              ? <LibraryArticle loggedIn={!!session} dark={dark} setDark={setDark} />
              : session ? <RedirectTo to="/today" /> : <Play loggedIn={false} dark={dark} setDark={setDark} />
    return <Suspense fallback={<div style={{ minHeight:'100vh', background:'var(--bg)' }} />}>{page}</Suspense>
  }

  // Visitors who are not signed in see the home page at the bare address. Every other address, the sign-in and
  // sign-up links (/today, /today?signup=1) and the links in sign-in emails still open the sign-in screen.
  if (!session) {
    if (showsLanding(location)) {
      return <Suspense fallback={<div style={{ minHeight:'100vh', background:'var(--bg)' }} />}><Landing dark={dark} setDark={setDark} /></Suspense>
    }
    // An address that is neither the app's nor a public page: say so (the server answers it with a 404 too), instead of the sign-in screen
    if (!isHome && !isAppPath(publicPath)) {
      return <Suspense fallback={<div style={{ minHeight:'100vh', background:'var(--bg)' }} />}><NotFound loggedIn={false} dark={dark} setDark={setDark} /></Suspense>
    }
    return <Auth />
  }

  const avatar = avatarOrDefault(session.user.user_metadata?.avatar)
  const sharedProps = { results, addResult, userId: session.user.id, userEmail: session.user.email, avatar }
  const todayKey = todayOnDevice()

  return (
    <div style={{ background:'var(--bg)', minHeight:'100vh', color:'var(--text)' }}>
      <Nav dark={dark} setDark={setDark} user={session.user} profile={profile} results={results} streak={scheduleStore.streak} isMentor={mentorAccess.status === 'mentor'} isAdmin={mentorAccess.status === 'mentor' && !!mentorAccess.info?.admin} />

      {loadingResults && (
        <div style={{ position:'fixed', top:70, right:16, zIndex:999, background:'var(--bg2)', border:'2px solid var(--border)', borderRadius:12, padding:'8px 14px', fontSize:12, fontWeight:700, color:'var(--textM)', display:'flex', alignItems:'center', gap:8, boxShadow:'0 4px 16px rgba(0,0,0,0.1)' }}>
          <div style={{ width:10, height:10, borderRadius:'50%', border:'2px solid var(--green)', borderTopColor:'transparent', animation:'spin .7s linear infinite' }} />
          Syncing...
          <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
        </div>
      )}

      <ScrollToTop />
      <AudioUnlock />
      <Celebrate userId={session.user.id} results={results} ready={resultsReady} avatar={avatar} todayKey={todayKey} />
      <ScheduleProvider value={scheduleStore}>
        <SessionReminder />
        <Suspense fallback={<div className="app-container" style={{ textAlign: 'center', color: 'var(--textM)', fontWeight: 700, fontSize: 14, paddingTop: 60 }}>Loading…</div>}>
        <Routes>
          <Route path="/" element={<RedirectTo to="/today" />} />
          <Route path="/today" element={<Today {...sharedProps} profile={profile} user={session.user} learnRows={learnRows} learnReady={resultsReady} unlock={unlock} />} />
          <Route path="/today/plan" element={<Plan results={results} />} />
          <Route path="/today/plan/edit" element={<PlanEdit />} />
          <Route path="/today/session/:dayNum/:slot" element={<TodaySession {...sharedProps} />} />
          <Route path="/learn/*" element={
            <Suspense fallback={<div className="app-container" style={{ textAlign: 'center', color: 'var(--textM)', fontWeight: 700, fontSize: 14, paddingTop: 60 }}>Loading Learn…</div>}>
              <LearnArea rows={learnRows} ready={resultsReady} addResult={addResult} learn={learnSync} todayKey={todayKey} unlock={unlock} />
            </Suspense>
          } />
          <Route path="/profile" element={
            <Suspense fallback={<div className="app-container" style={{ textAlign: 'center', color: 'var(--textM)', fontWeight: 700, fontSize: 14, paddingTop: 60 }}>Loading…</div>}>
              <Profile user={session.user} results={results} profile={profile} />
            </Suspense>
          } />
          <Route path="/league" element={
            <Suspense fallback={<div className="app-container" style={{ textAlign: 'center', color: 'var(--textM)', fontWeight: 700, fontSize: 14, paddingTop: 60 }}>Loading the league…</div>}>
              <League user={session.user} avatar={avatar} />
            </Suspense>
          } />
          <Route path="/practice/:skill?/:testId?" element={<Practice {...sharedProps} />} />
          <Route path="/mock" element={mockOpen() ? <MockTests {...sharedProps} /> : <RedirectTo to="/today" />} />
          <Route path="/det/:type?" element={!detOpen() ? <RedirectTo to="/today" /> :
            <Suspense fallback={<div className="app-container" style={{ textAlign: 'center', color: 'var(--textM)', fontWeight: 700, fontSize: 14, paddingTop: 60 }}>Loading DET practice…</div>}>
              <DET {...sharedProps} />
            </Suspense>
          } />
          <Route path="/progress" element={<Progress {...sharedProps} loading={loadingResults} streak={scheduleStore.streak} />} />
          {/* Plan used to be a top-level tab; keep old links and bookmarks working */}
          <Route path="/plan" element={<RedirectTo to="/today/plan" />} />
          <Route path="/mentor/*" element={<MentorGate access={mentorAccess} user={session.user} />} />
          {/* The owner's Admin area. (The old #admin link, from when the mentor tools were called that, still goes to /mentor.) */}
          <Route path="/admin/*" element={<AdminRoute user={session.user} />} />
          <Route path="*" element={<RedirectTo to="/today" />} />
        </Routes>
        </Suspense>
      </ScheduleProvider>
    </div>
  )
}
