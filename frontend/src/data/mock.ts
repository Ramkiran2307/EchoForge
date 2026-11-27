/**
 * Mock seed data for EchoForge.
 * Mirrors the seed data in the problem statement: 20 items, 8 customers
 * (two Sharmas and one late payer, Verma ji with ₹2,300 due for 45 days)
 * and 40 days of sales between ₹6,000 and ₹9,000.
 *
 * Replace with Supabase queries later. Keep every amount here as raw numbers:
 * all maths (balances, totals, scores) happens in src/lib/metrics.ts.
 */
import type { CallRecord, Customer, DaySale, Item, ShopSettings } from './types'

export const defaultSettings: ShopSettings = {
  shopName: 'Gupta General Store',
  ownerName: 'Rakesh Gupta',
  language: 'hinglish',
  callDay: 'Sat',
  upiId: 'guptastore@upi',
}

export const items: Item[] = [
  { id: 'atta', name: 'Atta 1kg', hindi: 'आटा', aliases: ['aata', 'atta', 'gehun ka atta'], unit: 'kg', sellPrice: 45, costPrice: 40, stock: 50, avgDailySold: 6, lastSoldDaysAgo: 0, emoji: '🌾' },
  { id: 'sugar', name: 'Sugar 1kg', hindi: 'चीनी', aliases: ['cheeni', 'shakkar', 'sugar'], unit: 'kg', sellPrice: 44, costPrice: 40, stock: 40, avgDailySold: 5, lastSoldDaysAgo: 0, emoji: '🍚' },
  { id: 'fortune', name: 'Fortune Oil 1L', hindi: 'फॉर्च्यून तेल', aliases: ['tel', 'fortune', 'oil'], unit: 'L', sellPrice: 165, costPrice: 150, stock: 24, avgDailySold: 8, lastSoldDaysAgo: 0, emoji: '🫗' },
  { id: 'parleg', name: 'Parle-G', hindi: 'पारले-जी', aliases: ['parle', 'parle g', 'biscuit'], unit: 'pack', sellPrice: 5, costPrice: 4.2, stock: 240, avgDailySold: 30, lastSoldDaysAgo: 0, emoji: '🍪' },
  { id: 'toor', name: 'Toor Dal 1kg', hindi: 'अरहर दाल', aliases: ['arhar', 'toor', 'dal'], unit: 'kg', sellPrice: 140, costPrice: 125, stock: 18, avgDailySold: 2.5, lastSoldDaysAgo: 0, emoji: '🫘' },
  { id: 'rice', name: 'Basmati Rice 1kg', hindi: 'चावल', aliases: ['chawal', 'basmati', 'rice'], unit: 'kg', sellPrice: 90, costPrice: 78, stock: 30, avgDailySold: 3, lastSoldDaysAgo: 0, emoji: '🍙' },
  { id: 'salt', name: 'Tata Salt 1kg', hindi: 'नमक', aliases: ['namak', 'salt'], unit: 'kg', sellPrice: 28, costPrice: 24, stock: 35, avgDailySold: 4, lastSoldDaysAgo: 0, emoji: '🧂' },
  { id: 'milk', name: 'Amul Milk 500ml', hindi: 'दूध', aliases: ['doodh', 'milk', 'amul'], unit: 'pack', sellPrice: 33, costPrice: 31, stock: 20, avgDailySold: 18, lastSoldDaysAgo: 0, emoji: '🥛' },
  { id: 'maggi', name: 'Maggi 70g', hindi: 'मैगी', aliases: ['maggie', 'maggi', 'noodles'], unit: 'pack', sellPrice: 14, costPrice: 12, stock: 96, avgDailySold: 14, lastSoldDaysAgo: 0, emoji: '🍜' },
  { id: 'surf', name: 'Surf Excel 500g', hindi: 'सर्फ़', aliases: ['surf', 'washing powder'], unit: 'pack', sellPrice: 70, costPrice: 62, stock: 15, avgDailySold: 1, lastSoldDaysAgo: 1, emoji: '🧺' },
  { id: 'soap', name: 'Lifebuoy Soap', hindi: 'साबुन', aliases: ['sabun', 'lifebuoy', 'soap'], unit: 'pc', sellPrice: 38, costPrice: 33, stock: 40, avgDailySold: 2, lastSoldDaysAgo: 0, emoji: '🧼' },
  { id: 'tea', name: 'Tata Tea 250g', hindi: 'चाय पत्ती', aliases: ['chai patti', 'chai', 'tea'], unit: 'pack', sellPrice: 140, costPrice: 125, stock: 12, avgDailySold: 1.5, lastSoldDaysAgo: 0, emoji: '🍵' },
  { id: 'haldi', name: 'Haldi 100g', hindi: 'हल्दी', aliases: ['haldi', 'turmeric'], unit: 'pack', sellPrice: 32, costPrice: 26, stock: 25, avgDailySold: 0.6, lastSoldDaysAgo: 2, emoji: '🟡' },
  { id: 'mirch', name: 'Lal Mirch 100g', hindi: 'लाल मिर्च', aliases: ['lal mirch', 'mirchi', 'chilli'], unit: 'pack', sellPrice: 40, costPrice: 33, stock: 20, avgDailySold: 0.5, lastSoldDaysAgo: 3, emoji: '🌶️' },
  { id: 'poha', name: 'Poha 500g', hindi: 'पोहा', aliases: ['poha', 'chivda'], unit: 'pack', sellPrice: 35, costPrice: 29, stock: 18, avgDailySold: 1.2, lastSoldDaysAgo: 1, emoji: '🥣' },
  { id: 'oats', name: 'Saffola Oats 400g', hindi: 'ओट्स', aliases: ['oats', 'saffola'], unit: 'pack', sellPrice: 190, costPrice: 170, stock: 6, avgDailySold: 0, lastSoldDaysAgo: 29, emoji: '🥄' },
  { id: 'eggs', name: 'Eggs', hindi: 'अंडा', aliases: ['anda', 'ande', 'eggs'], unit: 'pc', sellPrice: 7, costPrice: 6, stock: 90, avgDailySold: 25, lastSoldDaysAgo: 0, emoji: '🥚' },
  { id: 'bread', name: 'Bread', hindi: 'डबल रोटी', aliases: ['double roti', 'bread', 'pav'], unit: 'pack', sellPrice: 45, costPrice: 40, stock: 10, avgDailySold: 6, lastSoldDaysAgo: 0, emoji: '🍞' },
  { id: 'colgate', name: 'Colgate 100g', hindi: 'कोलगेट', aliases: ['colgate', 'manjan', 'toothpaste'], unit: 'pc', sellPrice: 55, costPrice: 48, stock: 22, avgDailySold: 0.9, lastSoldDaysAgo: 1, emoji: '🪥' },
  { id: 'jam', name: 'Kissan Jam 200g', hindi: 'जैम', aliases: ['jam', 'kissan'], unit: 'jar', sellPrice: 95, costPrice: 84, stock: 8, avgDailySold: 0, lastSoldDaysAgo: 34, emoji: '🍓' },
]

