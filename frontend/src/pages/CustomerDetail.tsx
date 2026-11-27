import { ArrowLeft, MessageCircle, PhoneOutgoing, ReceiptText, TrendingDown, TrendingUp } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { PageHeader } from '../components/AppShell'
import { Avatar, BharosaBadge, PlayClip, Stat } from '../components/common'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { useApp } from '../context/AppContext'
import type { EntryType } from '../data/types'
import { dateFromDaysAgo, daysAgoLabel, rupee } from '../lib/format'
import { balance, bharosa, isCredit, oldestDueDays } from '../lib/metrics'
import { cn } from '../lib/utils'

const langName: Record<string, string> = { hi: 'Hindi', en: 'English', hinglish: 'Hinglish', ta: 'Tamil', pa: 'Punjabi', gu: 'Gujarati' }

const typeMeta: Record<EntryType, { cls: string; icon: typeof TrendingUp }> = {
  udhaar: { cls: 'bg-muted text-subtle', icon: TrendingUp },
  bill: { cls: 'bg-muted text-subtle', icon: ReceiptText },
  payment: { cls: 'bg-primary-soft text-primary-text', icon: TrendingDown },
}

export default function CustomerDetail() {
  const { id } = useParams()
  const { t, customers, items, settings } = useApp()
  const c = customers.find((x) => x.id === id)
  if (!c) return <Navigate to="/khata" replace />

  const bal = balance(c)
  const trust = bharosa(c)
  const age = oldestDueDays(c)

  // Running balance, computed oldest-first, shown newest-first
  let running = 0
  const withRunning = [...c.entries]
    .sort((a, b) => b.daysAgo - a.daysAgo)
    .map((e) => {
      running += isCredit(e) ? e.amount : -e.amount
      return { e, after: running }
    })
    .reverse()

  return (
    <div>
      <PageHeader
        title={c.name}
        subtitle={`${c.area} · ${c.phone}`}
        left={
          <Link to="/khata" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" /> {t('khata')}
          </Link>
        }
        right={<Avatar name={c.name} size={44} />}
      />

      <div className="page-wrap pt-4 lg:pt-6 xl:grid xl:grid-cols-[380px_minmax(0,1fr)] xl:items-start xl:gap-6">
        <div className="stagger space-y-3 xl:sticky xl:top-[150px]">
          <Card className="grid grid-cols-2 gap-4 p-4 lg:p-5">
            <Stat
              label={t('balance')}
              value={rupee(Math.max(0, bal))}
              tone={age > 30 ? 'destructive' : 'default'}
              hint={bal > 0 ? `${t('oldestDue')}: ${age} din` : t('settled')}
            />
            <div>
              <p className="text-xs font-medium text-muted-foreground">{t('bharosa')} score</p>
              <div className="mt-1.5">
                <BharosaBadge score={trust.score} level={trust.level} />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {c.promisesKept} promises kept · {c.promisesBroken} broken
              </p>
            </div>
            <p className="col-span-2 border-t border-border pt-3 text-xs text-muted-foreground">
              {langName[c.language]} · {c.consentCalls ? 'Consent for calls and WhatsApp' : 'WhatsApp only'}
            </p>
          </Card>

          <div className="grid grid-cols-2 gap-3">
            <Button size="lg" disabled={!c.consentCalls || bal <= 0} onClick={() => toast(`AI call to ${c.name} started (demo)`)}>
              <PhoneOutgoing className="size-4" /> {t('callNow')}
            </Button>
            <Button
              size="lg"
              variant="outline"
              disabled={bal <= 0}
              onClick={() => toast(`Reminder for ${rupee(bal)} sent with UPI link`, { description: `${settings.upiId} (demo)` })}
            >
              <MessageCircle className="size-4" /> {t('sendReminder')}
            </Button>
          </div>
        </div>

        <div className="stagger mt-3 space-y-3 xl:mt-0">
          <h2 className="pt-3 text-lg font-semibold lg:text-xl xl:pt-0">
            {t('entries')} <span className="font-normal text-muted-foreground">({c.entries.length})</span>
          </h2>
          <Card className="overflow-hidden">
            <ol className="stagger divide-y divide-border">
              {withRunning.map(({ e, after }) => {
                const m = typeMeta[e.type]
                const Icon = m.icon
                return (
                  <li key={e.id} className="flex gap-3 p-4">
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-lg', m.cls)}>
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-lg font-medium">{t(e.type)}</p>
                        <p className={cn('font-display text-xl font-semibold tabular-nums', e.type === 'payment' && 'text-primary-text')}>
                          {e.type === 'payment' ? '−' : '+'}
                          {rupee(e.amount)}
                        </p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {daysAgoLabel(e.daysAgo, settings.language)} · {dateFromDaysAgo(e.daysAgo)}, {e.time} · balance {rupee(after)}
                      </p>
                      {e.items && (
                        <p className="mt-1.5 text-sm text-subtle">
                          {e.items
                            .map((l) => {
                              const it = items.find((i) => i.id === l.itemId)
                              return it ? `${l.qty} × ${it.name}` : ''
                            })
                            .join(', ')}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
                        <PlayClip text={e.transcript} seconds={e.clipSeconds} label={e.transcript} />
                        <p className="min-w-0 flex-1 text-xs italic text-muted-foreground">“{e.transcript}”</p>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  )
}
