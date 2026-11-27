const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const inr2 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

/** ₹6,844 style, Indian digit grouping (₹1,00,000). */
export const rupee = (n: number) => `₹${inr.format(Math.round(n))}`
export const rupeeExact = (n: number) => `₹${inr2.format(n)}`

/** Short form for tight spaces: ₹2.3K, ₹2.4L */
export function rupeeShort(n: number) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(n >= 1000000 ? 0 : 1)}L`
  if (n >= 1000) return `₹${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`
  return rupee(n)
}

export const num = (n: number) => inr.format(n)

export function daysAgoLabel(days: number, lang: 'hi' | 'en' | 'hinglish') {
  if (days === 0) return lang === 'hi' ? 'आज' : lang === 'en' ? 'Today' : 'Aaj'
  if (days === 1) return lang === 'hi' ? 'कल' : lang === 'en' ? 'Yesterday' : 'Kal'
  if (lang === 'hi') return `${days} दिन पहले`
  if (lang === 'en') return `${days} days ago`
  return `${days} din pehle`
}

export function dateFromDaysAgo(days: number) {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}
