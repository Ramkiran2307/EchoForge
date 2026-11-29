import { ApiError } from "./errors.ts";
import type { Customer, Entry, EntryLine, Item, PaymentType, State } from "./types.ts";

const DAY = 86400000;
const localeMoney = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const round2 = (n: number) => Math.round(n * 100) / 100;
export const paise = (rupees: number) => Math.round((rupees + Number.EPSILON) * 100);
const rupees = (value: number) => value / 100;
const money = (value: number) => localeMoney.format(value);
const linePaise = (line: EntryLine) => Math.round(line.qty * paise(line.price));
export const billTotal = (lines: EntryLine[]) => rupees(lines.reduce((sum, line) => sum + linePaise(line), 0));

export function timezone() { return process.env.APP_TIMEZONE || "Asia/Kolkata"; }

const dayFormats = new Map<string, Intl.DateTimeFormat>();
function dayNumber(ts: number) {
  const zone = timezone();
  let format = dayFormats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" });
    dayFormats.set(zone, format);
  }
  const parts = format.formatToParts(ts);
  const part = (name: string) => Number(parts.find((value) => value.type === name)?.value);
  return Math.floor(Date.UTC(part("year"), part("month") - 1, part("day")) / DAY);
}

export const daysAgo = (ts: number, now = Date.now()) => dayNumber(now) - dayNumber(ts);

function credit(entry: Entry) {
  return entry.type === "udhaar" || (entry.type === "sale" && entry.payType === "udhaar");
}

export const live = (state: State) => state.ledger.filter((entry) => !entry.voided);   // removed ("galat") entries never count
export function custEntries(state: State, id: string) {
  return live(state).filter((entry) => entry.customerId === id && (credit(entry) || entry.type === "payment"));
}

export function balance(state: State, id: string) {
  return rupees(custEntries(state, id).reduce((sum, entry) => sum + (entry.type === "payment" ? -1 : 1) * paise(entry.amount), 0));
}

export function overdueDays(state: State, id: string, now = Date.now()) {
  const entries = custEntries(state, id).sort((a, b) => a.ts - b.ts);
  let paid = entries.reduce((sum, entry) => sum + (entry.type === "payment" ? paise(entry.amount) : 0), 0);
  for (const entry of entries) {
    if (entry.type === "payment") continue;
    if (paid < paise(entry.amount)) return Math.max(0, daysAgo(entry.ts, now));
    paid -= paise(entry.amount);
  }
  return 0;
}

export function usualUdhaar(state: State, id: string) {
  const amounts = custEntries(state, id).filter((entry) => credit(entry) && entry.source !== "seed-adjust")
    .map((entry) => paise(entry.amount)).sort((a, b) => a - b);
  return rupees(Math.max(15000, amounts[Math.floor(amounts.length / 2)] ?? 0));
}

export function itemStats(state: State, id: string, now = Date.now()) {
  const item = state.items.find((record) => record.id === id);
  if (!item) throw new ApiError(404, "item_not_found", "Item not found.");
  let sold14 = 0, last = 0;
  for (const entry of live(state)) {
    if (entry.type !== "sale") continue;
    const line = entry.items.find((record) => record.id === id);
    if (!line) continue;
    const age = daysAgo(entry.ts, now);
    if (age >= 0 && age <= 14) sold14 += line.qty;
    last = Math.max(last, entry.ts);
  }
  const perDay = sold14 / 14;
  const lastSold = last ? daysAgo(last, now) : item.lastSoldDays ?? 99;
  const daysLeft = perDay > 0 ? item.stock / perDay : Infinity;
  const margin = paise(item.sell) - paise(item.buy);
  return {
    perDay: round2(perDay), daysLeft, lastSold, tag: lastSold >= 21 ? "dead" : perDay < 2.6 ? "slow" : "fast",
    low: !item.daily && daysLeft <= 4, margin: rupees(margin), marginPct: item.sell ? Math.round(margin / paise(item.sell) * 100) : 0,
  };
}

export function daySeries(state: State, days = 40, now = Date.now()) {
  const current = dayNumber(now);
  const out = Array.from({ length: days }, (_, i) => ({ d: days - 1 - i, sales: 0, udhaar: 0, collected: 0 }));
  for (const entry of live(state)) {
    const date = dayNumber(entry.ts);
    const row = out[days - 1 - (current - date)];
    if (!row) continue;
    const amount = paise(entry.amount);
    if (entry.type === "sale") row.sales += amount;
    if (credit(entry)) row.udhaar += amount;
    if (entry.type === "payment") row.collected += amount;
  }
  return out.map((row) => ({
    d: row.d, date: (current - row.d) * DAY, sales: rupees(row.sales), udhaar: rupees(row.udhaar), collected: rupees(row.collected),
  }));
}