export const customers: Customer[] = [
  {
    id: 'ramesh-sharma', name: 'Ramesh Sharma', area: 'Gali 4', phone: '98765 43210', language: 'hinglish',
    consentCalls: true, promisesKept: 3, promisesBroken: 1, avatarHue: 172,
    entries: [
      { id: 'rs1', type: 'udhaar', amount: 900, daysAgo: 26, time: '7:40 PM', transcript: 'Ramesh Sharma ko nau sau udhaar', clipSeconds: 3 },
      { id: 'rs2', type: 'payment', amount: 300, daysAgo: 18, time: '10:15 AM', transcript: 'Ramesh ne teen sau diye', clipSeconds: 2 },
      { id: 'rs3', type: 'bill', amount: 255, daysAgo: 9, time: '6:55 PM', transcript: 'Sharma ji, do kilo atta, ek Fortune, udhaar', clipSeconds: 4, items: [{ itemId: 'atta', qty: 2 }, { itemId: 'fortune', qty: 1 }] },
      { id: 'rs4', type: 'udhaar', amount: 495, daysAgo: 3, time: '8:05 PM', transcript: 'Gali chaar wale Sharma ji, chaar sau pachaanve udhaar', clipSeconds: 4 },
    ],
  },
  {
    id: 'sunita-sharma', name: 'Sunita Sharma', area: 'Station Road', phone: '98112 30455', language: 'hi',
    consentCalls: true, promisesKept: 5, promisesBroken: 0, avatarHue: 32,
    entries: [
      { id: 'ss1', type: 'udhaar', amount: 400, daysAgo: 15, time: '11:20 AM', transcript: 'Station Road wali Sharma ji, chaar sau udhaar', clipSeconds: 3 },
      { id: 'ss2', type: 'payment', amount: 400, daysAgo: 8, time: '9:30 AM', transcript: 'Sunita ji ne chaar sau de diye, UPI se', clipSeconds: 3 },
      { id: 'ss3', type: 'bill', amount: 180, daysAgo: 1, time: '5:10 PM', transcript: 'Sunita ji, do cheeni, das Parle-G, teen Maggi, udhaar', clipSeconds: 5, items: [{ itemId: 'sugar', qty: 2 }, { itemId: 'parleg', qty: 10 }, { itemId: 'maggi', qty: 3 }] },
    ],
  },
  {
    id: 'verma-ji', name: 'Verma ji', area: 'Purana Bazaar', phone: '99001 22876', language: 'hi',
    consentCalls: true, promisesKept: 0, promisesBroken: 3, avatarHue: 8,
    entries: [
      { id: 'vj1', type: 'udhaar', amount: 1500, daysAgo: 45, time: '7:15 PM', transcript: 'Verma ji ko pandrah sau udhaar', clipSeconds: 3 },
      { id: 'vj2', type: 'bill', amount: 800, daysAgo: 38, time: '8:20 PM', transcript: 'Verma ji, paanch kilo chawal, do dal, do namak, ek Maggi, udhaar', clipSeconds: 6, items: [{ itemId: 'rice', qty: 5 }, { itemId: 'toor', qty: 2 }, { itemId: 'salt', qty: 2 }, { itemId: 'maggi', qty: 1 }] },
    ],
  },
  {
    id: 'priya-patel', name: 'Priya Patel', area: 'Nehru Nagar', phone: '97250 11873', language: 'gu',
    consentCalls: true, promisesKept: 4, promisesBroken: 0, avatarHue: 280,
    entries: [
      { id: 'pp1', type: 'udhaar', amount: 1200, daysAgo: 32, time: '12:10 PM', transcript: 'Priya Patel ko barah sau udhaar', clipSeconds: 3 },
      { id: 'pp2', type: 'payment', amount: 1200, daysAgo: 10, time: '6:00 PM', transcript: 'Priya ji ne barah sau poore de diye', clipSeconds: 3 },
      { id: 'pp3', type: 'udhaar', amount: 350, daysAgo: 6, time: '7:30 PM', transcript: 'Priya ji ko saadhe teen sau udhaar', clipSeconds: 3 },
    ],
  },
  {
    id: 'abdul-khan', name: 'Abdul Khan', area: 'Masjid Gali', phone: '98390 66412', language: 'hi',
    consentCalls: true, promisesKept: 2, promisesBroken: 2, avatarHue: 205,
    entries: [
      { id: 'ak1', type: 'udhaar', amount: 800, daysAgo: 34, time: '8:45 PM', transcript: 'Abdul bhai ko aath sau udhaar', clipSeconds: 3 },
      { id: 'ak2', type: 'payment', amount: 200, daysAgo: 20, time: '10:00 AM', transcript: 'Abdul bhai ne do sau diye', clipSeconds: 2 },
      { id: 'ak3', type: 'udhaar', amount: 520, daysAgo: 7, time: '7:50 PM', transcript: 'Abdul bhai, paanch sau bees udhaar mein likho', clipSeconds: 4 },
    ],
  },
  {
    id: 'lakshmi-iyer', name: 'Lakshmi Iyer', area: 'Temple Street', phone: '94440 52190', language: 'ta',
    consentCalls: true, promisesKept: 6, promisesBroken: 0, avatarHue: 330,
    entries: [
      { id: 'li1', type: 'udhaar', amount: 650, daysAgo: 22, time: '1:15 PM', transcript: 'Lakshmi ji ko saadhe chhe sau udhaar', clipSeconds: 3 },
      { id: 'li2', type: 'payment', amount: 650, daysAgo: 14, time: '11:40 AM', transcript: 'Lakshmi ji ne saadhe chhe sau UPI kiya', clipSeconds: 3 },
    ],
  },
  {
    id: 'gurpreet-singh', name: 'Gurpreet Singh', area: 'Model Town', phone: '98140 77321', language: 'pa',
    consentCalls: true, promisesKept: 3, promisesBroken: 1, avatarHue: 48,
    entries: [
      { id: 'gs1', type: 'udhaar', amount: 1800, daysAgo: 28, time: '6:30 PM', transcript: 'Gurpreet paaji ko attharah sau udhaar', clipSeconds: 3 },
      { id: 'gs2', type: 'payment', amount: 1000, daysAgo: 16, time: '9:10 AM', transcript: 'Gurpreet ne hazaar diye, baaki baad mein', clipSeconds: 3 },
      { id: 'gs3', type: 'udhaar', amount: 400, daysAgo: 4, time: '8:00 PM', transcript: 'Gurpreet paaji ko chaar sau aur udhaar', clipSeconds: 3 },
    ],
  },
  {
    id: 'meena-devi', name: 'Meena Devi', area: 'Gali 2', phone: '91234 88560', language: 'hi',
    consentCalls: false, promisesKept: 2, promisesBroken: 0, avatarHue: 120,
    entries: [
      { id: 'md1', type: 'udhaar', amount: 240, daysAgo: 3, time: '4:20 PM', transcript: 'Meena didi ko do sau chaalis udhaar', clipSeconds: 3 },
      { id: 'md2', type: 'bill', amount: 104, daysAgo: 0, time: '10:05 AM', transcript: 'Meena didi, chaar ande, do doodh, ek bread... nahi, bread nahi, do Parle-G, udhaar', clipSeconds: 6, items: [{ itemId: 'eggs', qty: 4 }, { itemId: 'milk', qty: 2 }, { itemId: 'parleg', qty: 2 }] },
    ],
  },
]

