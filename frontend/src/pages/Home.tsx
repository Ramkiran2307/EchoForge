import { ArrowDownRight, ArrowUpRight, CalendarCheck, ChevronRight, PackageOpen, TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Avatar, Money, SectionTitle, ThemeToggle } from '../components/common'
import { Badge } from '../components/ui/badge'
import { Card } from '../components/ui/card'
import { useApp } from '../context/AppContext'
import { rupee } from '../lib/format'
import { balance, latePayers, oldestDueDays, stockInfo, totalOutstanding } from '../lib/metrics'
import { cn } from '../lib/utils'

export default function Home() {
  const { t, settings, sales, customers, items, calls } = useApp()
  const today = sales[0]!
  const yesterday = sales[1]!
  const change = (today.total - yesterday.total) / yesterday.total
  const outstanding = totalOutstanding(customers)
  const owing = customers.filter((c) => balance(c) > 0).length
  const late = latePayers(customers)
  const topDues = customers
    .map((c) => ({ ...c, bal: balance(c) }))
    .filter((c) => c.bal > 0)
    .sort((x, y) => y.bal - x.bal)
    .slice(0, 3)
  const lateAmount = late.reduce((s, c) => s + balance(c), 0)
  const reorder = items
    .map((i) => ({ item: i, info: stockInfo(i) }))
    .filter((x) => x.info.reorder)
    .sort((a, b) => a.info.daysLeft - b.info.daysLeft)
  const promisesToday = calls.filter((c) => c.status === 'promised' && c.promiseInDays === 0)
  const promisedToday = promisesToday.reduce((s, c) => s + (c.promiseAmount ?? 0), 0)

  const dateStr = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })
  const split = [
    { label: 'Cash', value: today.cash, cls: 'bg-primary-foreground' },
    { label: 'UPI', value: today.upi, cls: 'bg-primary-foreground/55' },
    { label: t('udhaar'), value: today.udhaar, cls: 'bg-primary-foreground/25' },
  ]

  return (
    <div>
      <header className="border-b border-border bg-card pb-4 pt-[max(env(safe-area-inset-top),14px)] transition-colors duration-300 lg:border-0 lg:bg-transparent lg:pb-2 lg:pt-8">
        <div className="page-wrap flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground lg:text-sm">{dateStr}</p>
            <h1 className="text-2xl font-semibold lg:text-4xl">
              {t('greeting_morning')}, {settings.ownerName.split(' ')[0]} ji
            </h1>
            <p className="text-sm text-muted-foreground lg:text-base">{settings.shopName}</p>
          </div>
          <div className="flex items-center gap-2 lg:hidden">
            <ThemeToggle />
            <Link to="/settings" aria-label={t('settings')}>
              <Avatar name={settings.ownerName} size={40} />
            </Link>
          </div>
        </div>
      </header>

      <div className="page-wrap stagger space-y-3 pt-4 lg:grid lg:grid-cols-5 lg:gap-5 lg:space-y-0 lg:pt-6 xl:grid-cols-3">
        {/* Today's sales: the hero card */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-primary-hover p-5 text-primary-foreground shadow-glow lg:col-span-3 lg:p-7 xl:col-span-2">
          <span aria-hidden className="pointer-events-none absolute -right-10 -top-16 size-48 rounded-full bg-primary-foreground/10" />
          <span aria-hidden className="pointer-events-none absolute -bottom-20 right-16 size-40 rounded-full bg-primary-foreground/[0.07]" />
          <div className="relative flex items-start justify-between">
            <div>
              <p className="text-sm font-medium opacity-80">{t('todaysSales')}</p>
              <Money value={today.total} className="mt-1 block text-5xl font-semibold lg:text-6xl" />
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-primary-foreground/15 px-2.5 py-1 text-xs font-semibold backdrop-blur">
              {change >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
              {Math.abs(Math.round(change * 100))}% {t('vsYesterday')}
            </span>
          </div>
          <div className="relative mt-5 flex h-2 gap-0.5 overflow-hidden rounded-full bg-primary-foreground/10" aria-hidden>
            {split.map((s, i) => (
              <span
                key={s.label}
                className={cn(s.cls, 'origin-left animate-[grow_900ms_var(--ease-out-expo)_both]')}
                style={{ width: `${(s.value / today.total) * 100}%`, animationDelay: `${200 + i * 120}ms` }}
              />
            ))}
          </div>
          <dl className="relative mt-3 grid grid-cols-3 gap-2 text-xs">
            {split.map((s) => (
              <div key={s.label}>
                <dt className="flex items-center gap-1.5 opacity-80">
                  <span className={cn('size-2 rounded-full', s.cls)} />
                  {s.label}
                </dt>
                <dd className="mt-0.5 font-display text-lg font-semibold tabular-nums">{rupee(s.value)}</dd>
              </div>
            ))}
          </dl>
        </div>

        {/* Udhaar outstanding */}
        <Link to="/khata" className="block lg:col-span-2 xl:col-span-1">
          <Card className="lift flex h-full items-center justify-between p-4 lg:items-start lg:p-6">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-muted-foreground">{t('udhaarOutstanding')}</p>
              <Money value={outstanding} className="mt-1 block text-3xl font-semibold" />
              <p className="mt-0.5 text-xs text-muted-foreground">
                {owing} {t('fromCustomers')} · <span className="text-destructive">{rupee(lateAmount)} 30+ din</span>
              </p>
              {/* Desktop: the biggest dues, to fill the taller card */}
              <ul className="mt-5 hidden space-y-3 border-t border-border pt-4 lg:block">
                {topDues.map((c) => (
                  <li key={c.id}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="truncate font-medium">{c.name}</span>
                      <span className="font-display font-semibold tabular-nums">{rupee(balance(c))}</span>
                    </div>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full origin-left animate-[grow_900ms_var(--ease-out-expo)_both] rounded-full bg-primary" style={{ width: `${(balance(c) / topDues[0]!.bal) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <ChevronRight className="size-5 text-muted-foreground lg:mt-1" />
          </Card>
        </Link>
      </div>

      <div className="page-wrap lg:pt-4">
        <SectionTitle action={<Badge variant="secondary">{reorder.length + late.length + promisesToday.length}</Badge>}>{t('alerts')}</SectionTitle>
        <div className="stagger space-y-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0 xl:grid-cols-3">
          <AlertCard to="/stock" icon={<PackageOpen />} title={t('reorder')} tone="destructive" meta={`${reorder.length} items`}>
            {reorder.map(({ item, info }) => (
              <Row key={item.id} left={item.name} right={<span className="text-destructive">{info.daysLeft < 1 ? '< 1' : Math.floor(info.daysLeft)} {t('daysLeft')}</span>} />
            ))}
          </AlertCard>

          <AlertCard to="/calls" icon={<TriangleAlert />} title={t('latePayers')} tone="destructive" meta={rupee(lateAmount)}>
            {late.map((c) => (
              <Row
                key={c.id}
                left={
                  <span className="flex items-center gap-2.5">
                    <Avatar name={c.name} size={28} />
                    <span>
                      <span className="block">{c.name}</span>
                      <span className="text-xs text-muted-foreground">{oldestDueDays(c)} din se baaki</span>
                    </span>
                  </span>
                }
                right={rupee(balance(c))}
              />
            ))}
          </AlertCard>

          <AlertCard to="/calls" icon={<CalendarCheck />} title={t('promisesToday')} tone="primary" meta={rupee(promisedToday)}>
            {promisesToday.map((p) => {
              const c = customers.find((x) => x.id === p.customerId)!
              return (
                <Row
                  key={p.id}
                  left={
                    <span className="flex items-center gap-2.5">
                      <Avatar name={c.name} size={28} />
                      {c.name}
                    </span>
                  }
                  right={rupee(p.promiseAmount ?? 0)}
                />
              )
            })}
          </AlertCard>
        </div>

        <SectionTitle>{t('tryHint')}</SectionTitle>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-wrap lg:px-0">
          {['Sharma ji, 2 kilo atta, udhaar', 'Verma ji ko 200 udhaar', 'Abdul ne 500 diye', 'Parle-G 5 carton aaya', 'Aaj ka plan'].map((s) => (
            <span key={s} className="shrink-0 rounded-full border border-border bg-card px-3 py-1.5 text-sm text-subtle transition-colors hover:border-primary/40 hover:bg-primary-soft">
              “{s}”
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function AlertCard({ to, icon, title, meta, tone, children }: { to: string; icon: ReactNode; title: string; meta: string; tone: 'primary' | 'destructive'; children: ReactNode }) {
  return (
    <Link to={to} className="block">
      <Card className="lift">
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <span
            className={cn(
              'grid size-7 place-items-center rounded-md [&_svg]:size-4',
              tone === 'destructive' ? 'bg-destructive-soft text-destructive' : 'bg-primary-soft text-primary-text',
            )}
          >
            {icon}
          </span>
          <span className="font-display text-lg font-semibold">{title}</span>
          <span className="ml-auto text-sm tabular-nums text-muted-foreground">{meta}</span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </div>
        <ul className="divide-y divide-border px-4">{children}</ul>
      </Card>
    </Link>
  )
}

function Row({ left, right }: { left: ReactNode; right: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 py-3 text-base">
      <span className="min-w-0 font-medium">{left}</span>
      <span className="shrink-0 font-display text-base font-semibold tabular-nums">{right}</span>
    </li>
  )
}
