import type { Customer, Intent, Item, ParsedAction, PaymentType } from "./types.ts";
// The Counter rule parser, ported from assets/js/core/nlu.js.
type Token = string | { n: number };
type Context = { items: Item[]; customers: Customer[]; settings?: { lang?: string } };
const word = (token: Token | undefined) => typeof token === "string" ? token : "";
const number = (token: Token) => typeof token === "object" ? token.n : 0;

/* ------------------------------------------------------------------------
   Devanagari → Latin: whole-word map first, then a phonetic fallback
   ------------------------------------------------------------------------ */
const DEVA_WORDS: Record<string, string> = {
  "एक": "ek", "तीन": "teen", "चार": "chaar", "पांच": "paanch", "पाँच": "paanch", "छह": "chhe", "छः": "chhe", "छे": "chhe", "सात": "saat", "आठ": "aath", "नौ": "nau", "दस": "das",
  "ग्यारह": "gyarah", "बारह": "barah", "पंद्रह": "pandrah", "बीस": "bees", "पच्चीस": "pachees", "तीस": "tees", "चालीस": "chalis", "पचास": "pachaas", "साठ": "saath", "सत्तर": "sattar", "अस्सी": "assi", "नब्बे": "nabbe",
  "सौ": "sau", "हज़ार": "hazaar", "हजार": "hazaar", "डेढ़": "dedh", "डेढ": "dedh", "ढाई": "dhai", "साढ़े": "saadhe", "साढे": "saadhe", "सवा": "sava", "पौने": "paune", "आधा": "aadha", "पाव": "pav",
  "उधार": "udhaar", "उधारी": "udhaar", "नकद": "cash", "नगद": "cash", "कैश": "cash", "दिए": "diye", "दिये": "diye", "दिया": "diya", "मिले": "mile", "जमा": "jama",
  "किलो": "kilo", "ग्राम": "gram", "लीटर": "litre", "पैकेट": "packet", "कार्टन": "carton", "डिब्बा": "dabba", "बोरी": "bori",
  "आटा": "atta", "चीनी": "cheeni", "शक्कर": "shakkar", "तेल": "tel", "नमक": "namak", "चावल": "chawal", "दाल": "dal", "दूध": "doodh", "अंडे": "ande", "अंडा": "anda", "मैगी": "maggi", "बिस्कुट": "biscuit", "पारले": "parle",
  "चाय": "chai", "पत्ती": "patti", "साबुन": "sabun", "बेसन": "besan", "पोहा": "poha", "हल्दी": "haldi", "मिर्च": "mirch", "मिर्ची": "mirchi", "फॉर्च्यून": "fortune", "फार्च्यून": "fortune", "ब्रेड": "bread", "शरबत": "sharbat",
  "जी": "ji", "नया": "naya", "नई": "nayi", "खाता": "khata", "नहीं": "nahi", "नही": "nahi", "हाँ": "haan", "हां": "haan", "हा": "haan", "गलत": "galat", "रुको": "ruko", "आया": "aaya", "आए": "aaye", "आये": "aaye",
  "का": "ka", "की": "ki", "के": "ke", "को": "ko", "ने": "ne", "से": "se", "में": "mein", "और": "aur", "कर": "kar", "करो": "karo", "दो": "do", "भेजो": "bhejo", "बताओ": "batao",
  "शर्मा": "sharma", "वर्मा": "verma", "रमेश": "ramesh", "राकेश": "rakesh", "सुरेश": "suresh", "महेश": "mahesh", "गुप्ता": "gupta", "सुनीता": "sunita", "इमरान": "imran", "गोपाल": "gopal", "लक्ष्मी": "lakshmi", "पप्पू": "pappu",
  "गली": "gali", "स्टेशन": "station", "रोड": "road", "बाज़ार": "bazaar", "बाजार": "bazaar", "मंदिर": "mandir", "वाले": "wale", "वाला": "wala",
  "आज": "aaj", "प्लान": "plan", "हिसाब": "hisaab", "कॉल": "call", "फोन": "phone", "महीने": "mahine", "भर": "bhar", "बाकी": "baaki", "बाक़ी": "baaki", "जिनका": "jinka", "उनको": "unko", "सबको": "sabko", "स्टॉक": "stock", "बचा": "bacha", "कितना": "kitna",
};
const V: Record<string, string> = { "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऋ": "ri" };
const M: Record<string, string> = { "ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ृ": "ri", "ॉ": "o", "ं": "n", "ँ": "n", "ः": "h" };
const C: Record<string, string> = { "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n", "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h", "ड़": "d", "ढ़": "dh", "क़": "q", "ख़": "kh", "ग़": "g", "ज़": "z", "फ़": "f" };
const DIGITS: Record<string, string> = { "०": "0", "१": "1", "२": "2", "३": "3", "४": "4", "५": "5", "६": "6", "७": "7", "८": "8", "९": "9" };
function translitWord(w: string) {
  let out = "";
  const chars = [...w.normalize("NFC")];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i], nx = chars[i + 1];
    if (DIGITS[ch]) { out += DIGITS[ch]; continue; }
    if (V[ch]) { out += V[ch]; continue; }
    if (C[ch]) {
      out += C[ch];
      if (nx === "्") { i++; continue; }
      if (nx && M[nx]) continue;
      const last = i === chars.length - 1;
      if (!last) out += "a";
      continue;
    }
    if (M[ch]) { out += M[ch]; continue; }
    if (ch === "़") continue;
    out += ch;
  }
  return out;
}
export function deva(text: string) {
  if (!/[ऀ-ॿ]/.test(text)) return text;
  return text.replace(/[ऀ-ॿ]+/g, (w) => DEVA_WORDS[w] || translitWord(w));
}

/* ------------------------------------------------------------------------
   Telugu: script → Latin, then Telugu shop words → the tokens the parser knows
   ("Ramesh ki moodu vandala appu raayi" → "ramesh ki three hundred udhaar likho")
   ------------------------------------------------------------------------ */
export const TELUGU_SCRIPT = /[ఀ-౿]/;
const TE_V: Record<string, string> = { "అ": "a", "ఆ": "aa", "ఇ": "i", "ఈ": "ee", "ఉ": "u", "ఊ": "oo", "ఋ": "ru", "ఎ": "e", "ఏ": "e", "ఐ": "ai", "ఒ": "o", "ఓ": "o", "ఔ": "au" };
const TE_M: Record<string, string> = { "ా": "aa", "ి": "i", "ీ": "ee", "ు": "u", "ూ": "oo", "ృ": "ru", "ె": "e", "ే": "e", "ై": "ai", "ొ": "o", "ో": "o", "ౌ": "au", "ః": "h" };
const TE_C: Record<string, string> = { "క": "k", "ఖ": "kh", "గ": "g", "ఘ": "gh", "ఙ": "n", "చ": "ch", "ఛ": "chh", "జ": "j", "ఝ": "jh", "ఞ": "n", "ట": "t", "ఠ": "th", "డ": "d", "ఢ": "dh", "ణ": "n",
  "త": "t", "థ": "th", "ద": "d", "ధ": "dh", "న": "n", "ప": "p", "ఫ": "ph", "బ": "b", "భ": "bh", "మ": "m", "య": "y", "ర": "r", "ఱ": "r", "ల": "l", "ళ": "l", "వ": "v", "శ": "sh", "ష": "sh", "స": "s", "హ": "h" };