export function today(state: State, now = Date.now()) {
  const [previous, current] = daySeries(state, 2, now);
  return { sales: current.sales, udhaar: current.udhaar, collected: current.collected, ySales: previous.sales };
}

export function outstanding(state: State) {
  return rupees(state.customers.reduce((sum, customer) => sum + Math.max(0, paise(balance(state, customer.id))), 0));
}

export function callList(state: State, now = Date.now()) {
  return state.customers.map((c) => {
    const bal = balance(state, c.id);
    const od = overdueDays(state, c.id, now);
    const wk = state.calls.filter((call) => call.customerId === c.id && call.ts <= now && now - call.ts < 7 * DAY && call.outcome !== "queued").length;
    let why = "";
    if (bal <= 0) why = "Kuch baaki nahi";
    else if (od < 30) why = od + " din, abhi jaldi hai";
    else if (!c.consent.call) why = "Sirf WhatsApp (call mana)";
    else if (c.flags.includes("wrong")) why = "Number galat, update karein";
    else if (wk >= state.settings.maxCallsPerWeek) why = "Is hafte " + wk + " call ho chuki";
    return { c, bal, od, wk, ok: !why, why };
  }).filter((row) => row.bal > 0).sort((a, b) => b.od - a.od);
}

export function passport(state: State, now = Date.now()) {
  const series = daySeries(state, 40, now);            // last 40 days, today included
  const full = series.slice(0, 39);                     // full days only: used for consistency
  const fullTotal = full.reduce((sum, row) => sum + paise(row.sales), 0);
  const fullAvg = fullTotal / full.length;
  const deviation = Math.sqrt(full.reduce((sum, row) => sum + (paise(row.sales) - fullAvg) ** 2, 0) / full.length);
  const cv = fullAvg ? deviation / fullAvg : 0;
  const daysRecorded = series.filter((row) => row.sales || row.udhaar || row.collected).length;   // any entry that day
  const total = series.reduce((sum, row) => sum + paise(row.sales), 0);
  const avg = daysRecorded ? total / daysRecorded : 0;                                           // per day with entries
  const given = series.reduce((sum, row) => sum + paise(row.udhaar), 0);
  const got = series.reduce((sum, row) => sum + paise(row.collected), 0);
  const recovery = given ? Math.min(1, got / given) : 1;
  let cogs = 0, revenue = 0;
  const items = new Map(state.items.map((item) => [item.id, item]));
  for (const entry of live(state)) {
    if (entry.type !== "sale" || daysAgo(entry.ts, now) >= 40) continue;
    for (const line of entry.items) {
      revenue += linePaise(line);
      // amount lines ("₹100 ka namak") have no item, so their cost is unknown: counted at the price, zero margin
      cogs += linePaise({ ...line, price: (line.id ? items.get(line.id)?.buy : undefined) ?? line.price });
    }
  }
  const margin = revenue ? (revenue - cogs) / revenue : 0;
  const stockPaise = (item: Item) => Math.round(item.stock * paise(item.buy));
  const stockValue = state.items.reduce((sum, item) => sum + stockPaise(item), 0);
  const turnover = stockValue ? (cogs / 40 * 30) / stockValue : 0;
  const deadValue = state.items.filter((item) => itemStats(state, item.id, now).tag === "dead")
    .reduce((sum, item) => sum + stockPaise(item), 0);
  const late = state.customers.filter((customer) => balance(state, customer.id) > 0 && overdueDays(state, customer.id, now) >= 30).length;
  const scores = {
    consistency: fullAvg ? Math.round(Math.max(0, 1 - cv * 2) * 100) : 0,
    records: Math.round(daysRecorded / 40 * 100),
    recovery: Math.round(recovery * 100),
    margin: Math.round(Math.min(1, margin / 0.12) * 100),
    stock: Math.round(Math.max(0, Math.min(1, turnover / 2.5) - deadValue / Math.max(100, stockValue)) * 100),
    risk: state.customers.length ? Math.round(Math.max(0, 1 - late / state.customers.length * 2) * 100) : 100,
  };
  if (!daysRecorded) (Object.keys(scores) as (keyof typeof scores)[]).forEach((key) => { scores[key] = 0; });   // nothing recorded: no free points
  const score = Math.round(scores.consistency * .2 + scores.records * .2 + scores.recovery * .25 +
    scores.margin * .1 + scores.stock * .1 + scores.risk * .15);
  return {
    avg: rupees(avg), total: rupees(total), cv, daysRecorded, recovery, margin, turnover, deadValue: rupees(deadValue),
    stockValue: rupees(stockValue), voiceProof: live(state).filter((entry) => entry.clipId || entry.source === "voice").length,
    entries: live(state).length, late, scores, score, series,
  };
}

