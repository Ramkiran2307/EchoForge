/* ==========================================================================
   KathAI core · data
   Seed data (20 items, 8 customers, 40 days of history), the persistent
   store, and every calculation. ALL maths lives here, in plain code —
   never in the language model.
   ========================================================================== */
(function (K) {
  "use strict";

  const DAY = 86400000;
  const KEY = "kathai-state-v2";

  /* ------------------------------------------------------------------------
     Catalogue — selling price, purchase price, stock, expected daily sales
     ------------------------------------------------------------------------ */
  const ITEMS = [
    { id: "atta", name: "Atta 1kg", unit: "kg", sell: 45, buy: 40, stock: 50, rate: 5.5, aliases: ["atta", "aata", "aataa", "ata", "flour", "gehu ka atta"] },
    { id: "sugar", name: "Sugar 1kg", unit: "kg", sell: 44, buy: 40, stock: 40, rate: 4, aliases: ["cheeni", "chini", "sugar", "shakkar", "shakar"] },
    { id: "fortune", name: "Fortune Oil 1L", unit: "pc", sell: 165, buy: 150, stock: 24, rate: 8, aliases: ["fortune", "tel", "oil", "fortune oil", "fortune tel", "refined"] },
    { id: "parleg", name: "Parle-G", unit: "pc", sell: 5, buy: 4.2, stock: 240, rate: 15, pack: 48, aliases: ["parle g", "parle-g", "parleg", "parle", "parle ji", "biscuit", "biskut"] },
    { id: "rice", name: "Rice 1kg", unit: "kg", sell: 60, buy: 52, stock: 60, rate: 9, aliases: ["chawal", "chaawal", "chaval", "rice"] },
    { id: "dal", name: "Toor Dal 1kg", unit: "kg", sell: 140, buy: 125, stock: 30, rate: 4, aliases: ["dal", "daal", "toor dal", "arhar", "arhar dal", "toor"] },
    { id: "salt", name: "Tata Salt 1kg", unit: "pc", sell: 28, buy: 24, stock: 45, rate: 3, aliases: ["namak", "salt", "tata salt", "tata namak"] },
    { id: "maggi", name: "Maggi", unit: "pc", sell: 14, buy: 12, stock: 120, rate: 18, pack: 24, aliases: ["maggi", "maggie", "magi", "maggy", "noodles"] },
    { id: "milk", name: "Amul Milk 500ml", unit: "pc", sell: 30, buy: 27, stock: 60, rate: 38, daily: true, aliases: ["doodh", "dudh", "milk", "amul", "amul doodh"] },
    { id: "bread", name: "Bread", unit: "pc", sell: 40, buy: 34, stock: 30, rate: 8, daily: true, aliases: ["bread", "doubleroti", "dabal roti", "double roti"] },
    { id: "eggs", name: "Eggs", unit: "pc", sell: 7, buy: 5.5, stock: 300, rate: 55, daily: true, pack: 30, aliases: ["anda", "ande", "anday", "egg", "eggs"] },
    { id: "tea", name: "Tata Tea 250g", unit: "pc", sell: 130, buy: 115, stock: 25, rate: 2, aliases: ["chai", "chai patti", "chaipatti", "tea", "tata tea", "patti"] },
    { id: "surf", name: "Surf Excel 1kg", unit: "pc", sell: 125, buy: 110, stock: 18, rate: 2, aliases: ["surf", "sarf", "surf excel", "washing powder", "detergent"] },
    { id: "lux", name: "Lux Soap", unit: "pc", sell: 38, buy: 33, stock: 48, rate: 4, aliases: ["lux", "sabun", "saabun", "soap", "nahane ka sabun"] },
    { id: "colgate", name: "Colgate 100g", unit: "pc", sell: 55, buy: 48, stock: 30, rate: 2, aliases: ["colgate", "toothpaste", "manjan", "paste"] },
    { id: "besan", name: "Besan 1kg", unit: "kg", sell: 90, buy: 80, stock: 20, rate: 1.5, aliases: ["besan", "basan", "gram flour"] },
    { id: "poha", name: "Poha 1kg", unit: "kg", sell: 55, buy: 48, stock: 25, rate: 2, aliases: ["poha", "chivda", "chiwda"] },
    { id: "haldi", name: "Haldi 100g", unit: "pc", sell: 30, buy: 25, stock: 30, rate: 1.5, aliases: ["haldi", "turmeric", "hardi"] },
    { id: "mirchi", name: "Mirchi Powder 100g", unit: "pc", sell: 35, buy: 29, stock: 30, rate: 1.5, aliases: ["mirchi", "mirch", "lal mirch", "chilli", "mirchi powder"] },
    { id: "roohafza", name: "Rooh Afza 750ml", unit: "pc", sell: 160, buy: 140, stock: 6, rate: 0, lastSoldDays: 62, aliases: ["rooh afza", "roohafza", "ruhafza", "sharbat", "sherbet"] },
  ];

  /* ------------------------------------------------------------------------
     Customers — two Sharmas, one late payer (Verma ji, ₹2,300, 45 days)
     ------------------------------------------------------------------------ */
  const CUSTOMERS = [
    { id: "c1", name: "Ramesh Verma", short: "Ramesh ji", phone: "9876543210", area: "Gali 4", lang: "Hinglish", target: 1200, aliases: ["ramesh", "ramesh verma"] },
    { id: "c2", name: "Rakesh Sharma", short: "Sharma ji", phone: "9812345670", area: "Gali 4", lang: "Hindi", target: 1240, aliases: ["rakesh", "sharma", "rakesh sharma", "sharma ji"] },
    { id: "c3", name: "Suresh Sharma", short: "Sharma ji", phone: "9898012345", area: "Station Road", lang: "Hindi", target: 0, aliases: ["suresh", "sharma", "suresh sharma", "sharma ji"] },
    { id: "c4", name: "Mahesh Verma", short: "Verma ji", phone: "9811122233", area: "Bazaar", lang: "Hindi", target: 2300, late: true, aliases: ["mahesh", "verma", "verma ji", "mahesh verma"] },
    { id: "c5", name: "Sunita Devi", short: "Sunita ji", phone: "9822233344", area: "Mandir Gali", lang: "Hindi", target: 640, aliases: ["sunita", "sunita devi", "sunita didi"] },
    { id: "c6", name: "Imran Khan", short: "Imran bhai", phone: "9833344455", area: "Masjid Road", lang: "Hindi", target: 380, aliases: ["imran", "imran khan", "imran bhai"] },
    { id: "c7", name: "Lakshmi Iyer", short: "Lakshmi ji", phone: "9844455566", area: "Bus Stand", lang: "Tamil", target: 920, aliases: ["lakshmi", "laxmi", "lakshmi iyer"] },
    { id: "c8", name: "Gopal Yadav", short: "Gopal ji", phone: "9855566677", area: "Station Road", lang: "Bhojpuri", target: 1150, aliases: ["gopal", "gopal yadav"] },
  ];

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function mulberry32(a) {
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const uid = (p = "e") => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const round2 = (n) => Math.round(n * 100) / 100;
  const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const daysAgo = (t, now = Date.now()) => Math.floor((startOfDay(now) - startOfDay(t)) / DAY);
  const money = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
  const money2 = (n) => "₹" + (Math.round(n * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  const lineTotal = (it) => round2(it.qty * it.price);
  const billTotal = (items) => round2(items.reduce((s, it) => s + lineTotal(it), 0));

  /* ------------------------------------------------------------------------
     Seed: 40 days of sales (₹6,000–9,000/day), udhaar, payments, purchases
     ------------------------------------------------------------------------ */
  function seed(now = Date.now()) {
    const rnd = mulberry32(404);
    const items = ITEMS.map((i) => ({ ...i, aliases: [...i.aliases] }));
    const customers = CUSTOMERS.map((c) => ({ ...c, aliases: [...c.aliases], consent: { call: true, whatsapp: true }, flags: [] }));
    const ledger = [];
    const today0 = startOfDay(now);
    const hourNow = new Date(now).getHours() + new Date(now).getMinutes() / 60;
    const priceSum = items.reduce((s, i) => s + i.rate * i.sell, 0);
    const at = (d, h) => today0 - d * DAY + h * 3600000 + Math.floor(rnd() * 3000000);

    // opening balances carried from the old paper khata
    customers.forEach((c) => {
      if (c.id === "c4") {
        ledger.push({ id: uid(), ts: today0 - 45 * DAY + 11 * 3600000, type: "udhaar", customerId: c.id, amount: 2300, text: "Purana khata: Verma ji ₹2,300 udhaar", source: "seed-adjust" });
      }
    });

    for (let d = 39; d >= 0; d--) {
      const frac = d === 0 ? Math.max(0, Math.min(1, (hourNow - 7) / 14)) : 1;
      if (frac <= 0) continue;
      const weekend = new Date(today0 - d * DAY).getDay() % 6 === 0 ? 1.1 : 1;
      const target = (6000 + rnd() * 3000) * frac * weekend;
      const f = target / priceSum;
      // quantity per item for the day
      const pool = [];
      items.forEach((it) => {
        if (!it.rate) return;
        const q = Math.max(0, Math.round(it.rate * f * (0.7 + rnd() * 0.6)));
        for (let k = 0; k < q; k++) pool.push(it);
      });
      // split the pool into bills (some on udhaar to customers)
      let i = 0, b = 0;
      while (i < pool.length) {
        const onCredit = rnd() < 0.09;
        const n = onCredit ? 4 + Math.floor(rnd() * 6) : 1 + Math.floor(rnd() * 5);
        const chunk = pool.slice(i, i + n);
        i += n;
        const map = {};
        chunk.forEach((it) => { map[it.id] = (map[it.id] || 0) + 1; });
        const lines = Object.entries(map).map(([id, qty]) => ({ id, qty, price: items.find((x) => x.id === id).sell }));
        const cust = onCredit ? customers.filter((c) => c.id !== "c4" && c.id !== "c3")[Math.floor(rnd() * 6)] : null;
        ledger.push({
          id: uid(), ts: at(d, 8 + (b++ % 13)), type: "sale", customerId: cust ? cust.id : null,
          items: lines, amount: billTotal(lines), payType: cust ? "udhaar" : rnd() < 0.3 ? "upi" : "cash",
          text: cust ? `${cust.short}, ${lines.map((l) => `${l.qty} ${items.find((x) => x.id === l.id).aliases[0]}`).join(", ")}, udhaar` : "", source: "seed",
        });
      }
      // a few payments
      if (rnd() < 0.55) {
        const c = customers.filter((x) => !["c3", "c4"].includes(x.id))[Math.floor(rnd() * 6)];
        const amt = [100, 200, 300, 500][Math.floor(rnd() * 4)];
        ledger.push({ id: uid(), ts: at(d, 18), type: "payment", customerId: c.id, amount: amt, payType: "cash", text: `${c.short} ne ${amt} diye`, source: "seed" });
      }
      // purchases (stock in) every ~5 days
      if (d % 5 === 2) {
        const it = items[Math.floor(rnd() * 8)];
        const qty = it.pack ? it.pack * 2 : 20;
        ledger.push({ id: uid(), ts: at(d, 9), type: "stock", items: [{ id: it.id, qty, price: it.buy }], amount: round2(qty * it.buy), text: `${it.name} ${qty} aaya`, source: "seed" });
      }
    }

    // bring each customer to the target balance with one adjusting entry on the old khata
    const state = { version: 2, createdAt: now, store: { name: "Gupta Store", owner: "Gupta ji", area: "Gali 4", upi: "guptastore@upi" }, items, customers, ledger, calls: [], queue: [], outbox: [] };
    customers.forEach((c) => {
      const diff = c.target - balance(state, c.id);
      if (Math.abs(diff) < 1) return;
      ledger.push({
        id: uid(), ts: today0 - 38 * DAY + 10 * 3600000, type: diff > 0 ? "udhaar" : "payment", customerId: c.id,
        amount: Math.abs(diff), text: `Purana khata adjust: ${c.short}`, source: "seed-adjust",
      });
    });

    // a handful of past AI calls
    state.calls.push(
      { id: uid("k"), ts: today0 - 6 * DAY + 11 * 3600000, customerId: "c4", outcome: "noanswer", summary: "Verma ji ne phone nahi uthaya.", transcript: [] },
      { id: uid("k"), ts: today0 - 3 * DAY + 17 * 3600000, customerId: "c5", outcome: "date", promise: today0 + 4 * DAY, summary: "Sunita ji ne 1 tareekh ka vaada kiya. UPI link bheja.", transcript: [] },
    );

    ledger.sort((a, b2) => a.ts - b2.ts);
    customers.forEach((c) => delete c.target);
    state.settings = defaults();
    return state;
  }

  function defaults() {
    return { lang: "en-IN", tts: true, rate: 0.95, sound: true, silenceMs: 3000, callStart: 8, callEnd: 19, maxCallsPerWeek: 2, demoAnyHour: false };
  }

  /* ------------------------------------------------------------------------
     Selectors — balances, overdue, stock velocity, metrics
     ------------------------------------------------------------------------ */
  const live = (state) => state.ledger.filter((e) => !e.voided);   // removed ("galat") entries never count
  function custEntries(state, cid, withRemoved = false) {
    return (withRemoved ? state.ledger : live(state)).filter((e) => e.customerId === cid && (e.type === "udhaar" || e.type === "payment" || (e.type === "sale" && e.payType === "udhaar")));
  }
  function balance(state, cid) {
    return round2(custEntries(state, cid).reduce((s, e) => s + (e.type === "payment" ? -e.amount : e.amount), 0));
  }
  /** Days since the oldest rupee that is still unpaid (payments settle oldest first). */
  function overdueDays(state, cid, now = Date.now()) {
    const es = custEntries(state, cid).slice().sort((a, b) => a.ts - b.ts);
    let paid = es.filter((e) => e.type === "payment").reduce((s, e) => s + e.amount, 0);
    for (const e of es) {
      if (e.type === "payment") continue;
      if (paid >= e.amount) { paid -= e.amount; continue; }
      return daysAgo(e.ts, now);
    }
    return 0;
  }
  function usualUdhaar(state, cid) {
    const xs = custEntries(state, cid).filter((e) => e.type !== "payment" && e.source !== "seed-adjust").map((e) => e.amount).sort((a, b) => a - b);
    if (!xs.length) return 150;
    return Math.max(150, xs[Math.floor(xs.length / 2)]);
  }
  /** Last 10 payment events judged on-time (≤15 days), late (≤30) or very late. */
  function payDots(state, cid) {
    const od = overdueDays(state, cid);
    const pays = custEntries(state, cid).filter((e) => e.type === "payment").slice(-10);
    const c = state.customers.find((x) => x.id === cid);
    return Array.from({ length: 10 }, (_, i) => {
      if (c && c.late) return ["l", "x", "x", "l", "x", "x", "l", "x", "x", "x"][i];
      if (i >= pays.length) return od > 30 ? "x" : "";
      return od > 20 && i > 6 ? "l" : "";
    });
  }
  function itemStats(state, id, now = Date.now()) {
    const it = state.items.find((x) => x.id === id);
    let sold14 = 0, last = null;
    live(state).forEach((e) => {
      if (e.type !== "sale" || !e.items) return;
      const l = e.items.find((x) => x.id === id);
      if (!l) return;
      if (daysAgo(e.ts, now) <= 14) sold14 += l.qty;
      if (!last || e.ts > last) last = e.ts;
    });
    const perDay = sold14 / 14;
    const lastSold = last ? daysAgo(last, now) : (it.lastSoldDays ?? 99);
    const daysLeft = perDay > 0 ? it.stock / perDay : Infinity;
    let tag = "fast";
    if (lastSold >= 21) tag = "dead";
    else if (perDay < 2.6) tag = "slow";
    const low = !it.daily && daysLeft <= 4;
    return { perDay: round2(perDay), daysLeft, lastSold, tag, low, margin: round2(it.sell - it.buy), marginPct: Math.round(((it.sell - it.buy) / it.sell) * 100) };
  }
  function daySeries(state, days = 40, now = Date.now()) {
    const out = Array.from({ length: days }, (_, i) => ({ d: days - 1 - i, sales: 0, udhaar: 0, collected: 0 }));
    live(state).forEach((e) => {
      const d = daysAgo(e.ts, now);
      if (d >= days) return;
      const row = out[days - 1 - d];
      if (e.type === "sale") row.sales += e.amount;
      if ((e.type === "sale" && e.payType === "udhaar") || e.type === "udhaar") row.udhaar += e.amount;
      if (e.type === "payment") row.collected += e.amount;
    });
    out.forEach((r) => { r.date = startOfDay(now) - r.d * DAY; });
    return out;
  }
  function today(state, now = Date.now()) {
    const s = daySeries(state, 2, now);
    return { sales: s[1].sales, udhaar: s[1].udhaar, collected: s[1].collected, ySales: s[0].sales };
  }
  function outstanding(state) { return state.customers.reduce((s, c) => s + Math.max(0, balance(state, c.id)), 0); }

  function callsThisWeek(state, cid, now = Date.now()) {
    return state.calls.filter((k) => k.customerId === cid && now - k.ts < 7 * DAY && k.outcome !== "queued").length;
  }
  function inCallWindow(state, now = Date.now()) {
    const h = new Date(now).getHours();
    return state.settings.demoAnyHour || (h >= state.settings.callStart && h < state.settings.callEnd);
  }
  /** Customers who should get a collection call, with the reason they qualify or not. */
  function callList(state, now = Date.now()) {
    return state.customers.map((c) => {
      const bal = balance(state, c.id), od = overdueDays(state, c.id, now), wk = callsThisWeek(state, c.id, now);
      let ok = true, why = "";
      if (bal <= 0) { ok = false; why = "Kuch baaki nahi"; }
      else if (od < 30) { ok = false; why = `${od} din, abhi jaldi hai`; }
      else if (!c.consent.call) { ok = false; why = "Sirf WhatsApp (call mana)"; }
      else if (c.flags.includes("wrong")) { ok = false; why = "Number galat, update karein"; }
      else if (wk >= state.settings.maxCallsPerWeek) { ok = false; why = `Is hafte ${wk} call ho chuki`; }
      return { c, bal, od, wk, ok, why };
    }).filter((r) => r.bal > 0).sort((a, b) => b.od - a.od);
  }

  function alerts(state, now = Date.now()) {
    const out = [];
    state.items.forEach((it) => {
      const s = itemStats(state, it.id, now);
      if (s.low) out.push({ kind: "stock", level: s.daysLeft <= 2 ? "critical" : "warning", text: `${it.name}: ${Math.max(0, Math.floor(s.daysLeft))} days of stock left`, id: it.id });
      if (s.tag === "dead") out.push({ kind: "dead", level: "warning", text: `${it.name}: unsold for ${s.lastSold} days`, id: it.id });
    });
    state.customers.forEach((c) => {
      const od = overdueDays(state, c.id, now), bal = balance(state, c.id);
      if (bal > 0 && od >= 30) out.push({ kind: "late", level: od >= 45 ? "critical" : "warning", text: `${c.short} (${c.area}) owes ${money(bal)} for ${od} days`, id: c.id });
    });
    return out;
  }

  /** Lending Passport: every number is derived from the ledger. */
  function passport(state, now = Date.now()) {
    const all = daySeries(state, 40, now);          // last 40 days, today included
    const s = all.slice(0, 39);                         // full days only: used for consistency (a half day is not a dip)
    const fullSales = s.map((r) => r.sales);
    const fullAvg = fullSales.reduce((a, b) => a + b, 0) / fullSales.length;
    const sd = Math.sqrt(fullSales.reduce((a, b) => a + (b - fullAvg) ** 2, 0) / fullSales.length);
    const cv = fullAvg ? sd / fullAvg : 0;
    const daysRecorded = all.filter((r) => r.sales || r.udhaar || r.collected).length;   // any entry that day
    const total = all.reduce((a, r) => a + r.sales, 0);
    const avg = daysRecorded ? total / daysRecorded : 0;                                 // per day with entries
    const given = all.reduce((a, r) => a + r.udhaar, 0);
    const got = all.reduce((a, r) => a + r.collected, 0);
    const recovery = given ? Math.min(1, got / given) : 1;
    let cogs = 0, rev = 0;
    live(state).forEach((e) => {
      if (e.type !== "sale" || daysAgo(e.ts, now) >= 40) return;
      e.items.forEach((l) => { const it = state.items.find((x) => x.id === l.id); rev += l.qty * l.price; cogs += l.qty * (it ? it.buy : l.price); });
    });
    const margin = rev ? (rev - cogs) / rev : 0;
    const stockValue = state.items.reduce((a, it) => a + it.stock * it.buy, 0);
    const turnover = stockValue ? (cogs / 40 * 30) / stockValue : 0;
    const deadValue = state.items.filter((it) => itemStats(state, it.id, now).tag === "dead").reduce((a, it) => a + it.stock * it.buy, 0);
    const voiceProof = live(state).filter((e) => e.clipId || e.source === "voice").length;
    const entries = live(state).length;
    const late = state.customers.filter((c) => overdueDays(state, c.id, now) >= 30 && balance(state, c.id) > 0).length;

    const scores = {
      consistency: fullAvg ? Math.round(Math.max(0, 1 - cv * 2) * 100) : 0,
      records: Math.round((daysRecorded / 40) * 100),
      recovery: Math.round(recovery * 100),
      margin: Math.round(Math.min(1, margin / 0.12) * 100),
      stock: Math.round(Math.max(0, Math.min(1, turnover / 2.5) - deadValue / Math.max(1, stockValue)) * 100),
      risk: Math.round(Math.max(0, 1 - late / Math.max(1, state.customers.length) * 2) * 100),
    };
    const W = { consistency: 0.2, records: 0.2, recovery: 0.25, margin: 0.1, stock: 0.1, risk: 0.15 };
    if (!daysRecorded) Object.keys(scores).forEach((k) => { scores[k] = 0; });   // nothing recorded yet: no free points
    const score = Math.round(Object.keys(W).reduce((a, k) => a + scores[k] * W[k], 0));
    return { avg, total, cv, daysRecorded, recovery, margin, turnover, deadValue, stockValue, voiceProof, entries, late, scores, score, series: all };
  }

  /** Morning plan + evening summary, as speakable sentences. */
  /* reply: "hinglish" (default), "english" or "telugu". A boolean true still means English. */
  const replyLang = (reply) => (reply === true ? "english" : reply || "hinglish");
  function morningPlan(state, now = Date.now(), reply = "hinglish") {
    const calls = callList(state, now).filter((r) => r.ok);
    const low = state.items.map((it) => ({ it, s: itemStats(state, it.id, now) })).filter((x) => x.s.low).sort((a, b) => a.s.daysLeft - b.s.daysLeft);
    const parts = [];
    if (replyLang(reply) === "telugu") {
      parts.push(calls.length ? `ఈ రోజు ${calls.length} మందికి కాల్ చేయాలి` : "ఈ రోజు ఎవరికీ కాల్ చేయనవసరం లేదు");
      if (low.length) parts.push(`మరియు ${low.slice(0, 2).map((x) => `${x.it.name.replace(/ \d.*$/, "")} ఇంకా ${Math.max(0, Math.floor(x.s.daysLeft))} రోజులకే ఉంది`).join(", ")}`);
      return { text: parts.join(", ") + ".", calls, low };
    }
    if (replyLang(reply) === "hindi") {
      parts.push(calls.length ? `आज ${calls.length} ${calls.length === 1 ? "व्यक्ति" : "लोगों"} को कॉल करनी है` : "आज किसी को कॉल नहीं करनी");
      if (low.length) parts.push(`और ${low.slice(0, 2).map((x) => `${x.it.name.replace(/ \d.*$/, "")} ${Math.max(0, Math.floor(x.s.daysLeft))} दिन का बचा है`).join(", ")}`);
      return { text: parts.join(", ") + "।", calls, low };
    }
    if (replyLang(reply) === "english") {
      parts.push(calls.length ? `Today, call ${calls.length} ${calls.length === 1 ? "customer" : "customers"}` : "No calls needed today");
      if (low.length) parts.push(`and ${low.slice(0, 2).map((x) => { const d = Math.max(0, Math.floor(x.s.daysLeft)); return `${x.it.name.replace(/ \d.*$/, "")} has ${d} ${d === 1 ? "day" : "days"} of stock left`; }).join(", ")}`);
      return { text: parts.join(", ") + ".", calls, low };
    }
    parts.push(calls.length ? `Aaj ${calls.length} ${calls.length === 1 ? "vyakti" : "logon"} ko call karni hai` : "Aaj kisi ko call nahi karni");
    if (low.length) parts.push(`aur ${low.slice(0, 2).map((x) => `${x.it.name.replace(/ \d.*$/, "")} ${Math.max(0, Math.floor(x.s.daysLeft))} din ka bacha hai`).join(", ")}`);
    return { text: parts.join(", ") + ".", calls, low };
  }
  function eveningSummary(state, now = Date.now(), reply = "hinglish") {
    const t = today(state, now);
    if (replyLang(reply) === "telugu") return { text: `ఈ రోజు ${money(t.sales)} అమ్మకాలు జరిగాయి. ${money(t.udhaar)} అప్పు ఇచ్చారు, ${money(t.collected)} తిరిగి వచ్చింది. మొత్తం బాకీ ${money(outstanding(state))}.`, t };
    if (replyLang(reply) === "hindi") return { text: `आज ${money(t.sales)} की बिक्री हुई। ${money(t.udhaar)} उधार गया, ${money(t.collected)} वापस आया। कुल बाकी ${money(outstanding(state))}।`, t };
    if (replyLang(reply) === "english") return { text: `Today's sales were ${money(t.sales)}. ${money(t.udhaar)} given on credit, ${money(t.collected)} collected. Total due ${money(outstanding(state))}.`, t };
    return { text: `Aaj ${money(t.sales)} ki bikri hui. ${money(t.udhaar)} udhaar gaya, ${money(t.collected)} wapas aaya. Kul baaki ${money(outstanding(state))}.`, t };
  }

  /* ------------------------------------------------------------------------
     Store — localStorage persistence with change events
     ------------------------------------------------------------------------ */
  const listeners = new Set();
  const store = {
    state: null,
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) { const s = JSON.parse(raw); if (s && s.version === 2) { s.settings = { ...defaults(), ...s.settings }; this.state = s; return s; } }
      } catch (_) {}
      this.state = seed();
      this.save();
      return this.state;
    },
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (_) {} listeners.forEach((fn) => fn(this.state)); },
    reset() { this.state = seed(); this.save(); },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };

  /* ------------------------------------------------------------------------
     Mutations — apply a confirmed action to the ledger (code does the maths)
     ------------------------------------------------------------------------ */
  function apply(state, action, meta = {}) {
    const ts = meta.ts || Date.now();
    const base = { id: uid(), ts, text: meta.text || "", clipId: meta.clipId || null, source: meta.source || "voice", conf: meta.conf };
    const item = (id) => state.items.find((x) => x.id === id);
    switch (action.intent) {
      case "sale": {
        const lines = action.items.map((l) => ({ id: l.id, qty: l.qty, price: item(l.id).sell }));
        lines.forEach((l) => { item(l.id).stock = round2(item(l.id).stock - l.qty); });
        // "₹100 ka namak": written as spoken, priced at the amount said, never touches stock
        (action.extras || []).forEach((x) => lines.push({ name: x.name, qty: 1, price: x.amount }));
        const e = { ...base, type: "sale", customerId: action.customerId || null, items: lines, amount: billTotal(lines), payType: action.payType || "cash" };
        state.ledger.push(e); return e;
      }
      case "udhaar": { const e = { ...base, type: "udhaar", customerId: action.customerId, amount: action.amount }; state.ledger.push(e); return e; }
      case "payment": { const e = { ...base, type: "payment", customerId: action.customerId, amount: action.amount, payType: action.payType || "cash" }; state.ledger.push(e); return e; }
      case "stock_in": {
        const it = item(action.itemId); it.stock = round2(it.stock + action.qty);
        const e = { ...base, type: "stock", items: [{ id: it.id, qty: action.qty, price: it.buy }], amount: round2(action.qty * it.buy) }; state.ledger.push(e); return e;
      }
      case "price": {
        const it = item(action.itemId); const old = it.sell; it.sell = action.price;
        const e = { ...base, type: "price", items: [{ id: it.id, qty: 0, price: action.price }], amount: 0, old }; state.ledger.push(e); return e;
      }
      case "new_customer": {
        const c = { id: uid("c"), name: action.name, short: action.name.split(" ")[0] + " ji", phone: action.phone || "", area: action.area || "", lang: "Hindi",
          aliases: action.name.toLowerCase().split(" ").concat([action.name.toLowerCase()]), consent: { call: !!action.consent, whatsapp: !!action.consent }, flags: [] };
        state.customers.push(c);
        state.ledger.push({ ...base, type: "customer", customerId: c.id, amount: 0 }); return c;
      }
    }
    return null;
  }

  /** "Galat entry": mark it removed (kept in history, crossed out) and put back the stock or
      price it changed. Every total skips removed entries. */
  function voidEntry(state, id, now = Date.now()) {
    const e = state.ledger.find((x) => x.id === id);
    if (!e || e.voided || e.type === "customer") return null;
    const item = (iid) => state.items.find((x) => x.id === iid);
    if (e.type === "sale") (e.items || []).forEach((l) => { const it = l.id && item(l.id); if (it) it.stock = round2(it.stock + l.qty); });
    if (e.type === "stock") (e.items || []).forEach((l) => { const it = l.id && item(l.id); if (it) it.stock = round2(it.stock - l.qty); });
    if (e.type === "price" && e.old != null) { const it = item(e.items[0].id); if (it && it.sell === e.items[0].price) it.sell = e.old; }
    e.voided = now;
    return e;
  }

  K.data = { ITEMS, CUSTOMERS, DAY, seed, store, apply, voidEntry, live, balance, overdueDays, usualUdhaar, payDots, itemStats, daySeries, today, outstanding, alerts, passport, morningPlan, eveningSummary, callList, callsThisWeek, inCallWindow, custEntries, money, money2, billTotal, lineTotal, daysAgo, uid, round2 };
})(window.KathAI = window.KathAI || {});
