import { Activity, Moon, Pause, Play, Sun, ShieldAlert, ShieldCheck, Shield, TrendingUp, TrendingDown, CircleOff } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../context/AppContext'
import { initials, rupee } from '../lib/format'
import { useCountUp } from '../lib/hooks'
import type { BharosaLevel, StockTag } from '../lib/metrics'
import { cn } from '../lib/utils'
import { speak, stopSpeaking } from '../lib/voice'
import { Badge } from './ui/badge'

export function Logo({ inverted = false, className }: { inverted?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span className={cn('grid size-8 place-items-center rounded-lg shadow-glow', inverted ? 'bg-card text-primary-text' : 'bg-primary text-primary-foreground')}>
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden>
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
        </svg>
      </span>
      <span className={cn('font-display text-xl font-semibold', inverted ? 'text-inverse-foreground' : 'text-foreground')}>EchoForge</span>
    </span>
  )
}

export function Avatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  return (
    <span
      className={cn('inline-grid shrink-0 place-items-center rounded-full bg-muted font-semibold text-subtle ring-1 ring-border', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden
    >
      {initials(name)}
    </span>
  )
}

const bharosaMeta: Record<BharosaLevel, { variant: 'default' | 'outline' | 'destructive'; icon: ReactNode; label: string }> = {
  high: { variant: 'default', icon: <ShieldCheck />, label: 'Reliable' },
  medium: { variant: 'outline', icon: <Shield />, label: 'Fair' },
  low: { variant: 'destructive', icon: <ShieldAlert />, label: 'Risky' },
}

export function BharosaBadge({ score, level, showLabel = true }: { score: number; level: BharosaLevel; showLabel?: boolean }) {
  const m = bharosaMeta[level]
  return (
    <Badge variant={m.variant} title={`Bharosa score ${score} of 100`}>
      {m.icon}
      <span className="tabular-nums">{score}</span>
      {showLabel && <span className="opacity-80">· {m.label}</span>}
    </Badge>
  )
}

const tagMeta: Record<StockTag, { variant: 'default' | 'secondary' | 'outline' | 'destructive'; icon: ReactNode }> = {
  fast: { variant: 'default', icon: <TrendingUp /> },
  steady: { variant: 'secondary', icon: <Activity /> },
  slow: { variant: 'outline', icon: <TrendingDown /> },
  dead: { variant: 'destructive', icon: <CircleOff /> },
}

export function StockTagBadge({ tag }: { tag: StockTag }) {
  const { t } = useApp()
  const m = tagMeta[tag]
  return (
    <Badge variant={m.variant}>
      {m.icon}
      {t(tag)}
    </Badge>
  )
}

/**
 * Play button for an entry's voice clip.
 * The prototype reads the transcript aloud; with Supabase it will play the stored audio file.
 */
export function PlayClip({ text, seconds, label }: { text: string; seconds: number; label?: string }) {
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const timer = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (timer.current) window.clearInterval(timer.current)
    },
    [],
  )

  const stop = () => {
    if (timer.current) window.clearInterval(timer.current)
    timer.current = null
    setPlaying(false)
    setProgress(0)
  }

  const toggle = () => {
    if (playing) {
      stopSpeaking()
      stop()
      return
    }
    setPlaying(true)
    const start = Date.now()
    const total = Math.max(seconds, 2) * 1000
    timer.current = window.setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / total)
      setProgress(p)
      if (p >= 1) stop()
    }, 50)
    speak(text)
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={playing ? 'Pause voice clip' : `Play voice clip${label ? `: ${label}` : ''}`}
      className="group inline-flex h-9 items-center gap-2.5 rounded-full border border-border bg-card pl-1 pr-3 shadow-xs transition-colors hover:border-primary/40 hover:bg-primary-soft"
    >
      <span className="grid size-7 place-items-center rounded-full bg-primary text-primary-foreground transition-transform duration-200 group-active:scale-90">
        {playing ? <Pause className="size-3.5" fill="currentColor" /> : <Play className="ml-0.5 size-3.5" fill="currentColor" />}
      </span>
      <span className="relative h-1 w-14 overflow-hidden rounded-full bg-muted" aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-75" style={{ width: `${progress * 100}%` }} />
      </span>
      <span className="text-xs tabular-nums text-muted-foreground">0:{String(Math.min(seconds, 59)).padStart(2, '0')}</span>
    </button>
  )
}

export function ScoreRing({ value: target, size = 120, stroke = 10, label }: { value: number; size?: number; stroke?: number; label?: string }) {
  const value = Math.round(useCountUp(target, 1200))
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const color = target >= 50 ? 'var(--color-primary)' : 'var(--color-destructive)'
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label ?? 'Score'} ${target} of 100`}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-muted)" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        style={{ filter: 'drop-shadow(0 0 6px var(--glow))' }}
        strokeDasharray={`${(value / 100) * c} ${c}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="47%" textAnchor="middle" dominantBaseline="middle" fontSize={size * 0.3} fontWeight={600} fill="var(--color-foreground)" fontFamily="var(--font-display)">
        {value}
      </text>
      <text x="50%" y="67%" textAnchor="middle" fontSize={size * 0.1} fill="var(--color-muted-foreground)">
        / 100
      </text>
    </svg>
  )
}

/** Small "label + value" stat used across screens. */
export function Stat({ label, value, hint, tone = 'default' }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'default' | 'primary' | 'destructive' }) {
  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p
        className={cn(
          'mt-1 font-display text-2xl font-semibold tabular-nums',
          tone === 'primary' && 'text-primary-text',
          tone === 'destructive' && 'text-destructive',
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-6 flex items-center justify-between">
      <h2 className="text-lg font-semibold text-foreground">{children}</h2>
      {action}
    </div>
  )
}

/** Rupee amount that counts up when it first appears or changes. */
export function Money({ value, className }: { value: number; className?: string }) {
  const shown = useCountUp(value)
  return <span className={cn('font-display tabular-nums', className)}>{rupee(shown)}</span>
}

/** Sun/moon switch. The theme change spreads as a circle from the button. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggleTheme } = useApp()
  const dark = theme === 'dark'
  return (
    <button
      type="button"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        toggleTheme({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
      }}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={cn(
        'relative grid size-10 place-items-center overflow-hidden rounded-full border border-border bg-card text-foreground shadow-xs transition-colors hover:bg-muted',
        className,
      )}
    >
      <Sun className={cn('absolute size-[18px] transition-all duration-500 ease-out-expo', dark ? 'rotate-90 scale-0 opacity-0' : 'rotate-0 scale-100 opacity-100')} />
      <Moon className={cn('absolute size-[18px] transition-all duration-500 ease-out-expo', dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0')} />
    </button>
  )
}