/** A Hindi shop gets Hindi-script replies (older shops saved Hindi as lang hi-IN + reply hinglish). */
export const hindiShop = (state: State) => !["english", "telugu"].includes(state.settings.reply ?? "") && (state.settings.reply === "hindi" || state.settings.lang === "hi-IN");

export function morningPlan(state: State, now = Date.now()) {
  const calls = callList(state, now).filter((row) => row.ok);
  const low = state.items.map((it) => ({ it, s: itemStats(state, it.id, now) })).filter((row) => row.s.low)
    .sort((a, b) => a.s.daysLeft - b.s.daysLeft);
  if (state.settings.reply === "telugu") {
    const text = calls.length ? "ఈ రోజు " + calls.length + " మందికి కాల్ చేయాలి" : "ఈ రోజు ఎవరికీ కాల్ చేయనవసరం లేదు";
    const stock = low.slice(0, 2).map(({ it, s }) => it.name.replace(/ \d.*$/, "") + " ఇంకా " + Math.max(0, Math.floor(s.daysLeft)) + " రోజులకే ఉంది");
    return { text: text + (stock.length ? ", మరియు " + stock.join(", ") : "") + ".", calls, low };
  }
  if (hindiShop(state)) {
    const text = calls.length ? "आज " + calls.length + (calls.length === 1 ? " व्यक्ति" : " लोगों") + " को कॉल करनी है" : "आज किसी को कॉल नहीं करनी";
    const stock = low.slice(0, 2).map(({ it, s }) => it.name.replace(/ \d.*$/, "") + " " + Math.max(0, Math.floor(s.daysLeft)) + " दिन का बचा है");
    return { text: text + (stock.length ? ", और " + stock.join(", ") : "") + "।", calls, low };
  }
  const text = calls.length
    ? "Aaj " + calls.length + (calls.length === 1 ? " vyakti" : " logon") + " ko call karni hai"
    : "Aaj kisi ko call nahi karni";
  const stock = low.slice(0, 2).map(({ it, s }) => it.name.replace(/ \d.*$/, "") + " " + Math.max(0, Math.floor(s.daysLeft)) + " din ka bacha hai");
  return { text: text + (stock.length ? ", aur " + stock.join(", ") : "") + ".", calls, low };
}

export function eveningSummary(state: State, now = Date.now()) {
  const t = today(state, now);
  if (state.settings.reply === "telugu") {
    return { text: "ఈ రోజు " + money(t.sales) + " అమ్మకాలు జరిగాయి. " + money(t.udhaar) + " అప్పు ఇచ్చారు, " +
      money(t.collected) + " తిరిగి వచ్చింది. మొత్తం బాకీ " + money(outstanding(state)) + ".", t };
  }
  if (hindiShop(state)) {
    return { text: "आज " + money(t.sales) + " की बिक्री हुई। " + money(t.udhaar) + " उधार गया, " +
      money(t.collected) + " वापस आया। कुल बाकी " + money(outstanding(state)) + "।", t };
  }
  return { text: "Aaj " + money(t.sales) + " ki bikri hui. " + money(t.udhaar) + " udhaar gaya, " +
    money(t.collected) + " wapas aaya. Kul baaki " + money(outstanding(state)) + ".", t };
}

export type Action =
  | { intent: "sale"; items: { id: string; qty: number }[]; extras?: { name: string; amount: number }[]; customerId?: string | null; payType: PaymentType }
  | { intent: "udhaar" | "payment"; customerId: string; amount: number; payType?: "cash" | "upi" }
  | { intent: "stock_in"; itemId: string; qty: number }
  | { intent: "price"; itemId: string; price: number }
  | { intent: "new_customer"; name: string; phone?: string | null; area?: string | null; consent: boolean };

export type EntryDraft = Omit<Entry, "id" | "ts" | "clipId" | "source" | "text" | "conf">;
export type ItemUpdate = { id: string; stock?: number; sell?: number };

