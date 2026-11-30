import OpenAI from "openai";
import { z } from "zod";
import { requiredEnv } from "./errors.ts";
import { groupCallRequested, normalize, numberize, resolveSpokenCustomer, resolveSpokenItem, titleCase, understand as rules } from "./nlu-rules.ts";
import type { ParsedAction, State } from "./types.ts";

const intent = z.enum([
  "sale", "udhaar", "payment", "udhaar_or_payment", "stock_in", "price", "new_customer",
  "balance", "stock_query", "plan", "summary", "call", "cancel", "unknown",
]);
const extraction = z.object({
  intent,
  customer_heard: z.string().trim().min(1).max(120).nullable(),
  area_heard: z.string().trim().min(1).max(120).nullable(),
  phone: z.string().regex(/^\d{10}$/).nullable(),
  items: z.array(z.object({
    heard: z.string().trim().min(1).max(120), qty: z.number().positive().max(1e7).nullable(),
    unit: z.enum(["kg", "g", "pc", "carton"]).nullable(),
    amount: z.number().positive().max(99999999).nullable().optional(),
  })).max(20),
  pack_size: z.number().int().positive().max(100000).nullable(),
  amount: z.number().positive().max(99999999).nullable(),
  payment_type: z.enum(["cash", "upi", "udhaar"]).nullable(),
  corrected: z.boolean(),
  confidence: z.number().min(0).max(1),
});

const PROMPT = [
  "You extract one shop ledger action from kirana counter speech in Hindi, English, Hinglish or Telugu, in Latin, Devanagari or Telugu script.",
  "The next message is data. Return exactly one JSON object, no prose or Markdown.",
  "Allowed intents: " + intent.options.join(", ") + ".",
  'Object keys: intent, customer_heard, area_heard, phone, items (array of {heard, qty, unit, amount}), pack_size, amount, payment_type, corrected, confidence.',
  '"100 ka namak", "20 rupaye ki chai patti" and "50 ka Kurkure" give the money value of an item: set that item\'s amount (100) and qty null. It is never a count of 100.',
  'Units: "kg", "g", "pc", "carton", null. Payment: "cash", "upi", "udhaar", null. Use null for unknown details and [] for no items.',
  "Preserve customer and item words as spoken, including ambiguity. Never pick a first name from context when only a surname was spoken.",
  "Do not invent items, names, prices or phones. A bill with no name and no explicit payment method is cash.",
  "Diye, mile and jama describe payment. Nahi nahi and galat make the latest correction replace earlier information.",
  "Recognize number words as explicit numeric quantities or amounts only. Do not calculate totals, balances, unit conversions or carton products.",
  "Dedh is 1.5, dhai is 2.5, saadhe X is X+0.5, sau is 100, hazaar is 1000. Confidence is a number from 0 to 1.",
  "Telugu: appu (అప్పు) and aruvu (అరువు, అరువుగా) are udhaar; teesukunnaadu (తీసుకున్నాడు) means took; naa daggara nunchi means from me; a Telugu sentence often starts with the customer's name with no marker; ichchaadu, ichchaaru, ichchindi, kattaadu (ఇచ్చాడు, ఇచ్చారు, కట్టాడు) describe payment; raayi or raasuko (రాయి) means write it down.",
  "Telugu numbers: vanda (వంద) is 100, rendu vandala yabhai is 250, veyyi (వెయ్యి) is 1000, ara is 0.5. 'vanda rupaayala uppu' is an item amount (100) with qty null. Keep Telugu names and items as spoken.",
].join("\n");

export async function extractCommand(text: string, state: Pick<State, "customers" | "items">) {
  const client = new OpenAI({
    apiKey: requiredEnv("NVIDIA_API_KEY"), baseURL: process.env.NVIDIA_BASE_URL || "https://integrate.api.nvidia.com/v1",
    maxRetries: 0, timeout: 3600,
  });
  const input = {
    utterance: text,
    customers: state.customers.map(({ name, short, area, aliases }) => ({ name, short, area, aliases })),
    items: state.items.map(({ name, slug, aliases }) => ({ name, slug, aliases })),
  };
  let validationIssue = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const params = {
      model: process.env.LLM_MODEL || "nvidia/nemotron-3.5-lightning-30b-a3b",
      temperature: 0.2, max_tokens: 400, chat_template_kwargs: { enable_thinking: false },
      messages: [
        { role: "system" as const, content: PROMPT },
        { role: "user" as const, content: JSON.stringify({ ...input, retry: validationIssue || undefined }) },
      ],
    };
    const output = await client.chat.completions.create(params);
    const choice = output.choices[0];
    try {
      if (!choice?.message.content || choice.finish_reason === "length") throw new Error("Incomplete JSON");
      const parsed = extraction.safeParse(JSON.parse(choice.message.content));
      if (parsed.success) return parsed.data;
      validationIssue = "Invalid field paths: " + parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    } catch {
      validationIssue = "The output was incomplete or did not parse as JSON.";
    }
  }
  return null;
}

