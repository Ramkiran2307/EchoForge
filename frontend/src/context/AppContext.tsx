import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { calls as seedCalls, customers as seedCustomers, defaultSettings, items as seedItems, sales as seedSales } from '../data/mock'
import type { CallRecord, Customer, DaySale, Item, KhataEntry, ShopSettings } from '../data/types'
import { translate, type TKey } from '../lib/i18n'

/**
 * App-wide state. Today this holds mock data in memory; later each setter
 * becomes a Supabase write (and the voice clip an upload to storage).
 */
export type Theme = 'light' | 'dark'

interface AppState {
  theme: Theme
  /** Switch theme; pass the click point for a circular reveal from there. */
  toggleTheme: (origin?: { x: number; y: number }) => void
  settings: ShopSettings
  updateSettings: (patch: Partial<ShopSettings>) => void
  t: (key: TKey) => string
  customers: Customer[]
  items: Item[]
  sales: DaySale[]
  calls: CallRecord[]
  addEntry: (customerId: string | null, entry: KhataEntry) => void
  addStock: (itemId: string, qty: number) => void
}

const Ctx = createContext<AppState | null>(null)
const SETTINGS_KEY = 'echoforge.settings'
const THEME_KEY = 'echoforge.theme'

function loadTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* ignore */
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyThemeClass(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

function loadSettings(): ShopSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return { ...defaultSettings, ...JSON.parse(raw) }
  } catch {
    /* storage can be unavailable in private mode */
  }
  return defaultSettings
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<ShopSettings>(loadSettings)
  const [theme, setTheme] = useState<Theme>(loadTheme)

  useEffect(() => {
    applyThemeClass(theme)
    try {
      localStorage.setItem(THEME_KEY, theme)
    } catch {
      /* ignore */
    }
  }, [theme])

  const toggleTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      const next: Theme = theme === 'dark' ? 'light' : 'dark'
      const apply = () => {
        flushSync(() => setTheme(next))
        applyThemeClass(next)
      }
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      const doc = document as Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }
      if (!doc.startViewTransition || reduced) {
        apply()
        return
      }
      const x = origin?.x ?? window.innerWidth / 2
      const y = origin?.y ?? 0
      const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
      doc
        .startViewTransition(apply)
        .ready.then(() => {
          document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
            { duration: 600, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', pseudoElement: '::view-transition-new(root)' },
          )
        })
        .catch(() => {})
    },
    [theme],
  )
  const [customers, setCustomers] = useState(seedCustomers)
  const [items, setItems] = useState(seedItems)
  const [sales, setSales] = useState(seedSales)

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    } catch {
      /* ignore */
    }
    document.documentElement.lang = settings.language === 'hi' ? 'hi' : 'en'
  }, [settings])

  const updateSettings = useCallback((patch: Partial<ShopSettings>) => setSettings((s) => ({ ...s, ...patch })), [])
  const t = useCallback((key: TKey) => translate(settings.language, key), [settings.language])

  const addEntry = useCallback((customerId: string | null, entry: KhataEntry) => {
    if (customerId) {
      setCustomers((cs) => cs.map((c) => (c.id === customerId ? { ...c, entries: [...c.entries, entry] } : c)))
    }
    // A bill or payment counts toward today's sales; a bill without a name is a cash sale.
    if (entry.type === 'bill' || !customerId) {
      setSales((ss) =>
        ss.map((d) =>
          d.daysAgo === 0
            ? {
                ...d,
                total: d.total + entry.amount,
                udhaar: customerId ? d.udhaar + entry.amount : d.udhaar,
                cash: customerId ? d.cash : d.cash + entry.amount,
              }
            : d,
        ),
      )
    }
    if (entry.items) {
      setItems((is) =>
        is.map((i) => {
          const line = entry.items!.find((l) => l.itemId === i.id)
          return line ? { ...i, stock: Math.max(0, i.stock - line.qty) } : i
        }),
      )
    }
  }, [])

  const addStock = useCallback((itemId: string, qty: number) => {
    setItems((is) => is.map((i) => (i.id === itemId ? { ...i, stock: i.stock + qty } : i)))
  }, [])

  const value = useMemo<AppState>(
    () => ({ theme, toggleTheme, settings, updateSettings, t, customers, items, sales, calls: seedCalls, addEntry, addStock }),
    [theme, toggleTheme, settings, updateSettings, t, customers, items, sales, addEntry, addStock],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useApp() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp must be used inside <AppProvider>')
  return v
}
