import { ChevronRight, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '../components/AppShell'
import { Avatar, BharosaBadge, Money, Stat } from '../components/common'
import { Card } from '../components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs'
import { useApp } from '../context/AppContext'
import { rupee } from '../lib/format'
import { balance, bharosa, oldestDueDays, totalOutstanding } from '../lib/metrics'
import { cn } from '../lib/utils'

type Filter = 'all' | 'due' | 'late' | 'settled'

export default function Khata() {
  const { t, customers } = useApp()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')

  const rows = useMemo(
    () =>
      customers
        .map((c) => ({ c, bal: balance(c), age: oldestDueDays(c), trust: bharosa(c) }))
        .filter(({ c }) => `${c.name} ${c.area}`.toLowerCase().includes(q.trim().toLowerCase()))
        .filter(({ bal, age }) => (filter === 'all' ? true : filter === 'due' ? bal > 0 : filter === 'late' ? bal > 0 && age > 30 : bal <= 0))
        .sort((a, b) => b.bal - a.bal),
    [customers, q, filter],
  )

  return (
    <div>
      <PageHeader title={t('khata')} subtitle={`${customers.length} ${t('customers').toLowerCase()} · ${rupee(totalOutstanding(customers))} ${t('balance').toLowerCase()}`} />
      <div className="page-wrap pt-4 lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-6 lg:pt-6">
        <div className="stagger space-y-3">
          <div className="space-y-3 xl:flex xl:items-center xl:gap-3 xl:space-y-0">
            <div className="relative xl:flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('searchCustomer')}
                aria-label={t('searchCustomer')}
                className="h-11 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-base shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
              />
            </div>

            <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)} className="xl:w-[420px]">
              <TabsList>
                <TabsTrigger value="all" className="px-1 text-[13px]">
                  {t('all')}
                </TabsTrigger>
                <TabsTrigger value="due" className="px-1 text-[13px]">
                  {t('balance')}
                </TabsTrigger>
                <TabsTrigger value="late" className="px-1 text-[13px]">
                  Late
                </TabsTrigger>
                <TabsTrigger value="settled" className="px-1 text-[13px]">
                  {t('settled')}
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <Card className="overflow-hidden">
            <ul key={filter} className="stagger divide-y divide-border">
              {rows.map(({ c, bal, age, trust }) => (
                <li key={c.id}>
                  <Link to={`/khata/${c.id}`} className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-primary-soft/50 active:bg-primary-soft">
                    <Avatar name={c.name} size={40} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-lg font-medium">{c.name}</p>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="truncate text-xs text-muted-foreground">{c.area}</span>
                        <BharosaBadge score={trust.score} level={trust.level} showLabel={false} />
                      </div>
                    </div>
                    <div className="text-right">
                      {bal > 0 ? (
                        <>
                          <p className={cn('font-display text-xl font-semibold tabular-nums', age > 30 && 'text-destructive')}>{rupee(bal)}</p>
                          <p className={cn('text-xs', age > 30 ? 'text-destructive' : 'text-muted-foreground')}>{age} din</p>
                        </>
                      ) : (
                        <p className="text-sm font-medium text-primary-text">{t('settled')}</p>
                      )}
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground transition-transform duration-300 group-hover:translate-x-0.5" />
                  </Link>
                </li>
              ))}
              {rows.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted-foreground">No customers found.</li>}
            </ul>
          </Card>
          <p className="px-1 text-xs text-muted-foreground lg:hidden">Bharosa score: how reliably a customer pays, out of 100.</p>
        </div>

        <KhataSummary />
      </div>
    </div>
  )
}

/** Desktop-only side panel with the khata totals. */
function KhataSummary() {
  const { t, customers } = useApp()
  const owing = customers.filter((c) => balance(c) > 0)
  const late = owing.filter((c) => oldestDueDays(c) > 30)
  const lateAmount = late.reduce((s, c) => s + balance(c), 0)
  const settled = customers.length - owing.length
  const avgTrust = Math.round(customers.reduce((s, c) => s + bharosa(c).score, 0) / Math.max(1, customers.length))
  return (
    <aside className="sticky top-[132px] hidden space-y-4 lg:block">
      <Card className="stagger space-y-5 p-6">
        <Stat label={t('udhaarOutstanding')} value={<Money value={totalOutstanding(customers)} className="text-3xl" />} hint={`${owing.length} ${t('fromCustomers')}`} />
        <div className="grid grid-cols-2 gap-4 border-t border-border pt-5">
          <Stat label="Late 30+ din" value={rupee(lateAmount)} tone={lateAmount ? 'destructive' : 'default'} hint={`${late.length} customers`} />
          <Stat label={t('settled')} value={settled} hint="customers" />
        </div>
        <div className="border-t border-border pt-5">
          <Stat label="Average Bharosa" value={`${avgTrust}/100`} tone="primary" />
        </div>
      </Card>
      <p className="px-1 text-sm leading-relaxed text-muted-foreground">
        Bharosa score: how reliably a customer pays, out of 100. It rises when promises are kept and dues are cleared on time.
      </p>
    </aside>
  )
}