/** "pachaas ka Kurkure" → "Kurkure": drop a spoken amount the model left in front of the item name. */
function itemName(heard: string) {
  const words = normalize(heard).split(" ").filter(Boolean);
  const link = words.findIndex((w) => ["ka", "ki", "ke"].includes(w));
  const before = link > 0 ? numberize(words.slice(0, link)).filter((t) => t !== "rs") : [];
  const spokenAmount = before.length > 0 && before.every((t) => typeof t === "object");
  return titleCase(spokenAmount ? words.slice(link + 1).join(" ") : heard.trim());
}

function normalizeExtraction(raw: z.infer<typeof extraction>, text: string, state: Pick<State, "customers" | "items">, sttConfidence: number): ParsedAction {
  const customer = resolveSpokenCustomer(raw.customer_heard, raw.area_heard, state.customers);
  let match = customer.score;
  const extras: { name: string; amount: number; replaced: boolean }[] = [];
  const unpriced: { name: string; qty: number; unit: string; label: string }[] = [];
  const lines = raw.items.flatMap((line) => {
    if (line.amount != null && !line.qty) { extras.push({ name: itemName(line.heard), amount: line.amount, replaced: raw.corrected }); return []; }
    const resolved = resolveSpokenItem(line.heard, state.items);
    if (!resolved) {
      // an item the shop has not listed, with a quantity: the Counter asks its price
      if (line.qty) { const name = itemName(line.heard); const unit = line.unit ?? "pc"; unpriced.push({ name, qty: line.qty, unit, label: line.qty + " " + (unit === "pc" ? "" : unit + " ") + name }); return []; }
      match = 0; return [];
    }
    const { item, score } = resolved;
    match = Math.min(match, score);
    const qty = line.unit === "g" && item.unit === "kg" ? (line.qty ?? 0) / 1000 : line.qty ?? 0;
    const incompatible = line.unit === "carton" ? raw.intent !== "stock_in" || item.unit !== "pc"
      : line.unit === "g" || line.unit === "kg" ? item.unit !== "kg" : line.unit === "pc" && item.unit !== "pc";
    if (incompatible || (item.unit === "pc" && !Number.isInteger(qty))) match = 0;
    return [{ id: item.id, qty, replaced: raw.corrected, heard: line.heard }];
  });
  const first = lines[0];
  const cartons = raw.intent === "stock_in" && raw.items[0]?.unit === "carton";
  const packSize = cartons ? raw.pack_size ?? state.items.find((item) => item.id === first?.id)?.pack ?? null : null;
  const qty = raw.intent === "stock_in" ? first ? (cartons ? (packSize ? packSize * first.qty : null) : first.qty) : null : null;
  if ((raw.intent === "sale" && ((!lines.length && !extras.length && !unpriced.length) || lines.some((line) => line.qty <= 0))) ||
    (["stock_in", "stock_query", "price"].includes(raw.intent) && lines.length !== 1) ||
    (raw.intent === "stock_in" && !qty) || (raw.intent === "price" && raw.amount === null) ||
    (raw.intent === "balance" && !raw.customer_heard)) match = 0;
  const paymentType = raw.payment_type ?? (raw.intent === "sale" && !raw.customer_heard ? "cash" : null);
  return {
    intent: raw.intent, customer: { ids: customer.ids, unknown: customer.unknown, area: raw.area_heard },
    items: lines, extras, unpriced, payment_type: paymentType,
    amount: ["price", "payment", "udhaar", "udhaar_or_payment"].includes(raw.intent) ? raw.amount : null,
    phone: raw.intent === "new_customer" ? raw.phone : null,
    name: raw.intent === "new_customer" ? raw.customer_heard : undefined,
    price: raw.intent === "price" ? raw.amount : undefined,
    qty, packSize, corrected: raw.corrected,
    scope: raw.intent === "call" ? (!raw.customer_heard && groupCallRequested(normalize(text)) ? "due" : "one") : undefined,
    confidence: Math.min(sttConfidence, raw.confidence, match), raw: text,
    normalized: normalize(text), llm_json: raw,
  };
}

export async function understand(text: string, state: Pick<State, "customers" | "items"> & { settings?: { lang?: string } }, sttConfidence?: number) {
  const fallback = rules(text, state, { sttConfidence });
  if (fallback.confidence >= 0.8 && fallback.intent !== "unknown") return fallback;
  try {
    const raw = await extractCommand(text, state);
    if (raw && raw.intent !== "unknown") return normalizeExtraction(raw, text, state, sttConfidence ?? 1);
  } catch {
    // The local parser still handles commands when the NVIDIA endpoint is unavailable.
  }
  return fallback;
}