function teluguWord(w: string) {
  let out = "";
  const chars = [...w.normalize("NFC")];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i], nx = chars[i + 1];
    const code = ch.codePointAt(0)!;
    if (code >= 0x0C66 && code <= 0x0C6F) { out += String(code - 0x0C66); continue; }   // Telugu digits
    if (TE_V[ch]) { out += TE_V[ch]; continue; }
    if (TE_C[ch]) {
      out += TE_C[ch];
      if (nx === "్") { i++; continue; }                 // virama: no vowel
      if (nx && TE_M[nx]) continue;
      out += "a";                                        // Telugu sounds the inherent vowel, also at the end (వంద → vanda)
      continue;
    }
    if (TE_M[ch]) { out += TE_M[ch]; continue; }
    if (ch === "ం" || ch === "ఁ") { out += nx && TE_C[nx] ? "n" : "m"; continue; }   // బియ్యం → biyyam, వంద → vanda
    out += ch;
  }
  return out;
}
export function telugu(text: string) {
  if (!TELUGU_SCRIPT.test(text)) return text;
  return text.replace(/[ఀ-౿]+/g, teluguWord);
}
/* Romanised Telugu (as written above, or as spoken in Latin) → words the Hinglish parser already understands. */
const TE_LATIN: Record<string, string> = {
  // numbers: units, tens (composed like "iravai aidu" = 25) and multipliers ("rendu vandala yabhai" = 250)
  okati: "one", okkati: "one", oka: "one", okka: "one", rendu: "two", moodu: "three", mudu: "three", naalugu: "four", nalugu: "four", naalgu: "four",
  aidu: "five", aidhu: "five", ayidu: "five", aaru: "six", edu: "seven", yedu: "seven", enimidi: "eight", enmidi: "eight", tommidi: "nine", thommidi: "nine", padi: "ten", padhi: "ten",
  padakondu: "11", pannendu: "twelve", padamoodu: "13", padnaalugu: "14", padihenu: "fifteen", padhihenu: "fifteen", padahaaru: "16", padihedu: "17", paddenimidi: "18", pandommidi: "19",
  iravai: "twenty", iruvai: "twenty", muppai: "thirty", muppay: "thirty", nalabhai: "forty", nalabai: "forty", yaabhai: "fifty", yabhai: "fifty", yabai: "fifty", ebhai: "fifty",
  aravai: "sixty", debbai: "seventy", enabhai: "eighty", enabai: "eighty", tombhai: "ninety", tonbhai: "ninety", tombai: "ninety",
  vanda: "hundred", vandalu: "hundred", vandala: "hundred", nooru: "hundred", veyyi: "thousand", velu: "thousand", vela: "thousand", laksha: "lakh", lakshalu: "lakh", lakshala: "lakh",
  ara: "half", sagam: "half", paavu: "pav", pavu: "pav",
  // money: "vanda rupaayala uppu" = ₹100 worth of salt
  rupaayalu: "rs", rupayalu: "rs", roopaayalu: "rs", rupaayi: "rs", rupayi: "rs", roopaayi: "rs", rupaayala: "rs ka", rupayala: "rs ka", roopaayala: "rs ka",
  // credit, payment, writing it down
  appu: "udhaar", appuga: "udhaar", aruvu: "udhaar", aruvuga: "udhaar", aruvugaa: "udhaar", aruvugaane: "udhaar", aruvuku: "udhaar",  baakee: "baaki", nagadu: "cash", nagdu: "cash", kyaash: "cash", yoopeeai: "upi",
  ichchaadu: "diye", ichaadu: "diye", ichadu: "diye", ichchadu: "diye", icchadu: "diye", ichhadu: "diye", ichchaaru: "diye", ichaaru: "diye", icharu: "diye", ichcharu: "diye", ichharu: "diye",
  icchaaru: "diye", ichchindi: "diye", ichindi: "diye", ichhindi: "diye", icchindi: "diye", ichesaadu: "diye", ichesadu: "diye", ichesaaru: "diye", ichesaru: "diye",
  kattaadu: "diye", kattadu: "diye", kattaaru: "diye", kattaru: "diye", kattindi: "diye",
  raayi: "likho", rayi: "likho", raayandi: "likho", rayandi: "likho", raasuko: "likho", rasuko: "likho", raasko: "likho", rasko: "likho", raasukondi: "likho", raayu: "likho", rayu: "likho", raase: "likho", raasey: "likho",
  // postpositions and respect words
  gaaru: "ji", garu: "ji", ku: "ki", lo: "mein", nunchi: "se", nundi: "se", tho: "se",
  // stock, accounts, questions
  vachchindi: "aaya", vachindi: "aaya", vachchaayi: "aaye", vachaayi: "aaye", vachayi: "aaye", saruku: "maal", sarukulu: "maal", staak: "stock",
  kotta: "naya", kotha: "naya", khaataa: "khata", khaata: "khata", khatha: "khata", enta: "kitna", entha: "kitna", migilindi: "bacha", migilinadi: "bacha",
  eeroju: "aaj", ivvala: "aaj", ivaala: "aaj", ivvaala: "aaj", lekka: "hisaab", lekkalu: "hisaab", dhara: "price", dara: "price", dhaara: "price", kaal: "call", phon: "phone", plaan: "plan",
  cheyyi: "kar do", cheyyandi: "kar do", cheyandi: "kar do", cheyi: "kar do", chey: "kar do", teruvu: "khol do", teravandi: "khol do", teruvandi: "khol do", pampu: "bhejo", pampandi: "bhejo",
  // units written in Telugu script
  graamu: "gram", graamulu: "gram", leetaru: "litre", pyaaket: "packet", pyaaketlu: "packet", dajanu: "dozen", kaartan: "carton",
  // yes, no, stop, wrong
  avunu: "haan", aunu: "haan", sare: "haan", saree: "haan", alaage: "haan", alage: "haan", kaadu: "nahi", kadu: "nahi", ledu: "nahi",
  vaddu: "rehne do", vadhu: "rehne do", aapu: "ruko", aagu: "ruko", aapandi: "ruko", tappu: "galat",
  // buying and selling
  konnaadu: "liya", konnadu: "liya", konnaaru: "liya", konnaru: "liya", konnindi: "liya", teesukunnaadu: "liya", teesukundi: "liya", teesukunnaaru: "liya", teesukunnaru: "liya", teeskundi: "liya", teesukuni: "liya", teesukelladu: "liya", teesukellaadu: "liya",  teesukunnadu: "liya", teeskunnadu: "liya", ammaanu: "becha", ammanu: "becha", ammesaanu: "becha",
};
/* Telugu glues words together ("అప్పురాయి" = appu + raayi). An unknown word made of two known words is split. */
function splitTelugu(w: string) {
  for (let i = 2; i <= w.length - 2; i++) {
    const head = TE_LATIN[w.slice(0, i)], tail = TE_LATIN[w.slice(i)];
    if (head && tail) return head + " " + tail;
  }
  return null;
}
/** Telugu script, and Latin Telugu words when the shop speaks Telugu, become the parser's Hinglish tokens. */
export function teluguToTokens(text: string, lang?: string) {
  const script = TELUGU_SCRIPT.test(text);
  if (!script && lang !== "te-IN") return text;
  // A zero-width non-joiner separates a name from its suffix (రమేష్‌కి); a zero-width joiner only shapes letters.
  const spaced = text.replace(/‌/g, " ").replace(/‍/g, "");
  return telugu(spaced).toLowerCase().replace(/[a-z]+/g, (w) => TE_LATIN[w] ?? splitTelugu(w) ?? w);
}

