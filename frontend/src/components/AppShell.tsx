import { BookOpen, House, LogOut, Package, PhoneCall, Settings, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Toaster } from 'sonner'
import { useApp } from '../context/AppContext'
import type { TKey } from '../lib/i18n'
import { cn } from '../lib/utils'
import { Avatar, Logo, ThemeToggle } from './common'
import { MicDock } from './MicDock'

const tabs: { to: string; key: TKey; icon: typeof House }[] = [
  { to: '/home', key: 'home', icon: House },
  { to: '/khata', key: 'khata', icon: BookOpen },
  { to: '/stock', key: 'stock', icon: Package },
  { to: '/calls', key: 'calls', icon: PhoneCall },
  { to: '/passport', key: 'passport', icon: ShieldCheck },
  { to: '/settings', key: 'settings', icon: Settings },
]

/**
 * Responsive app frame.
 * Phone and tablet (< lg): phone-width column, bottom tab bar with a sliding pill, mic docked at the bottom.
 * Desktop (lg+): fixed left sidebar with the nav and the hold-to-talk mic, wide content area.
 */
export function AppShell() {
  const { t, theme } = useApp()
  const { pathname } = useLocation()
  const isHome = pathname === '/home'
  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => pathname.startsWith(tab.to)),
  )

  return (
    <div className="min-h-dvh bg-muted/60 transition-colors duration-300 lg:bg-background">
      <Sidebar activeIndex={activeIndex} />

      <div className="relative mx-auto min-h-dvh w-full max-w-[480px] border-x border-border bg-background transition-colors duration-300 lg:ml-64 lg:mr-0 lg:w-auto lg:max-w-none lg:border-0">
        <main className={cn(isHome ? 'pb-[240px]' : 'pb-[150px]', 'lg:pb-16')}>
          {/* Re-keyed on every route so each screen animates in */}
          <div key={pathname} className="animate-page-in">
            <Outlet />
          </div>
        </main>

        <MicDock big={isHome} />

        <nav
          className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[480px] border-t border-border bg-card/95 pb-[max(env(safe-area-inset-bottom),4px)] backdrop-blur transition-colors duration-300 lg:hidden"
          aria-label="Main"
        >
          <div className="relative">
            {/* Sliding pill behind the active tab */}
            <span
              aria-hidden
              className="absolute top-1.5 h-[46px] w-[calc(100%/6)] px-1.5 transition-transform duration-500 ease-out-expo"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            >
              <span className="block h-full rounded-xl bg-primary-soft" />
            </span>
            <ul className="relative grid grid-cols-6">
              {tabs.map(({ to, key, icon: Icon }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    className={({ isActive }) =>
                      cn(
                        'flex flex-col items-center gap-1 pb-2.5 pt-3 text-[12px] font-medium transition-colors duration-300',
                        isActive ? 'text-primary-text' : 'text-muted-foreground hover:text-foreground',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon className={cn('size-5 transition-transform duration-300 ease-spring', isActive && '-translate-y-0.5 scale-110')} strokeWidth={isActive ? 2.3 : 1.8} />
                        <span className="leading-none">{t(key)}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        </nav>
        <Toaster position="top-center" theme={theme} toastOptions={{ className: 'font-sans' }} />
      </div>
    </div>
  )
}

/** Height of one sidebar link plus the gap below it, in px. Drives the sliding highlight. */
const SIDE_STEP = 52

/** Desktop-only sidebar. The mic itself is rendered by MicDock into the reserved slot at the bottom. */
function Sidebar({ activeIndex }: { activeIndex: number }) {
  const { t, settings } = useApp()
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col overflow-y-auto border-r border-border bg-card transition-colors duration-300 lg:flex" aria-label="Sidebar">
      <div className="flex h-[76px] items-center justify-between px-5">
        <Link to="/home" aria-label="EchoForge home">
          <Logo />
        </Link>
        <ThemeToggle />
      </div>

      <nav className="px-3 pt-2" aria-label="Main">
        <div className="relative">
          <span
            aria-hidden
            className="absolute inset-x-0 top-0 h-11 rounded-xl bg-primary-soft transition-transform duration-500 ease-out-expo"
            style={{ transform: `translateY(${activeIndex * SIDE_STEP}px)` }}
          />
          <ul className="relative flex flex-col gap-2">
            {tabs.map(({ to, key, icon: Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className={({ isActive }) =>
                    cn(
                      'flex h-11 items-center gap-3 rounded-xl px-3.5 text-base font-medium transition-colors duration-300',
                      isActive ? 'text-primary-text' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className={cn('size-5 transition-transform duration-300 ease-spring', isActive && 'scale-110')} strokeWidth={isActive ? 2.3 : 1.8} />
                      {t(key)}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      {/* MicDock renders the desktop hold-to-talk mic into this slot through a portal */}
      <div
        id="sidebar-mic"
        className="mx-3 mt-auto flex flex-col items-center rounded-2xl border border-border bg-background/60 px-4 py-5 text-center transition-colors duration-300"
        style={{ backgroundImage: 'radial-gradient(80% 70% at 50% 0%, var(--glow), transparent 70%)' }}
      />

      <div className="mt-3 flex items-center gap-3 border-t border-border px-5 py-4">
        <Avatar name={settings.ownerName} size={38} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{settings.shopName}</p>
          <p className="truncate text-xs text-muted-foreground">{settings.ownerName}</p>
        </div>
        <Link
          to="/"
          aria-label={t('logout')}
          title={t('logout')}
          className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <LogOut className="size-4" />
        </Link>
      </div>
    </aside>
  )
}

/** Shared page header for in-app screens. Shows the theme toggle unless `right` is given. */
export function PageHeader({ title, subtitle, left, right }: { title: string; subtitle?: string; left?: ReactNode; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/90 pb-3 pt-[max(env(safe-area-inset-top),12px)] backdrop-blur transition-colors duration-300 lg:bg-background/85 lg:pb-5 lg:pt-6">
      <div className="page-wrap">
        {left}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold lg:text-4xl">{title}</h1>
            {subtitle && <p className="truncate text-sm text-muted-foreground lg:mt-1 lg:text-base">{subtitle}</p>}
          </div>
          {/* The sidebar has its own theme toggle on desktop */}
          {right ?? <ThemeToggle className="lg:hidden" />}
        </div>
      </div>
    </header>
  )
}
