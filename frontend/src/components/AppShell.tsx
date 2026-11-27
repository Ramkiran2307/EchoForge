import { BookOpen, House, Package, PhoneCall, Settings, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { Toaster } from 'sonner'
import { useApp } from '../context/AppContext'
import type { TKey } from '../lib/i18n'
import { cn } from '../lib/utils'
import { ThemeToggle } from './common'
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
 * Phone-width app frame: animated page content, the hold-to-talk mic,
 * and a bottom tab bar with a sliding active indicator.
 */
export function AppShell() {
  const { t, theme } = useApp()
  const { pathname } = useLocation()
  const isHome = pathname === '/home'
  const activeIndex = Math.max(0, tabs.findIndex((tab) => pathname.startsWith(tab.to)))

  return (
    <div className="min-h-dvh bg-muted/60 transition-colors duration-300">
      <div className="relative mx-auto min-h-dvh w-full max-w-[480px] border-x border-border bg-background transition-colors duration-300">
        <main className={isHome ? 'pb-[240px]' : 'pb-[150px]'}>
          {/* Re-keyed on every route so each screen animates in */}
          <div key={pathname} className="animate-page-in">
            <Outlet />
          </div>
        </main>

        <MicDock big={isHome} />

        <nav
          className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[480px] border-t border-border bg-card/95 pb-[max(env(safe-area-inset-bottom),4px)] backdrop-blur transition-colors duration-300"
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

/** Shared page header for in-app screens. Shows the theme toggle unless `right` is given. */
export function PageHeader({ title, subtitle, left, right }: { title: string; subtitle?: string; left?: ReactNode; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/90 px-4 pb-3 pt-[max(env(safe-area-inset-top),12px)] backdrop-blur transition-colors duration-300">
      {left}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold">{title}</h1>
          {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {right ?? <ThemeToggle />}
      </div>
    </header>
  )
}