/* ------------------------------------------------------------------------
   Normalisation + tokenising
   ------------------------------------------------------------------------ */
const PHRASES: [RegExp, string][] = [
  [/\bkar do\b|\bkardo\b|\bkar dijiye\b|\bkar dena\b/g, " KARDO "],
  [/\bde do\b|\bdedo\b|\bde dijiye\b/g, " DEDO "],
  [/\bbana do\b|\bbanado\b|\bbana dijiye\b|\bkhol do\b/g, " BANADO "],
  [/\blikh do\b|\blikh lo\b|\blikho\b|\blikh dijiye\b/g, " LIKHO "],
  [/\bbhej do\b|\bbhejo\b/g, " BHEJO "],
  [/\bde diye\b|\bde diya\b|\bde gaye\b|\bde gaya\b|\bde gayi\b|\bdiye\b|\bdiya\b|\bdiye hain\b/g, " PAID "],
  [/\brehne do\b|\bchhodo\b|\bchodo\b/g, " CANCEL "],
  [/\bnahi nahi\b|\bnahin nahin\b|\bnai nai\b|\bno no\b|\bgalat\b|\bsorry\b|\bi mean\b|\bmatlab\b/g, " CORRECT "],
  [/\bdouble roti\b/g, " doubleroti "],
  // English counter speech ("Harsha took 200 on credit", "add Harsha to the khata") and Sarvam's spellings
  [/\bkatha\b|\bkhatha\b|\bkhaata\b|\bkhata book\b/g, " khata "],
  [/\bon credit\b|\bon udhaar\b|\bas credit\b|\bcredited\b|\bborrowed\b|\bowes\b|\bowe\b|\bto pay\b/g, " udhaar "],
  [/\b(gave|give|given|giving)\b(?=.*\bto\b)/g, " udhaar "],          // "gave 200 to Kalpana" = credit given
  [/\badd\b(?= \d)/g, " udhaar "],                                     // "add 200 to Kalpana's account"
  [/\breceived\b|\brecieved\b|\bgot\b|\bcollected\b/g, " PAID "],  // "received 500 from Kalpana"
  [/\bhow much\b/g, " kitna "],
  [/\bbalance\b|\boutstanding\b|\bpending\b|\bdue\b/g, " baaki "],
  [/\b(has|hass|had|have)\s+(too|tok|tuk|tooked)\b/g, " liya "],               // "Kalpana has too(k) 400"
  [/\btook\b|\btaken\b|\bbought\b|\bpurchased\b|\btooked\b/g, " liya "],
  [/\bpaid\b|\bgave back\b|\breturned\b|\bgave\b/g, " PAID "],
  [/\b(add|create|open|start|make)\b(?! \d)(?= .*\b(khata|account)\b)/g, " OPENKHATA "],
  [/\b(will|would|shall)? ?pay (it )?later\b|\bbaad (mein|me) (dega|degi|denge|de dega)\b/g, " udhaar "],   // "he will pay later"
  [/\bkholo\b|\bkhol\b|\bbanao\b|\bbana\b/g, " BANADO "],
];
export function groupCallRequested(normalized: string) {
    return /(?:^| )(?:sabko|sab ko|sabhi ko|everyone|everybody|all (?:the )?(?:overdue )?(?:customers|debtors)|andariki|andarini)(?: |$)/i.test(normalized)
      || (/\bjinka\b/i.test(normalized) && /\bunko\b/i.test(normalized));
  }

