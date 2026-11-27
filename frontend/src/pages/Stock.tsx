import { useMemo, useState } from 'react'
import { PageHeader } from '../components/AppShell'
import { Stat, StockTagBadge } from '../components/common'
import { Card } from '../components/ui/card'
import { Progress } from '../components/ui/progress'
import { useApp } from '../context/AppContext'
import { num, rupee, rupeeExact, rupeeShort } from '../lib/format'
import { stockInfo, type StockTag } from '../lib/metrics'
import { cn } from '../lib/utils'

type Filter = 'all' | StockTag | 'reorder'

/** A full bar means this many days of stock. */
const BAR_DAYS = 14

export default function Stock() {
  const { t, items } = useApp()
  const [filter, setFilter] = useState<Filter>('all')

  const rows = useMemo(() => items.map((item) => ({ item, info: stockInfo(item) })), [items])
  const shown = rows
    .filter(({ info }) => (filter === 'all' ? true : filter === 'reorder' ? info.reorder : info.tag === filter))
    .sort((a, b) => a.info.daysLeft - b.info.daysLeft)

  const totalValue = rows.reduce((s, r) => s + r.info.stockValue, 0)
  const deadValue = rows.filter((r) => r.info.tag === 'dead').reduce((s, r) => s + r.info.stockValue, 0)
  const reorderCount = rows.filter((r) => r.info.reorder).length
  const count = (tag: StockTag) => rows.filter((r) => r.info.tag === tag).length

  const chips: { key: Filter; label: string; n: number }[] = [
    { key: 'all', label: t('all'), n: items.length },
    { key: 'reorder', label: t('reorder'), n: reorderCount },
    { key: 'fast', label: t('fast'), n: count('fast') },
    { key: 'steady', label: t('steady'), n: count('steady') },
    { key: 'slow', label: t('slow'), n: count('slow') },
    { key: 'dead', label: t('dead'), n: count('dead') },
  ]

  return (
    <div>
      <PageHeader title={t('stock')} subtitle={`${items.length} ${t('items').toLowerCase()}`} />
      <div className="page-wrap stagger space-y-3 pt-4 lg:space-y-5 lg:pt-6">
        <Card className="grid grid-cols-3 divide-x divide-border">
          <div className="p-3.5 lg:p-6">
            <Stat label={t('stockValue')} value={rupeeShort(totalValue)} />
          </div>
          <div className="p-3.5 lg:p-6">
            <Stat label={t('reorder')} value={reorderCount} tone={reorderCount ? 'destructive' : 'default'} />
          </div>
          <div className="p-3.5 lg:p-6">
            <Stat label={`${t('dead')} stock`} value={rupeeShort(deadValue)} tone={deadValue ? 'destructive' : 'default'} />
          </div>
        </Card>

        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:flex-wrap lg:px-0" role="group" aria-label="Filter">
          {chips.map((ch) => (
            <button
              key={ch.key}
              onClick={() => setFilter(ch.key)}
              aria-pressed={filter === ch.key}
              className={cn(
                'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-all duration-300 active:scale-95',
                filter === ch.key ? 'border-primary bg-primary text-primary-foreground shadow-glow' : 'border-border bg-card text-subtle hover:bg-muted',
              )}
            >
              {ch.label}
              <span className={cn('tabular-nums', filter === ch.key ? 'opacity-75' : 'text-muted-foreground')}>{ch.n}</span>
            </button>
          ))}
        </div>

        <Card className="overflow-hidden">
          <ul key={filter} className="stagger divide-y divide-border lg:-mb-px lg:grid lg:grid-cols-2 lg:divide-y-0">
            {shown.map(({ item, info }) => {
              const days = info.daysLeft
              const dead = info.tag === 'dead'
              const low = !dead && days <= 3
              return (
                <li key={item.id} className="p-4 lg:border-b lg:border-border lg:p-5 lg:odd:border-r">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-lg font-medium">{item.name}</p>
                        <StockTagBadge tag={info.tag} />
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.hindi} · Sell {rupee(item.sellPrice)} · Cost {rupeeExact(item.costPrice)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-display text-2xl font-semibold tabular-nums leading-tight">{num(item.stock)}</p>
                      <p className="text-xs text-muted-foreground">{item.unit}</p>
                    </div>
                  </div>
                  <Progress
                    className="mt-3"
                    value={dead ? 100 : Math.min(100, (days / BAR_DAYS) * 100)}
                    indicatorClassName={dead ? 'bg-chart-3' : low ? 'bg-destructive' : 'bg-primary'}
                    label="Days of stock left"
                  />
                  <p className={cn('mt-1.5 text-xs', dead || low ? 'text-destructive' : 'text-muted-foreground')}>
                    {dead
                      ? `${item.lastSoldDaysAgo} ${t('noSale')} · try a discount or combo`
                      : `${days < 1 ? '< 1' : Math.floor(days)} ${t('daysLeft')} · sells ~${item.avgDailySold}/day`}
                  </p>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>
    </div>
  )
}