/** Deterministic pseudo-random generator so the mock data never changes between reloads. */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

function dateLabel(daysAgo: number) {
  const d = new Date()
  d.setDate(d.getDate() - daysAgo)
  return d.toISOString().slice(0, 10)
}

/** 40 days of sales, ₹6,000 to ₹9,000 a day, with busier weekends. Index 0 is today. */
export const sales: DaySale[] = (() => {
  const rand = seeded(2026)
  const out: DaySale[] = []
  for (let daysAgo = 0; daysAgo < 40; daysAgo++) {
    const d = new Date()
    d.setDate(d.getDate() - daysAgo)
    const weekend = d.getDay() === 0 || d.getDay() === 6
    // Gentle upward trend: recent days slightly higher
    const trend = (40 - daysAgo) * 18
    const base = 6000 + rand() * 1900 + (weekend ? 600 : 0) + trend
    const total = Math.round(Math.min(9000, Math.max(6000, base)) / 10) * 10
    const udhaar = Math.round((total * (0.12 + rand() * 0.1)) / 10) * 10
    const upi = Math.round((total * (0.25 + rand() * 0.15)) / 10) * 10
    out.push({ daysAgo, date: dateLabel(daysAgo), udhaar, upi, cash: total - udhaar - upi, total })
  }
  return out
})()

