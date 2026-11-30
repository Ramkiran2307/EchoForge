import { describe, expect, it } from "vitest";
import { applyAction, balance, entryWarnings, eveningSummary, morningPlan, overdueDays, passport, planVoid } from "../lib/ledger.ts";
import { answer, understand } from "../lib/nlu-rules.ts";
import type { Entry } from "../lib/types.ts";
import { demo, now } from "./fixtures.ts";

describe("Lending Passport maths", () => {
  it("counts today, gives no free points to an empty shop, and averages per recorded day", () => {
    const empty = { ...demo(), customers: [], items: [], ledger: [] };
    expect(passport(empty, now).score).toBe(0);
    const day = { ...demo(), items: [], ledger: [
      { id: "t1", ts: now - 3600e3, type: "sale", payType: "cash", customerId: null, amount: 500, items: [{ name: "2 kg Rice", qty: 1, price: 500 }] },
      { id: "t2", ts: now - 1800e3, type: "udhaar", customerId: "c1", amount: 200, items: [] },
    ] } as unknown as Parameters<typeof passport>[0];
    const P = passport(day, now);
    expect(P.daysRecorded).toBe(1);   // today counts
    expect(P.total).toBe(500);
    expect(P.avg).toBe(500);          // per day with entries, not divided by 40
    expect(Number.isFinite(P.score)).toBe(true);
  });
});

