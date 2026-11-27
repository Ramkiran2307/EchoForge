export type Lang = 'hi' | 'en' | 'hinglish'

export interface Item {
  id: string
  name: string
  hindi: string
  aliases: string[]
  unit: string
  sellPrice: number
  costPrice: number
  stock: number
  /** Average units sold per day over the last 14 days */
  avgDailySold: number
  /** Days since this item last sold */
  lastSoldDaysAgo: number
  emoji: string
}

export type EntryType = 'udhaar' | 'payment' | 'bill'

export interface LineItem {
  itemId: string
  qty: number
}

export interface KhataEntry {
  id: string
  type: EntryType
  amount: number
  /** 0 = today */
  daysAgo: number
  time: string
  /** What the owner said, kept with the voice clip as proof */
  transcript: string
  /** Seconds of recorded audio (mock) */
  clipSeconds: number
  items?: LineItem[]
}

export interface Customer {
  id: string
  name: string
  area: string
  phone: string
  language: Lang | 'ta' | 'pa' | 'gu'
  consentCalls: boolean
  promisesKept: number
  promisesBroken: number
  entries: KhataEntry[]
  avatarHue: number
}

export interface DaySale {
  daysAgo: number
  date: string
  cash: number
  udhaar: number
  upi: number
  total: number
}

export type CallStatus = 'scheduled' | 'completed' | 'promised'
export type CallOutcome = 'promised' | 'paid' | 'partial' | 'disputed' | 'no_answer' | 'cant_pay' | 'do_not_call'

export interface CallRecord {
  id: string
  customerId: string
  status: CallStatus
  /** Amount due at the time of the call */
  amountDue: number
  /** For scheduled: when the call will be placed */
  scheduledFor?: string
  /** For completed: when it happened */
  calledAt?: string
  durationSec?: number
  outcome?: CallOutcome
  /** One-line summary the owner hears after the call */
  summary?: string
  promiseDate?: string
  /** 0 = promise is due today */
  promiseInDays?: number
  promiseAmount?: number
  upiLinkSent?: boolean
}

export interface ShopSettings {
  shopName: string
  ownerName: string
  language: Lang
  callDay: string
  upiId: string
}
