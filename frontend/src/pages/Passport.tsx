import { BadgeCheck, Lightbulb, Lock, Share2 } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '../components/AppShell'
import { ScoreRing, SectionTitle, Stat } from '../components/common'
import { SalesChart } from '../components/SalesChart'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Progress } from '../components/ui/progress'
import { useApp } from '../context/AppContext'
import { rupee, rupeeShort } from '../lib/format'
import { passport } from '../lib/metrics'

export default function Passport() {
  const { t, sales, customers, items, settings } = useApp()
  const p = passport(sales, customers, items)
  const pct = (n: number) => `${Math.round(n * 100)}%`

  const health: { label: string; value: string; tone?: 'primary' | 'destructive' }[] = [
    { label: 'Avg daily sales', value: rupee(p.avgDaily) },
    { label: `Sales, ${p.daysOfRecords} days`, value: rupeeShort(p.totalSales) },
    { label: 'Growth (2 weeks)', value: `${p.growth >= 0 ? '+' : ''}${pct(p.growth)}`, tone: p.growth >= 0 ? 'primary' : 'destructive' },
    { label: 'Gross margin', value: pct(p.margin) },
    { label: 'Udhaar recovery', value: pct(p.recoveryRate) },
    { label: 'Overdue 30+ days', value: rupee(p.overdue), tone: p.overdue > 0 ? 'destructive' : undefined },
    { label: 'Stock value', value: rupeeShort(p.stockValue) },
    { label: 'Active customers', value: String(p.activeCustomers) },
  ]
  const weakest = [...p.factors].sort((a, b) => a.score - b.score).slice(0, 2)

  return (
    <div>
      <PageHeader title={t('lendingPassport')} subtitle="Your shop's record for lenders" />
      <div className="page-wrap pt-4 lg:pt-6 xl:grid xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:items-start xl:gap-6">
        <div className="stagger space-y-3 lg:space-y-4 xl:sticky xl:top-[132px]">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-border bg-gradient-to-r from-primary to-primary-hover px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-primary-foreground">
              <span>Lending Passport</span>
              <span className="tabular-nums">EF-{settings.shopName.slice(0, 3).toUpperCase()}-2026</span>
            </div>
            <div className="flex items-center gap-4 p-4">
              <ScoreRing value={p.readiness} size={112} label={t('readiness')} />
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted-foreground">{t('readiness')}</p>
                <p className="mt-0.5 font-display text-xl font-semibold">{settings.shopName}</p>
                <p className="text-sm text-muted-foreground">{settings.ownerName}</p>
                <div className="mt-2">
                  {p.lendingReady ? (
                    <Badge variant="solid">
                      <BadgeCheck /> Lending-ready
                    </Badge>
                  ) : (
                    <Badge variant="outline">{70 - p.readiness} points to lending-ready</Badge>
                  )}
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 border-t border-border p-4">
              <Stat label="Indicative limit" value={`${rupeeShort(p.limitLow)}–${rupeeShort(p.limitHigh)}`} />
              <Stat label="Monthly sales" value={rupeeShort(p.monthlySales)} />
            </div>
            <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">Indicative only. The final limit is decided by the lender.</p>
          </Card>

          <Card className="p-4">
            <p className="flex items-center gap-2 font-display text-lg font-semibold">
              <Lightbulb className="size-4 text-primary-text" /> How to raise the score
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-subtle">
              {weakest.map((w) => (
                <li key={w.key}>{tips[w.key] ?? w.hint}</li>
              ))}
            </ul>
          </Card>

          <ShareButton label={t('shareWithBank')} className="hidden xl:block" />
        </div>

        <div className="stagger mt-3 space-y-3 lg:mt-4 lg:space-y-4 xl:mt-0">
          <div className="xl:-mt-6">
            <SectionTitle>{t('businessHealth')}</SectionTitle>
          </div>
          <Card className="p-4">
            <p className="mb-2 font-display text-lg font-semibold">Daily sales · last {p.daysOfRecords} days</p>
            <SalesChart sales={sales} />
          </Card>
          <Card className="grid grid-cols-2 xl:grid-cols-4">
            {health.map((h, i) => (
              <div
                key={h.label}
                className={`p-4 ${i % 2 === 0 ? 'border-r' : ''} ${i < health.length - 2 ? 'border-b' : ''} border-border xl:border-b-0 xl:border-r xl:[&:nth-child(4n)]:border-r-0 xl:[&:nth-child(-n+4)]:border-b`}
              >
                <Stat label={h.label} value={h.value} tone={h.tone} />
              </div>
            ))}
          </Card>

          <SectionTitle>How the score is calculated</SectionTitle>
          <Card className="divide-y divide-border">
            {p.factors.map((f) => (
              <div key={f.key} className="p-4">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-display text-base font-semibold">{f.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {f.score}/100 · weight {Math.round(f.weight * 100)}%
                  </span>
                </div>
                <Progress className="mt-2" value={f.score} indicatorClassName={f.score >= 70 ? 'bg-primary' : f.score >= 50 ? 'bg-chart-2' : 'bg-destructive'} label={f.label} />
                <p className="mt-1.5 text-xs text-muted-foreground">{f.hint}</p>
              </div>
            ))}
          </Card>

          <ShareButton label={t('shareWithBank')} className="xl:hidden" />
        </div>
      </div>
    </div>
  )
}

function ShareButton({ label, className }: { label: string; className?: string }) {
  return (
    <div className={className}>
      <Button
        size="xl"
        variant="dark"
        className="w-full"
        onClick={() => toast('Passport shared with lender (demo)', { description: 'Nothing is shared without your spoken consent.' })}
      >
        <Share2 className="size-4" /> {label}
      </Button>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <Lock className="size-3 shrink-0" /> Nothing is shared without your spoken consent
      </p>
    </div>
  )
}

const tips: Record<string, string> = {
  history: 'Record your khata every day. History is complete at 90 days.',
  consistency: 'Record every sale, including cash, so daily sales look steady.',
  recovery: 'Keep weekly AI calls on. Recovered udhaar raises the score.',
  overdue: 'Collect dues older than 30 days first, such as Verma ji.',
  proof: 'Speak every entry so each one has voice proof.',
}