describe("Kirana rule parser", () => {
  it("requires an explicit group when a call command mentions dues", () => {
    const state = demo();
    expect(understand("baaki ke liye call karo", state).scope).toBe("one");
    expect(understand("sabko call karo", state).scope).toBe("due");
    expect(understand("jinka mahine bhar se baaki hai unko call karo", state).scope).toBe("due");
  });

  it("records the money when asked to \"add it in the khata\", and uses the price the shopkeeper says", () => {
    const state = demo();
    const ram = understand("Ram has taken 2 kg of rice for ₹2,000. He hasn't credited the amount, so he has said he will pay later. Could you add it in the KHATA?", state);
    expect(ram).toMatchObject({ intent: "sale", payment_type: "udhaar", customer: { unknown: "Ram" }, items: [], extras: [{ name: "2 kg Rice", amount: 2000 }] });
    expect(understand("Ram has taken 2000 rupees, add it in the khata", state)).toMatchObject({ intent: "udhaar", amount: 2000 });
    expect(understand("Add Harsha into khata", state)).toMatchObject({ intent: "new_customer", name: "Harsha" });   // no money: a new khata
    expect(understand("Ram will pay later for 500", state)).toMatchObject({ intent: "udhaar", amount: 500 });
    // an empty shop (no item list): the stated price is used, no "kitne ka?" question
    const empty = { ...state, items: [] };
    expect(understand("Ram has taken 2 kg of rice for 2000", empty)).toMatchObject({ extras: [{ name: "2 kg Rice", amount: 2000 }], unpriced: [] });
    // without "for", the list price is used as before
    expect(understand("Ramesh ko do kilo atta udhaar", state).items).toEqual([expect.objectContaining({ id: "atta", qty: 2 })]);
  });
  it("never matches filler words like \"has\" to a customer, and prefers the name after to/for/from", () => {
    const state = demo();
    state.customers.push({ ...state.customers[0], id: "hx", name: "Hass", short: "Hass ji", aliases: ["hass"] });
    expect(understand("kalpana has too 400 rupees", state)).toMatchObject({ intent: "udhaar", amount: 400, customer: { ids: [], unknown: "Kalpana" } });
    expect(understand("Kalpana took 400", state)).toMatchObject({ intent: "udhaar", amount: 400, customer: { ids: [], unknown: "Kalpana" } });
    expect(understand("i have credited an amount of 300 to sharma he has took a salt packet", state).customer).toMatchObject({ unknown: null });
    expect(understand("credited 300 to Pappu he has took salt", state)).toMatchObject({ payment_type: "udhaar", customer: { ids: [], unknown: "Pappu" } });
    expect(understand("Hass ko 100 udhaar", state)).toMatchObject({ intent: "udhaar", customer: { ids: ["hx"] } });   // an exact name still works
    expect(understand("Ramesh se 300 liye", state).intent).not.toBe("udhaar");                                     // took FROM Ramesh = received
  });
  it("understands everyday English credit, payment and balance sentences", () => {
    const state = demo();
    const u = (t: string) => understand(t, state);
    expect(u("i have credited an amount of 200 to kalpana")).toMatchObject({ intent: "udhaar", amount: 200, customer: { unknown: "Kalpana" } });
    expect(u("I gave 200 on credit to Kalpana")).toMatchObject({ intent: "udhaar", amount: 200, customer: { unknown: "Kalpana" } });
    expect(u("add 200 to Kalpana's account")).toMatchObject({ intent: "udhaar", amount: 200, customer: { unknown: "Kalpana" } });
    expect(u("write 200 udhaar for Kalpana")).toMatchObject({ intent: "udhaar", customer: { unknown: "Kalpana" } });
    expect(u("received 500 from Kalpana")).toMatchObject({ intent: "payment", amount: 500, items: [] });
    expect(u("Ramesh gave 400")).toMatchObject({ intent: "payment", amount: 400 });
    expect(u("how much does Kalpana owe")).toMatchObject({ intent: "balance", customer: { unknown: "Kalpana" } });
    expect(u("what is Ramesh's balance")).toMatchObject({ intent: "balance" });
    expect(u("Kalpana's number is 9876543210")).toMatchObject({ intent: "set_phone", phone: "9876543210" });
  });

  it("reads \"mile\" as money received, never as milk", () => {
    const state = demo();
    expect(understand("Ramesh se 300 mile", state)).toMatchObject({ intent: "payment", amount: 300, items: [] });
    expect(understand("do litre doodh cash", state).items).toEqual([expect.objectContaining({ id: "milk", qty: 2 })]);
  });
  it("understands English counter speech and never takes a whole sentence as a name", () => {
    const state = demo();
    expect(understand("Add Harsha Into Katha He Had Took.", state)).toMatchObject({ intent: "new_customer", name: "Harsha" });
    expect(understand("create account for Harsha", state)).toMatchObject({ intent: "new_customer", name: "Harsha" });
    expect(understand("Harsha ka khata kholo", state)).toMatchObject({ intent: "new_customer", name: "Harsha" });
    expect(understand("new account Harsha Vardhan", state)).toMatchObject({ intent: "new_customer", name: "Harsha Vardhan" });
    expect(understand("Harsha took 200 on credit", state)).toMatchObject({ intent: "udhaar", amount: 200, customer: { unknown: "Harsha" } });
    expect(understand("Ramesh paid 500", state)).toMatchObject({ intent: "payment", amount: 500 });
    // "udhaar" + "diye" can mean either way: KathAI asks instead of guessing
    expect(understand("Ramesh ko 500 udhaar diye", state)).toMatchObject({ intent: "udhaar_or_payment", amount: 500 });
  });
  it("reads customer phone numbers: digits, +91, digit by digit, and never as money", () => {
    const state = demo();
    expect(understand("Ramesh ka number 98765 43210", state)).toMatchObject({ intent: "set_phone", phone: "9876543210", amount: null });
    expect(understand("Ramesh ka phone +91 98765 43210", state)).toMatchObject({ intent: "set_phone", phone: "9876543210" });
    expect(understand("Ramesh ka number nau aath saat chhe paanch chaar teen do ek shunya", state)).toMatchObject({ intent: "set_phone", phone: "9876543210", amount: null });
    expect(understand("Ramesh ka number nine eight seven six five double four three two one", state)).toMatchObject({ phone: "9876544321" });
    expect(understand("రమేష్ నంబర్ 98765 43210", state)).toMatchObject({ intent: "set_phone", phone: "9876543210" });
    expect(understand("Pappu ka number 98765 43210", state)).toMatchObject({ intent: "set_phone", customer: { unknown: "Pappu" } });
    expect(understand("naya khata Pappu 98765 43210", state)).toMatchObject({ intent: "new_customer", phone: "9876543210" });
    expect(understand("Ramesh ko paanch sau udhaar", state)).toMatchObject({ intent: "udhaar", amount: 500, phone: null });
  });
  it("keeps both Sharmas and disambiguates by area", () => {
    const state = demo();
    expect(understand("Sharma ji, do kilo atta, ek Fortune, udhaar", state).customer.ids.sort()).toEqual(["c2", "c3"]);
    const area = understand("Sharma ji Gali 4, do kilo atta, ek Fortune, udhaar", state);
    expect(area.customer.ids).toEqual(["c2"]);
    expect(applyAction(state, { intent: "sale", items: area.items, customerId: area.customer.ids[0], payType: "udhaar" }).entry.amount).toBe(255);
  });

  it("recognizes new names, number words, Indian scripts, corrections, and missing payment", () => {
    const state = demo();
    expect(understand("Pappu ko dedh sau udhaar", state)).toMatchObject({ amount: 150, customer: { ids: [], unknown: "Pappu" } });
    expect(understand("साढ़े तीन किलो चीनी cash", state).items[0]).toMatchObject({ id: "sugar", qty: 3.5 });
    expect(understand("teen kilo atta… nahi nahi, do kilo", state)).toMatchObject({ corrected: true, items: [{ id: "atta", qty: 2 }] });
    expect(understand("Ramesh ji, do kilo atta", state)).toMatchObject({ intent: "sale", payment_type: null });
    expect(understand("Atta 45 ka kar do", state)).toMatchObject({ intent: "price", price: 45 });
  });

  it("converts 5 cartons of 48 into 240 pieces", () => {
    const state = demo();
    const parsed = understand("Parle-G paanch carton aaya, 48 ka carton", state);
    expect(parsed).toMatchObject({ intent: "stock_in", qty: 240, packSize: 48 });
    expect(applyAction(state, { intent: "stock_in", itemId: "parleg", qty: parsed.qty! }).itemUpdates)
      .toEqual([{ id: "parleg", stock: 480 }]);
  });
});

