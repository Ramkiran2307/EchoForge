import type { LineItem } from './types'

/**
 * Simulated results of the voice pipeline: what Whisper would transcribe
 * and the JSON the LLM would return. The mic button cycles through these
 * so every flow in the problem statement can be demoed without a backend.
 */
export interface VoiceScript {
  transcript: string
  intent: 'bill' | 'udhaar' | 'payment' | 'stock' | 'cash_sale'
  customerId?: string
  /** Two customers matched the spoken name; ask which one */
  ambiguous?: { ids: string[]; question: string }
  items?: LineItem[]
  amount?: number
  stock?: { itemId: string; qty: number; note: string }
  confidence: number
}

export const voiceScripts: VoiceScript[] = [
  {
    transcript: 'Sharma ji, teen kilo atta, ek Fortune, udhaar… nahi nahi, atta do kilo',
    intent: 'bill',
    ambiguous: { ids: ['ramesh-sharma', 'sunita-sharma'], question: 'Gali 4 wale ya Station Road wale?' },
    items: [
      { itemId: 'atta', qty: 2 },
      { itemId: 'fortune', qty: 1 },
    ],
    confidence: 0.91,
  },
  { transcript: 'Verma ji ko do sau udhaar', intent: 'udhaar', customerId: 'verma-ji', amount: 200, confidence: 0.88 },
  { transcript: 'Abdul bhai ne paanch sau diye', intent: 'payment', customerId: 'abdul-khan', amount: 500, confidence: 0.93 },
  {
    transcript: 'Parle-G paanch carton aaya, 48 ka carton',
    intent: 'stock',
    stock: { itemId: 'parleg', qty: 240, note: '5 carton × 48' },
    confidence: 0.9,
  },
  {
    transcript: 'Do Maggi, ek doodh, ek bread',
    intent: 'cash_sale',
    items: [
      { itemId: 'maggi', qty: 2 },
      { itemId: 'milk', qty: 1 },
      { itemId: 'bread', qty: 1 },
    ],
    confidence: 0.86,
  },
]

/** A noisy capture, to demo the low-confidence path ("Thoda shor hai…"). */
export const noisyScript: VoiceScript = {
  transcript: 'Bhaiya… do… kilo… [shor]',
  intent: 'bill',
  confidence: 0.42,
}
