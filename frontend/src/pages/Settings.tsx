import { LogOut, Moon, Sun } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { PageHeader } from '../components/AppShell'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { useApp } from '../context/AppContext'
import type { Lang } from '../data/types'
import { cn } from '../lib/utils'

const languages: { key: Lang; label: string; sample: string }[] = [
  { key: 'hi', label: 'हिंदी', sample: 'आज की बिक्री' },
  { key: 'hinglish', label: 'Hinglish', sample: 'Aaj ki bikri' },
  { key: 'en', label: 'English', sample: "Today's sales" },
]
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function Settings() {
  const { t, settings, updateSettings, theme, toggleTheme } = useApp()
  const navigate = useNavigate()

  return (
    <div>
      <PageHeader title={t('settings')} subtitle={settings.shopName} />
      <div className="page-wrap stagger space-y-3 pt-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0 lg:pt-6">
        <Card className="divide-y divide-border">
          <Field label="Appearance" hint="Light is beige and orange. Dark is black and orange.">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="radiogroup">
              {(['light', 'dark'] as const).map((m) => (
                <button
                  key={m}
                  role="radio"
                  aria-checked={theme === m}
                  onClick={(e) => {
                    if (theme === m) return
                    const r = e.currentTarget.getBoundingClientRect()
                    toggleTheme({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
                  }}
                  className={cn(
                    'flex items-center justify-center gap-2 rounded-md py-2.5 text-sm font-medium transition-all duration-300',
                    theme === m ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {m === 'light' ? <Sun className="size-4" /> : <Moon className="size-4" />}
                  {m === 'light' ? 'Light' : 'Dark'}
                </button>
              ))}
            </div>
          </Field>
          <Field label={t('language')} hint="Used for screens, read-backs and call summaries.">
            <Segmented
              value={settings.language}
              onChange={(v) => updateSettings({ language: v as Lang })}
              options={languages.map((l) => ({ value: l.key, label: l.label, sub: l.sample }))}
            />
          </Field>
          <Field label={t('callDay')} hint="The AI calls customers with dues on this day, between 8 AM and 7 PM.">
            <Segmented value={settings.callDay} onChange={(v) => updateSettings({ callDay: v })} options={days.map((d) => ({ value: d, label: d }))} compact />
          </Field>
        </Card>

        <Card className="divide-y divide-border">
          <Field label={t('shopName')} htmlFor="shop">
            <Input id="shop" value={settings.shopName} onChange={(e) => updateSettings({ shopName: e.target.value })} />
          </Field>
          <Field label="Owner name" htmlFor="owner">
            <Input id="owner" value={settings.ownerName} onChange={(e) => updateSettings({ ownerName: e.target.value })} />
          </Field>
          <Field label={t('upiId')} htmlFor="upi" hint="Payment links sent to customers use this UPI ID.">
            <Input id="upi" inputMode="email" value={settings.upiId} onChange={(e) => updateSettings({ upiId: e.target.value.trim() })} />
          </Field>
        </Card>

        <div className="space-y-3 lg:col-span-2 lg:flex lg:flex-row-reverse lg:items-center lg:gap-3 lg:space-y-0">
          <Button size="lg" className="w-full lg:w-auto lg:px-8" onClick={() => toast.success('Settings saved')}>
            Save changes
          </Button>
          <Button size="lg" variant="ghost" className="w-full text-destructive hover:bg-destructive-soft lg:w-auto" onClick={() => navigate('/')}>
            <LogOut className="size-4" /> {t('logout')}
          </Button>
          <p className="pb-2 text-center text-xs text-muted-foreground lg:mr-auto lg:pb-0 lg:text-left">EchoForge v0.5 · prototype with sample data</p>
        </div>
      </div>
    </div>
  )
}

function Field({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="space-y-2 p-4">
      <label htmlFor={htmlFor} className="block font-display text-lg font-semibold">
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

function Segmented({ value, onChange, options, compact = false }: { value: string; onChange: (v: string) => void; options: { value: string; label: string; sub?: string }[]; compact?: boolean }) {
  return (
    <div className={cn('grid gap-1 rounded-lg bg-muted p-1', compact ? 'grid-cols-7' : 'grid-cols-3')} role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md px-1 py-2 text-center text-sm font-medium transition-all duration-300',
            value === o.value ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <span className="block">{o.label}</span>
          {o.sub && <span className="block text-[11px] font-normal text-muted-foreground">{o.sub}</span>}
        </button>
      ))}
    </div>
  )
}