describe("ledger math", () => {
  it("adds udhaar and settles payments using integer paise", () => {
    const state = demo();
    const append = (plan: ReturnType<typeof applyAction>) => state.ledger.push({
      ...plan.entry, id: "test" + state.ledger.length, ts: now, text: "", clipId: null, source: "typed",
    } satisfies Entry);
    expect(balance(state, "c1")).toBe(1200);
    append(applyAction(state, { intent: "udhaar", customerId: "c1", amount: 450 }));
    expect(balance(state, "c1")).toBe(1650);
    append(applyAction(state, { intent: "payment", customerId: "c1", amount: 300 }));
    expect(balance(state, "c1")).toBe(1350);
    append(applyAction(state, { intent: "udhaar", customerId: "c1", amount: 0.1 }));
    append(applyAction(state, { intent: "payment", customerId: "c1", amount: 0.2 }));
    expect(balance(state, "c1")).toBe(1349.9);
  });

  it("uses FIFO overdue age, flags late payers and unusual amounts, and excludes phone data from the score", () => {
    const state = demo();
    expect(balance(state, "c4")).toBe(2300);
    expect(overdueDays(state, "c4", now)).toBe(45);
    const entry = applyAction(state, { intent: "udhaar", customerId: "c4", amount: 10001 }).entry;
    expect(entryWarnings(state, entry, now)).toEqual({ unusual: true, late: true });
    expect(entryWarnings(state, { ...entry, amount: 751 }, now)).toEqual({ unusual: true, late: true });
    const facts = passport(state, now);
    expect(facts.score).toBeTypeOf("number");
    for (const customer of state.customers) expect(JSON.stringify(facts)).not.toContain(customer.phone);
  });
});