/** "Galat entry": what removing an entry must put back (stock for bills and stock-in, the old price). */
export function planVoid(state: State, entryId: string): { entry: Entry; itemUpdates: ItemUpdate[] } {
  const entry = state.ledger.find((candidate) => candidate.id === entryId);
  if (!entry) throw new ApiError(404, "entry_not_found", "Entry not found.");
  if (entry.voided) throw new ApiError(409, "already_removed", "This entry was already removed.");
  if (entry.type === "customer") throw new ApiError(400, "cannot_remove", "A new khata cannot be removed this way.");
  const itemUpdates: ItemUpdate[] = [];
  const itemOf = (id?: string) => (id ? state.items.find((item) => item.id === id) : undefined);
  if (entry.type === "sale" || entry.type === "stock") {
    for (const line of entry.items) {
      const item = itemOf(line.id);
      if (item) itemUpdates.push({ id: item.id, stock: round2(item.stock + (entry.type === "sale" ? line.qty : -line.qty)) });
    }
  }
  if (entry.type === "price" && entry.old != null) {
    const item = itemOf(entry.items[0]?.id);
    if (item && item.sell === entry.items[0].price) itemUpdates.push({ id: item.id, sell: entry.old });
  }
  return { entry, itemUpdates };
}
export type CommitPlan = { entry: EntryDraft; itemUpdates: ItemUpdate[]; customer?: Omit<Customer, "id"> };

export function applyAction(state: State, action: Action): CommitPlan {
  const entry: EntryDraft = { type: "sale", customerId: null, items: [], amount: 0, payType: null };
  const itemUpdates: ItemUpdate[] = [];
  const getItem = (id: string) => {
    const item = state.items.find((candidate) => candidate.id === id);
    if (!item) throw new ApiError(400, "item_not_found", "An item is outside this shop.");
    return item;
  };
  const customerId = "customerId" in action ? action.customerId : null;
  if (customerId) {
    if (!state.customers.some((customer) => customer.id === customerId)) {
      throw new ApiError(400, "customer_not_found", "The customer is outside this shop.");
    }
    entry.customerId = customerId;
  }
  switch (action.intent) {
    case "sale": {
      if (action.payType === "udhaar" && !entry.customerId) throw new ApiError(400, "customer_required", "Udhaar sales need a customer.");
      const quantities = new Map<string, number>();
      for (const line of action.items) quantities.set(line.id, round2((quantities.get(line.id) ?? 0) + line.qty));
      for (const [id, qty] of quantities) {
        const item = getItem(id);
        if (item.unit === "pc" && !Number.isInteger(qty)) throw new ApiError(400, "invalid_quantity", "Packaged items need a whole number.");
        entry.items.push({ id, qty, price: item.sell });
        itemUpdates.push({ id, stock: round2(item.stock - qty) });
      }
      // "₹100 ka namak": written as spoken, priced at the amount said, never touches stock
      for (const extra of action.extras ?? []) entry.items.push({ name: extra.name, qty: 1, price: rupees(paise(extra.amount)) });
      if (!entry.items.length) throw new ApiError(400, "empty_bill", "Add at least one item or amount.");
      entry.payType = action.payType;
      entry.amount = billTotal(entry.items);
      break;
    }
    case "udhaar":
    case "payment":
      entry.type = action.intent;
      entry.amount = rupees(paise(action.amount));
      entry.payType = action.intent === "payment" ? action.payType ?? "cash" : null;
      break;
    case "stock_in": {
      const item = getItem(action.itemId);
      if (item.unit === "pc" && !Number.isInteger(action.qty)) throw new ApiError(400, "invalid_quantity", "Packaged items need a whole number.");
      entry.type = "stock";
      entry.items = [{ id: item.id, qty: action.qty, price: item.buy }];
      entry.amount = billTotal(entry.items);
      itemUpdates.push({ id: item.id, stock: round2(item.stock + action.qty) });
      break;
    }
    case "price": {
      const item = getItem(action.itemId);
      entry.type = "price";
      entry.old = item.sell;
      entry.items = [{ id: item.id, qty: 0, price: rupees(paise(action.price)) }];
      itemUpdates.push({ id: item.id, sell: entry.items[0].price });
      break;
    }
    case "new_customer":
      entry.type = "customer";
      return {
        entry, itemUpdates, customer: {
          name: action.name, short: action.name.split(/\s+/)[0] + " ji", phone: action.phone ?? "", area: action.area ?? "",
          lang: "Hindi", aliases: [...new Set([...action.name.toLowerCase().split(/\s+/), action.name.toLowerCase()])],
          consent: { call: action.consent, whatsapp: action.consent }, flags: [],
        },
      };
  }
  return { entry, itemUpdates };
}

export function entryWarnings(state: State, entry: EntryDraft, now = Date.now()) {
  const id = entry.customerId;
  const isCredit = entry.type === "udhaar" || (entry.type === "sale" && entry.payType === "udhaar");
  return {
    unusual: (isCredit || entry.type === "payment") && (paise(entry.amount) > 1000000 ||
      Boolean(isCredit && id && paise(entry.amount) > 5 * paise(usualUdhaar(state, id)))),
    late: Boolean(isCredit && id && balance(state, id) > 0 && overdueDays(state, id, now) >= 30),
  };
}
