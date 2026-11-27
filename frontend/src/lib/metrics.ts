/**
 * All the maths lives here, in code, never in the AI.
 * The LLM only ever returns structured JSON; balances, totals, stock days
 * and scores are computed by these pure functions.
 */
import type { Customer, DaySale, Item, KhataEntry, LineItem } from '../data/types'

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Credit entries (udhaar or a bill on credit) raise the balance; payments lower it. */
export const isCredit = (e: KhataEntry) => e.type !== 'payment'

export function balance(c: Customer) {
  return c.entries.reduce((sum, e) => sum + (isCredit(e) ? e.amount : -e.amount), 0)
}

/**
 * Walks the khata oldest-first and applies payments to the oldest dues (FIFO).
 * Returns the credit chunks that are still unpaid, with their age.
 */
export function unpaidChunks(c: Customer) {
  const sorted = [...c.entries].sort((a, b) => b.daysAgo - a.daysAgo)
  const open: { amount: number; daysAgo: number }[] = []
  for (const e of sorted) {
    if (isCredit(e)) {
      open.push({ amount: e.amount, daysAgo: e.daysAgo })
    } else {
      let left = e.amount
      while (left > 0 && open.length) {
        const first = open[0]!
        const used = Math.min(first.amount, left)
        first.amount -= used
        left -= used
        if (first.amount === 0) open.shift()
      }
    }
  }
  return open.filter((o) => o.amount > 0)
}

/** Age in days of the oldest rupee still owed, or 0 if nothing is due. */
export function oldestDueDays(c: Customer) {
  const open = unpaidChunks(c)
  return open.length ? Math.max(...open.map((o) => o.daysAgo)) : 0
}

export function overdueAmount(c: Customer, olderThanDays = 30) {
  return unpaidChunks(c)
    .filter((o) => o.daysAgo > olderThanDays)
    .reduce((s, o) => s + o.amount, 0)
}

export type BharosaLevel = 'high' | 'medium' | 'low'

/**
 * Bharosa (trust) score, 0 to 100, from how this customer pays:
 * kept vs broken promises, how long their oldest due has waited, and balance size.
 */
export function bharosa(c: Customer): { score: number; level: BharosaLevel } {
  const promises = c.promisesKept + c.promisesBroken
  const keptRate = promises ? c.promisesKept / promises : 0.7
  const age = oldestDueDays(c)
  const bal = balance(c)
  let score = 40 + keptRate * 50
  score -= clamp((age - 15) * 0.9, 0, 35)
  score -= bal > 2000 ? 10 : bal > 1000 ? 4 : 0
  score += c.entries.filter((e) => e.type === 'payment').length * 2
  const s = Math.round(clamp(score, 5, 98))
  return { score: s, level: s >= 75 ? 'high' : s >= 50 ? 'medium' : 'low' }
}

export function totalOutstanding(cs: Customer[]) {
  return cs.reduce((s, c) => s + Math.max(0, balance(c)), 0)
}

export function latePayers(cs: Customer[], thresholdDays = 30) {
  return cs
    .filter((c) => balance(c) > 0 && oldestDueDays(c) > thresholdDays)
    .sort((a, b) => oldestDueDays(b) - oldestDueDays(a))
}

export type StockTag = 'fast' | 'steady' | 'slow' | 'dead'

export function stockInfo(item: Item) {
  const dead = item.avgDailySold === 0 || item.lastSoldDaysAgo >= 21
  const daysLeft = dead ? Infinity : item.stock / item.avgDailySold
  let tag: StockTag = 'steady'
  if (dead) tag = 'dead'
  else if (item.avgDailySold >= 4) tag = 'fast'
  else if (item.avgDailySold < 1) tag = 'slow'
  return {
    daysLeft,
    tag,
    reorder: !dead && daysLeft <= 3,
    /** Rupees tied up in this item at purchase price */
    stockValue: item.stock * item.costPrice,
  }
}

export function lineTotal(lines: LineItem[], items: Item[]) {
  return lines.reduce((s, l) => {
    const it = items.find((i) => i.id === l.itemId)
    return s + (it ? it.sellPrice * l.qty : 0)
  }, 0)
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1)

export function passport(sales: DaySale[], cs: Customer[], items: Item[]) {
  const totals = sales.map((d) => d.total)
  const avgDaily = mean(totals)
  const sd = Math.sqrt(mean(totals.map((t) => (t - avgDaily) ** 2)))
  const cv = sd / avgDaily
  const recent = mean(sales.slice(0, 14).map((d) => d.total))
  const early = mean(sales.slice(-14).map((d) => d.total))
  const growth = (recent - early) / early

  const allEntries = cs.flatMap((c) => c.entries)
  const creditGiven = allEntries.filter(isCredit).reduce((s, e) => s + e.amount, 0)
  const collected = allEntries.filter((e) => e.type === 'payment').reduce((s, e) => s + e.amount, 0)
  const outstanding = totalOutstanding(cs)
  const overdue = cs.reduce((s, c) => s + overdueAmount(c), 0)
  const recoveryRate = creditGiven ? collected / (collected + outstanding) : 1

  // Weighted margin across what actually sells
  const soldValue = items.reduce((s, i) => s + i.avgDailySold * i.sellPrice, 0)
  const soldMargin = items.reduce((s, i) => s + i.avgDailySold * (i.sellPrice - i.costPrice), 0)
  const margin = soldValue ? soldMargin / soldValue : 0
  const stockValue = items.reduce((s, i) => s + i.stock * i.costPrice, 0)

  const daysOfRecords = sales.length
  const voiceProof = allEntries.length ? allEntries.filter((e) => e.clipSeconds > 0).length / allEntries.length : 0

  const factors = [
    { key: 'history', label: 'Record history', hint: `${daysOfRecords} of 90 days`, score: clamp((daysOfRecords / 90) * 100, 0, 100), weight: 0.2 },
    { key: 'consistency', label: 'Steady sales', hint: `Daily sales vary ±${Math.round(cv * 100)}%`, score: clamp(100 - cv * 250, 0, 100), weight: 0.25 },
    { key: 'recovery', label: 'Udhaar recovery', hint: `${Math.round(recoveryRate * 100)}% of credit paid back`, score: clamp(recoveryRate * 100, 0, 100), weight: 0.25 },
    { key: 'overdue', label: 'Overdue control', hint: `${Math.round((overdue / (outstanding || 1)) * 100)}% of dues are 30+ days old`, score: clamp(100 - (overdue / (outstanding || 1)) * 100, 0, 100), weight: 0.15 },
    { key: 'proof', label: 'Voice proof', hint: `${Math.round(voiceProof * 100)}% of entries have a clip`, score: voiceProof * 100, weight: 0.15 },
  ].map((f) => ({ ...f, score: Math.round(f.score) }))

  const readiness = Math.round(factors.reduce((s, f) => s + f.score * f.weight, 0))
  const monthlySales = avgDaily * 30
  const limitLow = Math.floor((monthlySales * 0.2) / 5000) * 5000
  const limitHigh = Math.floor((monthlySales * 0.3) / 5000) * 5000

  return {
    avgDaily,
    totalSales: totals.reduce((a, b) => a + b, 0),
    monthlySales,
    growth,
    cv,
    margin,
    stockValue,
    creditGiven,
    collected,
    outstanding,
    overdue,
    recoveryRate,
    daysOfRecords,
    activeCustomers: cs.filter((c) => c.entries.some((e) => e.daysAgo <= 30)).length,
    factors,
    readiness,
    lendingReady: readiness >= 70,
    limitLow,
    limitHigh,
  }
}