describe("amounts spoken with the item (₹100 ka namak)", () => {
  const amounts = (text: string) => (understand(text, demo()).extras ?? []).map((x) => [x.name, x.amount]);

  it("reads '100 ka namak' as ₹100 of namak, never 100 packets", () => {
    const r = understand("Ramesh ne 100 ka namak udhaar liya", demo());
    expect(r).toMatchObject({ intent: "sale", payment_type: "udhaar", items: [], customer: { ids: ["c1"] } });
    expect(amounts("Ramesh ne 100 ka namak udhaar liya")).toEqual([["Namak", 100]]);
  });

  it("keeps every item as spoken, including ones the shop has never listed", () => {
    expect(amounts("Ramesh ne 100 ka namak aur 100 ka Tata salt udhaar liya")).toEqual([["Namak", 100], ["Tata Salt", 100]]);
    expect(amounts("Ramesh ko 50 ka Kurkure aur 30 ka Dairy Milk udhaar")).toEqual([["Kurkure", 50], ["Dairy Milk", 30]]);
    expect(amounts("Sunita ji 20 rupaye ka dhaniya udhaar")).toEqual([["Dhaniya", 20]]);
    expect(amounts("₹40 ki chai patti cash")).toEqual([["Chai Patti", 40]]);
  });

  it("mixes quantity lines and amount lines, and corrects the last amount", () => {
    const mixed = understand("Ramesh ko do kilo atta aur 100 ka namak udhaar", demo());
    expect(mixed.items).toMatchObject([{ id: "atta", qty: 2 }]);
    expect(mixed.extras).toMatchObject([{ name: "Namak", amount: 100 }]);
    expect(amounts("Ramesh ne 100 ka namak liya nahi nahi 80 ka")).toEqual([["Namak", 80]]);
  });

  it("leaves pack sizes, price changes and plain udhaar untouched", () => {
    const state = demo();
    expect(understand("Parle-G paanch carton aaya 48 ka carton", state)).toMatchObject({ intent: "stock_in", qty: 240, extras: [] });
    expect(understand("Atta 45 ka kar do", state)).toMatchObject({ intent: "price", price: 45, extras: [] });
    expect(understand("Ramesh ke 100 rupaye ka udhaar likh do", state)).toMatchObject({ intent: "udhaar", amount: 100, extras: [] });
  });

  it("adds amount lines in code, saves them by name, and never changes stock", () => {
    const state = demo();
    const plan = applyAction(state, { intent: "sale", items: [{ id: "atta", qty: 2 }], extras: [{ name: "Namak", amount: 100 }, { name: "Tata Salt", amount: 100 }], customerId: "c1", payType: "udhaar" });
    expect(plan.entry.amount).toBe(290);                                   // 2 × ₹45 atta + ₹100 + ₹100
    expect(plan.entry.items).toContainEqual({ name: "Tata Salt", qty: 1, price: 100 });
    expect(plan.itemUpdates).toEqual([{ id: "atta", stock: state.items.find((i) => i.id === "atta")!.stock - 2 }]);
    expect(() => applyAction(state, { intent: "sale", items: [], extras: [], customerId: "c1", payType: "udhaar" })).toThrow(/at least one/);
  });
});

describe("Telugu speech and compound numbers", () => {
  it("adds a smaller number after a multiplier and reads a bare 'sau' as 100", () => {
    const state = demo();
    expect(understand("Pappu ko do sau pachaas udhaar", state)).toMatchObject({ amount: 250 });
    expect(understand("Pappu ko 2 sau 50 udhaar", state)).toMatchObject({ amount: 250 });
    expect(understand("sau rupaye ka namak", state).extras).toEqual([{ name: "Namak", amount: 100, replaced: false }]);
    expect(understand("Pappu ko teen hazaar paanch sau udhaar", state)).toMatchObject({ amount: 3500 });
  });

  it("understands Telugu script and romanised Telugu for credit, payment and item amounts", () => {
    const state = demo();
    const ramesh = state.customers.find((c) => c.name.startsWith("Ramesh"))!.id;
    expect(understand("రమేష్ కి మూడు వందల అప్పు రాయి", state)).toMatchObject({ intent: "udhaar", amount: 300, customer: { ids: [ramesh] } });
    expect(understand("రమేష్ గారు రెండు వందల యాభై రూపాయలు ఇచ్చారు", state)).toMatchObject({ intent: "payment", amount: 250, customer: { ids: [ramesh] } });
    expect(understand("వంద రూపాయల ఉప్పు", state).extras).toEqual([{ name: "Uppu", amount: 100, replaced: false }]);
    const teluguShop = { ...state, settings: { ...state.settings, lang: "te-IN" } };
    expect(understand("Ramesh ki iravai aidu appu raayi", teluguShop)).toMatchObject({ intent: "udhaar", amount: 25, customer: { ids: [ramesh] } });
    // Sarvam's real transcript glues "appu" and "raayi" and hyphenates the name
    expect(understand("Ramesh-కి ₹300 అప్పురాయి.", state)).toMatchObject({ intent: "udhaar", amount: 300, customer: { ids: [ramesh] } });
    expect(understand("రమేష్‌కి ₹300 అప్పు రాయి", state)).toMatchObject({ intent: "udhaar", amount: 300, customer: { ids: [ramesh] } });
  });

  it("answers yes and no in Telugu, and leaves Hindi shops' Latin words alone", () => {
    expect(answer("అవును").kind).toBe("yes");
    expect(answer("sare", "te-IN").kind).toBe("yes");
    expect(answer("వద్దు").kind).toBe("no");
    expect(answer("కాదు").kind).toBe("no");
    expect(answer("sare")).toMatchObject({ kind: "other" });
  });

  it("writes the morning plan and evening summary in Telugu script for Telugu shops", () => {
    const state = demo();
    state.settings.reply = "telugu";
    expect(morningPlan(state, now).text).toMatch(/[\u0C00-\u0C7F]/);
    expect(eveningSummary(state, now).text).toContain("మొత్తం బాకీ");
  });
});

