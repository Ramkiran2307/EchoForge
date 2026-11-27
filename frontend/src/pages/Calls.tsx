import { CalendarClock, CheckCircle2, Clock, HandCoins, Link2, PhoneMissed, PhoneOutgoing, ShieldQuestion } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '../components/AppShell'
import { Avatar, Money, PlayClip, Stat } from '../components/common'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs'
import { useApp } from '../context/AppContext'
import type { CallOutcome, CallRecord, CallStatus, Customer } from '../data/types'
import { rupee } from '../lib/format'

const outcomeMeta: Record<CallOutcome, { label: string; variant: 'default' | 'solid' | 'secondary' | 'outline' | 'destructive'; icon: typeof CheckCircle2 }> = {
  promised: { label: 'Promised', variant: 'default', icon: HandCoins },
  partial: { label: 'Part paid', variant: 'default', icon: HandCoins },
  paid: { label: 'Paid', variant: 'solid', icon: CheckCircle2 },
  disputed: { label: 'Disputed', variant: 'destructive', icon: ShieldQuestion },
  no_answer: { label: 'No answer', variant: 'secondary', icon: PhoneMissed },
  cant_pay: { label: "Can't pay now", variant: 'outline', icon: Clock },
  do_not_call: { label: 'WhatsApp only', variant: 'secondary', icon: PhoneMissed },
}

export default function Calls() {
  const { t, calls, customers, settings } = useApp()

  const byStatus = (s: CallStatus) => calls.filter((c) => (s === 'completed' ? c.status !== 'scheduled' : c.status === s))
  const scheduled = byStatus('scheduled')
  const promised = byStatus('promised')
  const done = byStatus('completed')

  const dueScheduled = scheduled.reduce((s, c) => s + c.amountDue, 0)
  const promisedAmt = promised.reduce((s, c) => s + (c.promiseAmount ?? 0), 0)
  const recovered = done.filter((c) => c.outcome === 'paid').reduce((s, c) => s + c.amountDue, 0)
  const answered = done.filter((c) => c.outcome !== 'no_answer').length

  const lists: { key: CallStatus; label: string; items: CallRecord[] }[] = [
    { key: 'scheduled', label: t('scheduled'), items: scheduled },
    { key: 'completed', label: t('completed'), items: done },
    { key: 'promised', label: t('promised'), items: promised },
  ]

  return (
    <div>
      <PageHeader title={t('calls')} subtitle={`AI assistant · every ${settings.callDay} · 8 AM–7 PM`} />
      <div className="page-wrap stagger space-y-3 pt-4 lg:space-y-5 lg:pt-6">
        <Card className="p-4 lg:grid lg:grid-cols-[1.3fr_1fr_1fr] lg:items-center lg:gap-6 lg:p-6">
          <div className="flex items-center justify-between gap-3 lg:border-r lg:border-border lg:pr-6">
            <Stat label={`Next calls · ${settings.callDay}`} value={<Money value={dueScheduled} />} hint={`${scheduled.length} customers to call`} />
            <Button onClick={() => toast(`${scheduled.length} calls started (demo)`)}>
              <PhoneOutgoing className="size-4" /> Call now
            </Button>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 border-t border-border pt-4 lg:col-span-2 lg:mt-0 lg:gap-6 lg:border-0 lg:pt-0">
            <Stat label={t('promisedAmt')} value={<Money value={promisedAmt} />} hint={`${promised.length} promises`} tone="primary" />
            <Stat label={t('recovered')} value={<Money value={recovered} />} hint={`${answered} of ${done.length} calls answered`} />
          </div>
        </Card>

        <Tabs defaultValue="scheduled">
          <TabsList className="lg:max-w-xl">
            {lists.map((l) => (
              <TabsTrigger key={l.key} value={l.key}>
                {l.label}
                <span className="tabular-nums text-muted-foreground">{l.items.length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          {lists.map((l) => (
            <TabsContent key={l.key} value={l.key} className="stagger mt-3 space-y-3 lg:mt-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
              {l.items.map((call) => (
                <CallCard key={call.id} call={call} customer={customers.find((c) => c.id === call.customerId)!} shop={settings.shopName} />
              ))}
            </TabsContent>
          ))}
        </Tabs>

        <p className="px-1 text-xs leading-relaxed text-muted-foreground">
          Calls are always polite and recorded, at most twice a week. If a customer says “call mat karo”, they get WhatsApp only.
        </p>
      </div>
    </div>
  )
}

function CallCard({ call, customer, shop }: { call: CallRecord; customer: Customer; shop: string }) {
  const meta = call.outcome ? outcomeMeta[call.outcome] : null
  const Icon = meta?.icon ?? CalendarClock
  const opening = `Namaste ${customer.name.split(' ')[0]} ji, ${shop} ki taraf se AI sahayak bol rahi hoon. Call record ho rahi hai. Aapke ${rupee(call.amountDue)} baaki hain. Kab tak de payenge?`

  return (
    <Card className="lift p-4">
      <div className="flex items-center gap-3">
        <Avatar name={customer.name} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-medium">{customer.name}</p>
          <p className="text-xs text-muted-foreground">{call.status === 'scheduled' ? call.scheduledFor : call.calledAt}</p>
        </div>
        <p className="font-display text-xl font-semibold tabular-nums">{rupee(call.amountDue)}</p>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {meta ? (
          <Badge variant={meta.variant}>
            <Icon /> {meta.label}
          </Badge>
        ) : (
          <Badge variant="outline">
            <CalendarClock /> Scheduled
          </Badge>
        )}
        {call.promiseDate && (
          <Badge variant={call.promiseInDays === 0 ? 'solid' : 'outline'}>
            Due {call.promiseDate} · {rupee(call.promiseAmount ?? 0)}
          </Badge>
        )}
        {call.upiLinkSent && (
          <Badge variant="secondary">
            <Link2 /> UPI link sent
          </Badge>
        )}
        {!!call.durationSec && (
          <span className="text-xs tabular-nums text-muted-foreground">
            {Math.floor(call.durationSec / 60)}:{String(call.durationSec % 60).padStart(2, '0')}
          </span>
        )}
      </div>

      {call.summary && (
        <div className="mt-3 space-y-2 rounded-lg bg-muted p-3">
          <p className="text-sm text-subtle">{call.summary}</p>
          <PlayClip text={call.summary} seconds={4} label="call summary" />
        </div>
      )}

      {call.status === 'scheduled' && (
        <details className="group mt-3 rounded-lg border border-border px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium text-subtle">Preview what the AI will say</summary>
          <p className="mt-2 italic text-muted-foreground">“{opening}”</p>
        </details>
      )}
    </Card>
  )
}