export const calls: CallRecord[] = [
  { id: 'c1', customerId: 'verma-ji', status: 'scheduled', amountDue: 2300, scheduledFor: 'Sat, 10:30 AM' },
  { id: 'c2', customerId: 'priya-patel', status: 'scheduled', amountDue: 350, scheduledFor: 'Sat, 11:00 AM' },
  { id: 'c3', customerId: 'ramesh-sharma', status: 'scheduled', amountDue: 1350, scheduledFor: 'Sat, 11:30 AM' },
  {
    id: 'c4', customerId: 'abdul-khan', status: 'promised', amountDue: 1120, calledAt: 'Sat, 22 Nov · 11:05 AM', durationSec: 74,
    outcome: 'promised', summary: 'Abdul bhai ne ₹1,120 aaj tak dene ka vaada kiya. UPI link bhej diya.',
    promiseDate: 'Aaj', promiseInDays: 0, promiseAmount: 1120, upiLinkSent: true,
  },
  {
    id: 'c5', customerId: 'gurpreet-singh', status: 'promised', amountDue: 1200, calledAt: 'Sat, 22 Nov · 11:40 AM', durationSec: 92,
    outcome: 'partial', summary: 'Gurpreet ji ne pehle ₹1,000 diye the. Baaki ₹1,200 aaj dene ko kaha.',
    promiseDate: 'Aaj', promiseInDays: 0, promiseAmount: 1200, upiLinkSent: true,
  },
  {
    id: 'c6', customerId: 'ramesh-sharma', status: 'promised', amountDue: 1350, calledAt: 'Sat, 22 Nov · 10:20 AM', durationSec: 65,
    outcome: 'promised', summary: 'Ramesh ji ne 5 tareekh tak ₹1,350 dene ka vaada kiya.',
    promiseDate: '5 Dec', promiseInDays: 8, promiseAmount: 1350, upiLinkSent: true,
  },
  {
    id: 'c7', customerId: 'lakshmi-iyer', status: 'completed', amountDue: 650, calledAt: 'Sat, 15 Nov · 10:45 AM', durationSec: 48,
    outcome: 'paid', summary: 'Lakshmi ji ne call par hi ₹650 UPI kar diye. Khata saaf.',
  },
  {
    id: 'c8', customerId: 'verma-ji', status: 'completed', amountDue: 2300, calledAt: 'Sat, 22 Nov · 10:00 AM', durationSec: 0,
    outcome: 'no_answer', summary: 'Verma ji ne phone nahi uthaya. Agle Shanivaar phir try karenge.',
  },
  {
    id: 'c9', customerId: 'verma-ji', status: 'completed', amountDue: 2300, calledAt: 'Sat, 15 Nov · 10:10 AM', durationSec: 58,
    outcome: 'disputed', summary: 'Verma ji ne kaha ₹800 ka bill unka nahi hai. Voice clip unhe bhej sakte hain.',
  },
]