describe("items the shop has not priced yet (new, empty shops)", () => {
  const emptyShop = () => ({ ...demo(), items: [] });

  it("never turns 'do kilo atta' into ₹2: it asks the price instead", () => {
    const r = understand("Ramesh ko do kilo atta udhaar", emptyShop());
    expect(r).toMatchObject({ intent: "sale", amount: null, payment_type: "udhaar", customer: { ids: ["c1"] } });
    expect(r.unpriced).toEqual([{ name: "Atta", qty: 2, unit: "kg", label: "2 kg Atta" }]);
  });

  it("still uses the shop's own price when the item is listed, and mixes with amount lines", () => {
    expect(understand("Ramesh ko do kilo atta udhaar", demo())).toMatchObject({ items: [{ id: "atta", qty: 2 }], unpriced: [] });
    const mixed = understand("do kilo atta aur 100 ka namak cash", emptyShop());
    expect(mixed.unpriced?.map((x) => x.label)).toEqual(["2 kg Atta"]);
    expect(mixed.extras?.map((x) => [x.name, x.amount])).toEqual([["Namak", 100]]);
  });

  it("leaves plain amounts and cartons alone", () => {
    expect(understand("Ramesh ko 500 udhaar", emptyShop())).toMatchObject({ intent: "udhaar", amount: 500, unpriced: [] });
    expect(understand("Parle-G paanch carton aaya 48 ka carton", demo())).toMatchObject({ intent: "stock_in", qty: 240, unpriced: [] });
  });
});

describe("removing a wrong entry ('galat entry')", () => {
  it("recognises undo in Hinglish, English and Telugu, but not a normal correction", () => {
    for (const t of ["pichli entry galat thi", "last entry cancel karo", "delete the last entry", "undo", "చివరి ఎంట్రీ తప్పు"]) {
      expect(understand(t, demo()).intent, t).toBe("undo");
    }
    expect(understand("teen kilo atta galat do kilo", demo()).intent).toBe("sale");
  });

  it("skips removed entries in every balance and puts stock back", () => {
    const state = demo();
    const before = balance(state, "c1");
    const plan = applyAction(state, { intent: "sale", items: [{ id: "atta", qty: 2 }], customerId: "c1", payType: "udhaar" });
    const entry = { ...plan.entry, id: "e-wrong", ts: now, text: "", clipId: null, source: "typed" as const };
    state.ledger.push(entry);
    expect(balance(state, "c1")).toBe(before + 90);
    const undo = planVoid(state, "e-wrong");
    expect(undo.itemUpdates).toEqual([{ id: "atta", stock: state.items.find((i) => i.id === "atta")!.stock + 2 }]);
    entry.voided = now;
    expect(balance(state, "c1")).toBe(before);
    expect(() => planVoid(state, "e-wrong")).toThrow(/already removed/);
  });
});
