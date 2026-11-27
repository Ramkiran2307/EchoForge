import { AlertTriangle, Check, Mic, RotateCcw, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router'
import { toast } from 'sonner'
import { useApp } from '../context/AppContext'
import type { Customer, Item } from '../data/types'
import { noisyScript, voiceScripts, type VoiceScript } from '../data/voiceScripts'
import { rupee } from '../lib/format'
import { balance, lineTotal, oldestDueDays } from '../lib/metrics'
import { cn } from '../lib/utils'
import { chime, speak, stopSpeaking, vibrate } from '../lib/voice'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from './ui/sheet'

type Stage = 'idle' | 'listening' | 'thinking' | 'retry' | 'pick' | 'confirm'

const MIN_HOLD_MS = 350
/** Demo order: each flow once, with one noisy capture to show the "say it again" path. */
const sequence: VoiceScript[] = [voiceScripts[0]!, voiceScripts[1]!, voiceScripts[2]!, noisyScript, voiceScripts[3]!, voiceScripts[4]!]

/**
 * Hold-to-talk mic and the voice confirmation flow.
 * Speech-to-text and intent parsing are simulated with scripted results (see data/voiceScripts.ts).
 */
export function MicDock({ big = false }: { big?: boolean }) {
  const { t, customers, items, addEntry, addStock } = useApp()
  const [stage, setStage] = useState<Stage>('idle')
  const [tries, setTries] = useState(0)
  const [script, setScript] = useState<VoiceScript>(sequence[0]!)
  const [words, setWords] = useState(0)
  const [customerId, setCustomerId] = useState<string | undefined>()
  const pressedAt = useRef(0)
  const wordTimer = useRef<number | null>(null)
  const { pathname } = useLocation()
  const transcriptWords = script.transcript.split(' ')

  const clearTimer = () => {
    if (wordTimer.current) window.clearInterval(wordTimer.current)
    wordTimer.current = null
  }

  useEffect(
    () => () => {
      clearTimer()
      stopSpeaking()
    },
    [],
  )

  // Leaving the screen closes any open voice sheet
  useEffect(() => {
    clearTimer()
    stopSpeaking()
    setStage('idle')
  }, [pathname])

  const start = () => {
    stopSpeaking()
    vibrate(15)
    const next = sequence[tries % sequence.length]!
    setScript(next)
    setCustomerId(next.customerId)
    setWords(0)
    setStage('listening')
    pressedAt.current = Date.now()
    clearTimer()
    wordTimer.current = window.setInterval(() => setWords((w) => w + 1), 260)
  }

  const release = () => {
    if (stage !== 'listening') return
    clearTimer()
    if (Date.now() - pressedAt.current < MIN_HOLD_MS) {
      setStage('idle')
      toast(t('holdToTalk'))
      return
    }
    setWords(transcriptWords.length)
    setTries((n) => n + 1)
    setStage('thinking')
    window.setTimeout(() => {
      if (script.confidence < 0.6) {
        setStage('retry')
        speak('Thoda shor hai, ek baar phir boliye.')
      } else if (script.ambiguous && !script.customerId) {
        setStage('pick')
        speak(script.ambiguous.question)
      } else {
        setStage('confirm')
      }
    }, 700)
  }

  const customer = customers.find((c) => c.id === customerId)
  const readback = useMemo(() => buildReadback(script, customer, items), [script, customer, items])

  useEffect(() => {
    if (stage === 'confirm') speak(readback.speech)
  }, [stage, readback.speech])

  const close = (msg?: string) => {
    stopSpeaking()
    setStage('idle')
    if (msg) toast(msg)
  }

  const save = () => {
    const now = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    const base = { id: `v${Date.now()}`, daysAgo: 0, time: now, transcript: script.transcript, clipSeconds: 4 }
    if (script.intent === 'stock' && script.stock) addStock(script.stock.itemId, script.stock.qty)
    else if (script.intent === 'payment') addEntry(customerId ?? null, { ...base, type: 'payment', amount: script.amount ?? 0 })
    else if (script.intent === 'udhaar') addEntry(customerId ?? null, { ...base, type: 'udhaar', amount: script.amount ?? 0 })
    else addEntry(customerId ?? null, { ...base, type: 'bill', amount: readback.total, items: script.items })
    chime()
    vibrate(30)
    stopSpeaking()
    setStage('idle')
    toast.success(t('saved'), { description: script.transcript })
  }

  const listening = stage === 'listening'
  const sheetOpen = stage === 'confirm' || stage === 'pick' || stage === 'retry'

  // The desktop sidebar provides a slot for the mic; it exists once the shell has mounted.
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setSlot(document.getElementById('sidebar-mic')), [])

  const micButton = (size: 'big' | 'small') => (
    <div className="relative">
      {listening && (
        <>
          <span className="absolute inset-0 animate-wave rounded-full bg-primary/40" />
          <span className="absolute inset-0 animate-wave rounded-full bg-primary/30 [animation-delay:0.6s]" />
        </>
      )}
      <button
        type="button"
        aria-label={t('holdToTalk')}
        className={cn(
          'hold-target relative grid place-items-center rounded-full bg-gradient-to-b from-primary to-primary-hover text-primary-foreground shadow-glow ring-4 ring-card transition-[transform,box-shadow] duration-300 ease-spring',
          size === 'big' ? 'size-[88px]' : 'size-14',
          listening ? 'scale-110' : 'hover:scale-105 active:scale-95',
        )}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          start()
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && stage === 'idle') {
            e.preventDefault()
            start()
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') release()
        }}
      >
        <Mic className={size === 'big' ? 'size-9' : 'size-6'} strokeWidth={2} />
      </button>
    </div>
  )

  return (
    <>
      {/* Live transcript while holding */}
      {(stage === 'listening' || stage === 'thinking') && (
        <>
          <div className="fixed inset-0 z-[45] animate-fade-in bg-black/40 backdrop-blur-[2px]" aria-hidden />
          <div className="fixed inset-x-0 bottom-[230px] z-[46] mx-auto w-full max-w-[480px] px-4 lg:bottom-auto lg:left-64 lg:top-[22vh] lg:max-w-xl">
            <div className="animate-slide-up rounded-xl border border-border bg-card p-4 shadow-float">
              <p className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <span className={cn('size-2 rounded-full', listening ? 'animate-pulse bg-destructive' : 'animate-pulse bg-primary')} />
                {listening ? t('listening') : 'Processing…'}
              </p>
              <p className="min-h-[3rem] text-lg font-medium leading-snug" aria-live="polite">
                {transcriptWords.slice(0, Math.max(1, words)).map((w, i) => (
                  <span key={i} className="inline-block animate-page-in">
                    {w}&nbsp;
                  </span>
                ))}
              </p>
              {listening && <p className="mt-2 text-xs text-muted-foreground">{t('releaseToStop')}</p>}
            </div>
          </div>
        </>
      )}

      {/* Result sheet: retry, pick a customer, or confirm */}
      <Sheet open={sheetOpen} onOpenChange={(open) => !open && close(t('cancelled'))}>
        <SheetContent aria-describedby={undefined}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">You said</p>
          <p className="mt-1 rounded-lg bg-muted px-3 py-2.5 text-sm text-foreground">“{script.transcript}”</p>

          {stage === 'retry' && (
            <div className="mt-4">
              <div className="flex gap-3 rounded-lg border border-border p-3">
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
                <div>
                  <SheetTitle className="text-xl font-semibold">Thoda shor hai, ek baar phir boliye.</SheetTitle>
                  <SheetDescription className="text-sm text-muted-foreground">Confidence {Math.round(script.confidence * 100)}%. Nothing was saved.</SheetDescription>
                </div>
              </div>
              <Button size="lg" className="mt-4 w-full" onClick={() => close()}>
                <RotateCcw className="size-4" /> Try again
              </Button>
            </div>
          )}

          {stage === 'pick' && script.ambiguous && (
            <div className="mt-4">
              <SheetTitle className="text-2xl font-semibold">{script.ambiguous.question}</SheetTitle>
              <SheetDescription className="text-sm text-muted-foreground">Two customers match “Sharma”.</SheetDescription>
              <div className="mt-3 grid gap-2">
                {script.ambiguous.ids.map((id) => {
                  const c = customers.find((x) => x.id === id)!
                  return (
                    <button
                      key={id}
                      onClick={() => {
                        setCustomerId(id)
                        setStage('confirm')
                      }}
                      className="lift flex animate-slide-up items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-left hover:border-primary"
                    >
                      <span>
                        <span className="block text-lg font-medium">{c.name}</span>
                        <span className="text-sm text-muted-foreground">{c.area}</span>
                      </span>
                      <span className="text-sm tabular-nums text-muted-foreground">{rupee(balance(c))} due</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {stage === 'confirm' && (
            <div className="mt-4">
              {readback.warning && (
                <div className="mb-3 flex animate-pop-in gap-3 rounded-lg border border-destructive/30 bg-destructive-soft p-3 text-sm text-destructive">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <p className="font-medium">{readback.warning}</p>
                </div>
              )}
              <div className="animate-slide-up rounded-xl border border-border">
                <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                  <Badge variant="secondary">{readback.kind}</Badge>
                  {readback.who && <span className="text-sm font-medium">{readback.who}</span>}
                </div>
                <div className="px-4 py-2">
                  {readback.lines.map((l) => (
                    <div key={l.label} className="flex justify-between py-1.5 text-sm">
                      <span className="text-muted-foreground">{l.label}</span>
                      <span className="tabular-nums">{l.value}</span>
                    </div>
                  ))}
                </div>
                {readback.footer && (
                  <div className="flex justify-between border-t border-border px-4 py-3 font-display text-xl font-semibold">
                    <span>{readback.footer.label}</span>
                    <span className="tabular-nums">{readback.footer.value}</span>
                  </div>
                )}
              </div>
              <SheetTitle className="mt-5 text-center text-3xl font-semibold">{t('isThisRight')}</SheetTitle>
              <SheetDescription className="sr-only">Confirm or cancel this entry</SheetDescription>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Button variant="outline" size="xl" onClick={() => close(t('cancelled'))}>
                  <X className="size-5" /> {t('noCancel')}
                </Button>
                <Button size="xl" onClick={save}>
                  <Check className="size-5" /> {t('yesSave')}
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Home: a docked panel with the large mic. Other screens: a floating button. */}
      {big && (
        <div
          className="fixed inset-x-0 bottom-[57px] z-30 mx-auto h-[150px] w-full max-w-[480px] border-t border-border bg-card transition-colors duration-300 lg:hidden"
          style={{ backgroundImage: 'radial-gradient(60% 90% at 50% 100%, var(--glow), transparent 70%)' }}
          aria-hidden
        />
      )}
      {(stage === 'idle' || listening) && (
        <div
          className={cn(
            'pointer-events-none fixed inset-x-0 z-[47] mx-auto flex w-full max-w-[480px] flex-col lg:hidden',
            big ? 'bottom-[75px] items-center' : 'bottom-[76px] items-end pr-4',
          )}
        >
          <div className="pointer-events-auto">{micButton(big ? 'big' : 'small')}</div>
          {big && <span className="mt-2 text-sm font-medium text-muted-foreground">{listening ? t('releaseToStop') : t('holdToTalk')}</span>}
        </div>
      )}

      {/* Desktop: the mic lives in the sidebar on every screen */}
      {slot &&
        createPortal(
          <>
            {micButton('big')}
            <p className="mt-3 text-sm font-semibold">{listening ? t('releaseToStop') : t('holdToTalk')}</p>
            <p className="mt-1 text-xs text-muted-foreground">Hold the mic, or focus it and hold Space. Speak in Hindi, English or Hinglish.</p>
          </>,
          slot,
        )}
    </>
  )
}

interface Readback {
  kind: string
  who?: string
  lines: { label: string; value: string }[]
  footer?: { label: string; value: string }
  warning?: string
  speech: string
  total: number
}

function buildReadback(s: VoiceScript, c: Customer | undefined, items: Item[]): Readback {
  const who = c ? `${c.name} · ${c.area}` : undefined
  const bal = c ? balance(c) : 0
  const late = c && oldestDueDays(c) > 30 && bal > 0
  const warning = late ? `${c!.name} ke ${rupee(bal)} pehle se baaki hain, ${oldestDueDays(c!)} din se. Phir bhi likh doon?` : undefined

  if (s.intent === 'stock' && s.stock) {
    const it = items.find((i) => i.id === s.stock!.itemId)!
    return {
      kind: 'Stock in',
      lines: [
        { label: it.name, value: `+${s.stock.qty}` },
        { label: 'Calculation', value: s.stock.note },
      ],
      footer: { label: 'New stock', value: `${it.stock + s.stock.qty}` },
      speech: `${s.stock.qty} ${it.name} jod doon? Ab stock ${it.stock + s.stock.qty}. Sahi hai?`,
      total: 0,
    }
  }

  if (s.intent === 'payment') {
    const amt = s.amount ?? 0
    return {
      kind: 'Payment',
      who,
      lines: [{ label: 'Received', value: rupee(amt) }],
      footer: { label: 'Balance after', value: rupee(bal - amt) },
      speech: `${rupee(amt)} mil gaye. Ab ${rupee(bal - amt)} baaki. Sahi hai?`,
      total: amt,
    }
  }

  if (s.intent === 'udhaar') {
    const amt = s.amount ?? 0
    return {
      kind: 'Udhaar',
      who,
      warning,
      lines: [{ label: 'Credit', value: rupee(amt) }],
      footer: { label: 'Balance after', value: rupee(bal + amt) },
      speech: warning ?? `${c?.name ?? ''} ke ${rupee(amt)} likh doon? Ab kul ${rupee(bal + amt)} baaki.`,
      total: amt,
    }
  }

  // Bill on credit, or a cash sale when no name was said
  const lines = (s.items ?? []).map((l) => {
    const it = items.find((i) => i.id === l.itemId)!
    return { label: `${l.qty} × ${it.name}`, value: rupee(it.sellPrice * l.qty) }
  })
  const total = lineTotal(s.items ?? [], items)
  const spokenItems = (s.items ?? []).map((l) => `${l.qty} ${items.find((i) => i.id === l.itemId)!.name}`).join(', ')
  const credit = s.intent === 'bill'
  return {
    kind: credit ? 'Bill · udhaar' : 'Cash sale',
    who,
    warning,
    lines: credit ? [...lines, { label: 'Balance after', value: rupee(bal + total) }] : lines,
    footer: { label: 'Total', value: rupee(total) },
    speech: `Theek hai, ${spokenItems}. Kul ${rupee(total)}, ${credit ? 'udhaar mein' : 'cash'}. Sahi hai?`,
    total,
  }
}