export function normalize(raw: string, lang?: string) {
  let t = deva(teluguToTokens(String(raw || ""), lang)).toLowerCase();
  t = t.replace(/₹/g, " rs ").replace(/\brupaye\b|\brupay\b|\brupees?\b|\brs\.?/g, " rs ");
  t = t.replace(/(\d),(?=\d{2,3}\b)/g, "$1");           // 2,300 → 2300
  t = t.replace(/(\d)\s+(?=\d{3,}\b)/g, "$1");           // 98765 43210 → 9876543210
  t = t.replace(/(\d+)\s*(kg|g|gm|ml|l)\b/g, "$1 $2");
  t = t.replace(/([a-z])['’]s\b/g, "$1 ka");             // Kalpana's -> kalpana ka
  t = t.replace(/(\d+ (?:kg|g|gm|ml|l|litre|liter|litres|packet|packets|dozen|pc|pcs|piece|pieces|bottle|bottles)) of\b/g, "$1");   // 2 kg of rice
  t = t.replace(/(?<!\d)\.|\.(?!\d)/g, " ").replace(/[,!?;:"“”'()\[\]…|]/g, " ").replace(/-/g, " ");
  PHRASES.forEach(([re, rep]) => { t = t.replace(re, rep); });
  return t.replace(/\s+/g, " ").trim();
}

/* ------------------------------------------------------------------------
   Number words → numbers (in code)
   ------------------------------------------------------------------------ */
const UNITS: Record<string, number> = {
  ek: 1, one: 1, do: 2, two: 2, teen: 3, three: 3, char: 4, chaar: 4, four: 4, paanch: 5, panch: 5, paach: 5, five: 5, chhe: 6, chhah: 6, che: 6, six: 6, saat: 7, seven: 7, aath: 8, eight: 8, nau: 9, nine: 9, das: 10, ten: 10,
  gyarah: 11, gyaarah: 11, eleven: 11, barah: 12, baarah: 12, twelve: 12, darjan: 12, dozen: 12, terah: 13, chaudah: 14, pandrah: 15, fifteen: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19, bees: 20, bis: 20, twenty: 20,
  pachees: 25, pachis: 25, tees: 30, thirty: 30, chalis: 40, chaalis: 40, forty: 40, pachaas: 50, pachas: 50, fifty: 50, sixty: 60, sattar: 70, seventy: 70, assi: 80, eighty: 80, nabbe: 90, ninety: 90, adtaalees: 48, artalis: 48,
};
const TENS = new Set(["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]);
const FRACT: Record<string, number> = { aadha: 0.5, adha: 0.5, half: 0.5, pav: 0.25, paav: 0.25, dedh: 1.5, derh: 1.5, dhai: 2.5, dhaai: 2.5, adhai: 2.5 };
const MOD: Record<string, number> = { saadhe: 0.5, sadhe: 0.5, sava: 0.25, sawa: 0.25, paune: -0.25, pone: -0.25 };
const MULT: Record<string, number> = { sau: 100, hundred: 100, hazaar: 1000, hazar: 1000, hajar: 1000, hajaar: 1000, thousand: 1000, lakh: 100000, lac: 100000 };

export function numberize(words: string[]): Token[] {
  const out: Token[] = [];
  let total = 0, mod = 0, active = false;
  let cur: number | null = null;
  const flush = () => { if (active) { out.push({ n: Math.round((total + (cur || 0)) * 100) / 100 }); } total = 0; cur = null; mod = 0; active = false; };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const prev = words[i - 1];
    // A smaller number right after a multiplier adds to it: "do sau pachaas", "2 sau 50", "rendu vandala yabhai".
    // ("do" stays out of this: "paanch sau do" is usually "give 500".)
    const addsToMultiplier = (value: number) => active && MULT[prev] !== undefined && value < MULT[prev];
    if (/^\d+(\.\d+)?$/.test(w)) {
      const value = parseFloat(w);
      if (addsToMultiplier(value)) { total += cur || 0; cur = value; continue; }
      if (active && cur !== null && !MULT[prev]) flush();
      cur = value + mod; mod = 0; active = true; continue;
    }
    if (MOD[w] !== undefined) { if (active && cur !== null) flush(); mod = MOD[w]; active = true; continue; }
    if (FRACT[w] !== undefined) { if (active && cur !== null) flush(); cur = FRACT[w]; active = true; continue; }
    if (UNITS[w] !== undefined) {
      if (w !== "do" && addsToMultiplier(UNITS[w])) { total += cur || 0; cur = UNITS[w]; continue; }
      // "twenty five", "iravai aidu": a tens word then a single digit
      if (active && cur !== null && TENS.has(prev) && UNITS[w] < 10 && w !== "do") { cur += UNITS[w]; continue; }
      if (active && cur !== null) flush();
      cur = UNITS[w] + mod; mod = 0; active = true; continue;
    }
    if (MULT[w] !== undefined) {
      // a bare "sau" / "vanda" / "hazaar" is 100 / 1000
      if (!active) { active = true; cur = null; }
      const m = MULT[w];
      if (m >= 1000) { total += (cur === null ? 1 : cur) * m; cur = null; }
      else { cur = (cur === null ? 1 : cur) * m; }
      continue;
    }
    flush();
    out.push(w);
  }
  flush();
  return out;
}

/* ------------------------------------------------------------------------
   Fuzzy matching
   ------------------------------------------------------------------------ */
function lev(a: string, b: string) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
const squash = (s: string) => s.replace(/(.)\1+/g, "$1").replace(/aa/g, "a").replace(/ee/g, "i").replace(/oo/g, "u").replace(/[wv]/g, "v");
export function similar(a: string, b: string) {
  if (a === b) return 1;
  const A = squash(a), B = squash(b);
  if (A === B) return 0.95;
  const L = Math.max(A.length, B.length);
  if (Math.min(A.length, B.length) <= 3) return 0;
  const d = lev(A, B);
  const s = 1 - d / L;
  return s >= 0.75 ? s * 0.92 : 0;
}

const STOP = new Set(["ji", "ko", "ne", "ka", "ki", "ke", "se", "mein", "me", "aur", "and", "bhi", "ek", "wale", "wala", "wali", "hai", "hain", "tha", "the", "kar", "karo", "rs", "ab", "abhi", "toh", "to", "bhai", "didi", "sahab", "please", "sir", "madam", "is", "us", "yeh", "woh"]);
const QTY_UNITS: Record<string, string> = { kilo: "kg", kg: "kg", kilogram: "kg", g: "g", gm: "g", gram: "g", grams: "g", litre: "l", liter: "l", l: "l", ml: "ml", packet: "pc", packets: "pc", pkt: "pc", piece: "pc", pieces: "pc", pc: "pc", dabba: "pc", dabbe: "pc", bottle: "pc", bori: "bori", carton: "carton", cartons: "carton", peti: "carton", box: "carton", darjan: "dozen" };

/* "100 ka namak", "20 rupaye ki chai patti", "₹50 ka Kurkure": the shopkeeper says the money
   value himself. The item is written down as spoken, so any item works without a price list,
   and it never touches stock. "48 ka carton" (pack size) and "Atta 45 ka kar do" (price) stay as before. */
const MONEY_WORDS = new Set(["rs", "rupaya", "rupaiya", "rupee"]);
const VERBS = new Set(["liya", "liye", "li", "lena", "diya", "diye", "di", "dena", "de", "gaya", "gaye", "gayi", "likh", "likho", "likhna", "becha", "beche", "bika", "kharida", "kharide", "le", "lo", "thi"]);
export const titleCase = (s: string) => s.replace(/(^|\s)(\p{L})/gu, (_, sp: string, c: string) => sp + c.toUpperCase());
function findAmountLines(toks: Token[]) {
  const lines: { amount: number; name: string; at: number }[] = [];
  const used = new Set<number>();
  for (let i = 0; i < toks.length; i++) {
    if (typeof toks[i] !== "object" || String(number(toks[i])).length === 10) continue;
    let j = i + 1;
    if (MONEY_WORDS.has(word(toks[j]))) j++;
    if (!["ka", "ki", "ke"].includes(word(toks[j]))) continue;
    j++;
    if (["carton", "cartons", "box", "peti", "dabba"].includes(word(toks[j]))) continue;
    const words: string[] = [];
    while (j < toks.length && words.length < 4) {
      const w = toks[j];
      if (typeof w !== "string" || /^[A-Z]+$/.test(w) || STOP.has(w) || VERBS.has(w) || KEYWORDS.has(w) || QTY_UNITS[w] || MONEY_WORDS.has(w)) break;
      words.push(w); j++;
    }
    if (!words.length) continue;
    lines.push({ amount: number(toks[i]), name: titleCase(words.join(" ")), at: i });
    for (let k = i; k < j; k++) used.add(k);
    i = j - 1;
  }
  return { lines, used };
}

/* "do kilo atta" when atta is not in the shop's list yet: the quantity is known, the price is not.
   The Counter asks "Atta kitne ka?" and saves an amount line, so a number with a unit is never
   mistaken for rupees (it used to become "₹2 udhaar"). */
const UNIT_LABEL: Record<string, string> = { kg: "kg", g: "g", l: "L", ml: "ml" };
function findUnpriced(toks: Token[], used: Set<number>) {
  const lines: { name: string; qty: number; unit: string; label: string; at: number }[] = [];
  const taken = new Set<number>();
  for (let i = 0; i < toks.length - 2; i++) {
    if (typeof toks[i] !== "object" || used.has(i)) continue;
    const unit = QTY_UNITS[word(toks[i + 1])];
    if (!unit || unit === "carton") continue;
    const words: string[] = [];
    let j = i + 2;
    while (j < toks.length && words.length < 3) {
      const w = toks[j];
      if (typeof w !== "string" || used.has(j) || /^[A-Z]+$/.test(w) || STOP.has(w) || VERBS.has(w) || KEYWORDS.has(w) || QTY_UNITS[w] || MONEY_WORDS.has(w) || EN_STOP.has(w)) break;
      words.push(w); j++;
    }
    if (!words.length) continue;
    const name = titleCase(words.join(" "));
    lines.push({ name, qty: number(toks[i]), unit, label: number(toks[i]) + " " + (UNIT_LABEL[unit] || word(toks[i + 1])) + " " + name, at: i });
    for (let k = i; k < j; k++) taken.add(k);
    i = j - 1;
  }
  return { lines, used: taken };
}
/* "pichli entry galat thi", "last entry hatao", "undo", "చివరి ఎంట్రీ తప్పు" -> remove the last entry */
const UNDO = /\bundo\b|\b(pichli|pichhli|pichhali|pichla|pichle|last|previous|aakhri|akhri|chivari)\b.*\bentr(y|i|ee|ies)\b.*\b(CORRECT|CANCEL|cancel|hatao|hata|hatado|delete|mitao|mita|remove|wrong)\b|\b(delete|remove|cancel|hatao|undo)\b.*\b(last|pichli|previous|chivari)\b.*\bentr(y|i|ee)\b|\b(CORRECT|wrong)\s+entr(y|i|ee)\b/;

/** money words that look like items ("mile" ~ milk): never an item */
const NOT_ITEM = new Set(["mile", "mila", "mili", "diye", "diya", "liya", "liye", "udhaar", "baaki", "kitna", "bacha", "cash", "upi"]);
function findItems(toks: Token[], items: Item[], reserved = new Set<number>()) {
  const found = [];
  const used = new Set<number>(reserved);
  // multi-word aliases first
  const aliasList: { it: Item; words: string[] }[] = [];
  items.forEach((it) => it.aliases.forEach((a) => aliasList.push({ it, words: a.replace(/-/g, " ").split(" ") })));
  aliasList.sort((a, b) => b.words.length - a.words.length);
  for (const { it, words } of aliasList) {
    for (let i = 0; i <= toks.length - words.length; i++) {
      if ([...Array(words.length).keys()].some((k) => used.has(i + k) || typeof toks[i + k] !== "string" || STOP.has(word(toks[i + k])) || NOT_ITEM.has(word(toks[i + k])) || /^[A-Z]+$/.test(word(toks[i + k])))) continue;
      let score = 1;
      for (let k = 0; k < words.length; k++) { const s = similar(word(toks[i + k]), words[k]); if (!s) { score = 0; break; } score = Math.min(score, s); }
      if (score) {
        for (let k = 0; k < words.length; k++) used.add(i + k);
        found.push({ id: it.id, at: i, end: i + words.length - 1, score, heard: toks.slice(i, i + words.length).join(" ") });
      }
    }
  }
  return { found: found.sort((a, b) => a.at - b.at), used };
}

/** Quantity for an item mention: nearest number before it (or "atta do kilo" after it). */
function qtyFor(toks: Token[], hit: { at: number; end: number }, item: Item) {
  let n: number | null = null, unit: string | null = null, idx = -1;
  for (let j = hit.at - 1; j >= Math.max(0, hit.at - 3); j--) {
    if (typeof toks[j] === "object") { n = number(toks[j]); idx = j; break; }
    if (QTY_UNITS[word(toks[j])]) { unit = unit || QTY_UNITS[word(toks[j])]; continue; }
    if (!STOP.has(word(toks[j]))) break;
  }
  if (n === null) {
    for (let j = hit.end + 1; j <= Math.min(toks.length - 1, hit.end + 2); j++) {
      if (typeof toks[j] === "object") { n = number(toks[j]); idx = j; if (QTY_UNITS[word(toks[j + 1])]) unit = QTY_UNITS[word(toks[j + 1])]; break; }
      if (!STOP.has(word(toks[j])) && !QTY_UNITS[word(toks[j])]) break;
    }
  }
  if (unit === null && idx >= 0 && QTY_UNITS[word(toks[idx + 1])]) unit = QTY_UNITS[word(toks[idx + 1])];
  let qty = n === null ? 1 : n;
  if (unit === "g" && item.unit === "kg") qty = qty / 1000;
  if (unit === "dozen") qty *= 12;
  return { qty, unit, explicit: n !== null, numIdx: idx };
}

function findCustomers(toks: Token[], customers: Customer[], itemUsed: Set<number>) {
  const words = toks.map((t, i) => (typeof t === "string" && !itemUsed.has(i) && !STOP.has(t) ? t : null));
  const scored = customers.map((c) => {
    let score = 0;
    const hits: number[] = [];
    const nameParts = c.name.toLowerCase().split(" ");
    words.forEach((w, i) => {
      if (!w) return;
      if (EN_STOP.has(w)) { if (nameParts.concat(c.aliases).includes(w)) { score += 1; hits.push(i); } return; }   // "has" is not "Hass"
      let best = 0;
      nameParts.concat(c.aliases).forEach((a) => { if (!a.includes(" ")) best = Math.max(best, similar(w, a)); });
      if (best) {
        score += best; hits.push(i);
        // "Verma ji" prefers the customer people actually call Verma ji
        if (toks[i + 1] === "ji" && c.short.toLowerCase().startsWith(w)) score += 0.5;
      }
    });
    return { c, score, hits };
  }).filter((x) => x.score > 0);
  if (!scored.length) return { matches: [], hits: [], score: 0 };
  const top = Math.max(...scored.map((x) => x.score));
  const best = scored.filter((x) => x.score >= top - 0.05);
  return { matches: best.map((x) => x.c.id), hits: best[0].hits, score: top };
}

/** An unknown name: a capitalisable word sitting before ko / ne / ji / ka. */
/** "Aman mujhse…", "హేమంత్ నా దగ్గర…" (naa = my): the name sits before "from me". */
const FROM_ME = ["mujhse", "mujhe", "humse", "hamse", "mera", "mere", "meri", "naa", "liya", "liye", "PAID", "udhaar"];
const EN_STOP = new Set(["i", "me", "my", "we", "us", "you", "he", "she", "it", "they", "him", "her", "write", "add", "give", "gave", "sold", "the", "a", "an", "have", "has", "had", "is", "was", "are", "please", "items", "item", "worth", "amount", "did", "does", "do", "how", "what", "much", "number", "customer", "new", "account", "from", "to", "for", "of", "with", "and", "today", "rs", "baaki", "mile", "kitna", "hass", "his", "too", "its", "our", "your", "their", "them", "this", "that", "these", "those", "will", "would", "can", "could", "should", "be", "been", "am", "not", "yes", "okay", "see", "also", "just", "now", "then", "there", "here", "some", "any", "all", "items", "thing", "things", "packet", "rupees"]);
function unknownName(toks: Token[], itemUsed: Set<number>) {
  for (let i = 0; i < toks.length - 1; i++) {
    const w = toks[i], nx = toks[i + 1];
    if (typeof w !== "string" || itemUsed.has(i) || STOP.has(w) || EN_STOP.has(w) || /^[A-Z]+$/.test(w) || QTY_UNITS[w]) continue;
    if (["ko", "ne", "ji", "ka", "ki", "ke"].includes(word(nx)) && w.length > 2 && !KEYWORDS.has(w)) return w.charAt(0).toUpperCase() + w.slice(1);
  }
  // English: "credited 200 to Kalpana", "received 500 from Kalpana", "udhaar for Kalpana"
  for (let i = 1; i < toks.length; i++) {
    const w = toks[i];
    if (["to", "for", "from"].includes(word(toks[i - 1])) && typeof w === "string" && !itemUsed.has(i) && /^[a-z]{3,}$/.test(w) && !STOP.has(w) && !EN_STOP.has(w) && !KEYWORDS.has(w) && !QTY_UNITS[w]) return w.charAt(0).toUpperCase() + w.slice(1);
  }
  // "Aman mujhse…", "Harsha took 200", "Kalpana has took 400" (filler words may sit between)
  for (let i = 0; i < toks.length - 1; i++) {
    const w = toks[i];
    if (typeof w !== "string" || itemUsed.has(i) || STOP.has(w) || EN_STOP.has(w) || /^[A-Z]+$/.test(w) || QTY_UNITS[w] || w.length < 3 || KEYWORDS.has(w) || !/^[a-z]+$/.test(w)) continue;
    let j = i + 1; while (j < toks.length && j <= i + 2 && typeof toks[j] === "string" && EN_STOP.has(toks[j] as string)) j++;
    if (FROM_ME.includes(word(toks[j]))) return w.charAt(0).toUpperCase() + w.slice(1);
  }
  // Telugu has no "ne": "హేమంత్ వంద రూపాయలు అరువు" = a name first, then the amount
  const w = toks[0], nx = toks[1];
  if (typeof w === "string" && !itemUsed.has(0) && nx && typeof nx === "object" && !STOP.has(w) && !EN_STOP.has(w) && !KEYWORDS.has(w) && !QTY_UNITS[w] && w.length > 2
    && /^[a-z]+$/.test(w) && has(toks, "udhaar", "diye", "liya", "liye", "mile", "mila")) return w.charAt(0).toUpperCase() + w.slice(1);
  return null;
}

const AREAS: [string, string | null][] = [["gali", null], ["station", "road"], ["bazaar", null], ["mandir", null], ["masjid", null], ["bus", "stand"]];
export function findArea(toks: Token[]) {
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i];
    if (w === "gali" && typeof toks[i + 1] === "object") return "Gali " + number(toks[i + 1]);
    if (w === "gali" && typeof toks[i + 1] === "string" && /^\d+$/.test(word(toks[i + 1]))) return "Gali " + toks[i + 1];
    for (const [a, b] of AREAS) if (w === a && (b === null || toks[i + 1] === b) && a !== "gali") return b ? `${cap(a)} ${cap(b)}` : cap(a);
  }
  return null;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const KEYWORDS = new Set(["udhaar", "udhar", "udaar", "udhari", "credit", "cash", "nakad", "nagad", "naqad", "upi", "gpay", "phonepe", "paytm", "online", "aaya", "aaye", "aayi", "aa", "gaya", "stock", "maal", "naya", "nayi", "khata", "account", "call", "phone", "plan", "hisaab", "summary", "baaki", "baki", "rate", "daam", "price", "bhav", "keemat", "carton", "mile", "mila", "jama", "wapas", "paid", "kitna", "bacha", "aaj"]);
const has = (toks: Token[], ...ws: string[]) => toks.some((t) => typeof t === "string" && ws.includes(t));
const hasTok = (toks: Token[], tag: string) => toks.includes(tag);

function paymentType(toks: Token[]): PaymentType | null {
  if (has(toks, "udhaar", "udhar", "udaar", "udhari", "credit") || hasTok(toks, "LIKHO") || (has(toks, "khate") && has(toks, "mein", "me"))) return "udhaar";
  if (has(toks, "upi", "gpay", "phonepe", "paytm", "online", "scan")) return "upi";
  if (has(toks, "cash", "nakad", "nagad", "naqad", "nakit")) return "cash";
  return null;
}

/* ------------------------------------------------------------------------
   Parse one segment
   ------------------------------------------------------------------------ */

/* Phone numbers said digit by digit: "nau aath saat chhe ...", "nine eight seven ...", "double five".
   Returns the 10-digit number and the word positions it used, so they are not read as money. */
const DIGIT_WORDS: Record<string, string> = { shunya: "0", sunya: "0", shoonya: "0", zero: "0", sunna: "0", oh: "0", ek: "1", one: "1", do: "2", two: "2", teen: "3", three: "3",
  char: "4", chaar: "4", chār: "4", four: "4", paanch: "5", panch: "5", five: "5", chhe: "6", chhah: "6", che: "6", six: "6", saat: "7", sat: "7", seven: "7",
  aath: "8", ath: "8", eight: "8", nau: "9", nine: "9" };
function spokenPhone(words: string[]): { phone: string; used: number[] } | null {
  let run = "", start = -1, used: number[] = [];
  const close = () => {
    const d = run.length === 12 && run.startsWith("91") ? run.slice(2) : run.length === 11 && run.startsWith("0") ? run.slice(1) : run;
    return /^[6-9]\d{9}$/.test(d) ? { phone: d, used: used.slice() } : null;
  };
  for (let i = 0; i <= words.length; i++) {
    const w = words[i];
    if (w === "double" || w === "dabal" || w === "dubble") { const nx = DIGIT_WORDS[words[i + 1]] ?? (/^\d$/.test(words[i + 1] || "") ? words[i + 1] : null); if (nx) { if (start < 0) start = i; run += nx + nx; used.push(i, i + 1); i++; continue; } }
    const d = w === undefined ? null : DIGIT_WORDS[w] ?? (/^\d{1,5}$/.test(w) ? w : null);
    if (d !== null) { if (start < 0) start = i; run += d; used.push(i); continue; }
    if (run.length >= 10) { const hit = close(); if (hit) return hit; }
    run = ""; start = -1; used = [];
  }
  return null;
}
/** "+919876543210", "09876543210", "9876543210" -> "9876543210" */
const phoneFromToken = (t: Token | undefined): string | null => {
  const s = typeof t === "object" && t ? String((t as { n: number }).n) : typeof t === "string" ? t : "";
  const d = s.replace(/^\+/, "");
  if (!/^\d+$/.test(d)) return null;
  const ten = d.length === 12 && d.startsWith("91") ? d.slice(2) : d.length === 11 && d.startsWith("0") ? d.slice(1) : d;
  return /^\d{10}$/.test(ten) ? ten : null;
};

function parseSegment(text: string, state: Context) {
  const words = text.split(" ").filter(Boolean);
  const said = spokenPhone(words);
  const toks = numberize(said ? words.filter((_, i) => !said.used.includes(i)) : words);
  const money = findAmountLines(toks);
  const { found, used } = findItems(toks, state.items, money.used);
  const unpriced = findUnpriced(toks, used);
  unpriced.used.forEach((i) => used.add(i));
  const cust = findCustomers(toks, state.customers, used);
  const nums = toks.flatMap((t, i) => (typeof t === "object" ? [{ n: t.n, i }] : []));
  const phoneTok = said?.phone || toks.map(phoneFromToken).find(Boolean) || null;
  const items = found.map((h) => {
    const it = state.items.find((x) => x.id === h.id)!;
    const q = qtyFor(toks, h, it);
    return { id: h.id, qty: q.qty, unit: q.unit, explicit: q.explicit, replaced: false, numIdx: q.numIdx, score: h.score, heard: h.heard };
  });
  const qtyIdx = new Set(items.map((x) => x.numIdx).filter((i) => i >= 0));
  money.lines.forEach((l) => qtyIdx.add(l.at));
  unpriced.lines.forEach((l) => qtyIdx.add(l.at));
  // pack size: "48 ka carton" / "carton mein 48"
  let packSize = null;
  for (let i = 0; i < toks.length; i++) {
    if (typeof toks[i] === "object" && toks[i + 1] === "ka" && ["carton", "box", "peti", "dabba"].includes(word(toks[i + 2]))) { packSize = number(toks[i]); qtyIdx.add(i); }
    if (["carton", "box", "peti"].includes(word(toks[i])) && toks[i + 1] === "mein" && typeof toks[i + 2] === "object") { packSize = number(toks[i + 2]); qtyIdx.add(i + 2); }
  }
  const loose = nums.filter((x) => !qtyIdx.has(x.i) && !phoneFromToken(toks[x.i])).map((x) => x.n);
  // "2 kg rice for 2000": one item without a price + one amount -> that amount is the item's price
  let priced = unpriced.lines.length === 1 && loose.length === 1 && !items.length && !money.lines.length
    ? { name: unpriced.lines[0].label, amount: loose[0], replaced: false } : null;
  // "2 kg rice for 2000" for a listed item: the stated price wins over the list price
  if (!priced && items.length === 1 && !unpriced.lines.length && !money.lines.length && loose.length === 1 && toks.some((w) => ["for", "worth"].includes(word(w)))) {
    const it = state.items.find((x) => x.id === items[0].id);
    if (it) {
      const short = it.name.replace(/ \d.*$/, "");
      priced = { name: it.unit === "kg" ? `${items[0].qty} kg ${short}` : `${items[0].qty} ${short}`, amount: loose[0], replaced: false };
    }
  }
  return {
    toks, items: priced && items.length ? [] : items, packSize,
    extras: priced ? [priced] : money.lines.map((l) => ({ name: l.name, amount: l.amount, replaced: false })),
    unpriced: priced ? [] : unpriced.lines.map((l) => ({ name: l.name, qty: l.qty, unit: l.unit, label: l.label })),
    customerIds: cust.matches, custScore: cust.score || 0,
    unknown: cust.matches.length ? null : unknownName(toks, used),
    amount: priced ? null : loose.length ? loose[loose.length - 1] : null,
    payType: paymentType(toks),
    phone: phoneTok ? String(phoneTok) : null,
    area: findArea(toks),
    cartons: toks.some((t) => ["carton", "cartons", "box", "peti"].includes(word(t))),
  };
}

/* ------------------------------------------------------------------------
   Intent + merge corrections → final JSON
   ------------------------------------------------------------------------ */
export function understand(raw: string, state: Context, opts: { sttConfidence?: number; lang?: string } = {}): ParsedAction {
  const norm = normalize(raw, opts.lang ?? state.settings?.lang);
  if (UNDO.test(norm)) return { intent: "undo", customer: { ids: [], unknown: null, area: null }, items: [], extras: [], unpriced: [], amount: null, payment_type: null, phone: null, qty: null, packSize: null, corrected: false, confidence: 0.95, raw: String(raw), normalized: norm };
  const segs = norm.split(/\bCORRECT\b/).map((s) => s.trim()).filter(Boolean);
  const corrected = segs.length > 1;
  let p = parseSegment(segs[0] || "", state);
  if (corrected) {
    const fix = parseSegment(segs.slice(1).join(" "), state);
    fix.items.forEach((fi) => {
      const ex = p.items.find((x) => x.id === fi.id);
      if (ex) { ex.qty = fi.qty; ex.unit = fi.unit; ex.replaced = true; } else p.items.push(fi);
    });
    // "teen kilo atta ... nahi nahi do kilo" — a bare quantity fixes the last item
    if (!fix.items.length && fix.amount !== null && p.items.length) { p.items[p.items.length - 1].qty = fix.amount; p.items[p.items.length - 1].replaced = true; fix.amount = null; }
    // "100 ka namak ... nahi nahi, 80 ka" — a bare amount fixes the last amount line
    else if (!fix.items.length && !fix.extras.length && fix.amount !== null && p.extras.length) { const last = p.extras[p.extras.length - 1]; last.amount = fix.amount; last.replaced = true; fix.amount = null; }
    fix.unpriced.forEach((fu) => { const ex = p.unpriced.find((x) => x.name === fu.name); if (ex) Object.assign(ex, fu); else p.unpriced.push(fu); });
    fix.extras.forEach((fe) => { const ex = p.extras.find((x) => x.name === fe.name); if (ex) { ex.amount = fe.amount; ex.replaced = true; } else p.extras.push({ ...fe, replaced: true }); });
    if (fix.payType) p.payType = fix.payType;
    if (fix.amount !== null) p.amount = fix.amount;
    if (fix.customerIds.length) { p.customerIds = fix.customerIds; p.unknown = null; }
    if (fix.area) p.area = fix.area;
    p.toks = p.toks.concat(fix.toks);
  }
  const t = p.toks;

  // area narrows the two Sharmas
  let ids = p.customerIds;
  if (ids.length > 1 && p.area) {
    const narrowed = ids.filter((id) => state.customers.find((c) => c.id === id)!.area.toLowerCase() === p.area!.toLowerCase());
    if (narrowed.length) ids = narrowed;
  }

  let intent: Intent = "unknown";
  const say = (...w: string[]) => has(t, ...w);
  if ((hasTok(t, "CANCEL") || say("ruko", "cancel", "stop")) && !p.items.length && !p.extras.length && !p.unpriced.length && p.amount === null) intent = "cancel";
  else if ((say("naya", "nayi", "new") && say("khata", "account", "customer", "grahak")) || (say("khata") && hasTok(t, "BANADO"))
    || (hasTok(t, "OPENKHATA") && say("khata", "account") && p.amount === null && !p.items.length && !p.extras.length && !p.unpriced.length)) intent = "new_customer";
  else if (p.phone && (ids.length || p.unknown) && !p.items.length && !p.extras.length && !p.unpriced.length) intent = "set_phone";
  else if (say("call", "phone") && (say("karo", "lagao", "laga") || hasTok(t, "KARDO") || hasTok(t, "DEDO"))) intent = "call";
  else if (say("plan") || (say("aaj") && say("kya") && say("karna"))) intent = "plan";
  else if (say("hisaab", "summary", "report") || (say("aaj") && say("bikri", "bika", "sale"))) intent = "summary";
  else if (say("kitna", "kitne") && say("baaki", "baki", "dena", "udhaar") && (ids.length || p.unknown)) intent = "balance";
  else if (say("baaki") && p.amount === null && !p.items.length && !p.extras.length && (ids.length || p.unknown)) intent = "balance";
  else if (say("kitna", "kitne") && say("bacha", "stock", "hai") && p.items.length) intent = "stock_query";
  else if (p.items.length === 1 && (p.amount !== null || p.items[0].explicit) && (hasTok(t, "KARDO") || say("rate", "daam", "price", "bhav", "keemat")) && !ids.length) { intent = "price"; if (p.amount === null) p.amount = p.items[0].qty; }
  else if (p.items.length && (say("aaya", "aaye", "aayi", "maal", "kharida", "kharide", "purchase", "mangaya", "stock") || (say("aa") && say("gaya", "gaye")))) intent = "stock_in";
  // "udhaar" and "diye" together can mean credit given ("Ramesh ko 500 udhaar diye") or credit repaid: ask, never guess
  else if ((ids.length || p.unknown) && !p.items.length && !p.extras.length && !p.unpriced.length && p.amount !== null && p.payType === "udhaar" && hasTok(t, "PAID")) intent = "udhaar_or_payment";
  else if ((ids.length || p.unknown) && !p.items.length && !p.extras.length && !p.unpriced.length && (hasTok(t, "PAID") || say("mile", "mila", "jama", "wapas", "lautaye", "paid"))) intent = "payment";
  else if (p.items.length || p.extras.length || p.unpriced.length) intent = "sale";
  else if ((ids.length || p.unknown) && p.amount !== null && !p.payType && !p.items.length && say("liya", "liye", "lia") && !say("se", "from")) intent = "udhaar";   // "Kalpana took 400"
  else if ((ids.length || p.unknown) && p.amount !== null) intent = p.payType === "udhaar" ? "udhaar" : p.payType ? "payment" : "udhaar_or_payment";
  else if ((ids.length || p.unknown) && p.payType === "udhaar") intent = "udhaar";

  // stock-in quantity: cartons × pack size
  let qty = null;
  if (intent === "stock_in" && p.items[0]) {
    const it = state.items.find((x) => x.id === p.items[0].id)!;
    const n = p.items[0].qty;
    if (p.cartons) qty = n * (p.packSize || it.pack || 1);
    else qty = n;
  }

  // confidence is computed here, from the recogniser and how complete the parse is
  let conf = opts.sttConfidence == null ? 0.9 : opts.sttConfidence;
  if (intent === "unknown") conf *= 0.45;
  const fuzzy = p.items.some((x) => x.score < 0.9) || (p.custScore && p.custScore < 0.9);
  if (fuzzy) conf *= 0.93;
  if (norm.split(" ").length < 2) conf *= 0.7;

  const out: ParsedAction = {
    intent,
    customer: { ids, unknown: p.unknown, area: p.area },
    items: p.items.map((x) => ({ id: x.id, qty: x.qty, replaced: !!x.replaced, heard: x.heard })),
    extras: p.extras.map((x) => ({ name: x.name, amount: x.amount, replaced: !!x.replaced })),
    unpriced: p.unpriced.map((x) => ({ name: x.name, qty: x.qty, unit: x.unit, label: x.label })),
    amount: p.amount,
    payment_type: p.payType,
    phone: p.phone,
    qty,
    packSize: p.packSize,
    corrected,
    confidence: Math.round(conf * 100) / 100,
    raw: String(raw),
    normalized: norm,
  };
  if (intent === "new_customer") out.name = extractName(norm);
  if (intent === "price") out.price = p.amount;
  if (intent === "call") out.scope = groupCallRequested(normalize(raw)) && !ids.length ? "due" : "one";
  return out;
}

const NAME_FILLER = new Set(["OPENKHATA", "into", "in", "to", "for", "of", "the", "a", "an", "he", "she", "they", "had", "has", "have", "is", "was", "please", "my", "his", "her", "name", "naam", "mera", "uska", "iska", "liya", "liye", "PAID", "udhaar", "naya", "nayi", "new", "khata", "account", "customer", "grahak", "BANADO", "ka", "ki", "ke", "ko", "ne", "hai", "ji", "bhi", "aur", "and", "add", "create", "open"]);
function extractName(norm: string) {
  // "naya khata ramesh verma 9876543210 gali 4" → words after khata; "add harsha into khata" → before it
  const w = norm.split(" ");
  const k = w.findIndex((x) => ["khata", "account", "customer", "grahak"].includes(x));
  const pick = (from: number, to: number) => {
    const name: string[] = [];
    for (let i = from; i < to; i++) {
      if (/^\d/.test(w[i]) || ["gali", "station", "bazaar", "mandir", "masjid", "bus", "phone", "number"].includes(w[i]) || UNITS[w[i]] !== undefined) break;
      if (!STOP.has(w[i]) && !NAME_FILLER.has(w[i]) && w[i] === w[i].toLowerCase() && /^[a-z]+$/.test(w[i])) name.push(cap(w[i]));
    }
    return name.slice(0, 3).join(" ");
  };
  return pick(k + 1, w.length) || (k > 0 ? pick(0, k) : "") || null;
}

/* ------------------------------------------------------------------------
   Short answers during a conversation
   ------------------------------------------------------------------------ */
export function answer(raw: string, lang?: string) {
  const t = normalize(raw, lang);
  if (/\bCORRECT\b/.test(t) && t.replace(/\bCORRECT\b/, "").trim().split(" ").length > 1) return { kind: "correction", text: raw };
  if (/\b(haan|han|ha|haa|ji haan|ji|yes|yeah|sahi|theek|thik|ok|okay|bilkul|kar do|KARDO|LIKHO|save|pakka|haanji|hanji)\b/.test(t) && !/\b(nahi|nahin|na|no|mat)\b/.test(t)) return { kind: "yes" };
  if (/\b(nahi|nahin|nai|na|no|mat|CANCEL|cancel|ruko|stop|CORRECT)\b/.test(t)) return { kind: "no" };
  if (/\budhaar|udhar|credit|LIKHO\b/.test(t)) return { kind: "udhaar" };
  if (/\bcash|nakad|nagad\b/.test(t)) return { kind: "cash" };
  if (/\bupi|gpay|phonepe|paytm|online\b/.test(t)) return { kind: "upi" };
  if (/\b(PAID|mile|mila|jama|wapas)\b/.test(t)) return { kind: "payment" };
  return { kind: "other", text: raw, norm: t };
}


export function resolveSpokenCustomer(name: string | null, area: string | null, customers: Customer[]) {
  if (!name) return { ids: [], unknown: null, score: 1 };
  const tokens = normalize(name).split(" ").filter(Boolean);
  const direct = customers.filter((c) => [c.name, ...c.aliases].some((alias) => normalize(alias) === normalize(name)));
  const result = direct.length ? { matches: direct.map((c) => c.id), score: 1 } : findCustomers(tokens, customers, new Set());
  const ids = area ? result.matches.filter((id) => normalize(customers.find((c) => c.id === id)!.area) === normalize(area))
    : result.matches;
  return { ids, unknown: ids.length ? null : name, score: ids.length ? Math.min(1, result.score) : 1 };
}

export function resolveSpokenItem(name: string, items: Item[]) {
  const term = normalize(name);
  const exact = items.filter((item) => [item.name, item.slug, ...item.aliases].some((alias) => normalize(alias) === term));
  if (exact.length === 1) return { item: exact[0], score: 1 };
  if (exact.length > 1) return null;
  const tokens = term.split(" ").filter(Boolean);
  const results = findItems(tokens, items).found;
  const best = results.sort((a, b) => b.score - a.score || (b.end - b.at) - (a.end - a.at))[0];
  return best ? { item: items.find((item) => item.id === best.id)!, score: best.score } : null;
}
