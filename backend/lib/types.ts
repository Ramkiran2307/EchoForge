export type PaymentType = "cash" | "upi" | "udhaar";
export type EntryType = "sale" | "udhaar" | "payment" | "stock" | "price" | "customer";
export type Intent = "sale" | "udhaar" | "payment" | "udhaar_or_payment" | "stock_in" | "price"
  | "new_customer" | "balance" | "stock_query" | "plan" | "summary" | "call" | "cancel" | "undo" | "set_phone" | "unknown";

export interface Item {
  id: string;
  slug: string;
  name: string;
  unit: "kg" | "pc";
  sell: number;
  buy: number;
  stock: number;
  pack?: number;
  daily?: boolean;
  lastSoldDays?: number;
  aliases: string[];
}

export interface Customer {
  id: string;
  name: string;
  short: string;
  phone: string;
  area: string;
  lang: string;
  consent: { call: boolean; whatsapp: boolean; sms?: boolean };
  flags: string[];
  aliases: string[];
  late?: boolean;
}

/** A bill line. Catalog lines have an item id. Amount lines ("₹100 ka namak") have a name, qty 1, price = amount, and no id. */
export interface EntryLine { id?: string; qty: number; price: number; name?: string }
export interface Entry {
  id: string;
  ts: number;
  type: EntryType;
  customerId: string | null;
  amount: number;
  items: EntryLine[];
  payType: PaymentType | null;
  text: string;
  clipId: string | null;
  source: "voice" | "typed" | "seed" | "seed-adjust" | "gateway";
  conf?: number;
  old?: number;
  /** Set when the shopkeeper removed it as a wrong entry. Kept in history; every total skips it. */
  voided?: number;
}
export interface Call {
  id: string;
  ts: number;
  customerId: string;
  outcome: string;
  summary: string;
  promise: number | null;
  transcript: string[];
}
export interface Settings {
  lang: string;
  reply?: "hinglish" | "english" | "telugu" | "hindi" | "telugu";
  tts: boolean;
  rate: number;
  sound: boolean;
  silenceMs: number;
  callStart: number;
  callEnd: number;
  maxCallsPerWeek: number;
  demoAnyHour: boolean;
}
export interface State {
  shopId: string;
  revision: number;
  store: { name: string; owner: string; area: string; upi: string };
  settings: Settings;
  items: Item[];
  customers: Customer[];
  ledger: Entry[];
  calls: Call[];
  outbox: { to: string; ts: number; kind: string; text: string }[];
}
export interface ParsedAction {
  intent: Intent;
  customer: { ids: string[]; unknown: string | null; area: string | null };
  items: { id: string; qty: number; replaced: boolean; heard: string }[];
  extras?: { name: string; amount: number; replaced: boolean }[];
  unpriced?: { name: string; qty: number; unit: string; label: string }[];
  amount: number | null;
  payment_type: PaymentType | null;
  phone: string | null;
  qty: number | null;
  packSize: number | null;
  corrected: boolean;
  confidence: number;
  raw: string;
  normalized: string;
  name?: string | null;
  price?: number | null;
  scope?: "due" | "one";
  llm_json?: unknown;
}
