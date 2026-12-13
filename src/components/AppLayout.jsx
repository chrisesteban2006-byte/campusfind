import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../supabaseClient'
import {
  ClipboardIcon,
  CloseIcon,
  FileCheckIcon,
  HomeIcon,
  LogoutIcon,
  MenuIcon,
  PlusCircleIcon,
  SearchIcon,
  ShieldIcon,
} from './Icons'

function getInitials(name) {
  if (!name) return '?'
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('')
}

/**
 * Shared formal university application shell with persistent navy sidebar,
 * responsive mobile drawer, top account bar, and consistent page header/footer.
 */
function AppLayout({
  children,
  eyebrow,
  title,
  subtitle,
  actions,
}) {
  const location = useLocation()
  const navigate = useNavigate()

  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [avatarUrl, setAvatarUrl] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    let active = true

    const syncAuth = async (sessionUser) => {
      if (!active) return
      setUser(sessionUser ?? null)

      if (!sessionUser) {
        setProfile(null)
        setAvatarUrl('')
        return
      }
      

      const { data } = await supabase
        .from('profiles')
        .select('full_name, role, avatar_path')
        .eq('id', sessionUser.id)
        .single()

      if (!active) return
      setProfile(data ?? null)

      if (data?.avatar_path) {
        const { data: signed } = await supabase.storage
          .from('avatars')
          .createSignedUrl(data.avatar_path, 3600)

        if (active) setAvatarUrl(signed?.signedUrl || '')
      } else {
        setAvatarUrl('')
      }
    }

    supabase.auth.getUser().then(({ data }) => {
      syncAuth(data?.user ?? null)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      syncAuth(session?.user ?? null)
    })
    

    // The Profile page announces when the picture changes
    const handleAvatarUpdated = () => {
      supabase.auth.getUser().then(({ data }) => {
        syncAuth(data?.user ?? null)
      })
    }
    window.addEventListener('avatar-updated', handleAvatarUpdated)

    return () => {
      active = false
      subscription.unsubscribe()
      window.removeEventListener('avatar-updated', handleAvatarUpdated)
    }
  }, [])

  // Close mobile menu when Escape key is pressed
    useEffect(() => {
    if (!mobileOpen) return

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false)
      }
    }

    window.addEventListener('keydown', handleEscape)

    return () => {
      window.removeEventListener('keydown', handleEscape)
    }
  }, [mobileOpen])

  const handleLogout = async () => {
    setSigningOut(true)
    const { error } = await supabase.auth.signOut()
    setSigningOut(false)

    if (error) {
      alert(error.message)
      return
    }

    navigate('/')
  }

  const isAdmin = profile?.role === 'admin'
  const roleLabel = isAdmin ? 'Administrator' : 'Student'

  const portalNav = [
    { label: 'Overview', to: '/', icon: HomeIcon, showAlways: true },
    { label: 'Browse Items', to: '/browse-reports', icon: SearchIcon },
    { label: 'Submit Report', to: '/submit-report', icon: PlusCircleIcon },
    { label: 'My Reports', to: '/my-reports', icon: ClipboardIcon },
    { label: 'My Claims', to: '/my-claims', icon: FileCheckIcon },
  ]

  const adminNav = [
    { label: 'Admin Overview', to: '/admin', icon: ShieldIcon },
    { label: 'Reports Management', to: '/admin/reports', icon: ClipboardIcon },
    { label: 'Claims Management', to: '/admin/claims', icon: FileCheckIcon },
  ]

  const isNavActive = (to) => {
    if (to === '/') return location.pathname === '/'
    if (to === '/admin') return location.pathname === '/admin'
    return location.pathname.startsWith(to)
  }

  const renderNavLink = (item) => {
    const Icon = item.icon
    const active = isNavActive(item.to)

    return (
      <Link
        key={item.to}
        to={item.to}
        aria-current={active ? 'page' : undefined}
        onClick={() => setMobileOpen(false)}
        className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm transition-colors ${
          active
            ? 'bg-cf-gold-bright text-cf-navy font-semibold shadow-sm'
            : 'text-blue-100 font-medium hover:bg-white/10 hover:text-white'
        }`}
      >
        <Icon className="w-4 h-4 shrink-0" />
        <span>{item.label}</span>
      </Link>
    )
  }

  const renderAvatar = (sizeClass, textClass) =>
    avatarUrl ? (
      <img
        src={avatarUrl}
        alt="Your profile"
        className={`${sizeClass} rounded-full object-cover border-2 border-cf-gold-bright shrink-0`}
      />
    ) : (
      <div
        className={`${sizeClass} ${textClass} rounded-full bg-cf-gold-bright text-cf-navy flex items-center justify-center font-bold shrink-0`}
      >
        {getInitials(profile?.full_name)}
      </div>
    )

  const sidebarContent = (
    <div
      className="relative flex flex-col min-h-full text-white"
      style={{ background: 'linear-gradient(180deg, #0d2f78 0%, #081d4d 100%)' }}
    >
      <button
        type="button"
        onClick={() => setMobileOpen(false)}
        className="lg:hidden absolute top-3 right-3 p-1.5 rounded-md text-blue-100 hover:text-white hover:bg-white/10"
        aria-label="Close navigation menu"
      >
        <CloseIcon />
      </button>

      {/* Brand header */}
      <Link
        to="/"
        onClick={() => setMobileOpen(false)}
        className="px-5 pt-7 pb-5 flex flex-col items-center text-center"
      >
        <img
          src="/dorsu-logo.png"
          alt="Davao Oriental State University logo"
          className="w-20 h-20 object-contain drop-shadow-lg"
        />
        <p className="mt-3 text-lg font-extrabold tracking-wide text-white leading-none">
          CAMPUSFIND
        </p>
        <p className="text-[10px] font-semibold tracking-[0.16em] text-blue-200 uppercase mt-1.5">
          DORSU · Mati City
        </p>
      </Link>

      {/* Navigation sections */}
      <div className="flex-1 px-4 py-3 space-y-6">
        <div>
          <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-200/80">
            Campus Portal
          </p>
          <nav className="space-y-1">
            {portalNav
              .filter((item) => item.showAlways || user)
              .map(renderNavLink)}
          </nav>
        </div>

        {isAdmin && (
          <div>
            <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-200/80">
              Administration
            </p>
            <nav className="space-y-1">
              {adminNav.map(renderNavLink)}
            </nav>
          </div>
        )}
      </div>

      {/* Bottom quick actions & account */}
      <div className="shrink-0 p-4 space-y-2.5 border-t border-white/10">
        {user ? (
          <>
            <Link
              to="/submit-report?type=Lost"
              onClick={() => setMobileOpen(false)}
              className="w-full flex items-center justify-center gap-2 bg-cf-gold-bright text-cf-navy font-semibold text-sm py-2.5 px-4 rounded-lg hover:bg-[#ffc94d] transition-colors"
            >
              <SearchIcon className="w-4 h-4" />
              <span>Report Lost Item</span>
            </Link>

            <Link
              to="/submit-report?type=Found"
              onClick={() => setMobileOpen(false)}
              className="w-full flex items-center justify-center gap-2 bg-white text-cf-navy font-semibold text-sm py-2.5 px-4 rounded-lg hover:bg-blue-50 transition-colors"
            >
              <PlusCircleIcon className="w-4 h-4" />
              <span>Report Found Item</span>
            </Link>

            <Link
              to="/profile"
              onClick={() => setMobileOpen(false)}
              title="Open my profile"
              className="flex items-center gap-2.5 bg-white/10 hover:bg-white/15 rounded-xl p-2.5 transition-colors"
            >
              {renderAvatar('w-10 h-10', 'text-sm')}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white truncate">
                  {profile?.full_name || user.email}
                </p>
                <p className="text-xs text-blue-200">{roleLabel}</p>
              </div>
              <span className="text-blue-200 text-lg leading-none" aria-hidden="true">
                ›
              </span>
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-blue-100 hover:text-white py-1.5 transition-colors disabled:opacity-50"
            >
              <LogoutIcon className="w-3.5 h-3.5" />
              <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
            </button>
          </>
        ) : (
          <div className="space-y-2">
            <Link
              to="/login"
              className="w-full flex items-center justify-center bg-cf-gold-bright text-cf-navy font-semibold text-sm py-2.5 px-4 rounded-lg hover:bg-[#ffc94d] transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="w-full flex items-center justify-center bg-white text-cf-navy font-semibold text-sm py-2.5 px-4 rounded-lg hover:bg-blue-50 transition-colors"
            >
              Create Account
            </Link>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="min-h-screen text-cf-ink flex">
      {/* Desktop persistent sidebar */}
      <aside
        className="hidden lg:block w-64 shrink-0 sticky top-0 self-start h-dvh overflow-y-auto overscroll-contain"
        style={{ background: 'linear-gradient(180deg, #0d2f78 0%, #081d4d 100%)' }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div
            className="relative z-10 w-72 max-w-[85vw] h-dvh overflow-y-auto overscroll-contain"
            style={{ background: 'linear-gradient(180deg, #0d2f78 0%, #081d4d 100%)' }}
          >
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col relative">
        {/* Mobile top bar */}
        <header
          className="lg:hidden sticky top-0 z-30 px-4 py-3 flex items-center justify-between"
          style={{ background: 'linear-gradient(90deg, #0d2f78, #081d4d)' }}
        >
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="/dorsu-logo.png"
              alt="Davao Oriental State University logo"
              className="w-9 h-9 object-contain"
            />
            <span className="font-extrabold text-white tracking-wide">
              CAMPUS<span className="text-cf-gold-bright">FIND</span>
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg bg-white/10 border border-white/20 text-white"
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
          >
            <MenuIcon />
          </button>
        </header>

        {/* Desktop account bar */}
        {user && (
          <div className="hidden lg:flex items-center justify-end px-8 pt-5">
            <Link
              to="/profile"
              title="Open my profile"
              className="flex items-center gap-2.5 bg-white/80 hover:bg-white border border-cf-border rounded-full pl-1.5 pr-4 py-1.5 shadow-sm transition-colors"
            >
              {renderAvatar('w-8 h-8', 'text-xs')}
              <span className="text-sm font-semibold text-cf-navy">
                {profile?.full_name || user.email}
              </span>
            </Link>
          </div>
        )}

        <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {(title || eyebrow || actions) && (
            <div className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 border-b border-cf-border pb-6">
              <div>
                {eyebrow && (
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-cf-gold mb-2">
                    {eyebrow}
                  </p>
                )}
                {title && (
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-cf-navy">
                    {title}
                  </h1>
                )}
                {subtitle && (
                  <p className="text-sm text-cf-secondary mt-1.5 max-w-2xl">
                    {subtitle}
                  </p>
                )}
              </div>

              {actions && <div className="shrink-0 flex flex-wrap gap-2.5">{actions}</div>}
            </div>
          )}

          {children}
        </main>

        <footer
          className="relative z-10 px-4 sm:px-6 py-4 text-xs text-white text-center sm:text-left flex flex-col sm:flex-row items-center justify-between gap-2"
          style={{ background: 'linear-gradient(90deg, #0d2f78, #081d4d)' }}
        >
          <span>
            © {new Date().getFullYear()} CampusFind · Davao Oriental State University, Mati City · DORSU
          </span>
          <span className="italic font-semibold text-cf-gold-bright">
            Together for a safer campus
          </span>
        </footer>
      </div>
    </div>
  )
}

export default AppLayout