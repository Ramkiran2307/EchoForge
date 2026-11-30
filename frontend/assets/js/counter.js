/* ==========================================================================
   KathAI Counter — screens + the voice loop
   Hold mic (or Space) → live transcript → understand → ask only what's
   missing → read back "Sahi hai?" → Haan saves (chime + voice clip) /
   Nahi cancels. Nothing is saved without confirmation.
   ========================================================================== */
(() => {
  "use strict";
  const K = window.KathAI, D = K.data, N = K.nlu, VO = K.voice, API = K.api;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const m = D.money;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = D.store;
  let S = store.load();
  /* Bolne ki bhasha: Hinglish (default) · Hindi (Hindi recognition) · English (English recognition + English replies)
     · Telugu (Telugu recognition + Telugu replies in Telugu script).
     Spoken lines are fixed templates written in code, never AI-translated, so names and amounts cannot change. */
  const voiceOf = (st) => (st.reply === "telugu" || st.lang === "te-IN" ? "telugu" : st.reply === "english" ? "english" : st.lang === "hi-IN" ? "hindi" : "hinglish");
  const VOICE_SETTINGS = {
    hinglish: { lang: "en-IN", reply: "hinglish" }, hindi: { lang: "hi-IN", reply: "hindi" },
    english: { lang: "en-IN", reply: "english" }, telugu: { lang: "te-IN", reply: "telugu" },
  };
  const EN = () => S.settings.reply === "english";
  const TE = () => S.settings.reply === "telugu";
  /** Hindi chosen: replies and screen text in Hindi script (देवनागरी). Older shops saved Hindi as lang hi-IN + reply hinglish. */
  const HI = () => !EN() && !TE() && (S.settings.reply === "hindi" || S.settings.lang === "hi-IN");
  /** Reply language for shared helpers: "hinglish" | "english" | "telugu". */
  const RL = () => (TE() ? "telugu" : EN() ? "english" : HI() ? "hindi" : "hinglish");
  /* A line without a Telugu version falls back to English, which most Telugu shopkeepers read more easily than Hinglish. */
  const T = (hinglish, english, telugu, hindi) => (TE() ? telugu ?? english : EN() ? english : HI() ? hindi ?? hinglish : hinglish);
  /* Sarvam listens in the shop's language; Hinglish and English are auto-detected. */
  const sttLang = () => (["hi-IN", "te-IN"].includes(S.settings.lang) ? S.settings.lang : "unknown");
  /* The voice follows the script of the line itself, so an English fallback line is not read in a Telugu voice. */
  const ttsLang = (text) => (/[\u0C00-\u0C7F]/.test(text) ? "te-IN" : EN() || TE() ? "en-IN" : "hi-IN");
  const EN_LINES = {
    "Theek hai, ruk gaye.": "Okay, stopped.",
    "Theek hai.": "Okay.",
    "Theek hai, cancel.": "Okay, cancelled.",
    "Theek hai, nahi likha.": "Okay, I haven't saved it.",
    "Theek hai, nahi likha. Kuch save nahi hua.": "Okay, nothing was saved.",
    "Kuch gadbad hui. Phir se boliye.": "Something went wrong. Please say it again.",
    "Kuch gadbad hui.": "Something went wrong.",
    "Voice entry abhi process nahi hui.": "Couldn't process that voice entry right now.",
    "Samajh nahi aaya. Button dabaiye ya phir boliye.": "Sorry, I didn't get that. Tap a button or say it again.",
    "Thoda shor hai, ek baar phir boliye.": "It's a bit noisy. Please say it once more.",
    "Samajh nahi aaya. Thoda alag tareeke se boliye.": "Sorry, I didn't understand. Please say it another way.",
    "Baad mein process hoga.": "Saved for later.",
    "Naam kya hai?": "What's the name?",
    "Cash ya udhaar?": "Cash or credit?",
    "Kitne rupaye?": "How many rupees?",
    "Kiske khate mein likhoon?": "Whose account should I add this to?",
    "Abhi kisi ko call nahi karni.": "No one needs a call right now.",
    "Abhi call ka samay nahi.": "It's outside calling hours right now.",
    "Kuch suna nahi": "Didn't hear anything",
    "Jawab sun rahi hoon…": "Listening for your answer…",
  };
  const TE_LINES = {
    "Theek hai, ruk gaye.": "సరే, ఆపేశాను.",
    "Theek hai.": "సరే.",
    "Theek hai, cancel.": "సరే, రద్దు చేశాను.",
    "Theek hai, nahi likha.": "సరే, రాయలేదు.",
    "Theek hai, nahi likha. Kuch save nahi hua.": "సరే, ఏమీ సేవ్ కాలేదు.",
    "Kuch gadbad hui. Phir se boliye.": "ఏదో పొరపాటు జరిగింది. మళ్ళీ చెప్పండి.",
    "Kuch gadbad hui.": "ఏదో పొరపాటు జరిగింది.",
    "Voice entry abhi process nahi hui.": "ఈ వాయిస్ ఎంట్రీ ఇప్పుడు ప్రాసెస్ కాలేదు.",
    "Samajh nahi aaya. Button dabaiye ya phir boliye.": "అర్థం కాలేదు. బటన్ నొక్కండి లేదా మళ్ళీ చెప్పండి.",
    "Thoda shor hai, ek baar phir boliye.": "కొంచెం శబ్దం ఉంది, ఇంకోసారి చెప్పండి.",
    "Samajh nahi aaya. Thoda alag tareeke se boliye.": "అర్థం కాలేదు. ఇంకో విధంగా చెప్పండి.",
    "Baad mein process hoga.": "తర్వాత ప్రాసెస్ అవుతుంది.",
    "Naam kya hai?": "పేరు ఏమిటి?",
    "Cash ya udhaar?": "క్యాష్ లేదా అప్పు?",
    "Kitne rupaye?": "ఎన్ని రూపాయలు?",
    "Kiske khate mein likhoon?": "ఎవరి ఖాతాలో రాయాలి?",
    "Abhi kisi ko call nahi karni.": "ఇప్పుడు ఎవరికీ కాల్ చేయనవసరం లేదు.",
    "Abhi call ka samay nahi.": "ఇప్పుడు కాల్ చేసే సమయం కాదు.",
    "Kuch suna nahi": "ఏమీ వినిపించలేదు",
    "Jawab sun rahi hoon…": "మీ జవాబు వింటున్నాను…",
  };
  const HI_LINES = {
    "Theek hai, ruk gaye.": "ठीक है, रुक गए।", "Theek hai.": "ठीक है।", "Theek hai, cancel.": "ठीक है, रद्द कर दिया।",
    "Theek hai, nahi likha.": "ठीक है, नहीं लिखा।", "Theek hai, nahi likha. Kuch save nahi hua.": "ठीक है, नहीं लिखा। कुछ सेव नहीं हुआ।",
    "Kuch gadbad hui. Phir se boliye.": "कुछ गड़बड़ हुई। फिर से बोलिए।", "Kuch gadbad hui.": "कुछ गड़बड़ हुई।",
    "Voice entry abhi process nahi hui.": "वॉइस एंट्री अभी प्रोसेस नहीं हुई।",
    "Samajh nahi aaya. Button dabaiye ya phir boliye.": "समझ नहीं आया। बटन दबाइए या फिर बोलिए।",
    "Thoda shor hai, ek baar phir boliye.": "थोड़ा शोर है, एक बार फिर बोलिए।", "Samajh nahi aaya. Thoda alag tareeke se boliye.": "समझ नहीं आया। थोड़ा अलग तरीके से बोलिए।", "Baad mein process hoga.": "बाद में प्रोसेस होगा।",
    "Naam kya hai?": "नाम क्या है?", "Cash ya udhaar?": "नकद या उधार?", "Kitne rupaye?": "कितने रुपये?",
    "Kiske khate mein likhoon?": "किसके खाते में लिखूँ?", "Abhi kisi ko call nahi karni.": "अभी किसी को कॉल नहीं करनी।",
    "Abhi call ka samay nahi.": "अभी कॉल का समय नहीं।", "Kuch suna nahi": "कुछ सुना नहीं", "Jawab sun rahi hoon…": "जवाब सुन रही हूँ…",
  };
  const L = (line) => (HI() ? HI_LINES[line] : TE() ? TE_LINES[line] || EN_LINES[line] : EN() && EN_LINES[line]) || line;

  /* Screen text in the chosen language. Hinglish is the key; [English, Telugu, Hindi]. */
  const UI_TEXT = {"+ Number":["+ Number","+ నంబర్","+ नंबर"],"Save":["Save","సేవ్","सेव"],"Har rupaye ka hisaab":["Every rupee, accounted for","ప్రతి రూపాయి లెక్క","हर रुपये का हिसाब"],"Kya bacha, kya bika":["What's left, what sold","ఏం మిగిలింది, ఏం అమ్ముడైంది","क्या बचा, क्या बिका"],"Aapki dukaan ka report card":["Your shop's report card","మీ దుకాణం రిపోర్ట్ కార్డ్","आपकी दुकान का रिपोर्ट कार्ड"],"Dukaan aur awaaz":["Shop and voice","దుకాణం మరియు వాయిస్","दुकान और आवाज़"],"Naam ya gali dhoondhiye…":["Search name or street…","పేరు లేదా వీధి వెతకండి…","नाम या गली ढूँढिए…"],"Baaki":["Due","బాకీ","बाकी"],"Din":["Days","రోజులు","दिन"],"Naam":["Name","పేరు","नाम"],"+ Naya khata (bol kar)":["+ New account (by voice)","+ కొత్త ఖాతా (మాట్లాడి)","+ नया खाता (बोलकर)"],"Abhi koi khata nahi hai.":["No accounts yet.","ఇంకా ఖాతాలు లేవు.","अभी कोई खाता नहीं है।"],"Koi nahi mila.":["No one found.","ఎవరూ దొరకలేదు.","कोई नहीं मिला।"],"Abhi koi entry nahi.":["No entries yet.","ఇంకా ఎంట్రీలు లేవు.","अभी कोई एंट्री नहीं।"],"AI call ki permission":["AI call permission","AI కాల్ అనుమతి","AI कॉल की अनुमति"],"WhatsApp ki permission":["WhatsApp permission","WhatsApp అనుమతి","WhatsApp की अनुमति"],"Galat number":["Wrong number","తప్పు నంబర్","गलत नंबर"],"Vivaad":["Disputed","వివాదం","विवाद"],"Stock ki keemat":["Stock value","స్టాక్ విలువ","स्टॉक की कीमत"],"Kharid daam par":["At purchase price","కొనుగోలు ధర వద్ద","खरीद दाम पर"],"Kam stock":["Low stock","తక్కువ స్టాక్","कम स्टॉक"],"4 din se kam bacha":["Under 4 days left","4 రోజుల కంటే తక్కువ మిగిలింది","4 दिन से कम बचा"],"Bechne vs kharid daam":["Selling vs buying price","అమ్మకం vs కొనుగోలు ధర","बेचने बनाम खरीद दाम"],"Sab":["All","అన్నీ","सब"],"Bechna":["Sell","అమ్మకం","बेचना"],"Kharid":["Buy","కొనుగోలు","खरीद"],"Roz":["Per day","రోజుకు","रोज़"],"Kitne din":["Days left","ఎన్ని రోజులు","कितने दिन"],"12 din ke liye":["For 12 days","12 రోజులకు","12 दिन के लिए"],"Koi call nahi chal rahi":["No call in progress","ఏ కాల్ జరగడం లేదు","कोई कॉल नहीं चल रही"],"Customer ka jawab (simulate):":["Customer's reply (simulate):","కస్టమర్ సమాధానం (simulate):","ग्राहक का जवाब (सिमुलेट):"],"Date dega":["Will give a date","తేదీ చెబుతారు","तारीख देगा"],"Thoda abhi":["Part now","కొంచెం ఇప్పుడు","थोड़ा अभी"],"Nahi de sakta":["Can't pay","ఇవ్వలేను","नहीं दे सकता"],"Call mat karo":["Don't call","కాల్ చేయవద్దు","कॉल मत करो"],"Abhi koi call nahi hui.":["No calls yet.","ఇంకా కాల్స్ లేవు.","अभी कोई कॉल नहीं हुई।"],"Bank ke saath share karo":["Share with bank","బ్యాంక్‌తో షేర్ చేయండి","बैंक के साथ शेयर करो"],"Score ka hisaab · code se, AI se nahi":["How the score is worked out · by code, not AI","స్కోర్ లెక్క · కోడ్‌తో, AI తో కాదు","स्कोर का हिसाब · कोड से, AI से नहीं"],"Bikri ki niyamitata":["Sales consistency","అమ్మకాల క్రమబద్ధత","बिक्री की नियमितता"],"Roz ka hisaab":["Daily records","రోజువారీ లెక్క","रोज़ का हिसाब"],"Udhaar wapsi":["Credit recovery","అప్పు వసూలు","उधार वापसी"],"Stock ki sehat":["Stock health","స్టాక్ ఆరోగ్యం","स्टॉक की सेहत"],"Late payers ka risk":["Late-payer risk","ఆలస్య చెల్లింపుదారుల ప్రమాదం","देर से चुकाने वालों का जोखिम"],"40 din ki bikri":["40-day sales","40 రోజుల అమ్మకాలు","40 दिन की बिक्री"],"Kul entries":["Total entries","మొత్తం ఎంట్రీలు","कुल एंट्री"],"Roz ki bikri · 40 din":["Daily sales · 40 days","రోజువారీ అమ్మకాలు · 40 రోజులు","रोज़ की बिक्री · 40 दिन"],"Yeh card sirf tab bank tak jaata hai jab aap share karein. Customer ke phone number kabhi nahi dikhte.":["This card reaches a bank only when you share it. Customers' phone numbers are never shown.","మీరు షేర్ చేసినప్పుడే ఈ కార్డ్ బ్యాంక్‌కు వెళ్తుంది. కస్టమర్ల ఫోన్ నంబర్లు ఎప్పుడూ కనిపించవు.","यह कार्ड तभी बैंक तक जाता है जब आप शेयर करें। ग्राहकों के फ़ोन नंबर कभी नहीं दिखते।"],"Print/PDF view khul raha hai — yahi bank ko jayega.":["Opening the print/PDF view — this is what the bank sees.","ప్రింట్/PDF వ్యూ తెరుచుకుంటోంది — బ్యాంక్‌కు ఇదే వెళ్తుంది.","प्रिंट/PDF व्यू खुल रहा है — यही बैंक को जाएगा।"],"Dukaan":["Shop","దుకాణం","दुकान"],"Receipts aur Lending Passport par yahi naam dikhega.":["This name appears on receipts and the Lending Passport.","రసీదులు మరియు లెండింగ్ పాస్‌పోర్ట్‌లో ఈ పేరు కనిపిస్తుంది.","रसीदों और लेंडिंग पासपोर्ट पर यही नाम दिखेगा।"],"Dukaan ka naam":["Shop name","దుకాణం పేరు","दुकान का नाम"],"Malik ka naam":["Owner's name","యజమాని పేరు","मालिक का नाम"],"Gali / area":["Street / area","వీధి / ప్రాంతం","गली / इलाका"],"UPI links isi ID se bante hain (simulated).":["UPI links are made with this ID (simulated).","UPI లింకులు ఈ ID తో తయారవుతాయి (simulated).","UPI लिंक इसी ID से बनते हैं (सिमुलेटेड)।"],"Awaaz":["Voice","వాయిస్","आवाज़"],"Bolne aur sunne ki settings.":["Speaking and listening settings.","మాట్లాడటం మరియు వినడం సెట్టింగ్స్.","बोलने और सुनने की सेटिंग्स।"],"Bolne ki bhasha":["Speaking language","మాట్లాడే భాష","बोलने की भाषा"],"Sabhi mein same item naam samjhe jaate hain. English ya Telugu chunne par KathAI usi bhasha mein jawab deta hai.":["Item names are understood in every language. KathAI replies in the language you choose.","అన్ని భాషల్లో వస్తువుల పేర్లు అర్థమవుతాయి. మీరు ఎంచుకున్న భాషలోనే KathAI సమాధానం ఇస్తుంది.","सभी भाषाओं में आइटम के नाम समझे जाते हैं। KathAI आपकी चुनी भाषा में जवाब देता है।"],"Jawab bol kar sunao":["Speak replies aloud","సమాధానాలు చదివి వినిపించు","जवाब बोलकर सुनाओ"],"Bolne ki speed":["Speaking speed","మాట్లాడే వేగం","बोलने की गति"],"Chup rehne par ruk jao":["Stop listening after silence","నిశ్శబ్దం తర్వాత ఆపు","चुप रहने पर रुक जाओ"],"Save hone par chime":["Chime when saved","సేవ్ అయినప్పుడు శబ్దం","सेव होने पर आवाज़"],"Hamesha vinamra, kabhi dhamki nahi.":["Always polite, never threatening.","ఎప్పుడూ మర్యాదగా, బెదిరింపు లేకుండా.","हमेशा विनम्र, कभी धमकी नहीं।"],"Call ka samay":["Calling hours","కాల్ సమయం","कॉल का समय"],"Har customer ko max":["Max per customer","ప్రతి కస్టమర్‌కు గరిష్ఠం","हर ग्राहक को अधिकतम"],"Abhi simulated. Asli APIs baad mein plug hongi.":["Simulated for now. Real APIs plug in later.","ప్రస్తుతం simulated. అసలు APIలు తర్వాత కలుపుతాం.","अभी सिमुलेटेड। असली API बाद में जुड़ेंगी।"],"20 items, 8 customers, 40 din ka data wapas aa jayega.":["Brings back 20 items, 8 customers and 40 days of data.","20 వస్తువులు, 8 కస్టమర్లు, 40 రోజుల డేటా తిరిగి వస్తుంది.","20 आइटम, 8 ग्राहक, 40 दिन का डेटा वापस आ जाएगा।"],"Pakka? Dobara dabaiye":["Sure? Tap again","ఖచ్చితమా? మళ్ళీ నొక్కండి","पक्का? दोबारा दबाइए"],"Mic band hai":["Mic is off","మైక్ ఆఫ్‌లో ఉంది","माइक बंद है"],"Browser mein microphone allow kijiye, ya neeche likh kar entry kijiye.":["Allow the microphone in your browser, or type the entry below.","బ్రౌజర్‌లో మైక్రోఫోన్‌ను అనుమతించండి, లేదా కింద టైప్ చేయండి.","ब्राउज़र में माइक्रोफ़ोन की अनुमति दीजिए, या नीचे लिखकर एंट्री कीजिए।"],"Samajh nahi aaya":["Didn't understand","అర్థం కాలేదు","समझ नहीं आया"],"Haan / Nahi ya option ka naam likhiye.":["Type yes / no or the option's name.","అవును / కాదు లేదా ఆప్షన్ పేరు టైప్ చేయండి.","हाँ / नहीं या विकल्प का नाम लिखिए।"],"Bol rahe hain… chup hone par ruk jayega":["Listening… stops when you go quiet","వింటున్నాను… మీరు ఆగితే ఆగిపోతుంది","सुन रहे हैं… चुप होने पर रुक जाएगा"],"Is browser mein voice nahi chalti. Neeche likh kar entry kijiye (Chrome ya Edge mein voice chalegi).":["Voice doesn't work in this browser. Type the entry below (voice works in Chrome or Edge).","ఈ బ్రౌజర్‌లో వాయిస్ పనిచేయదు. కింద టైప్ చేయండి (Chrome లేదా Edge లో వాయిస్ పనిచేస్తుంది).","इस ब्राउज़र में आवाज़ नहीं चलती। नीचे लिखकर एंट्री कीजिए (Chrome या Edge में आवाज़ चलेगी)।"],"Udhaar bill":["Credit bill","అప్పు బిల్","उधार बिल"],"Cash bill":["Cash bill","నగదు బిల్","नकद बिल"],"UPI bill":["UPI bill","UPI బిల్","UPI बिल"],"Udhaar":["Credit","అప్పు","उधार"],"Stock in":["Stock in","స్టాక్ వచ్చింది","स्टॉक आया"],"Naya khata":["New account","కొత్త ఖాతా","नया खाता"]};
  const U = (s) => { const t = UI_TEXT[s]; return !t ? s : TE() ? t[1] : EN() ? t[0] : HI() ? t[2] : s; };
  const EN_BUTTONS = { Haan: "Yes", Nahi: "No", Udhaar: "Credit", "Paise mile": "Money received", "Baad mein": "Later" };
  const EN_LABELS = { Sawaal: "Question", "Kaun se?": "Which one?", "Sahi hai?": "Confirm", "Kya hua?": "What happened?", "Dobara check": "Double check", Naam: "Name", "Naya khata": "New account", "Naya khata?": "New account?" };
  const TE_BUTTONS = { Haan: "అవును", Nahi: "కాదు", Udhaar: "అప్పు", "Paise mile": "డబ్బు అందింది", "Baad mein": "తర్వాత" };
  const TE_LABELS = { Sawaal: "ప్రశ్న", "Kaun se?": "ఎవరు?", "Sahi hai?": "సరేనా?", "Kya hua?": "ఏమైంది?", "Dobara check": "మళ్ళీ చూడండి", Naam: "పేరు", "Naya khata": "కొత్త ఖాతా", "Naya khata?": "కొత్త ఖాతా?" };
  const HI_BUTTONS = { Haan: "हाँ", Nahi: "नहीं", Udhaar: "उधार", "Paise mile": "पैसे मिले", Credit: "उधार", "Baad mein": "बाद में" };
  const HI_LABELS = { Sawaal: "सवाल", "Kaun se?": "कौन से?", "Sahi hai?": "सही है?", "Kya hua?": "क्या हुआ?", "Dobara check": "दोबारा जाँच", Naam: "नाम", "Naya khata": "नया खाता", "Naya khata?": "नया खाता?", Payment: "भुगतान", Amount: "रकम", Permission: "अनुमति", "Late payer": "देर से चुकाने वाले", "AI call": "AI कॉल", "AI calls": "AI कॉल" };
  const button = (label) => (HI() ? HI_BUTTONS[label] : TE() ? TE_BUTTONS[label] || EN_BUTTONS[label] : EN() && EN_BUTTONS[label]) || label;
  const AU = K.auth;
  const demoProfile = !AU.isDemo() && AU.session();
  if (demoProfile?.shop && S.store.account !== demoProfile.user.id) {
    const { name, owner, area, lang } = demoProfile.shop;
    Object.assign(S.store, { name, owner, area: area || S.store.area, account: demoProfile.user.id });
    Object.assign(S.settings, VOICE_SETTINGS[{ "hi-IN": "hindi", "en-IN": "english", "te-IN": "telugu" }[lang] || "hinglish"]);
    store.save();
  } else if (!demoProfile && S.store.account) {
    const { name, owner, area } = D.seed().store;
    Object.assign(S.store, { name, owner, area });
    delete S.store.account; store.save();
  }
  const queueKey = (id = S.shopId) => "kathai-offline-" + id;
  function getQueue(id) {
    try { return JSON.parse(localStorage.getItem(queueKey(id)) || "[]"); } catch { return []; }
  }
  function saveQueue() {
    if (S.shopId) localStorage.setItem(queueKey(), JSON.stringify(S.queue));
    else store.save();
  }
  async function refreshRemote() {
    const user = API.user;
    if (!user) return;
    const next = await API.state();
    if (user !== API.user) return;
    if (S.shopId === next.shopId && S.revision > next.revision) return;
    S = { ...next, queue: getQueue(next.shopId) };
    sideInfo(); soundIcon(); render();
  }
  function apiError(error) { toast("Shop server", error.message || "Try again.", "warn"); }
  async function syncAfterSave() { try { await refreshRemote(); } catch (error) { apiError(error); } }
  function callingNow() {
    if (API.DEMO_MODE) return D.inCallWindow(S);
    const hour = Number(new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format());
    return hour >= S.settings.callStart && hour < S.settings.callEnd;
  }
  const item = (id) => S.items.find((x) => x.id === id);
  const cust = (id) => S.customers.find((x) => x.id === id);
  const initials = (n) => n.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  /** Bill total in code: catalog lines (qty × shop price) + amount lines ("₹100 ka namak"). */
  const saleTotal = (act) => D.round2(D.billTotal(act.items.map((l) => ({ qty: l.qty, price: item(l.id).sell }))) + (act.extras || []).reduce((s, x) => s + x.amount, 0));
  const shortItem = (it) => it.name.replace(/ \d+(\.\d+)?(kg|g|L|ml)$/i, "").replace(/ \d+(kg|g|ml|L)$/i, "");
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
  const fmtDay = (ts) => { const d = D.daysAgo(ts); return d === 0 ? "Aaj" : d === 1 ? "Kal" : new Date(ts).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }); };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const AVC = ["#f6d9cf|#a82a14", "#d6e5d3|#2f6b3f", "#f6e5bb|#8a5c00", "#e3e0d8|#282828"];
  const avStyle = (id) => { const [b, f] = AVC[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % AVC.length].split("|"); return `background:${b};color:${f}`; };

  const view = $("#view"), main = $("#main");

  /* ========================================================================
     Toasts
     ======================================================================== */
  // The browser has no Telugu voice (common on Windows): replies stay on screen; Sarvam speaks Telugu after login.
  window.addEventListener("kathai:no-voice", () => toast("Telugu voice not available here",
    API.DEMO_MODE ? "This browser has no Telugu voice, so replies are shown on screen. Log in to hear KathAI speak Telugu (Sarvam)."
                  : "Replies are shown on screen. Check your internet: Telugu speech comes from Sarvam.", "warn"));
  function toast(title, text, kind = "ok") {
    const ic = kind === "wa" ? `<span class="wa-ic"><svg width="15" height="15"><use href="#i-wa"/></svg></span>` : `<span class="ic" style="${kind === "warn" ? "background:var(--sindoor)" : ""}"><svg width="14" height="14"><use href="#${kind === "warn" ? "i-x" : "i-check"}"/></svg></span>`;
    const t = document.createElement("div");
    t.className = "toast";
    t.innerHTML = `${ic}<div><b>${esc(title)}</b>${esc(text)}</div>`;
    $("#toasts").appendChild(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, 4200);
  }

  /* ========================================================================
     Shared bits
     ======================================================================== */
  function describe(e) {
    if (e.voided) return { ...describeEntry(e), tag: T("Hata di", "Removed", "తీసేశారు", "हटा दी"), sign: "" };
    return describeEntry(e);
  }
  function describeEntry(e) {
    const c = e.customerId ? cust(e.customerId) : null;
    const lines = (e.items || []).map((l) => { const it = l.id && item(l.id); return it ? `${l.qty} ${shortItem(it)}` : l.name ? `${m(l.price)} ${l.name}` : ""; }).filter(Boolean).join(", ");
    switch (e.type) {
      case "sale": return { tag: e.payType === "udhaar" ? U("Udhaar bill") : e.payType === "upi" ? U("UPI bill") : U("Cash bill"), txt: `${c ? `<b>${esc(c.short)}</b> · ` : ""}${esc(lines)}`, amt: e.amount, sign: e.payType === "udhaar" ? "+" : "", say: e.text || `${c ? c.short + ", " : ""}${lines}, ${e.payType}` };
      case "udhaar": return { tag: U("Udhaar"), txt: `<b>${esc(c ? c.short : "?")}</b> · ${esc(e.text || "udhaar")}`, amt: e.amount, sign: "+", say: e.text || `${c && c.short} ko ${e.amount} udhaar` };
      case "payment": return { tag: "Payment", txt: `<b>${esc(c ? c.short : "?")}</b>${T(" ne diye", " paid", " చెల్లించారు", " ने दिए")}`, amt: e.amount, sign: "−", say: e.text || `${c && c.short} ne ${e.amount} diye` };
      case "stock": return { tag: U("Stock in"), txt: esc(`${lines} ${T("aaya", "received", "వచ్చింది", "आया")}`), amt: e.amount, sign: "", say: e.text || `${lines} aaya` };
      case "price": { const it = item(e.items[0].id); return { tag: "Price", txt: esc(`${it ? shortItem(it) : ""}: ${m(e.old)} → ${m(e.items[0].price)}`), amt: null, say: e.text }; }
      case "customer": return { tag: U("Naya khata"), txt: `<b>${esc(c ? c.name : "")}</b>`, amt: null, say: e.text || `Naya khata ${c && c.name}` };
    }
    return { tag: e.type, txt: "", amt: e.amount, say: e.text };
  }
  async function playEntry(btn, e) {
    $$(".play.is-on").forEach((b) => b.classList.remove("is-on"));
    btn.classList.add("is-on");
    try {
      if (!API.DEMO_MODE && e.clipId) {
        const { url } = await API.clip(e.clipId);
        if (await VO.play(url)) return;
      }
      if (API.DEMO_MODE) await VO.replay(e.clipId, describe(e).say);
      else await say(describe(e).say, true);
    } catch (error) { apiError(error); }
    finally { btn.classList.remove("is-on"); }
  }
  function bindPlays(root) {
    $$("[data-play]", root).forEach((b) => b.addEventListener("click", () => { const e = S.ledger.find((x) => x.id === b.dataset.play); if (e) playEntry(b, e); }));
    $$("[data-undo]", root).forEach((b) => b.addEventListener("click", () => armUndo(b)));
  }
  /* ---- "Galat entry": remove a wrong entry. It stays in the history, crossed out; totals skip it. ---- */
  const undoBtn = (e) => (e.voided || e.type === "customer" ? "<span></span>" : `<button class="undo" type="button" data-undo="${e.id}" title="${esc(T("Galat entry? Hatao", "Wrong entry? Remove it", "తప్పు ఎంట్రీ? తీసేయండి", "गलत एंट्री? हटाओ"))}">${esc(T("Galat", "Wrong", "తప్పు", "गलत"))}</button>`);
  function armUndo(b) {
    if (!b.classList.contains("armed")) {
      b.classList.add("armed"); b.textContent = T("Pakka?", "Sure?", "ఖచ్చితమా?", "पक्का?");
      setTimeout(() => { if (b.isConnected && b.classList.contains("armed")) { b.classList.remove("armed"); b.textContent = T("Galat", "Wrong", "తప్పు", "गलत"); } }, 4000);
      return;
    }
    b.disabled = true;
    removeEntryById(b.dataset.undo).catch((error) => { apiError(error); b.disabled = false; });
  }
  async function removeEntryById(id) {
    const before = S.ledger.find((x) => x.id === id);
    if (!before) return null;
    if (API.DEMO_MODE) { if (!D.voidEntry(S, id)) return null; store.save(); }
    else { await API.removeEntry(id, S.revision); await syncAfterSave(); }
    const c = before.customerId ? cust(before.customerId) : null;
    const msg = c ? T(`Entry hata di. ${c.short} ka baaki ab ${m(D.balance(S, c.id))}.`, `Entry removed. ${c.short} now owes ${m(D.balance(S, c.id))}.`, `ఎంట్రీ తీసేశాను. ${c.short} బాకీ ఇప్పుడు ${m(D.balance(S, c.id))}.`, `एंट्री हटा दी। ${c.short} का बाकी अब ${m(D.balance(S, c.id))}।`)
      : T("Entry hata di.", "Entry removed.", "ఎంట్రీ తీసేశాను.", "एंट्री हटा दी।");
    toast(T("Galat entry hata di", "Wrong entry removed", "తప్పు ఎంట్రీ తీసేశాను", "गलत एंट्री हटा दी"), msg);
    refresh();
    return msg;
  }
  const yesNo = [{ label: "Haan", value: "yes", cls: "yes" }, { label: "Nahi", value: "no", cls: "no" }];
  /* ---------- Add stock prototype (frontend only: the photo never leaves this device) ---------- */
  let camStream = null;
  const stopCam = () => { if (camStream) { camStream.getTracks().forEach((t) => t.stop()); camStream = null; } };
  const setStockPhoto = (blob) => { if (ui.stockPhoto) URL.revokeObjectURL(ui.stockPhoto); ui.stockPhoto = blob ? URL.createObjectURL(blob) : null; };
  function addStockCard() {
    const t = (h, e, te, hi) => esc(T(h, e, te, hi));
    const opt = (k, icon, label) => `<button class="as-opt" data-stock="${k}" type="button"><span class="as-opt__i" aria-hidden="true">${icon}</span><span>${label}</span></button>`;
    return `<section class="add-stock" aria-labelledby="asTitle">
      <div class="add-stock__h"><span class="label" id="asTitle">${t("Stock jodiye · 4 tarike", "Add stock · 4 ways", "స్టాక్ జోడించండి · 4 మార్గాలు", "स्टॉक जोड़िए · 4 तरीके")}</span><span class="as-badge">Prototype</span></div>
      <p class="add-stock__p">${t("Bill ya shelf ki photo lijiye, ya bol kar / likh kar bataiye kya maal aaya.", "Take a photo of the bill or shelf, or say / type what stock came in.", "బిల్ లేదా షెల్ఫ్ ఫోటో తీయండి, లేదా వచ్చిన సరుకు చెప్పండి / టైప్ చేయండి.", "बिल या शेल्फ़ की फ़ोटो लीजिए, या बोलकर / लिखकर बताइए क्या माल आया।")}</p>
      <div class="add-stock__opts">
        ${opt("camera", "◉", t("Camera kholo", "Open camera", "కెమెరా తెరవండి", "कैमरा खोलो"))}
        ${opt("upload", "⇧", t("Photo upload", "Upload photo", "ఫోటో అప్‌లోడ్", "फ़ोटो अपलोड"))}
        ${opt("voice", "●", t("Bol kar", "Speak", "మాట్లాడి", "बोलकर"))}
        ${opt("type", "⌨", t("Likh kar", "Type", "టైప్ చేసి", "लिखकर"))}
      </div>
      <input type="file" accept="image/*" capture="environment" hidden data-stock-file>
      <input type="file" accept="image/*" hidden data-stock-upload>
      ${ui.stockCam ? `<div class="as-cam"><video autoplay playsinline muted aria-label="${t("Camera", "Camera", "కెమెరా", "कैमरा")}"></video>
        <div class="as-row"><button class="bx bx--red" data-cam-shot type="button"><span>${t("Photo lo", "Take photo", "ఫోటో తీయండి", "फ़ोटो लो")}</span></button><button class="bx" data-cam-close type="button"><span>${t("Band karo", "Close", "మూసివేయండి", "बंद करो")}</span></button></div></div>` : ""}
      ${ui.stockPhoto ? `<figure class="as-photo"><img src="${ui.stockPhoto}" alt="${t("Stock ki photo", "Stock photo", "స్టాక్ ఫోటో", "स्टॉक की फ़ोटो")}">
        <figcaption><span class="as-badge">${t("Jald aa raha hai", "Coming soon", "త్వరలో", "जल्द आ रहा है")}</span>
          <strong>${t("Photo se items apne aap padhna", "Reading items from the photo automatically", "ఫోటో నుండి వస్తువులను ఆటోమేటిక్‌గా చదవడం", "फ़ोटो से आइटम अपने आप पढ़ना")}</strong>
          <span>${t("Yeh prototype hai. Photo sirf is device par dikhti hai, kahin upload ya save nahi hoti. Abhi items bol kar ya likh kar jodiye.", "This is a prototype. The photo stays on this device only; it is not uploaded or saved. For now, add the items by speaking or typing.", "ఇది ప్రోటోటైప్. ఫోటో ఈ పరికరంలో మాత్రమే ఉంటుంది; ఎక్కడా అప్‌లోడ్ లేదా సేవ్ అవ్వదు. ప్రస్తుతానికి మాట్లాడి లేదా టైప్ చేసి జోడించండి.", "यह प्रोटोटाइप है। फ़ोटो सिर्फ़ इसी डिवाइस पर दिखती है, कहीं अपलोड या सेव नहीं होती। अभी आइटम बोलकर या लिखकर जोड़िए।")}</span>
          <span class="as-row"><button class="bx" data-stock="voice" type="button"><span>${t("Bol kar jodiye", "Add by speaking", "మాట్లాడి జోడించండి", "बोलकर जोड़िए")}</span></button><button class="bx" data-stock="type" type="button"><span>${t("Likh kar jodiye", "Add by typing", "టైప్ చేసి జోడించండి", "लिखकर जोड़िए")}</span></button><button class="bx" data-photo-clear type="button"><span>${t("Photo hatao", "Remove photo", "ఫోటో తీసేయండి", "फ़ोटो हटाओ")}</span></button></span>
        </figcaption></figure>` : ""}
    </section>`;
  }
  function mountAddStock(root) {
    const hint = () => T("Jaise: \"Parle-G paanch carton aaya, 48 ka carton\"", "e.g. \"Parle-G 5 cartons came, 48 per carton\"", "ఉదా: \"Parle-G 5 కార్టన్లు వచ్చాయి, కార్టన్‌కు 48\"", "जैसे: \"Parle-G पाँच कार्टन आया, 48 का कार्टन\"");
    const pick = (input) => input.addEventListener("change", () => { const f = input.files && input.files[0]; input.value = ""; if (!f) return; if (!/^image\//.test(f.type)) return toast(T("Photo chahiye", "Please choose a photo", "ఫోటో ఎంచుకోండి", "फ़ोटो चाहिए"), f.name, "warn"); stopCam(); ui.stockCam = false; setStockPhoto(f); render(); });
    const camInput = $("[data-stock-file]", root), upInput = $("[data-stock-upload]", root);
    if (camInput) pick(camInput); if (upInput) pick(upInput);
    $$("[data-stock]", root).forEach((b) => b.addEventListener("click", async () => {
      const k = b.dataset.stock;
      if (k === "upload") return upInput.click();
      if (k === "camera") {
        // live camera where the browser allows it; otherwise the phone's own camera via the file input
        if (!navigator.mediaDevices?.getUserMedia) return camInput.click();
        try { stopCam(); camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false }); ui.stockCam = true; render(); }
        catch (_) { stopCam(); camInput.click(); }
        return;
      }
      if (k === "voice") { toast(T("Boliye kya maal aaya", "Say what stock came in", "ఏ సరుకు వచ్చిందో చెప్పండి", "बोलिए क्या माल आया"), hint()); return begin(); }
      if (k === "type") { const i = $("#typeInput"); i.placeholder = hint().replace(/^[^:]+:\s*/, ""); i.focus(); $("#typeForm").classList.add("flash"); toast(T("Neeche likhiye", "Type below", "క్రింద టైప్ చేయండి", "नीचे लिखिए"), hint()); }
    }));
    const video = $(".as-cam video", root);
    if (video && camStream) { video.srcObject = camStream; video.play().catch(() => {}); }
    $("[data-cam-close]", root)?.addEventListener("click", () => { stopCam(); ui.stockCam = false; render(); });
    $("[data-cam-shot]", root)?.addEventListener("click", () => {
      if (!video || !video.videoWidth) return;
      const c = document.createElement("canvas"); c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext("2d").drawImage(video, 0, 0);
      c.toBlob((blob) => { stopCam(); ui.stockCam = false; if (blob) setStockPhoto(blob); render(); }, "image/jpeg", 0.85);
    });
    $("[data-photo-clear]", root)?.addEventListener("click", () => { setStockPhoto(null); render(); });
    // the camera switches off as soon as this page is left or closed
    cleanup.push({ disconnect: () => { if (current !== "stock" || !ui.stockCam) { stopCam(); if (current !== "stock") ui.stockCam = false; } } });
  }

  /* ---------- customer phone numbers (needed for AI calls and WhatsApp) ---------- */
  const fmtPhone = (p) => (p ? "+91 " + String(p).replace(/(\d{5})(\d{5})/, "$1 $2") : "");
  async function savePhone(c, phone) {
    if (API.DEMO_MODE) { c.phone = phone; c.flags = (c.flags || []).filter((f) => f !== "wrong"); store.save(); return true; }
    try { await API.setPhone(c.id, phone); await syncAfterSave(); return true; }
    catch (error) { apiError(error); return false; }
  }
  /** Ask once for a number; the shopkeeper can speak it, type it, or press "Baad mein". */
  async function askPhone(run, name) {
    const a = await ask(run, T(`${name} ka phone number?`, `What's ${name}'s phone number?`, `${name} ఫోన్ నంబర్ ఎంత?`, `${name} का फ़ोन नंबर?`), [{ label: "Baad mein", value: "skip", cls: "no" }], {
      k: "Phone",
      note: T("AI call aur WhatsApp ke liye. Bol kar ya likh kar bataiye.", "For AI calls and WhatsApp. Say it or type it.", "AI కాల్ మరియు WhatsApp కోసం. చెప్పండి లేదా టైప్ చేయండి.", "AI कॉल और WhatsApp के लिए। बोलकर या लिखकर बताइए।"),
      interpret: (t) => { const p = N.phoneIn(t); if (p) return { value: p }; return /baad|later|skip|nahi|nahin|\bno\b|తర్వాత|వద్దు|बाद|नहीं/i.test(t) ? { value: "skip" } : null; },
      field: {
        type: "tel", inputmode: "tel", autocomplete: "tel", maxlength: 16, placeholder: "98765 43210", label: T("Phone number", "Phone number", "ఫోన్ నంబర్", "फ़ोन नंबर"),
        error: [T("Number sahi nahi", "Not a valid number", "నంబర్ సరిగా లేదు", "नंबर सही नहीं"), T("10 ankon ka mobile number likhiye (6, 7, 8 ya 9 se shuru).", "Type a 10-digit mobile number starting with 6, 7, 8 or 9.", "6, 7, 8 లేదా 9 తో మొదలయ్యే 10 అంకెల నంబర్ టైప్ చేయండి.", "10 अंकों का मोबाइल नंबर लिखिए (6, 7, 8 या 9 से शुरू)।")],
      },
    });
    return a.value === "skip" ? null : a.value;
  }

  /* ========================================================================
     Chart — single series columns, today in accent, hover tooltip
     ======================================================================== */
  const tip = $("#tip");
  function columnChart(el, series, { key = "sales", height = 240 } = {}) {
    const draw = () => {
      const W = el.clientWidth, H = height, padL = 44, padB = 22, padT = 18;
      const max = Math.max(...series.map((r) => r[key]), 1);
      const step = max > 8000 ? 5000 : max > 4000 ? 2500 : 1000;
      const top = Math.ceil(max / step) * step;
      const iw = W - padL - 6, ih = H - padB - padT;
      const slot = iw / series.length, bw = Math.min(24, slot * 0.62), r = Math.min(4, bw / 2);
      const y = (v) => padT + ih - (v / top) * ih;
      const tk = (v) => (v >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + "K" : String(v));
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily sales, last ${series.length} days"><g class="grid">`;
      for (let v = 0; v <= top; v += step) s += `<line x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${padL - 8}" y="${y(v) + 3}" text-anchor="end">${tk(v)}</text>`;
      s += `</g>`;
      series.forEach((row, i) => {
        const v = row[key], x = padL + i * slot + (slot - bw) / 2, yy = y(v), h = padT + ih - yy;
        const last = i === series.length - 1;
        if (h > 0.5) s += `<path class="bar${last ? " today" : ""}" data-i="${i}" d="M${x} ${padT + ih}V${yy + r}Q${x} ${yy} ${x + r} ${yy}H${x + bw - r}Q${x + bw} ${yy} ${x + bw} ${yy + r}V${padT + ih}Z"/>`;
        if (last) s += `<text class="tick" x="${x + bw / 2}" y="${yy - 6}" text-anchor="middle" style="fill:var(--ink)">${m(v)}</text>`;
        s += `<rect class="hit" data-i="${i}" x="${padL + i * slot}" y="${padT}" width="${slot}" height="${ih}"/>`;
      });
      [0, Math.floor(series.length / 2), series.length - 1].forEach((i) => {
        const x = padL + i * slot + slot / 2;
        s += `<text class="tick" x="${x}" y="${H - 4}" text-anchor="middle">${i === series.length - 1 ? "AAJ" : new Date(series[i].date).toLocaleDateString("en-IN", { day: "numeric", month: "short" }).toUpperCase()}</text>`;
      });
      el.innerHTML = s + "</svg>";
      $$(".hit", el).forEach((h) => {
        h.addEventListener("pointerenter", (ev) => {
          const i = +h.dataset.i, row = series[i];
          $$(".bar", el).forEach((b) => b.classList.toggle("dim", +b.dataset.i !== i));
          tip.innerHTML = `${fmtDay(row.date)} · <b>${m(row.sales)}</b><br>Udhaar ${m(row.udhaar)} · Mila ${m(row.collected)}`;
          tip.classList.add("on");
        });
        h.addEventListener("pointermove", (ev) => { tip.style.left = ev.clientX + "px"; tip.style.top = ev.clientY + "px"; });
        h.addEventListener("pointerleave", () => { tip.classList.remove("on"); $$(".bar", el).forEach((b) => b.classList.remove("dim")); });
      });
    };
    draw();
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
    return ro;
  }

  /* ========================================================================
     VIEWS
     ======================================================================== */
  /* Flow chart — smooth area line for daily sales, today in sindoor */
  function flowChart(el, series, { height = 260 } = {}) {
    const draw = () => {
      const W = el.clientWidth, H = height, pl = 44, pr = 10, pt = 18, pb = 22;
      const max = Math.max(...series.map((r) => r.sales), 1);
      const step = max > 8000 ? 5000 : max > 4000 ? 2500 : 1000;
      const top = Math.ceil(max / step) * step;
      const iw = W - pl - pr, ih = H - pt - pb;
      const x = (i) => pl + (i / (series.length - 1)) * iw, y = (v) => pt + ih - (v / top) * ih;
      const P = series.map((r, i) => [x(i), y(r.sales)]);
      let d = `M${P[0][0]},${P[0][1]}`;
      for (let i = 0; i < P.length - 1; i++) {
        const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
        d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
      }
      const tk = (v) => (v >= 1000 ? (v / 1000) + "K" : String(v));
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily sales, last ${series.length} days"><defs><linearGradient id="flowFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#e03c1f" stop-opacity=".16"/><stop offset="1" stop-color="#e03c1f" stop-opacity="0"/></linearGradient></defs><g class="grid">`;
      for (let v = 0; v <= top; v += step) s += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${pl - 8}" y="${y(v) + 3}" text-anchor="end">${tk(v)}</text>`;
      s += `</g><path d="${d} L${x(series.length - 1)},${pt + ih} L${pl},${pt + ih}Z" fill="url(#flowFill)"/><path class="flow-line" d="${d}"/>`;
      const L = P[P.length - 1];
      s += `<circle cx="${L[0]}" cy="${L[1]}" r="5" fill="#e03c1f" stroke="#fff" stroke-width="2"/><text class="tick" x="${L[0] - 8}" y="${L[1] - 10}" text-anchor="end" style="fill:var(--ink)">${m(series[series.length - 1].sales)}</text>`;
      [0, Math.floor(series.length / 2), series.length - 1].forEach((i) => {
        s += `<text class="tick" x="${x(i)}" y="${H - 4}" text-anchor="${i === 0 ? "start" : i === series.length - 1 ? "end" : "middle"}">${i === series.length - 1 ? "TODAY" : new Date(series[i].date).toLocaleDateString("en-IN", { day: "numeric", month: "short" }).toUpperCase()}</text>`;
      });
      s += `<line class="flow-cross" id="fx" y1="${pt}" y2="${pt + ih}" opacity="0"/><circle id="fd" r="4" fill="#282828" stroke="#fff" stroke-width="2" opacity="0"/><rect id="fh" x="${pl}" y="${pt}" width="${iw}" height="${ih}" fill="transparent"/></svg>`;
      el.innerHTML = s;
      const fx = $("#fx", el), fd = $("#fd", el), fh = $("#fh", el);
      fh.addEventListener("pointermove", (ev) => {
        const r = el.getBoundingClientRect();
        const i = Math.max(0, Math.min(series.length - 1, Math.round(((ev.clientX - r.left - pl) / iw) * (series.length - 1))));
        const row = series[i];
        fx.setAttribute("x1", x(i)); fx.setAttribute("x2", x(i)); fx.setAttribute("opacity", 1);
        fd.setAttribute("cx", x(i)); fd.setAttribute("cy", y(row.sales)); fd.setAttribute("opacity", 1);
        tip.innerHTML = `${fmtDay(row.date)} · <b>${m(row.sales)}</b><br>Udhaar ${m(row.udhaar)} · Received ${m(row.collected)}`;
        tip.style.left = r.left + x(i) + "px"; tip.style.top = r.top + y(row.sales) + "px";
        tip.classList.add("on");
      });
      fh.addEventListener("pointerleave", () => { tip.classList.remove("on"); fx.setAttribute("opacity", 0); fd.setAttribute("opacity", 0); });
    };
    draw();
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
    return ro;
  }

  const ui = { khataSort: "bal", khataQ: "", stockFilter: "all", callSpeak: true, sim: "auto", pendingQueue: null, resetArm: false };
  let cleanup = [];

  const views = {
    /* ----------------------------------------------------------------- HOME */
    home: {
      title: () => [`[01] Home`, "Today"],
      html() {
        const t = D.today(S), out = D.outstanding(S), owing = S.customers.filter((c) => D.balance(S, c.id) > 0).length;
        const delta = t.ySales ? Math.round(((t.sales - t.ySales) / t.ySales) * 100) : 0;
        const plan = D.morningPlan(S, undefined, RL()), al = D.alerts(S);
        const recent = S.ledger.slice(-6).reverse();
        return `
        <div class="g g-4">
          <div class="kpi"><span class="label">Sales today</span><span class="kpi__v"><span class="r">₹</span>${Math.round(t.sales).toLocaleString("en-IN")}</span><span class="kpi__d">Yesterday ${m(t.ySales)}</span></div>
          <div class="kpi kpi--red"><span class="label">Udhaar due</span><span class="kpi__v"><span class="r">₹</span>${Math.round(out).toLocaleString("en-IN")}</span><span class="kpi__d">${owing} accounts</span></div>
          <div class="kpi"><span class="label">Received today</span><span class="kpi__v"><span class="r">₹</span>${Math.round(t.collected).toLocaleString("en-IN")}</span><span class="kpi__d">Against udhaar</span></div>
          <div class="kpi"><span class="label">Udhaar given today</span><span class="kpi__v"><span class="r">₹</span>${Math.round(t.udhaar).toLocaleString("en-IN")}</span><span class="kpi__d">New credit</span></div>
        </div>
        <div class="g g-21">
          <div class="blk"><div class="blk__k"><span class="label">Sales · last 40 days</span><span class="label">${m(D.daySeries(S, 40).reduce((a, r) => a + r.sales, 0))}</span></div><div class="chart" id="chart"></div></div>
          <div class="blk"><div class="blk__k"><span class="label">Today's plan</span><button class="label label--red" data-speak="plan">▶ Listen</button></div>
            <div class="plan"><q>${esc(plan.text)}</q><div class="plan__list">
              ${plan.calls.map((r) => `<div><span>Call ${esc(r.c.short)}</span><span>${m(r.bal)}</span></div>`).join("")}
              ${plan.low.map((x) => `<div><span>Reorder ${esc(x.it.name)}</span><span>${Math.max(0, Math.floor(x.s.daysLeft))} days left</span></div>`).join("")}
              ${!plan.calls.length && !plan.low.length ? `<div><span>Nothing urgent</span><span></span></div>` : ""}
            </div></div>
            ${S.queue.length ? `<div class="blk__k" style="margin-top:6px"><span class="label">Waiting to process</span><span class="label">${S.queue.length}</span></div><div class="queue">${S.queue.map((q) => `<div class="qitem"><span class="spin"></span>Voice entry · ${fmtTime(q.ts)}<button class="play" data-qplay="${q.id}" style="margin-left:auto"><svg width="10" height="10"><use href="#i-play"/></svg></button><button class="label label--red" data-qdo="${q.id}">${API.DEMO_MODE ? "Type it" : "Process"}</button></div>`).join("")}</div>` : ""}
          </div>
        </div>
        <div class="g g-11">
          <div class="blk"><div class="blk__k"><span class="label">Needs attention</span><span class="label">${al.length}</span></div>
            <div class="rows">${al.length ? al.map((a) => `<div class="alert"><span class="status ${a.level}"><i></i>${a.level === "critical" ? "Critical" : "Warning"}</span><span>${esc(a.text)}</span><a href="#${a.kind === "late" ? "khata/" + a.id : "stock"}">View →</a></div>`).join("") : `<div class="empty">All clear</div>`}</div>
          </div>
          <div class="blk"><div class="blk__k"><span class="label">Recent entries</span><a class="label label--red" href="#khata">View all →</a></div>
            <div class="rows">${recent.map((e) => { const d = describe(e); return `<div class="row${e.voided ? " is-void" : ""}" style="grid-template-columns:44px 92px 1fr auto auto 30px"><span class="label label--muted">${fmtTime(e.ts)}</span><span class="tag">${esc(d.tag)}</span><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${d.txt}${e.clipId ? `<span class="vtag">Voice</span>` : ""}</span><span class="row__a">${d.amt != null ? (d.sign || "") + m(d.amt) : ""}</span>${undoBtn(e)}<button class="play" data-play="${e.id}" aria-label="Replay"><svg width="10" height="10"><use href="#i-play"/></svg></button></div>`; }).join("")}</div>
          </div>
        </div>`;
      },
      mount(root) {
        cleanup.push(flowChart($("#chart", root), D.daySeries(S, 40)));
        bindPlays(root);
        $$("[data-speak]", root).forEach((b) => b.addEventListener("click", () => spoken(b.dataset.speak)));
        $$("[data-qplay]", root).forEach((b) => b.addEventListener("click", async () => { const q = S.queue.find((x) => x.id === b.dataset.qplay); b.classList.add("is-on"); await VO.replay(q && q.clipId); b.classList.remove("is-on"); }));
        $$("[data-qdo]", root).forEach((b) => b.addEventListener("click", () => { if (!API.DEMO_MODE) return processQueued(b.dataset.qdo); ui.pendingQueue = b.dataset.qdo; const f = $("#typeForm"); f.classList.add("flash"); $("#typeInput").focus(); $("#typeInput").placeholder = "What was said in the clip?"; }));
      },
    },

    /* ---------------------------------------------------------------- KHATA */
    khata: {
      title: () => ["[02] Khata", U("Har rupaye ka hisaab")],
      html(arg) {
        const sel = cust(arg) || [...S.customers].sort((a, b) => D.balance(S, b.id) - D.balance(S, a.id))[0];
        ui.khataSel = sel?.id ?? null;
        return `<div class="kh"><div class="kh__list">
          <div class="kh__search"><input id="khQ" type="search" placeholder="${U(U("Naam ya gali dhoondhiye…"))}" value="${esc(ui.khataQ)}" aria-label="Search customers"></div>
          <div class="kh__sort">${[["bal", U("Baaki")], ["od", U("Din")], ["name", U("Naam")]].map(([k, l]) => `<button data-sort="${k}" class="${ui.khataSort === k ? "on" : ""}">${l}</button>`).join("")}</div>
          <div id="khRows">${khataRows()}</div>
          <button class="bx kh__new" id="khNew" type="button"><span>${U(U("+ Naya khata (bol kar)"))}</span><i><svg width="14" height="14"><use href="#i-mic"/></svg></i></button>
        </div><div class="kh__detail">${sel ? khataDetail(sel) : `<div class="empty">${U(U("Abhi koi khata nahi hai."))}</div>`}</div></div>`;
      },
      mount(root) {
        $("#khQ", root).addEventListener("input", (e) => { ui.khataQ = e.target.value; $("#khRows", root).innerHTML = khataRows(); });
        $$("[data-sort]", root).forEach((b) => b.addEventListener("click", () => { ui.khataSort = b.dataset.sort; render(); }));
        $("#khNew", root).addEventListener("click", () => runText("Naya khata, ", { prefillOnly: true }));
        bindPlays(root);
        $("[data-act=rename]", root)?.addEventListener("click", () => { ui.renameEdit = ui.khataSel; ui.removeArm = null; render(); setTimeout(() => { const i = $("[data-rename-form] input"); if (i) { i.focus(); i.select(); } }, 0); });
        $("[data-rename-cancel]", root)?.addEventListener("click", () => { ui.renameEdit = null; render(); });
        $("[data-rename-form]", root)?.addEventListener("submit", async (e) => {
          e.preventDefault();
          const c = cust(ui.khataSel), raw = e.currentTarget.querySelector("input").value.replace(/\s+/g, " ").trim();
          if (!/^[\p{L}\p{M}][\p{L}\p{M} .'-]{1,59}$/u.test(raw)) return toast(T("Naam sahi nahi", "Not a valid name", "పేరు సరిగా లేదు", "नाम सही नहीं"), T("Sirf akshar likhiye (2 se 60).", "Use letters only (2 to 60).", "అక్షరాలు మాత్రమే (2 నుండి 60).", "सिर्फ़ अक्षर लिखिए (2 से 60)।"), "warn");
          const name = raw.split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
          if (name === c.name) { ui.renameEdit = null; return render(); }
          const btn = e.currentTarget.querySelector("button[type=submit]"); btn.disabled = true;
          if (API.DEMO_MODE) {
            const lower = name.toLowerCase();
            Object.assign(c, { name, short: name.split(" ")[0] + " ji", aliases: [...new Set([...lower.split(" "), lower])] }); store.save();
          } else {
            try { await API.renameCustomer(c.id, name); await syncAfterSave(); }
            catch (error) { btn.disabled = false; return apiError(error); }
          }
          ui.renameEdit = null;
          toast(T("Naam badal gaya", "Name changed", "పేరు మార్చబడింది", "नाम बदल गया"), name); render();
        });
        $("[data-act=remove]", root)?.addEventListener("click", async (e) => {
          const c = cust(ui.khataSel), btn = e.currentTarget;
          if (S.ledger.some((x) => x.customerId === c.id && x.type !== "customer" && !x.voided)) {   // same rule as the server: any live entry
            ui.removeArm = null;
            return toast(T("Khata mein entries hain", "This khata has entries", "ఈ ఖాతాలో ఎంట్రీలు ఉన్నాయి", "खाते में एंट्री हैं"), T("Pehle har entry 'Galat' se hataiye, ya naam badal dijiye. Paison ka hisaab kabhi chhupaya nahi jaata.", "Remove each entry with 'Wrong' first, or rename the khata. Money history is never hidden.", "ముందు ప్రతి ఎంట్రీని 'తప్పు' తో తీసేయండి, లేదా పేరు మార్చండి. డబ్బు లెక్క ఎప్పుడూ దాచబడదు.", "पहले हर एंट्री 'गलत' से हटाइए, या नाम बदल दीजिए। पैसों का हिसाब कभी छुपाया नहीं जाता।"), "warn");
          }
          if (ui.removeArm !== c.id) { ui.removeArm = c.id; render(); setTimeout(() => { if (ui.removeArm === c.id) { ui.removeArm = null; render(); } }, 5000); return; }
          btn.disabled = true;
          if (API.DEMO_MODE) {
            S.customers = S.customers.filter((x) => x.id !== c.id);
            S.ledger = S.ledger.filter((x) => x.customerId !== c.id); store.save();
          } else {
            try { await API.removeCustomer(c.id); await syncAfterSave(); }
            catch (error) { btn.disabled = false; ui.removeArm = null; return apiError(error); }
          }
          ui.removeArm = null; ui.khataSel = null;
          toast(T("Khata hata diya", "Khata deleted", "ఖాతా తీసేశాం", "खाता हटा दिया"), c.name);
          location.hash = "#khata"; render();
        });
        $("[data-act=phone]", root)?.addEventListener("click", () => { ui.phoneEdit = ui.khataSel; render(); setTimeout(() => $("[data-phone-form] input")?.focus(), 0); });
        $("[data-phone-cancel]", root)?.addEventListener("click", () => { ui.phoneEdit = null; render(); });
        $("[data-phone-form]", root)?.addEventListener("submit", async (e) => {
          e.preventDefault();
          const c = cust(ui.khataSel), p = N.phoneIn(e.currentTarget.querySelector("input").value);
          if (!p) return toast(T("Number sahi nahi", "Not a valid number", "నంబర్ సరిగా లేదు", "नंबर सही नहीं"), T("10 ankon ka mobile number likhiye (6, 7, 8 ya 9 se shuru).", "Type a 10-digit mobile number starting with 6, 7, 8 or 9.", "6, 7, 8 లేదా 9 తో మొదలయ్యే 10 అంకెల నంబర్ టైప్ చేయండి.", "10 अंकों का मोबाइल नंबर लिखिए (6, 7, 8 या 9 से शुरू)।"), "warn");
          const btn = e.currentTarget.querySelector("button[type=submit]"); btn.disabled = true;
          if (await savePhone(c, p)) { ui.phoneEdit = null; toast(T("Number save ho gaya", "Number saved", "నంబర్ సేవ్ అయింది", "नंबर सेव हो गया"), `${c.short} · ${fmtPhone(p)}`); render(); }
          else btn.disabled = false;
        });
        $$("[data-consent]", root).forEach((b) => b.addEventListener("click", async () => {
          const c = cust(ui.khataSel), channel = b.dataset.consent, allowed = !c.consent[channel];
          if (API.DEMO_MODE) { c.consent[channel] = allowed; store.save(); render(); return; }
          b.disabled = true;
          try { await API.consent(c.id, channel, allowed); await syncAfterSave(); }
          catch (error) { apiError(error); } finally { b.disabled = false; }
        }));
        $("[data-act=wa]", root)?.addEventListener("click", async () => {
          const c = cust(ui.khataSel), bal = D.balance(S, c.id);
          if (!c.consent.whatsapp) return toast("WhatsApp band", `${c.short} ne WhatsApp ki permission nahi di.`, "warn");
          if (!API.DEMO_MODE) {
            try { await API.outbox(c.id, "reminder"); await syncAfterSave(); toast("WhatsApp · simulated", "Reminder saved", "wa"); }
            catch (error) { apiError(error); }
            return;
          }
          S.outbox.push({ ts: Date.now(), to: c.id, kind: "reminder", text: `Namaste ${c.short}, ${S.store.name} mein aapke ${m(bal)} baaki hain. UPI: upi://pay?pa=${S.store.upi}&am=${bal}` });
          store.save(); toast("WhatsApp · simulated", `Reminder + UPI link → ${c.short}`, "wa");
        });
        $$("[data-act=callnow]", root).forEach((button) => button.addEventListener("click", () => callOne(ui.khataSel)));
        $("[data-act=upi]", root)?.addEventListener("click", async (ev) => {
          const c = cust(ui.khataSel);
          const copy = async (text) => { try { await navigator.clipboard.writeText(text); } catch (_) {} };
          // Signed-in shop with Razorpay set up: a real payment link for the exact balance (paid -> the khata updates itself)
          if (!API.DEMO_MODE) {
            const btn = ev.currentTarget; btn.disabled = true;
            try {
              const link = await API.paymentLink(c.id);
              await copy(link.url);
              return toast(link.mode === "test" ? "Razorpay link copied (test mode)" : "Razorpay link copied", `${c.short} · ${m(link.amountPaise / 100)} · ${link.url}`);
            } catch (error) {
              if (error.code !== "payments_disabled") return apiError(error);   // e.g. no balance due
            } finally { btn.disabled = false; }
          }
          // Demo, or Razorpay not set up: a plain UPI link to the shop's UPI ID
          const link = `upi://pay?pa=${S.store.upi}&pn=${encodeURIComponent(S.store.name)}&am=${D.balance(S, c.id)}`;
          await copy(link);
          toast("UPI link copied", link);
        });
      },
    },

    /* ---------------------------------------------------------------- STOCK */
    stock: {
      title: () => ["[03] Stock", U("Kya bacha, kya bika")],
      html() {
        const rows = S.items.map((it) => ({ it, s: D.itemStats(S, it.id) }));
        const cnt = { all: rows.length, low: rows.filter((r) => r.s.low).length, fast: rows.filter((r) => r.s.tag === "fast").length, slow: rows.filter((r) => r.s.tag === "slow").length, dead: rows.filter((r) => r.s.tag === "dead").length };
        const f = ui.stockFilter;
        const shown = rows.filter((r) => f === "all" || (f === "low" ? r.s.low : r.s.tag === f)).sort((a, b) => a.s.daysLeft - b.s.daysLeft);
        const value = S.items.reduce((a, it) => a + it.stock * it.buy, 0);
        const deadV = rows.filter((r) => r.s.tag === "dead").reduce((a, r) => a + r.it.stock * r.it.buy, 0);
        const avgM = Math.round(rows.reduce((a, r) => a + r.s.marginPct, 0) / rows.length);
        const reorder = rows.filter((r) => !r.it.daily && r.s.daysLeft <= 6 && r.s.perDay > 0).map((r) => { const need = Math.max(0, r.s.perDay * 12 - r.it.stock); const pack = r.it.pack || 1; return { ...r, qty: Math.ceil(need / pack) * pack }; });
        return `${addStockCard()}
        <div class="g g-4">
          <div class="kpi"><span class="label">${U(U("Stock ki keemat"))}</span><span class="kpi__v"><span class="r">₹</span>${Math.round(value).toLocaleString("en-IN")}</span><span class="kpi__d">${U(U("Kharid daam par"))}</span></div>
          <div class="kpi ${cnt.low ? "kpi--red" : ""}"><span class="label">${U(U("Kam stock"))}</span><span class="kpi__v">${cnt.low}</span><span class="kpi__d">${U(U("4 din se kam bacha"))}</span></div>
          <div class="kpi"><span class="label">Dead stock</span><span class="kpi__v"><span class="r">₹</span>${Math.round(deadV).toLocaleString("en-IN")}</span><span class="kpi__d">${T(`${cnt.dead} item 21+ din se nahi bike`, `${cnt.dead} items unsold for 21+ days`, `${cnt.dead} వస్తువులు 21+ రోజులుగా అమ్ముడవలేదు`, `${cnt.dead} आइटम 21+ दिन से नहीं बिके`)}</span></div>
          <div class="kpi"><span class="label">Average margin</span><span class="kpi__v">${avgM}<span class="r">%</span></span><span class="kpi__d">${U(U("Bechne vs kharid daam"))}</span></div>
        </div>
        <div class="filters">${[["all", U("Sab")], ["low", U("Kam stock")], ["fast", "Fast"], ["slow", "Slow"], ["dead", "Dead"]].map(([k, l]) => `<button data-f="${k}" class="${f === k ? "on" : ""}">${l}<b>${cnt[k]}</b></button>`).join("")}</div>
        <div class="g g-21" style="border-bottom:0">
          <div style="border-right:1px solid var(--line)"><table class="tbl"><thead><tr><th>Item</th><th class="num">${U(U("Bechna"))}</th><th class="num">${U(U("Kharid"))}</th><th class="num">Margin</th><th class="num">Stock</th><th class="num">${U(U("Roz"))}</th><th>${U(U("Kitne din"))}</th><th>Tag</th></tr></thead><tbody>
          ${shown.map(({ it, s }) => {
            const dl = isFinite(s.daysLeft) ? s.daysLeft : null, lvl = dl !== null && dl <= 2 ? "critical" : dl !== null && dl <= 4 ? "warning" : "";
            return `<tr><td class="nm">${esc(it.name)}<small>${esc(it.aliases.slice(0, 4).join(" · "))}</small></td><td class="num">${D.money2(it.sell)}</td><td class="num">${D.money2(it.buy)}</td><td class="num">${s.marginPct}%</td><td class="num">${it.stock}</td><td class="num">${s.perDay}</td>
              <td><div class="meter"><span class="meter__t"><i class="${lvl}" style="width:${dl === null ? 100 : Math.min(100, (dl / 20) * 100)}%"></i></span><span>${dl === null ? `${s.lastSold}d idle` : dl.toFixed(1) + T(" din", " days", " రోజులు", " दिन")}</span></div></td>
              <td>${s.low ? `<span class="tag tag--dead">Low</span> ` : ""}<span class="tag tag--${s.tag}">${s.tag}</span></td></tr>`;
          }).join("")}
          </tbody></table></div>
          <div class="blk"><div class="blk__k"><span class="label">Reorder list</span><span class="label">${U(U("12 din ke liye"))}</span></div>
            <div class="rows">${reorder.length ? reorder.map((r) => `<div class="row" style="grid-template-columns:1fr auto"><span class="row__t">${esc(r.it.name)}<small>${r.s.daysLeft.toFixed(1)} ${T("din bacha", "days left", "రోజులు మిగిలాయి", "दिन बचा")} · ${r.s.perDay}/${T("din", "day", "రోజు", "दिन")}</small></span><span class="row__a">+${r.qty}<small>${m(r.qty * r.it.buy)}</small></span></div>`).join("") : `<div class="empty">Abhi kuch mangane ki zarurat nahi.</div>`}</div>
            <p class="body" style="font-size:14px">Stock bhi bol kar badliye: <strong>“Parle-G paanch carton aaya, 48 ka carton”</strong> ya <strong>“Atta 48 ka kar do”</strong>. Bina bika stock agle mahine apne aap aage jaata hai.</p>
          </div>
        </div>`;
      },
      mount(root) { $$("[data-f]", root).forEach((b) => b.addEventListener("click", () => { ui.stockFilter = b.dataset.f; render(); })); mountAddStock(root); },
    },

    /* ---------------------------------------------------------------- CALLS */
    calls: {
      title: () => ["[04] Calls", "AI collection calls"],
      html(arg) {
        const list = D.callList(S), ok = list.filter((r) => r.ok), win = callingNow();
        const log = S.calls.slice().sort((a, b) => b.ts - a.ts).slice(0, 10);
        const outbox = S.outbox.slice().reverse().slice(0, 6);
        return `
        ${API.DEMO_MODE ? "" : `<div class="live" id="liveCalls"></div>`}
        <div class="callbar">
          <span class="status ${win ? "good" : "warning"}"><i></i>${win ? T("Call ka samay hai (8 am – 7 pm)", "Calling hours now (8 am – 7 pm)", "కాల్ సమయం (ఉ. 8 – సా. 7)", "कॉल का समय है (सुबह 8 – शाम 7)") : `${T("Abhi call ka samay nahi", "Outside calling hours", "ఇప్పుడు కాల్ సమయం కాదు", "अभी कॉल का समय नहीं")} · ${S.settings.callStart}:00–${S.settings.callEnd}:00`}</span>
          <div class="rules" style="margin-left:auto"><span><i></i>Always polite</span><span><i></i>Never threatening</span><span><i></i>Max ${S.settings.maxCallsPerWeek}× a week</span><span><i></i>Recorded</span></div>
          <label class="chk"><input type="checkbox" id="demoHours" ${API.DEMO_MODE ? "" : "disabled"} ${S.settings.demoAnyHour ? "checked" : ""}> Demo: allow any hour</label>
        </div>
        <div class="cl-grid">
          <div>
            <div class="blk" style="padding-bottom:12px"><div class="blk__k"><span class="label">${T("Baaki wale", "With dues", "బాకీ ఉన్నవారు", "बाकी वाले")} · ${list.length}</span><button class="bx bx--red" id="callAll" type="button" ${ok.length && (win || !API.DEMO_MODE) ? "" : "disabled style=opacity:.5"}><span>${T("Sab ko call karo", "Call everyone", "అందరికీ కాల్ చేయండి", "सबको कॉल करो")} (${ok.length})</span><i><svg width="14" height="14"><use href="#i-arrow"/></svg></i></button></div></div>
            ${list.map((r) => `<div class="cl-row ${r.ok ? "" : "no"}"><span class="av" style="${avStyle(r.c.id)}">${initials(r.c.name)}</span><span class="row__t">${esc(r.c.name)}<small>${esc(r.c.area)} · ${esc(r.c.lang)} · ${r.od} ${T("din", "days", "రోజులు", "दिन")}</small></span><span class="row__a ${r.od >= 30 ? "red" : ""}">${m(r.bal)}<small class="why">${r.ok ? `${r.wk}/${S.settings.maxCallsPerWeek} ${T("is hafte", "this week", "ఈ వారం", "इस हफ़्ते")}` : esc(r.why)}</small></span>${r.ok || !API.DEMO_MODE ? `<button class="bx" data-call="${r.c.id}" type="button"><span>Call</span><i><svg width="14" height="14"><use href="#i-arrow"/></svg></i></button>` : `<span></span>`}</div>`).join("")}
          </div>
          <div class="cl-screen">
            <div class="callwin" id="callwin"><div class="callwin__top"><span class="callwin__av" id="cwAv">AI</span><span class="callwin__who" id="cwWho">AI sahayak<small>${U(U("Koi call nahi chal rahi"))}</small></span><span class="callwin__rec"><i></i><span id="cwTimer">00:00</span></span></div><div class="callwin__body" id="cwBody"><div class="msg msg--ai"><span class="msg__who">AI sahayak</span><span class="msg__text">Bolo “Jinka mahine bhar se baaki hai, unko call karo” ya kisi naam ke saamne Call dabaiye.</span></div></div></div>
            <div class="sim" ${API.DEMO_MODE ? "" : "hidden"}><span class="label label--muted">${U(U("Customer ka jawab (simulate):"))}</span>${[["auto", "Auto"], ["date", U("Date dega")], ["part", U("Thoda abhi")], ["dispute", U("Vivaad")], ["cant", U("Nahi de sakta")], ["stop", U("Call mat karo")], ["wrong", U("Galat number")]].map(([k, l]) => `<button data-sim="${k}" class="${ui.sim === k ? "on" : ""}">${l}</button>`).join("")}</div>
            <label class="chk" ${API.DEMO_MODE ? "" : "hidden"}><input type="checkbox" id="callSpeak" ${ui.callSpeak ? "checked" : ""}> ${T("AI ki awaaz suniye", "Hear the AI's voice", "AI స్వరం వినండి", "AI की आवाज़ सुनिए")} (text-to-speech)</label>
          </div>
        </div>
        <div class="g g-11">
          <div class="blk"><div class="blk__k"><span class="label">Call log · summaries</span><span class="label">${S.calls.length}</span></div>
            <div class="rows">${log.length ? log.map((k) => { const c = cust(k.customerId); return `<div class="row" style="grid-template-columns:92px 1fr 30px"><span class="tag">${esc(OUT_LABEL[k.outcome] || k.outcome)}</span><span class="row__t" style="text-transform:none;font-weight:500;letter-spacing:0">${esc(k.summary)}<small>${esc(c ? c.name : "")} · ${fmtDay(k.ts)} ${fmtTime(k.ts)}</small></span><button class="play" data-say="${esc(k.summary)}"><svg width="10" height="10"><use href="#i-play"/></svg></button></div>`; }).join("") : `<div class="empty">${U(U("Abhi koi call nahi hui."))}</div>`}</div></div>
          <div class="blk outbox"><div class="blk__k"><span class="label">WhatsApp outbox · simulated</span><span class="label">${S.outbox.length}</span></div>
            <div class="rows">${outbox.length ? outbox.map((o) => { const c = cust(o.to); return `<div class="row"><span class="wa-ic"><svg width="14" height="14"><use href="#i-wa"/></svg></span><span class="row__t" style="text-transform:none;font-weight:500;letter-spacing:0">${esc(o.text)}<small>${esc(c ? c.name : "")} · ${esc(o.kind)} · ${fmtTime(o.ts)}</small></span><span class="label label--muted">✓✓</span></div>`; }).join("") : `<div class="empty">Receipts aur reminders yahan dikhenge.</div>`}</div></div>
        </div>`;
      },
      mount(root) {
        if (!API.DEMO_MODE) { paintLive(); loadLive(); checkProviderStatus(); }
        $("#demoHours", root).addEventListener("change", (e) => { S.settings.demoAnyHour = e.target.checked; store.save(); render(); });
        $("#callSpeak", root).addEventListener("change", (e) => { ui.callSpeak = e.target.checked; });
        $$("[data-sim]", root).forEach((b) => b.addEventListener("click", () => { ui.sim = b.dataset.sim; $$("[data-sim]", root).forEach((x) => x.classList.toggle("on", x === b)); }));
        $$("[data-call]", root).forEach((b) => b.addEventListener("click", () => callOne(b.dataset.call)));
        $("#callAll", root).addEventListener("click", () => callBatch());
        $$("[data-say]", root).forEach((b) => b.addEventListener("click", async () => { b.classList.add("is-on"); await say(b.dataset.say, true); b.classList.remove("is-on"); }));
      },
    },

    /* ------------------------------------------------------------- PASSPORT */
    passport: {
      title: () => ["[05] Lending Passport", U("Aapki dukaan ka report card")],
      html() {
        const P = D.passport(S);
        const off = 289 * (1 - P.score / 100);
        // the small sales line scales to this shop's own sales (not to the demo's numbers)
        const sMax = Math.max(1, ...P.series.map((r) => r.sales));
        const spark = P.series.map((r, i) => `${i ? "L" : "M"}${((i / (P.series.length - 1)) * 200).toFixed(1)},${(32 - (r.sales / sMax) * 30).toFixed(1)}`).join(" ");
        const SUBS = [["consistency", U("Bikri ki niyamitata"), 20], ["records", U("Roz ka hisaab"), 20], ["recovery", U("Udhaar wapsi"), 25], ["margin", "Margin", 10], ["stock", U("Stock ki sehat"), 10], ["risk", U("Late payers ka risk"), 15]];
        return `
        <div class="pp-grid">
          <div class="pp-stage2" id="ppStage">
            <div class="passport" id="pp3d">
              <div class="passport__cover"><span class="label">Republic of Kirana</span>
                <svg class="passport__emblem" viewBox="0 0 80 80" aria-hidden="true"><rect x="4" y="4" width="72" height="72" fill="none" stroke="#ecc97c" stroke-width="1.5"/><rect x="11" y="11" width="58" height="58" fill="none" stroke="#ecc97c" stroke-width=".8" stroke-dasharray="2 3"/><g fill="#ecc97c"><rect x="24" y="34" width="4" height="12"/><rect x="31" y="28" width="4" height="24"/><rect x="38" y="22" width="4" height="36"/><rect x="45" y="30" width="4" height="20"/><rect x="52" y="36" width="4" height="8"/></g></svg>
                <div><h4>Lending<br>Passport</h4><span class="deva">उधार पासपोर्ट</span></div><span class="label">KathAI · Verified</span></div>
              <div class="passport__page">
                <div class="pp-head"><div><b>${esc(S.store.name)}</b><small>${esc(S.store.area)} · ${P.daysRecorded} ${T("din ka record", "days of records", "రోజుల రికార్డు", "दिन का रिकॉर्ड")}</small></div><small>${new Date().toLocaleDateString("en-IN")}</small></div>
                <div class="score"><svg viewBox="0 0 112 112" width="112" height="112"><defs><linearGradient id="sg2" x1="0" x2="1"><stop offset="0" stop-color="#e3a21a"/><stop offset="1" stop-color="#2f6b3f"/></linearGradient></defs><circle cx="56" cy="56" r="46" fill="none" stroke="#ddd8cb" stroke-width="9"/><circle cx="56" cy="56" r="46" fill="none" stroke="url(#sg2)" stroke-width="9" stroke-dasharray="289" stroke-dashoffset="${off}"/></svg><div class="score__val"><div><b>${P.score}</b><small>Readiness</small></div></div></div>
                <svg class="pp-spark" viewBox="0 0 200 34" preserveAspectRatio="none"><path d="${spark}" fill="none" stroke="#e03c1f" stroke-width="1.6"/></svg>
                <div class="pp-metrics"><div class="pp-metric"><small>Avg daily sales</small><b>${m(P.avg)}</b></div><div class="pp-metric"><small>Udhaar recovered</small><b>${Math.round(P.recovery * 100)}%</b></div><div class="pp-metric"><small>Voice-proof entries</small><b>${P.voiceProof}</b></div><div class="pp-metric"><small>Stock turnover</small><b>${P.turnover.toFixed(1)}×/mo</b></div></div>
                ${P.score >= 70 ? `<div class="pp-stamp">Loan<br>ready<br>★</div>` : ""}
              </div>
            </div>
            <div class="no-print" style="display:flex;gap:8px"><button class="bx bx--red" id="ppPrint" type="button"><span>${U(U("Bank ke saath share karo"))}</span><i><svg width="14" height="14"><use href="#i-arrow"/></svg></i></button><button class="bx" id="ppJson" type="button"><span>Download data</span><i>↓</i></button></div>
          </div>
          <div>
            <div class="blk" style="padding-bottom:8px"><div class="blk__k"><span class="label">${U(U("Score ka hisaab · code se, AI se nahi"))}</span><span class="label">${P.score} / 100</span></div></div>
            ${SUBS.map(([k, l, w]) => `<div class="sub"><span class="label">${l}</span><span class="meter__t"><i class="${P.scores[k] < 50 ? "critical" : P.scores[k] < 70 ? "warning" : ""}" style="width:${P.scores[k]}%"></i></span><b>${P.scores[k]}</b><small>×${w}%</small></div>`).join("")}
            <div class="facts">
              <div class="fact"><span class="label label--muted">${U(U("40 din ki bikri"))}</span><b>${m(P.total)}</b></div>
              <div class="fact"><span class="label label--muted">Gross margin</span><b>${(P.margin * 100).toFixed(1)}%</b></div>
              <div class="fact"><span class="label label--muted">${U(U("Stock ki keemat"))}</span><b>${m(P.stockValue)}</b></div>
              <div class="fact"><span class="label label--muted">Dead stock</span><b>${m(P.deadValue)}</b></div>
              <div class="fact"><span class="label label--muted">${U(U("Kul entries"))}</span><b>${P.entries.toLocaleString("en-IN")}</b></div>
              <div class="fact"><span class="label label--muted">Late payers</span><b>${P.late}</b></div>
            </div>
            <div class="blk"><div class="blk__k"><span class="label">${U(U("Roz ki bikri · 40 din"))}</span></div><div class="chart" id="ppChart" style="height:180px"></div>
              ${P.daysRecorded < 7 ? `<p class="body" style="font-size:14px">${T(`Abhi ${P.daysRecorded} din ka record hai. Roz entry kijiye, score apne aap pakka hota jayega (40 din tak).`, `${P.daysRecorded} days of records so far. Record daily and the score firms up by itself (up to 40 days).`, `ఇప్పటివరకు ${P.daysRecorded} రోజుల రికార్డు. రోజూ ఎంట్రీ చేయండి, స్కోర్ దానంతట అదే స్థిరపడుతుంది (40 రోజుల వరకు).`, `अभी ${P.daysRecorded} दिन का रिकॉर्ड है। रोज़ एंट्री कीजिए, स्कोर अपने आप पक्का होता जाएगा (40 दिन तक)।`)}</p>` : ""}
              <p class="body" style="font-size:14px">${U(U("Yeh card sirf tab bank tak jaata hai jab aap share karein. Customer ke phone number kabhi nahi dikhte."))}</p></div>
          </div>
        </div>`;
      },
      mount(root) {
        cleanup.push(columnChart($("#ppChart", root), D.daySeries(S, 40), { height: 180 }));
        $("#ppPrint", root).addEventListener("click", () => { toast("Share · simulated", U("Print/PDF view khul raha hai — yahi bank ko jayega.")); setTimeout(() => window.print(), 400); });
        $("#ppJson", root).addEventListener("click", () => {
          const P = D.passport(S);
          const blob = new Blob([JSON.stringify({ store: S.store, generated: new Date().toISOString(), score: P.score, scores: P.scores, avgDailySales: Math.round(P.avg), recovery: P.recovery, margin: P.margin, turnover: P.turnover, daysRecorded: P.daysRecorded, voiceProofEntries: P.voiceProof }, null, 2)], { type: "application/json" });
          const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "kathai-lending-passport.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        });
        const st = $("#ppStage", root), card = $("#pp3d", root);
        st.addEventListener("pointermove", (e) => { const r = st.getBoundingClientRect(); card.style.transform = `rotateY(${((e.clientX - r.left) / r.width - 0.5) * 14}deg) rotateX(${-((e.clientY - r.top) / r.height - 0.5) * 10}deg)`; });
        st.addEventListener("pointerleave", () => (card.style.transform = ""));
      },
    },

    /* ------------------------------------------------------------- SETTINGS */
    settings: {
      title: () => ["[06] Settings", U("Dukaan aur awaaz")],
      html() {
        const st = S.settings, sp = VO.supported;
        const voices = sp.tts ? speechSynthesis.getVoices().filter((v) => /IN/.test(v.lang)).length : 0;
        return `
        <div class="set"><div class="set__h"><span class="label">[A]</span><h3 class="h-sm">${U(U("Dukaan"))}</h3><p class="body" style="font-size:14px">${U(U("Receipts aur Lending Passport par yahi naam dikhega."))}</p></div><div class="set__b">
          ${field(U("Dukaan ka naam"), `<input type="text" data-store="name" value="${esc(S.store.name)}">`)}
          ${field(U("Malik ka naam"), `<input type="text" data-store="owner" value="${esc(S.store.owner)}">`)}
          ${field(U("Gali / area"), `<input type="text" data-store="area" value="${esc(S.store.area)}">`)}
          ${field("UPI ID", `<input type="text" data-store="upi" value="${esc(S.store.upi)}">`, U("UPI links isi ID se bante hain (simulated)."))}
        </div></div>
        <div class="set"><div class="set__h"><span class="label">[B]</span><h3 class="h-sm">${U(U("Awaaz"))}</h3><p class="body" style="font-size:14px">${U(U("Bolne aur sunne ki settings."))}</p></div><div class="set__b">
          ${field(U("Bolne ki bhasha"), `<select data-voice>${[["hinglish", "Hinglish"], ["hindi", "Hindi · हिंदी"], ["english", "English"], ["telugu", "Telugu · తెలుగు"]].map(([v, l]) => `<option value="${v}" ${voiceOf(st) === v ? "selected" : ""}>${l}</option>`).join("")}</select>`, U("Sabhi mein same item naam samjhe jaate hain. English ya Telugu chunne par KathAI usi bhasha mein jawab deta hai."))}
          ${field(U("Jawab bol kar sunao"), `<label class="chk"><input type="checkbox" data-set="tts" ${st.tts ? "checked" : ""}> Text-to-speech on</label>`)}
          ${field(U("Bolne ki speed"), `<input type="range" min="0.7" max="1.3" step="0.05" data-set="rate" value="${st.rate}">`)}
          ${field(U("Chup rehne par ruk jao"), `<input type="number" min="2" max="6" step="0.5" data-set="silenceMs" data-scale="1000" value="${st.silenceMs / 1000}"> sec`, "Spec: 3 second.")}
          ${field(U("Save hone par chime"), `<label class="chk"><input type="checkbox" data-set="sound" ${st.sound ? "checked" : ""}> Chime on</label>`)}
          ${field("Browser support", `<span class="pill ${sp.stt ? "ok" : "no"}">Speech-to-text ${sp.stt ? "✓" : "✗"}</span> <span class="pill ${sp.tts ? "ok" : "no"}">TTS ${sp.tts ? "✓" : "✗"} · ${voices} Indian voices</span> <span class="pill ${sp.rec ? "ok" : "no"}">Voice clips ${sp.rec ? "✓" : "✗"}</span>`)}
        </div></div>
        <div class="set"><div class="set__h"><span class="label">[C]</span><h3 class="h-sm">AI calls</h3><p class="body" style="font-size:14px">${U(U("Hamesha vinamra, kabhi dhamki nahi."))}</p></div><div class="set__b">
          ${field(U("Call ka samay"), `<input type="number" min="6" max="12" data-set="callStart" value="${st.callStart}"> se <input type="number" min="15" max="21" data-set="callEnd" value="${st.callEnd}"> baje tak`)}
          ${field(U("Har customer ko max"), `<input type="number" min="1" max="3" data-set="maxCallsPerWeek" value="${st.maxCallsPerWeek}"> call / hafta`)}
          ${API.DEMO_MODE ? field("Demo mode", `<label class="chk"><input type="checkbox" data-set="demoAnyHour" ${st.demoAnyHour ? "checked" : ""}> Kisi bhi samay call allow (sirf demo)</label>`) : ""}
        </div></div>
        <div class="set"><div class="set__h"><span class="label">[D]</span><h3 class="h-sm">Integrations</h3><p class="body" style="font-size:14px">${U(U("Abhi simulated. Asli APIs baad mein plug hongi."))}</p></div><div class="set__b">
          ${field("Speech to text", API.DEMO_MODE ? `<span class="pill ok">Browser speech</span>` : `<span class="pill ok">Browser live transcript · Sarvam final</span>`)}
          ${field("Understanding", API.DEMO_MODE ? `<span class="pill ok">Rule-based JSON parser</span>` : `<span class="pill ok">Rules first · Nemotron fallback</span>`)}
          ${field("Database", API.DEMO_MODE ? `<span class="pill ok">Browser storage + IndexedDB clips</span>` : `<span class="pill ok">Supabase · private recordings</span>`)}
          ${field("WhatsApp · UPI · Calls", `<span class="pill sim">Simulated in-app</span>`)}
        </div></div>
        <div class="set"><div class="set__h"><span class="label">[E]</span><h3 class="h-sm">Data</h3></div><div class="set__b">
          ${field("Export", `<button class="bx" id="exp" type="button"><span>Download JSON</span><i>↓</i></button>`)}
          ${API.DEMO_MODE ? field("Demo data reset", `<button class="bx ${ui.resetArm ? "bx--red" : ""}" id="rst" type="button"><span>${ui.resetArm ? U("Pakka? Dobara dabaiye") : "Reset to seed data"}</span><i>↺</i></button>`, U("20 items, 8 customers, 40 din ka data wapas aa jayega.")) : ""}
          ${API.DEMO_MODE ? field("Voice clips", `<button class="bx" id="clr" type="button"><span>Clear recorded clips</span><i>×</i></button>`) : ""}
          ${API.available && !API.DEMO_MODE ? field("Delete shop data", `<form id="shopDelete"><input name="confirm" aria-label="Type DELETE to confirm" placeholder="Type DELETE" pattern="DELETE" required><button class="bx bx--red" type="submit"><span>Delete shop and recordings</span><i>×</i></button></form>`, "Permanently deletes this shop’s ledger, customer details and recordings.") : ""}
        </div></div>`;
        function field(l, ctl, help) { return `<div class="field"><span>${l}${help ? `<small>${help}</small>` : ""}</span><div>${ctl}</div></div>`; }
      },
      mount(root) {
        $$("[data-store]", root).forEach((i) => i.addEventListener("change", async () => {
          const key = i.dataset.store, value = i.value.trim() || S.store[key];
          if (!API.DEMO_MODE) {
            try { await API.patchShop({ [key]: value }); await syncAfterSave(); } catch (error) { apiError(error); render(); }
          } else { S.store[key] = value; store.save(); sideInfo(); }
        }));
        $$("[data-voice]", root).forEach((i) => i.addEventListener("change", async () => {
          const next = { ...(VOICE_SETTINGS[i.value] || VOICE_SETTINGS.hinglish) };
          if (!API.DEMO_MODE) {
            try { await API.patchShop({ settings: next }); await syncAfterSave(); } catch (error) { apiError(error); }
          } else { Object.assign(S.settings, next); store.save(); }
          sideInfo(); render();   // redraw so this page switches language at once
        }));
        $$("[data-set]", root).forEach((i) => i.addEventListener("change", async () => {
          const k = i.dataset.set;
          let v = i.type === "checkbox" ? i.checked : i.type === "range" || i.type === "number" ? parseFloat(i.value) : i.value;
          if (i.dataset.scale) v *= +i.dataset.scale;
          if (!API.DEMO_MODE) {
            try { await API.patchShop({ settings: { [k]: v } }); await syncAfterSave(); } catch (error) { apiError(error); render(); }
          } else { S.settings[k] = v; store.save(); sideInfo(); soundIcon(); }
        }));
        $("#exp", root).addEventListener("click", () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: "application/json" })); a.download = "kathai-data.json"; a.click(); });
        $("#rst", root)?.addEventListener("click", () => { if (!ui.resetArm) { ui.resetArm = true; render(); setTimeout(() => { ui.resetArm = false; if (current === "settings") render(); }, 4000); return; } ui.resetArm = false; store.reset(); S = store.state; toast("Reset", "Seed data wapas aa gaya."); render(); });
        $("#clr", root)?.addEventListener("click", async () => { await VO.clips.clear(); toast("Cleared", "Voice clips hata diye."); });
        $("#shopDelete", root)?.addEventListener("submit", async (event) => {
          event.preventDefault();
          const form = event.currentTarget, button = $("button", form);
          if (new FormData(form).get("confirm") !== "DELETE") return;
          button.disabled = true;
          try {
            await API.deleteShop();
            for (const q of S.queue) await VO.clips.remove(q.clipId);
            localStorage.removeItem(queueKey());
            await API.signOut();
            toast("Deleted", "Shop data and recordings deleted.");
          } catch (error) { apiError(error); } finally { button.disabled = false; }
        });
      },
    },
  };

  function khataRows() {
    const q = ui.khataQ.trim().toLowerCase();
    let cs = S.customers.map((c) => ({ c, bal: D.balance(S, c.id), od: D.overdueDays(S, c.id) }));
    if (q) cs = cs.filter((x) => (x.c.name + " " + x.c.area).toLowerCase().includes(q));
    cs.sort((a, b) => ui.khataSort === "name" ? a.c.name.localeCompare(b.c.name) : ui.khataSort === "od" ? b.od - a.od : b.bal - a.bal);
    return cs.map(({ c, bal, od }) => `<a class="kh__row ${c.id === ui.khataSel ? "on" : ""}" href="#khata/${c.id}"><span class="av" style="${avStyle(c.id)}">${initials(c.name)}</span><span class="row__t">${esc(c.name)}<small>${esc(c.area)} · ${esc(c.lang)}${c.consent.call ? "" : " · WhatsApp only"}</small></span><span class="row__a ${bal > 0 && od >= 30 ? "red" : bal <= 0 ? "green" : ""}">${m(bal)}<small>${bal > 0 ? od + " din" : "clear"}</small></span></a>`).join("") || `<div class="empty" style="margin:16px">${U(U("Koi nahi mila."))}</div>`;
  }
  function khataDetail(c) {
    const bal = D.balance(S, c.id), od = D.overdueDays(S, c.id), dots = D.payDots(S, c.id);
    const es = D.custEntries(S, c.id, true).concat(S.ledger.filter((e) => e.customerId === c.id && e.type === "customer")).sort((a, b) => a.ts - b.ts);
    let run = 0;
    const withRun = es.map((e) => { if (e.type !== "customer" && !e.voided) run += e.type === "payment" ? -e.amount : e.amount; return { e, run }; }).reverse();
    let lastDay = "";
    const tl = withRun.slice(0, 60).map(({ e, run }) => {
      const d = describe(e), day = fmtDay(e.ts);
      const head = day !== lastDay ? `<div class="tl__day">${day}</div>` : "";
      lastDay = day;
      return `${head}<div class="tl__e${e.voided ? " is-void" : ""}"><time>${fmtTime(e.ts)}</time><span class="tag ${e.type === "payment" ? "tag--fast" : ""}">${esc(d.tag)}</span><span class="txt">${d.txt}${e.clipId ? `<span class="vtag">Voice ✓</span>` : ""}</span><span class="row__a ${e.type === "payment" ? "green" : "red"}">${d.amt != null ? (d.sign || "") + m(d.amt) : ""}</span><span class="run">${U(U("Baaki"))} ${m(run)}</span>${undoBtn(e)}<button class="play" data-play="${e.id}" aria-label="Replay voice"><svg width="10" height="10"><use href="#i-play"/></svg></button></div>`;
    }).join("");
    return `
      <div class="kh__head">
        <div><span class="label label--muted">Khata · ${esc(c.id)}</span>${ui.renameEdit === c.id
            ? `<form class="ph-edit ph-edit--name" data-rename-form style="margin-top:8px"><input type="text" maxlength="60" autocomplete="off" aria-label="${esc(T("Naya naam", "New name", "కొత్త పేరు", "नया नाम"))}" value="${esc(c.name)}"><button class="bx" type="submit"><span>${U("Save")}</span></button><button class="bx" type="button" data-rename-cancel aria-label="Cancel"><span>✕</span></button></form>`
            : `<h2 class="h-lg" style="margin-top:8px">${esc(c.name)}</h2>`}
          <div class="kh__tools"><button class="ph-btn" data-act="rename" type="button">✎ ${esc(T("Naam badlo", "Rename", "పేరు మార్చు", "नाम बदलो"))}</button><button class="ph-btn ph-btn--danger ${ui.removeArm === c.id ? "is-armed" : ""}" data-act="remove" type="button">${esc(ui.removeArm === c.id ? T("Pakka? Dobara dabaiye", "Sure? Tap again", "ఖచ్చితమా? మళ్ళీ నొక్కండి", "पक्का? दोबारा दबाइए") : T("Khata hatao", "Delete khata", "ఖాతా తీసేయి", "खाता हटाओ"))}</button></div>
          <div class="kh__meta"><span class="label">${esc(c.area)}</span>${ui.phoneEdit === c.id
            ? `<form class="ph-edit" data-phone-form><input type="tel" inputmode="tel" maxlength="16" placeholder="98765 43210" aria-label="Phone number" value="${esc(c.phone || "")}"><button class="bx" type="submit"><span>${U("Save")}</span></button><button class="bx" type="button" data-phone-cancel aria-label="Cancel"><span>✕</span></button></form>`
            : c.phone ? `<span class="label">${esc(fmtPhone(c.phone))}<button class="ph-btn" data-act="phone" type="button" aria-label="Change number" title="Change number">✎</button></span>`
            : `<button class="ph-btn ph-btn--add" data-act="phone" type="button">${U("+ Number")}</button>`}<span class="label">${esc(c.lang)}</span>${c.flags.includes("wrong") ? `<span class="tag tag--dead">${U(U("Galat number"))}</span>` : ""}${c.flags.includes("dispute") ? `<span class="tag tag--slow">${U(U("Vivaad"))}</span>` : ""}</div></div>
        <div class="kh__bal"><span class="label label--muted">${U(U("Baaki"))}</span><b class="${bal > 0 && od >= 30 ? "red" : ""}">${m(bal)}</b>${bal > 0 ? `<span class="status ${od >= 45 ? "critical" : od >= 30 ? "warning" : "good"}"><i></i>${T(`${od} din se`, `${od} days`, `${od} రోజులుగా`, `${od} दिन से`)}</span>` : `<span class="status good"><i></i>Clear</span>`}</div>
      </div>
      <div class="kh__actions">
        <button class="toggle ${c.consent.call ? "on" : ""}" data-consent="call" type="button"><i></i>${U(U("AI call ki permission"))}</button>
        <button class="toggle ${c.consent.whatsapp ? "on" : ""}" data-consent="whatsapp" type="button"><i></i>${U(U("WhatsApp ki permission"))}</button>
        <span class="label label--muted" style="margin-left:8px">Payment history</span><span class="dots">${dots.map((d) => `<i class="${d}"></i>`).join("")}</span>
        <span style="margin-left:auto;display:flex;gap:6px">
          <button class="bx" data-act="wa" type="button"><span>WhatsApp reminder</span><i><svg width="14" height="14"><use href="#i-wa"/></svg></i></button>
          <button class="bx" data-act="upi" type="button"><span>UPI link</span><i>⧉</i></button>
          ${API.DEMO_MODE ? "" : `<button class="bx" data-act="callnow" type="button"><span>Call now</span><i><svg width="14" height="14"><use href="#i-arrow"/></svg></i></button>`}
          <button class="bx bx--red" data-act="callnow" type="button"><span>AI call</span><i><svg width="14" height="14"><use href="#i-arrow"/></svg></i></button>
        </span>
      </div>
      <div class="tl">${tl || `<div class="empty" style="margin-top:20px">${U(U("Abhi koi entry nahi."))}</div>`}</div>`;
  }

  /* ========================================================================
     Router
     ======================================================================== */
  let current = "home", currentArg = null;
  function render() {
    cleanup.forEach((c) => c && c.disconnect && c.disconnect()); cleanup = [];
    tip.classList.remove("on");
    const v = views[current];
    const [crumb, title] = v.title(currentArg);
    $("#crumb").textContent = crumb; $("#title").textContent = title;
    document.title = `KathAI Counter | ${title}`;
    view.innerHTML = v.html(currentArg);
    view.style.animation = "none"; void view.offsetWidth; view.style.animation = "";
    v.mount(view, currentArg);
    $$("#nav a").forEach((a) => a.classList.toggle("is-active", a.dataset.route === current));
    chips();
    badges();
  }
  function route() {
    const [r, arg] = (location.hash.slice(1) || "home").split("/");
    const next = views[r] ? r : "home";
    const changed = next !== current;
    current = next; currentArg = arg || null;
    render();
    if (changed) main.scrollTop = 0;
  }
  addEventListener("hashchange", route);
  const refresh = () => { if (API.DEMO_MODE) S = store.state; render(); };

  function badges() {
    const set = (k, v, red) => { const b = $(`[data-badge=${k}]`); if (b) { b.textContent = v || ""; b.classList.toggle("red", !!red); } };
    const late = S.customers.filter((c) => D.balance(S, c.id) > 0 && D.overdueDays(S, c.id) >= 30).length;
    const st = S.items.filter((it) => { const s = D.itemStats(S, it.id); return s.low || s.tag === "dead"; }).length;
    set("home", S.queue.length, true);
    set("khata", late, true);
    set("stock", st);
    set("calls", D.callList(S).filter((r) => r.ok).length, true);
    set("passport", D.passport(S).score);
  }
  function sideInfo() {
    $("#storeName").textContent = S.store.name; $("#storeArea").textContent = S.store.area;
    $("#sttText").textContent = (VO.supported.stt || (!API.DEMO_MODE && VO.supported.rec)) ? `Voice · ${{ hindi: "Hindi", english: "English", hinglish: "Hinglish", telugu: "Telugu" }[voiceOf(S.settings)]}` : "Typing mode (no voice in this browser)";
    $("#sttDot").classList.toggle("off", !(VO.supported.stt || (!API.DEMO_MODE && VO.supported.rec)));
    const box = $("#acct");
    if (!box) return;
    const account = API.account;
    const profile = API.DEMO_MODE && !API.available && !AU.isDemo() ? AU.session() : null;
    const phone = account?.phone?.replace(/^\+?91/, "") || profile?.user.phone;
    const identity = phone ? AU.maskPhone(phone) : account?.email || profile?.user.email || "Shop account";
    box.innerHTML = account || profile
      ? `<span class="label label--muted">${account ? "Logged in" : "Demo profile"}</span><b>${esc(identity)}</b><button class="ct-acct__btn label" id="btnLogout" type="button">Log out</button>`
      : `<span class="label label--muted">Demo mode</span><b>Not saved to an account</b><a class="ct-acct__btn label" href="login.html?next=counter">Log in to open your khata →</a>`;
    $("#btnLogout")?.addEventListener("click", async () => {
      try { await AU.signOut(); location.assign("login.html"); } catch (error) { apiError(error); }
    });
  }
  function net() { const on = navigator.onLine; $("#netDot").classList.toggle("off", !on); $("#netText").textContent = on ? "Online" : "Offline · queue on"; }
  addEventListener("online", () => {
    net();
    if (!S.queue.length) return;
    if (!API.DEMO_MODE && !VC.busy) void processQueued(S.queue[0].id);
    else toast("Wapas online", `${S.queue.length} voice entry process karni hai (Home).`);
  });
  addEventListener("offline", net);
  function clock() { const d = new Date(); $("#clock").innerHTML = `${d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}<br>${fmtTime(d)}`; }
  function soundIcon() { $("#btnSound use").setAttribute("href", S.settings.tts || S.settings.sound ? "#i-vol" : "#i-mute"); }

  const CHIPS = {
    home: ["Ramesh ne 300 diye", "Do Maggie, ek tel", "Aaj ka plan"],
    khata: ["Ramesh ko 450 udhaar", "Verma ji ko 200 udhaar", "Naya khata, Pappu Yadav, 9876500000, Gali 2", "Sunita ka kitna baaki hai"],
    stock: ["Parle-G paanch carton aaya, 48 ka carton", "Atta 48 ka kar do", "Fortune kitna bacha hai", "saadhe teen kilo cheeni, cash"],
    calls: ["Jinka mahine bhar se baaki hai, unko call karo", "Verma ji ko call karo"],
    passport: ["Aaj ka hisaab", "Aaj ka plan"],
    settings: ["Ramesh ko dedh sau udhaar"],
  };
  function chips() {
    $("#chips").innerHTML = `<span class="label">Try saying</span>` + (CHIPS[current] || []).map((c) => `<button type="button" data-chip="${esc(c)}">“${esc(c)}”</button>`).join("");
    $$("#chips [data-chip]").forEach((b) => b.addEventListener("click", () => runText(b.dataset.chip, { chip: true })));
  }

  /* ========================================================================
     VOICE CONVERSATION
     ======================================================================== */
  const sheetEl = $("#vsheet"), vsBody = $("#vsBody"), vsState = $("#vsState"), micBtn = $("#mic"), hintEl = $("#dockHint");
  const waveEl = $("#vsWave");
  waveEl.innerHTML = Array.from({ length: 28 }, () => "<i></i>").join("");
  const waveBars = $$("i", waveEl);
  class Cancel extends Error {}
  const VC = { run: 0, busy: false, listening: false, failures: 0, interpret: null, finish: null, closeT: null, voiceMode: false };

  const sheet = (on) => { sheetEl.classList.toggle("on", on); if (on) clearTimeout(VC.closeT); };
  const setState = (t) => { vsState.textContent = t; };
  const add = (html) => { const t = document.createElement("template"); t.innerHTML = html.trim(); const n = t.content.firstElementChild; vsBody.appendChild(n); vsBody.scrollTop = vsBody.scrollHeight; return n; };
  const guard = (run) => { if (run !== VC.run) throw new Cancel(); };
  let speechRequest;
  async function say(text, force) {
    if (!S.settings.tts && !force) return;
    // typed entries and chips get answers on screen only: no voice, no text-to-speech cost.
    // The ▶ play buttons (morning plan, summaries, call demo) pass force and still speak.
    if (!force && !VC.voiceMode) return;
    text = L(text);
    if (!API.DEMO_MODE && navigator.onLine && text) {
      speechRequest?.abort();
      const pending = new AbortController();
      speechRequest = pending;
      try {
        const blob = await API.tts(text, ttsLang(text), pending.signal);
        if (pending.signal.aborted) return;
        const url = URL.createObjectURL(blob);
        try { if (await VO.play(url, S.settings.rate)) return; }
        finally { URL.revokeObjectURL(url); }
      } catch (error) { if (error.name === "AbortError") return; }
      finally { if (speechRequest === pending) speechRequest = null; }
    }
    await VO.speak(text, { rate: S.settings.rate, english: EN() || (TE() && ttsLang(text) === "en-IN") });
  }
  function level(buf) { waveBars.forEach((b, i) => { b.style.height = Math.max(3, (buf[i % buf.length] / 255) * 24) + "px"; }); }

  function cancelAll(msg) {
    msg = msg && L(msg);
    VC.run++; VC.busy = false; VC.listening = false; VC.finish = null; VC.interpret = null;
    speechRequest?.abort(); VO.abort(); VO.hush();
    micBtn.classList.remove("is-live", "is-busy");
    hintEl.textContent = "Hold to speak";
    if (msg) { add(`<div class="vs-done grey"><span class="chk2"><svg width="16" height="16"><use href="#i-x"/></svg></span><span>${esc(msg)}</span></div>`); VC.closeT = setTimeout(() => sheet(false), 1400); }
    else sheet(false);
  }

  async function sarvamFinal(res, run) {
    setState("Samajh rahi hoon…");
    try {
      const result = await API.stt(res.clip, sttLang());
      guard(run);
      return { ...res, text: result.transcript, confidence: result.confidence ?? (res.confidence || 0.9), remoteClip: result.clip_id, noStt: false };
    } catch (error) {
      guard(run);
      const retry = !navigator.onLine || ["network", "speech_timeout", "speech_unavailable", "database_unavailable"].includes(error.code);
      if (error.code !== "no_speech") apiError(error);
      return { ...res, text: "", noStt: retry, clip: retry ? res.clip : null };
    }
  }
  /** Capture one utterance. Returns {text, confidence, clip, secs} (text may be ""). */
  async function capture(run, { silenceMs, maxMs = 15000, record = true, label = "Sun rahi hoon…" } = {}) {
    const offline = !navigator.onLine;
    VC.listening = true;
    micBtn.classList.add("is-live");
    setState(offline ? "Offline · recording" : label);
    hintEl.textContent = offline ? "Recording… (offline)" : U("Bol rahe hain… chup hone par ruk jayega");
    const heard = add(`<div class="vs-heard"><span class="interim">…</span><span class="caret"></span></div>`);
    try {
      let res = await VO.listen({
        lang: S.settings.lang, silenceMs: silenceMs || S.settings.silenceMs, maxMs, record, recordOnly: offline,
        onLevel: level,
        onInterim: (t) => { heard.innerHTML = `${esc(t)}<span class="caret"></span>`; },
      });
      guard(run);
      // nothing was said: do not send silence to Sarvam (saves speech-to-text credits)
      if (!API.DEMO_MODE && record && res.clip && !offline && res.speech !== false) res = await sarvamFinal(res, run);
      heard.innerHTML = esc(res.text) || `<span class="interim">${res.noStt ? (offline ? "Recorded (offline)" : "Recorded") : L("Kuch suna nahi")}</span>`;
      return { ...res, offline, node: heard };
    } catch (e) {
      if (e instanceof Cancel) throw e;
      guard(run);
      if (!API.DEMO_MODE && record && e.clip && navigator.onLine && e.code !== "mic" && e.speech !== false) {
        const res = await sarvamFinal({ text: "", clip: e.clip }, run);
        heard.textContent = res.text || L("Kuch suna nahi");
        return { ...res, offline: !navigator.onLine, node: heard };
      }
      heard.remove();
      if (e.code === "mic" || e.code === "not-allowed" || e.code === "service-not-allowed") { toast(U("Mic band hai"), U("Browser mein microphone allow kijiye, ya neeche likh kar entry kijiye."), "warn"); $("#typeForm").classList.add("flash"); return { text: "", blocked: true }; }
      if (e.code === "network") return { text: "", clip: e.clip, offline: true, noStt: true };
      return { text: "", error: e.code };
    } finally {
      VC.listening = false;
      micBtn.classList.remove("is-live");
      level(new Uint8Array(1));
    }
  }

  /** Ask a question: buttons, voice answer, or typed answer — whichever comes first. */
  function ask(run, q, opts, { k = "Sawaal", warn = false, interpret, note, field = null } = {}) {
    q = L(q);
    k = (HI() ? HI_LABELS[k] : TE() ? TE_LABELS[k] || EN_LABELS[k] : EN() && EN_LABELS[k]) || k;
    return new Promise(async (resolve, reject) => {
      const box = add(`<div class="vs-ask ${warn ? "warn" : ""}"><span class="label">${esc(k)}</span><q>${esc(q)}</q>${note ? `<span class="label" style="text-transform:none;letter-spacing:0;font-family:var(--f-sans);font-size:13.5px;opacity:.8">${esc(note)}</span>` : ""}${field ? `<form class="vs-field" novalidate><input type="${field.type || "text"}" inputmode="${field.inputmode || "text"}" autocomplete="${field.autocomplete || "off"}" maxlength="${field.maxlength || 40}" placeholder="${esc(field.placeholder || "")}" aria-label="${esc(field.label || q)}"><button type="submit">${esc(field.submit || U("Save"))}</button></form>` : ""}<div class="vs-opts">${opts.map((o, i) => `<button type="button" data-i="${i}" class="${o.cls || ""}">${esc(button(o.label))}</button>`).join("")}</div></div>`);
      setState(k);
      let done = false;
      const finish = (v) => { if (done) return; done = true; VC.finish = null; VC.interpret = null; VO.abort(); if (!API.DEMO_MODE) { speechRequest?.abort(); VO.hush(); } $$("button, input", box).forEach((b) => (b.disabled = true)); resolve(v); };
      VC.finish = finish; VC.interpret = interpret;
      $$(".vs-opts button", box).forEach((b) => b.addEventListener("click", () => finish({ ...opts[b.dataset.i], via: "button" })));
      const form = $(".vs-field", box);
      if (form) {
        const input = $("input", form);
        form.addEventListener("submit", (e) => {
          e.preventDefault();
          const typed = input.value.trim();
          const v = typed ? interpret(typed) : null;
          if (v && v.value !== "skip") return finish({ ...v, via: "typed", text: typed });
          input.setAttribute("aria-invalid", "true"); input.focus();
          if (field.error) toast(field.error[0], field.error[1], "warn");
        });
        input.addEventListener("input", () => input.removeAttribute("aria-invalid"));
        if (!VC.voiceMode) setTimeout(() => { if (!done) input.focus(); }, 60);   // typing flow: the cursor waits in the box
      }
      try {
        VO.chime("ask");
        await say(q);
        guard(run);
        for (let tries = 0; tries < 2 && !done; tries++) {
          if (!VC.voiceMode || !VO.supported.stt || !navigator.onLine) break;
          const res = await capture(run, { silenceMs: 2200, maxMs: 9000, record: false, label: L("Jawab sun rahi hoon…") });
          if (done) return;
          if (res.blocked) break;
          if (res.text) {
            const v = interpret(res.text);
            if (v) return finish({ ...v, via: "voice", text: res.text });
            await say("Samajh nahi aaya. Button dabaiye ya phir boliye.");
            guard(run);
          } else break;
        }
        if (!done) { setState(T("Button dabaiye ya likhiye", "Tap a button or type", "బటన్ నొక్కండి లేదా టైప్ చేయండి", "बटन दबाइए या लिखिए")); hintEl.textContent = T("Button dabaiye, ya mic dabaa ke jawab dijiye", "Tap a button, or hold the mic and answer", "బటన్ నొక్కండి, లేదా మైక్ నొక్కి జవాబు చెప్పండి", "बटन दबाइए, या माइक दबाकर जवाब दीजिए"); }
      } catch (e) { if (!done) { done = true; reject(e); } }
    });
  }
  const yn = (txt) => { const a = N.answer(txt, S.settings.lang); return a.kind === "yes" ? { value: "yes" } : a.kind === "no" ? { value: "no" } : a.kind === "correction" ? { value: "correction", text: txt } : null; };

  /* --------------------------- Entry points ------------------------------ */
  async function begin() {
    if (!API.DEMO_MODE && !S.shopId) return toast("Shop loading", "Try again in a moment.", "warn");
    if (VC.busy) { if (VC.listening) VO.stop(); return; }
    const run = ++VC.run;
    VC.busy = true; VC.voiceMode = true;
    vsBody.innerHTML = ""; sheet(true);
    micBtn.classList.add("is-busy");
    try {
      VO.hush();
      if (!VO.supported.stt && (API.DEMO_MODE || !VO.supported.rec) && navigator.onLine) {
        add(`<div class="vs-ask"><span class="label">Typing mode</span><q>${U(U("Is browser mein voice nahi chalti. Neeche likh kar entry kijiye (Chrome ya Edge mein voice chalegi)."))}</q></div>`);
        $("#typeForm").classList.add("flash"); $("#typeInput").focus();
        VC.busy = false; micBtn.classList.remove("is-busy"); return;
      }
      const res = await capture(run, {});
      if (res.blocked) { VC.busy = false; micBtn.classList.remove("is-busy"); sheet(false); return; }
      await handle(run, { text: res.text, confidence: res.confidence, clip: res.clip, remoteClip: res.remoteClip, secs: res.secs, offline: res.offline, noStt: res.noStt });
    } catch (e) { if (!(e instanceof Cancel)) { console.error(e); cancelAll("Kuch gadbad hui. Phir se boliye."); } }
  }

  async function processQueued(id) {
    if (API.DEMO_MODE || VC.busy || !navigator.onLine) return;
    const q = S.queue.find((entry) => entry.id === id);
    if (!q) return;
    const run = ++VC.run;
    VC.busy = true; VC.voiceMode = false; vsBody.innerHTML = ""; sheet(true);
    setState("Samajh rahi hoon…");
    try {
      const blob = await VO.clips.get(q.clipId); guard(run);
      if (!blob) throw new Error("The recording is unavailable on this device.");
      const result = await API.stt(blob, sttLang()); guard(run);
      S.queue = S.queue.filter((entry) => entry.id !== id);
      saveQueue(); await VO.clips.remove(q.clipId); guard(run);
      add(`<div class="vs-heard">${esc(result.transcript)}</div>`);
      await handle(run, { text: result.transcript, confidence: result.confidence ?? 0.9, clip: blob, remoteClip: result.clip_id, secs: q.secs });
    } catch (error) {
      if (error instanceof Cancel) return;
      apiError(error); cancelAll("Voice entry abhi process nahi hui.");
    }
  }
  async function runText(text, { chip = false, prefillOnly = false } = {}) {
    if (!API.DEMO_MODE && !S.shopId) return toast("Shop loading", "Try again in a moment.", "warn");
    if (prefillOnly) { $("#typeInput").value = text; $("#typeInput").focus(); return; }
    if (VC.finish && VC.interpret) { // answering a pending question by typing
      const v = VC.interpret(text);
      if (v) { add(`<div class="vs-heard">${esc(text)}</div>`); VC.finish({ ...v, via: "typed", text }); }
      else toast(U("Samajh nahi aaya"), U("Haan / Nahi ya option ka naam likhiye."), "warn");
      return;
    }
    if (VC.busy) cancelAll();
    const run = ++VC.run;
    VC.busy = true; VC.voiceMode = false; vsBody.innerHTML = ""; sheet(true); micBtn.classList.add("is-busy");
    add(`<div class="vs-heard">${esc(text)}</div>`);
    try {
      let clip = null;
      if (ui.pendingQueue) { const q = S.queue.find((x) => x.id === ui.pendingQueue); if (q) { clip = { existingId: q.clipId }; S.queue = S.queue.filter((x) => x.id !== q.id); store.save(); } ui.pendingQueue = null; $("#typeInput").placeholder = "Or type an entry"; }
      await handle(run, { text, confidence: 1, clip, typed: !chip, chip, shown: true });
    } catch (e) { if (!(e instanceof Cancel)) { console.error(e); cancelAll("Kuch gadbad hui."); } }
  }

  /* --------------------------- The brain --------------------------------- */
  async function handle(run, src) {
    // offline: keep the clip, process later
    if ((src.offline || src.noStt) && !src.text) {
      if (src.clip) {
        const id = D.uid("clip");
        await VO.clips.put(id, src.clip);
        S.queue.push({ id: D.uid("q"), ts: Date.now(), clipId: id, secs: src.secs });
        saveQueue();
        add(`<div class="vs-done grey"><span class="chk2">⏳</span><span>${L("Baad mein process hoga.")}<small>${T("Internet aate hi Home par dikhega. Voice clip safe hai.", "It will show on Home once you're online. The voice clip is safe.", "ఇంటర్నెట్ రాగానే హోమ్‌లో కనిపిస్తుంది. వాయిస్ క్లిప్ సురక్షితంగా ఉంది.", "इंटरनेट आते ही होम पर दिखेगा। वॉइस क्लिप सुरक्षित है।")}</small></span></div>`);
        await say("Baad mein process hoga.");
        finishRun(run, 1800); return;
      }
    }
    const text = (src.text || "").trim();
    const confidence = src.typed || src.chip ? 1 : src.confidence ?? 0.8;
    let r;
    if (!API.DEMO_MODE && text && navigator.onLine) {
      try { r = await API.understand(text, confidence); } catch {}
      guard(run);
    }
    r ??= N.understand(text, S, { sttConfidence: confidence });
    src.llm = r.llm_json;
    if (r.corrected && src.node == null) {
      const last = $$(".vs-heard", vsBody).pop();
      if (last) last.innerHTML = esc(text).replace(/(nahi nahi|nahin nahin|galat|no no|sorry)(.*)$/i, '<span style="color:var(--sindoor)">$1$2</span>');
    }
    add(`<details class="vs-json"><summary>Understood as JSON · conf ${r.confidence}</summary>${esc(JSON.stringify({ intent: r.intent, customer: r.customer, items: r.items.map((i) => ({ id: i.id, qty: i.qty })), amount: r.amount, payment_type: r.payment_type, confidence: r.confidence }, null, 1))}</details>`);

    if (!text || r.confidence < 0.6 || r.intent === "unknown") return fail(run, text);
    VC.failures = 0;

    switch (r.intent) {
      case "undo": {
        const last = [...S.ledger].reverse().find((e) => !e.voided && e.type !== "customer");
        if (!last) return cancelAll(T("Hatane ke liye koi entry nahi hai.", "There's no entry to remove.", "తీసేయడానికి ఎంట్రీ లేదు.", "हटाने के लिए कोई एंट्री नहीं है।"));
        const d = describe(last), lc = last.customerId ? cust(last.customerId) : null;
        const what = `${lc ? lc.short + ", " : ""}${d.tag}${d.amt != null ? " " + m(d.amt) : ""}`;
        const a = await ask(run, T(`Pichli entry: ${what}. Hata doon?`, `Last entry: ${what}. Remove it?`, `చివరి ఎంట్రీ: ${what}. తీసేయమంటారా?`, `पिछली एंट्री: ${what}। हटा दूँ?`), yesNo, { k: T("Galat entry", "Wrong entry", "తప్పు ఎంట్రీ", "गलत एंट्री"), interpret: yn });
        if (a.value !== "yes") return cancelAll("Theek hai.");
        const msg = await removeEntryById(last.id);
        add(`<div class="vs-done grey"><span class="chk2">↶</span><span>${esc(msg || "")}</span></div>`);
        await say(msg || "");
        return finishRun(run, 2200);
      }
      case "cancel": return cancelAll("Theek hai, ruk gaye.");
      case "plan": case "summary": return spokenIn(run, r.intent);
      case "set_phone": {
        const c = await resolveCustomer(run, r); if (!c) return cancelAll("Theek hai, cancel.");
        if (c.phone !== r.phone) {
          const a = await ask(run, T(`${c.short} ka number ${fmtPhone(r.phone)}${c.phone ? ` (pehle ${fmtPhone(c.phone)})` : ""}. Save karoon?`, `Save ${fmtPhone(r.phone)} as ${c.short}'s number${c.phone ? ` (was ${fmtPhone(c.phone)})` : ""}?`, `${c.short} నంబర్ ${fmtPhone(r.phone)}${c.phone ? ` (ముందు ${fmtPhone(c.phone)})` : ""}. సేవ్ చేయాలా?`, `${c.short} का नंबर ${fmtPhone(r.phone)}${c.phone ? ` (पहले ${fmtPhone(c.phone)})` : ""}। सेव करूँ?`), yesNo, { k: "Phone", interpret: yn });
          if (a.value !== "yes") return cancelAll("Theek hai, nahi likha.");
          if (!(await savePhone(c, r.phone))) return finishRun(run, 1500);
        }
        const msg = T(`${c.short} ka number save ho gaya: ${fmtPhone(r.phone)}.`, `Saved ${c.short}'s number: ${fmtPhone(r.phone)}.`, `${c.short} నంబర్ సేవ్ అయింది: ${fmtPhone(r.phone)}.`, `${c.short} का नंबर सेव हो गया: ${fmtPhone(r.phone)}।`);
        add(`<div class="vs-done"><span class="chk2">☎</span><span>${esc(msg)}</span></div>`);
        await say(msg); location.hash = "#khata/" + c.id; refresh(); return finishRun(run, 2200);
      }
      case "balance": {
        const c = await resolveCustomer(run, r); if (!c) return cancelAll("Theek hai.");
        const bal = D.balance(S, c.id), od = D.overdueDays(S, c.id);
        const msg = bal > 0 ? T(`${c.short} ke ${m(bal)} baaki hain${od ? `, ${od} din se` : ""}.`, `${c.short} owes ${m(bal)}${od ? `, for ${od} days` : ""}.`, `${c.short} ${m(bal)} బాకీ ఉన్నారు${od ? `, ${od} రోజులుగా` : ""}.`, `${c.short} के ${m(bal)} बाकी हैं${od ? `, ${od} दिन से` : ""}।`) : T(`${c.short} ka khata clear hai.`, `${c.short}'s account is clear.`, `${c.short} ఖాతా క్లియర్‌గా ఉంది.`, `${c.short} का खाता साफ़ है।`);
        add(`<div class="vs-done grey"><span class="chk2">₹</span><span>${esc(msg)}</span></div>`);
        await say(msg); location.hash = "#khata/" + c.id; return finishRun(run, 2200);
      }
      case "stock_query": {
        const it = item(r.items[0].id), s = D.itemStats(S, it.id);
        const msg = T(`${shortItem(it)} ${it.stock} bacha hai${isFinite(s.daysLeft) ? `, lagbhag ${Math.max(0, Math.floor(s.daysLeft))} din ka` : ""}.`, `${it.stock} ${shortItem(it)} left${isFinite(s.daysLeft) ? `, about ${Math.max(0, Math.floor(s.daysLeft))} days' worth` : ""}.`, `${shortItem(it)} ${it.stock} మిగిలి ఉంది${isFinite(s.daysLeft) ? `, సుమారు ${Math.max(0, Math.floor(s.daysLeft))} రోజులకు సరిపోతుంది` : ""}.`, `${shortItem(it)} ${it.stock} बचा है${isFinite(s.daysLeft) ? `, लगभग ${Math.max(0, Math.floor(s.daysLeft))} दिन का` : ""}।`);
        add(`<div class="vs-done grey"><span class="chk2">📦</span><span>${esc(msg)}</span></div>`);
        await say(msg); return finishRun(run, 2200);
      }
      case "call": return voiceCall(run, r);
    }

    // ---------- build the action, asking only what's missing ----------
    const act = { intent: r.intent };
    let c = null;
    if (r.intent === "new_customer") {
      act.name = r.name;
      if (!act.name) { const a = await ask(run, "Naam kya hai?", [], { k: U("Naya khata"), interpret: (t) => { const nm = N.nameIn(t); return nm ? { value: nm } : null; } }); act.name = a.value; }
      act.phone = r.phone || await askPhone(run, act.name); act.area = r.customer.area;
      const dup = S.customers.find((x) => x.name.toLowerCase() === act.name.toLowerCase());
      return confirmAndSave(run, src, act, null, { note: dup ? `${dup.name} (${dup.area}) naam ka khata pehle se hai. Naya alag khata banega.` : null });
    }
    if (r.intent === "stock_in") { act.itemId = r.items[0].id; act.qty = r.qty; act.cartons = r.items[0].qty; act.pack = r.packSize || item(act.itemId).pack; }
    if (r.intent === "price") { act.itemId = r.items[0].id; act.price = r.price; }
    if (r.intent === "sale") {
      act.items = r.items.filter((x) => x.qty > 0).map((x) => ({ id: x.id, qty: x.qty, replaced: x.replaced }));
      act.extras = (r.extras || []).filter((x) => x.amount > 0).map((x) => ({ name: x.name, amount: x.amount, replaced: x.replaced }));
      // items the shop has not priced yet ("do kilo atta" in a new shop): ask, then save as an amount line
      for (const u of r.unpriced || []) {
        const a = await ask(run, T(`${u.label} kitne ka?`, `How much for ${u.label}?`, `${u.label} ఎంత?`, `${u.label} कितने का?`), [], { k: T("Daam", "Price", "ధర", "दाम"), interpret: (t) => { const n = N.numberize(N.normalize(t).split(" ")).find((x) => typeof x === "object"); return n ? { value: n.n } : null; } });
        act.extras.push({ name: u.label, amount: a.value });
      }
      act.payType = r.payment_type;
      if (r.customer.ids.length || r.customer.unknown) { c = await resolveCustomer(run, r); if (!c) return cancelAll("Theek hai, cancel."); }
      else if (act.payType === "udhaar") { c = await resolveCustomer(run, r); if (!c) return cancelAll("Theek hai, cancel."); }
      if (c && !act.payType) {
        const a = await ask(run, "Cash ya udhaar?", [{ label: "Cash", value: "cash" }, { label: "UPI", value: "upi" }, { label: U("Udhaar"), value: "udhaar", cls: "yes" }], { k: "Payment", interpret: (t) => { const k = N.answer(t, S.settings.lang).kind; return ["cash", "upi", "udhaar"].includes(k) ? { value: k } : null; } });
        act.payType = a.value;
      }
      if (!act.payType) act.payType = "cash"; // a bill with no name is a cash sale
      act.customerId = c ? c.id : null;
    }
    if (["udhaar", "payment", "udhaar_or_payment"].includes(r.intent)) {
      c = await resolveCustomer(run, r); if (!c) return cancelAll("Theek hai, cancel.");
      act.customerId = c.id;
      act.amount = r.amount;
      if (act.amount == null) {
        const a = await ask(run, "Kitne rupaye?", [], { k: "Amount", interpret: (t) => { const n = N.numberize(N.normalize(t).split(" ")).find((x) => typeof x === "object"); return n ? { value: n.n } : null; } });
        act.amount = a.value;
      }
      if (r.intent === "udhaar_or_payment") {
        const a = await ask(run, T(`${m(act.amount)} udhaar likhna hai ya paise mile?`, `${m(act.amount)}: is this credit given, or money received?`, `${m(act.amount)} అప్పు రాయాలా, లేక డబ్బు అందిందా?`, `${m(act.amount)} उधार लिखना है या पैसे मिले?`), [{ label: U("Udhaar"), value: "udhaar" }, { label: "Paise mile", value: "payment", cls: "yes" }], { k: "Kya hua?", interpret: (t) => { const k = N.answer(t, S.settings.lang).kind; return k === "udhaar" ? { value: "udhaar" } : k === "payment" || k === "cash" ? { value: "payment" } : null; } });
        act.intent = a.value;
      }
    }

    // ---------- safety checks ----------
    src.acknowledgements = {};
    const credit = act.intent === "udhaar" || (act.intent === "sale" && act.payType === "udhaar");
    const amountNow = act.intent === "sale" ? saleTotal(act) : act.amount;
    if (c && credit) {
      const usual = D.usualUdhaar(S, c.id);
      if (amountNow > 10000 || (usual > 0 && amountNow > usual * 5)) {
        const a = await ask(run, T(`${m(amountNow)}? Yeh ${c.short} ke usual ${usual ? m(usual) : ""} se kaafi zyada hai. Pakka likhoon?`, `${m(amountNow)}? That's much more than ${c.short}'s usual ${usual ? m(usual) : ""}. Should I save it?`, `${m(amountNow)}? ఇది ${c.short} సాధారణ ${usual ? m(usual) : ""} కంటే చాలా ఎక్కువ. ఖచ్చితంగా రాయాలా?`, `${m(amountNow)}? यह ${c.short} के आम ${usual ? m(usual) : ""} से काफ़ी ज़्यादा है। पक्का लिखूँ?`), yesNo, { k: "Dobara check", warn: true, interpret: yn });
        if (a.value !== "yes") return cancelAll("Theek hai, nahi likha.");
        src.acknowledgements.unusual = true;
      }
      const bal = D.balance(S, c.id), od = D.overdueDays(S, c.id);
      if (bal > 0 && od >= 30) {
        const a = await ask(run, T(`${c.short} ke ${m(bal)} pehle se baaki hain, ${od} din se. Phir bhi likh doon?`, `${c.short} already owes ${m(bal)}, for ${od} days. Add this anyway?`, `${c.short} ఇప్పటికే ${m(bal)} బాకీ ఉన్నారు, ${od} రోజులుగా. అయినా రాయాలా?`, `${c.short} के ${m(bal)} पहले से बाकी हैं, ${od} दिन से। फिर भी लिख दूँ?`), yesNo, { k: "Late payer", warn: true, interpret: yn });
        if (a.value !== "yes") return cancelAll("Theek hai, nahi likha. Kuch save nahi hua.");
        src.acknowledgements.late = true;
      }
    } else if (act.intent === "payment" && amountNow > 10000) {
      const a = await ask(run, T(`${m(amountNow)} mile? Bada amount hai. Pakka?`, `Received ${m(amountNow)}? That's a big amount. Are you sure?`, `${m(amountNow)} అందిందా? పెద్ద మొత్తం. ఖచ్చితమా?`, `${m(amountNow)} मिले? बड़ी रकम है। पक्का?`), yesNo, { k: "Dobara check", warn: true, interpret: yn });
      if (a.value !== "yes") return cancelAll("Theek hai, nahi likha.");
      src.acknowledgements.unusual = true;
    }
    return confirmAndSave(run, src, act, c, { corrected: r.corrected });
  }

  async function resolveCustomer(run, r) {
    let ids = r.customer.ids;
    if (ids.length === 1) return cust(ids[0]);
    if (ids.length > 1) {
      const cs = ids.map(cust);
      const sameArea = new Set(cs.map((c) => c.area)).size < cs.length;
      const q = sameArea ? cs.map((c) => c.name).join(T(" ya ", " or ", " లేదా ", " या ")) + "?" : T(cs.map((c) => `${c.area} wale`).join(" ya ") + "?", `Which one: ${cs.map((c) => c.area).join(" or ")}?`, cs.map((c) => `${c.area} వారు`).join(" లేదా ") + "?", cs.map((c) => `${c.area} वाले`).join(" या ") + "?");
      const a = await ask(run, q, cs.map((c) => ({ label: sameArea ? c.name : T(`${c.area} wale`, c.area, `${c.area} వారు`, `${c.area} वाले`), value: c.id })), {
        k: "Kaun se?", note: T(`${cs.length} ${cs[0].short} hain.`, `${cs.length} customers named ${cs[0].short}.`, `${cs.length} మంది ${cs[0].short} ఉన్నారు.`, `${cs.length} ${cs[0].short} हैं।`),
        interpret: (t) => {
          const area = N.findArea(N.numberize(N.normalize(t).split(" ")));
          if (area) { const hit = cs.find((c) => c.area.toLowerCase() === area.toLowerCase()); if (hit) return { value: hit.id }; }
          const rr = N.understand(t, S); const hit = cs.find((c) => rr.customer.ids.length === 1 && rr.customer.ids[0] === c.id); return hit ? { value: hit.id } : null;
        },
      });
      return cust(a.value);
    }
    if (r.customer.unknown) {
      const nm = r.customer.unknown;
      const a = await ask(run, T(`${nm} naam ka khata nahi hai. Naya khata bana doon?`, `There's no account named ${nm}. Should I create one?`, `${nm} పేరుతో ఖాతా లేదు. కొత్త ఖాతా తెరవాలా?`, `${nm} नाम का खाता नहीं है। नया खाता बना दूँ?`), yesNo, { k: "Naya khata?", interpret: yn });
      if (a.value !== "yes") return null;
      const b = await ask(run, T(`${nm} ji ko call aur WhatsApp bhej sakte hain?`, `May KathAI call and WhatsApp ${nm}?`, `${nm} గారికి KathAI కాల్ మరియు WhatsApp చేయవచ్చా?`, `${nm} जी को कॉल और WhatsApp भेज सकते हैं?`), yesNo, { k: "Permission", interpret: yn });
      const phone = r.phone || await askPhone(run, nm);
      const action = { intent: "new_customer", name: nm, consent: b.value === "yes", phone };
      let c;
      if (API.DEMO_MODE) { c = D.apply(S, action, { text: "Naya khata: " + nm, source: "voice" }); store.save(); }
      else {
        try {
          const saved = await API.saveEntry({ action, spoken_text: "Naya khata: " + nm, source: "voice", confirmed: true, request_id: crypto.randomUUID(), revision: S.revision });
          await syncAfterSave(); guard(run); c = cust(saved.entry.customerId);
        } catch (error) { if (error instanceof Cancel) throw error; apiError(error); return null; }
      }
      toast("Naya khata bana", `${nm} · ${phone ? fmtPhone(phone) + " · " : ""}${b.value === "yes" ? "call + WhatsApp allowed" : "no calls/WhatsApp"}`);
      return c;
    }
    const top = S.customers.slice().sort((x, y) => D.balance(S, y.id) - D.balance(S, x.id)).slice(0, 4);
    const a = await ask(run, "Kiske khate mein likhoon?", top.map((c) => ({ label: `${c.short} · ${c.area}`, value: c.id })), {
      k: U("Naam"), interpret: (t) => { const rr = N.understand(t + " ko", S); return rr.customer.ids.length === 1 ? { value: rr.customer.ids[0] } : null; },
    });
    return cust(a.value);
  }

  function cardFor(act, c) {
    if (act.intent === "sale") {
      const rows = (act.extras || []).map((x) => `<div class="${x.replaced ? "fix" : ""}"><span>${esc(x.name)}${x.replaced ? T(" (sudhara)", " (fixed)", " (సరిచేశారు)", " (सुधारा)") : ""}</span><span>${D.money2(x.amount)}</span></div>`).join("") + act.items.map((l) => { const it = item(l.id); return `<div class="${l.replaced ? "fix" : ""}"><span>${esc(it.name)} × ${l.qty}${l.replaced ? " (sudhara)" : ""}</span><span>${D.money2(l.qty * it.sell)}</span></div>`; }).join("");
      const total = saleTotal(act);
      const spoken = act.items.map((l) => { const it = item(l.id); return it.unit === "kg" ? `${l.qty} kilo ${it.aliases[0]}` : `${l.qty} ${shortItem(it)}`; }).concat((act.extras || []).map((x) => `${m(x.amount)} ka ${x.name}`)).join(", ");
      const spokenEn = act.items.map((l) => { const it = item(l.id); return it.unit === "kg" ? `${l.qty} kg ${shortItem(it)}` : `${l.qty} ${shortItem(it)}`; }).concat((act.extras || []).map((x) => `${x.name} ${m(x.amount)}`)).join(", ");
      const spokenHi = act.items.map((l) => { const it = item(l.id); return it.unit === "kg" ? `${l.qty} किलो ${shortItem(it)}` : `${l.qty} ${shortItem(it)}`; }).concat((act.extras || []).map((x) => `${m(x.amount)} का ${x.name}`)).join(", ");
      const spokenTe = act.items.map((l) => { const it = item(l.id); return it.unit === "kg" ? `${l.qty} కిలో ${shortItem(it)}` : `${l.qty} ${shortItem(it)}`; }).concat((act.extras || []).map((x) => `${m(x.amount)} ${x.name}`)).join(", ");
      return { total, html: `<div class="vs-card"><div class="vs-card__h"><div><b>${c ? esc(c.name) : "Cash sale"}</b><small>${c ? esc(c.area) : "Bina naam ka bill"}</small></div><span class="tag ${act.payType === "udhaar" ? "" : "tag--fast"}">${act.payType}</span></div><div class="vs-card__rows">${rows}</div><div class="vs-card__t"><span>${T("Kul", "Total", "మొత్తం", "कुल")}</span><b>${D.money2(total)}</b></div></div>`,
        q: T(`${act.corrected ? "Theek hai, " : ""}${c ? c.short + ", " : ""}${spoken}. Kul ${m(total)}, ${act.payType === "udhaar" ? "udhaar mein" : act.payType === "upi" ? "UPI se" : "cash"}. Sahi hai?`,
          `${act.corrected ? "Okay, " : ""}${c ? c.short + ", " : ""}${spokenEn}. Total ${m(total)}, ${act.payType === "udhaar" ? "on credit" : act.payType === "upi" ? "by UPI" : "in cash"}. Is that right?`,
          `${act.corrected ? "సరే, " : ""}${c ? c.short + ", " : ""}${spokenTe}. మొత్తం ${m(total)}, ${act.payType === "udhaar" ? "అప్పుగా" : act.payType === "upi" ? "UPI ద్వారా" : "క్యాష్"}. సరేనా?`, `${act.corrected ? "ठीक है, " : ""}${c ? c.short + ", " : ""}${spokenHi}। कुल ${m(total)}, ${act.payType === "udhaar" ? "उधार में" : act.payType === "upi" ? "UPI से" : "नकद"}। सही है?`) };
    }
    if (act.intent === "udhaar" || act.intent === "payment") {
      const bal = D.balance(S, c.id), after = act.intent === "udhaar" ? bal + act.amount : bal - act.amount;
      return { html: `<div class="vs-card"><div class="vs-card__h"><div><b>${esc(c.name)}</b><small>${esc(c.area)}</small></div><span class="tag ${act.intent === "payment" ? "tag--fast" : ""}">${act.intent === "payment" ? "Payment" : U("Udhaar")}</span></div><div class="vs-card__rows"><div><span>Pehle baaki</span><span>${m(bal)}</span></div><div><span>${act.intent === "payment" ? "Mile" : U("Udhaar")}</span><span>${act.intent === "payment" ? "− " : "+ "}${m(act.amount)}</span></div></div><div class="vs-card__t"><span>Ab baaki</span><b>${m(after)}</b></div></div>`,
        q: act.intent === "payment" ? T(`${c.short} se ${m(act.amount)} mile. Sahi hai?`, `Received ${m(act.amount)} from ${c.short}. Is that right?`, `${c.short} నుండి ${m(act.amount)} అందాయి. సరేనా?`, `${c.short} से ${m(act.amount)} मिले। सही है?`) : T(`${c.short}, ${m(act.amount)} udhaar. Sahi hai?`, `${c.short}, ${m(act.amount)} on credit. Is that right?`, `${c.short}, ${m(act.amount)} అప్పు. సరేనా?`, `${c.short}, ${m(act.amount)} उधार। सही है?`) };
    }
    if (act.intent === "stock_in") {
      const it = item(act.itemId);
      return { html: `<div class="vs-card"><div class="vs-card__h"><div><b>Stock aaya</b><small>${esc(it.name)} · kharid ${D.money2(it.buy)}</small></div><span class="tag">Stock</span></div><div class="vs-card__rows">${act.pack && act.qty !== act.cartons ? `<div><span>${act.cartons} carton × ${act.pack}</span><span>+${act.qty}</span></div>` : `<div><span>Aaya</span><span>+${act.qty}</span></div>`}<div><span>Pehle stock</span><span>${it.stock}</span></div></div><div class="vs-card__t"><span>Ab stock</span><b>${D.round2(it.stock + act.qty)}</b></div></div>`,
        q: T(`${shortItem(it)} ${act.qty} jod doon? Sahi hai?`, `Add ${act.qty} ${shortItem(it)} to stock?`, `${shortItem(it)} ${act.qty} స్టాక్‌లో చేర్చాలా?`, `${shortItem(it)} ${act.qty} जोड़ दूँ? सही है?`) };
    }
    if (act.intent === "price") {
      const it = item(act.itemId);
      return { html: `<div class="vs-card"><div class="vs-card__h"><div><b>${esc(it.name)}</b><small>Naya daam · kharid ${D.money2(it.buy)}</small></div><span class="tag">Price</span></div><div class="vs-card__t"><span>${m(it.sell)} →</span><b>${D.money2(act.price)}</b></div></div>`,
        q: T(`${shortItem(it)} ab ${m(it.sell)} se ${m(act.price)}. Theek hai?`, `Change ${shortItem(it)} from ${m(it.sell)} to ${m(act.price)}?`, `${shortItem(it)} ధర ${m(it.sell)} నుండి ${m(act.price)} కి మార్చాలా?`, `${shortItem(it)} अब ${m(it.sell)} से ${m(act.price)}। ठीक है?`) };
    }
    if (act.intent === "new_customer") {
      return { html: `<div class="vs-card"><div class="vs-card__h"><div><b>${esc(act.name)}</b><small>${esc(act.area || "Area nahi bataya")} · ${esc(act.phone || "Phone nahi bataya")}</small></div><span class="tag">${U(U("Naya khata"))}</span></div></div>`,
        q: T(`${act.name} ji${act.area ? ", " + act.area : ""}. Khata bana doon?`, `${act.name}${act.area ? ", " + act.area : ""}. Create the account?`, `${act.name} గారు${act.area ? ", " + act.area : ""}. ఖాతా తెరవాలా?`, `${act.name} जी${act.area ? ", " + act.area : ""}। खाता बना दूँ?`) };
    }
  }

  async function confirmAndSave(run, src, act, c, { corrected = false, note = null } = {}) {
    act.corrected = corrected;
    const card = cardFor(act, c);
    const revision = S.revision;
    add(card.html);
    const a = await ask(run, card.q, yesNo, { k: "Sahi hai?", interpret: yn, note });
    if (a.value === "correction") {
      add(`<div class="vs-heard">${esc(a.text)}</div>`);
      return handle(run, { ...src, text: `${src.text} nahi nahi ${a.text.replace(/^(nahi nahi|nahin nahin|nahi|galat)\s*,?/i, "")}` });
    }
    if (a.value !== "yes") return cancelAll("Theek hai, cancel kar diya. Kuch save nahi hua.");

    // ---- save (the only place an entry is written) ----
    let clipId = src.remoteClip ?? null;
    if (API.DEMO_MODE) {
      if (src.clip?.existingId) clipId = src.clip.existingId;
      else if (src.clip) { clipId = D.uid("clip"); await VO.clips.put(clipId, src.clip); }
    }
    guard(run);
    if (act.intent === "new_customer") {
      const b = await ask(run, T(`${act.name.split(" ")[0]} ji ko call aur WhatsApp bhej sakte hain?`, `May KathAI call and WhatsApp ${act.name.split(" ")[0]}?`, `${act.name.split(" ")[0]} గారికి KathAI కాల్ మరియు WhatsApp చేయవచ్చా?`, `${act.name.split(" ")[0]} जी को कॉल और WhatsApp भेज सकते हैं?`), yesNo, { k: "Permission", interpret: yn });
      act.consent = b.value === "yes";
    }
    const itBefore = act.itemId ? item(act.itemId).sell : 0;
    let e, saved;
    if (API.DEMO_MODE) {
      e = D.apply(S, act, { text: src.text, clipId, source: src.typed ? "typed" : "voice", conf: src.confidence });
      store.save();
    } else {
      try {
        src.requestId ??= crypto.randomUUID();
        saved = await API.saveEntry({
          action: act, spoken_text: src.text, clip_id: clipId, source: src.typed || src.chip ? "typed" : "voice",
          confirmed: true, confidence: src.typed || src.chip ? 1 : src.confidence, llm_json: src.llm,
          request_id: src.requestId, revision, acknowledgements: src.acknowledgements,
        });
        e = saved.entry;
        await syncAfterSave(); guard(run);
      } catch (error) {
        if (error instanceof Cancel) throw error;
        if (error.code === "stale_state") await syncAfterSave();
        guard(run); apiError(error);
        return cancelAll(error.code === "stale_state" ? T("Naya hisaab dekh kar phir confirm kijiye.", "The khata changed. Check it and confirm again.", "ఖాతా మారింది. చూసి మళ్ళీ నిర్ధారించండి.", "हिसाब बदल गया है। देखकर फिर से पक्का कीजिए।") : T("Entry save ki tasdeeq nahi hui.", "Could not confirm the entry was saved.", "ఎంట్రీ సేవ్ అయిందని నిర్ధారించలేకపోయాను.", "एंट्री सेव होने की पुष्टि नहीं हुई।"));
      }
    }
    if (S.settings.sound) VO.chime("ok");

    let msg = "";
    if (act.intent === "sale") {
      const owes = c ? m(D.balance(S, c.id)) : "";
      msg = c && act.payType === "udhaar"
        ? T(`${c.short} ke ${m(e.amount)} udhaar mein likh diye. Ab kul ${owes} baaki.`, `Added ${m(e.amount)} to ${c.short}'s credit. Total due now ${owes}.`, `${c.short} కి ${m(e.amount)} అప్పు రాశాను. మొత్తం బాకీ ${owes}.`, `${c.short} के ${m(e.amount)} उधार में लिख दिए। अब कुल ${owes} बाकी।`)
        : c ? T(`${c.short} se ${m(e.amount)} ${act.payType === "upi" ? "UPI se" : "cash"} mil gaye.`, `Received ${m(e.amount)} from ${c.short} ${act.payType === "upi" ? "by UPI" : "in cash"}.`, `${c.short} నుండి ${m(e.amount)} ${act.payType === "upi" ? "UPI ద్వారా" : "నగదుగా"} అందాయి.`, `${c.short} से ${m(e.amount)} ${act.payType === "upi" ? "UPI से" : "नकद"} मिल गए।`)
        : T(`${m(e.amount)} ki bikri likh di.`, `Sale of ${m(e.amount)} saved.`, `${m(e.amount)} అమ్మకం రాశాను.`, `${m(e.amount)} की बिक्री लिख दी।`);
    }
    if (act.intent === "udhaar") msg = T(`${c.short} ke ${m(act.amount)} likh diye. Ab kul ${m(D.balance(S, c.id))} baaki.`, `Added ${m(act.amount)} for ${c.short}. Total due now ${m(D.balance(S, c.id))}.`, `${c.short} కి ${m(act.amount)} రాశాను. మొత్తం బాకీ ${m(D.balance(S, c.id))}.`, `${c.short} के ${m(act.amount)} लिख दिए। अब कुल ${m(D.balance(S, c.id))} बाकी।`);
    if (act.intent === "payment") msg = T(`${m(act.amount)} mil gaye. Ab ${m(D.balance(S, c.id))} baaki.`, `Received ${m(act.amount)}. ${m(D.balance(S, c.id))} still due.`, `${m(act.amount)} అందాయి. ఇంకా ${m(D.balance(S, c.id))} బాకీ.`, `${m(act.amount)} मिल गए। अब ${m(D.balance(S, c.id))} बाकी।`);
    if (act.intent === "stock_in") msg = T(`${act.qty} ${shortItem(item(act.itemId))} jod diye. Ab stock ${item(act.itemId).stock}.`, `Added ${act.qty} ${shortItem(item(act.itemId))}. Stock is now ${item(act.itemId).stock}.`, `${act.qty} ${shortItem(item(act.itemId))} చేర్చాను. ఇప్పుడు స్టాక్ ${item(act.itemId).stock}.`, `${act.qty} ${shortItem(item(act.itemId))} जोड़ दिए। अब स्टॉक ${item(act.itemId).stock}।`);
    if (act.intent === "price") msg = T(`${shortItem(item(act.itemId))} ab ${m(itBefore)} se ${m(act.price)}.`, `${shortItem(item(act.itemId))} changed from ${m(itBefore)} to ${m(act.price)}.`, `${shortItem(item(act.itemId))} ధర ${m(itBefore)} నుండి ${m(act.price)} కి మార్చాను.`, `${shortItem(item(act.itemId))} अब ${m(itBefore)} से ${m(act.price)}।`);
    if (act.intent === "new_customer") msg = T(`${act.name} ji ka khata ban gaya.`, `Account created for ${act.name}.`, `${act.name} ఖాతా తెరిచాను.`, `${act.name} जी का खाता बन गया।`);
    if (saved && !EN()) msg = saved.replyText;   // the server writes Hinglish or Telugu; English stays local

    const custNow = c || (act.intent === "new_customer" ? (saved ? cust(e.customerId) : e) : null);
    const pills = [];
    if (clipId) pills.push(`<span class="pill ok">Voice clip saved${src.secs ? " · " + src.secs.toFixed(1) + "s" : ""}</span>`);
    else pills.push(`<span class="pill">${src.typed ? "Typed entry" : "Demo entry"}</span>`);
    pills.push(`<span class="pill">Conf ${(src.typed || src.chip ? 1 : src.confidence || 0.8).toFixed(2)}</span>`);
    if (c && c.consent.whatsapp && (!saved || !c.flags.includes("wrong")) && ["sale", "udhaar", "payment"].includes(act.intent)) {
      if (!saved) {
        S.outbox.push({ ts: Date.now(), to: c.id, kind: "voice receipt", text: `${S.store.name}: ${msg}` });
        store.save();
      }
      pills.push(`<span class="pill ok">WhatsApp receipt ✓</span>`);
      toast("WhatsApp voice receipt · simulated", `→ ${c.short}: ${msg}`, "wa");
    } else if (!c && act.intent === "sale") pills.push(`<span class="pill">Saved as proof of sale</span>`);
    add(`<div class="vs-done"><span class="chk2"><svg width="16" height="16"><use href="#i-check"/></svg></span><span>${esc(msg)}<small>Entry saved${custNow && custNow.name ? " · " + esc(custNow.name) : ""}</small></span></div>`);
    add(`<div class="vs-meta">${pills.join("")}</div>`);
    setState("Ho gaya ✓");
    await say(msg);
    finishRun(run, 1600);
    refresh();
  }

  async function fail(run, text) {
    VC.failures++;
    const line = text ? "Samajh nahi aaya. Thoda alag tareeke se boliye." : "Thoda shor hai, ek baar phir boliye.";
    add(`<div class="vs-ask warn"><span class="label">Dobara</span><q>${L(line)}</q>${text ? `<span class="label" style="text-transform:none;letter-spacing:0;font-family:var(--f-sans);font-size:14px">Suna: “${esc(text)}”</span>` : ""}</div>`);
    VO.chime("err");
    await say(line);
    guard(run);
    if (VC.failures >= 2) {
      add(`<div class="vs-ask"><span class="label">Likh kar ya button se</span><q>Neeche likhiye, ya inmein se chuniye:</q><div class="vs-opts">${(CHIPS[current] || CHIPS.home).slice(0, 3).map((c) => `<button type="button" data-chip2="${esc(c)}">${esc(c)}</button>`).join("")}</div></div>`);
      $$("[data-chip2]", vsBody).forEach((b) => b.addEventListener("click", () => runText(b.dataset.chip2, { chip: true })));
      $("#typeForm").classList.add("flash"); $("#typeInput").focus();
      VC.busy = false; micBtn.classList.remove("is-busy"); hintEl.textContent = "Likh kar entry kijiye"; VC.failures = 0;
      return;
    }
    if (VC.voiceMode && (VO.supported.stt || (!API.DEMO_MODE && VO.supported.rec)) && navigator.onLine) {
      const res = await capture(run, {});
      return handle(run, { text: res.text, confidence: res.confidence, clip: res.clip, remoteClip: res.remoteClip, secs: res.secs, offline: res.offline, noStt: res.noStt });
    }
    VC.busy = false; micBtn.classList.remove("is-busy");
  }

  function finishRun(run, delay = 1600) {
    if (run !== VC.run) return;
    VC.busy = false; micBtn.classList.remove("is-busy"); hintEl.textContent = "Hold to speak";
    VC.closeT = setTimeout(() => { if (!VC.busy) sheet(false); }, delay);
  }

  async function spoken(kind) {
    const run = ++VC.run;
    VC.busy = true; vsBody.innerHTML = ""; sheet(true);
    try { await spokenIn(run, kind); } catch (e) { if (!(e instanceof Cancel)) console.error(e); }
  }
  async function spokenIn(run, kind) {
    let t = kind === "plan" ? D.morningPlan(S, undefined, RL()).text : D.eveningSummary(S, undefined, RL()).text;
    if (!API.DEMO_MODE && !EN()) {
      try { t = (await API.summary(kind)).text; } catch (error) { apiError(error); }
      guard(run);
    }
    add(`<div class="vs-ask"><span class="label">${kind === "plan" ? T("☀ Aaj ka plan", "☀ Today's plan", "☀ ఈ రోజు ప్లాన్", "☀ आज का प्लान") : T("☾ Aaj ka hisaab", "☾ Today's summary", "☾ ఈ రోజు లెక్క", "☾ आज का हिसाब")}</span><q>${esc(t)}</q></div>`);
    setState(kind === "plan" ? T("Aaj ka plan", "Today's plan", "ఈ రోజు ప్లాన్", "आज का प्लान") : T("Aaj ka hisaab", "Today's summary", "ఈ రోజు లెక్క", "आज का हिसाब"));
    await say(t, true);
    guard(run);
    finishRun(run, 2600);
  }

  /* ========================================================================
     AI CALLS — simulated, rule-bound, plug-in ready
     ======================================================================== */
  const OUT_LABEL = { date: "Vaada", part: "Part", dispute: U("Vivaad"), cant: "Mushkil", stop: "No calls", wrong: "Galat no.", noanswer: "No answer", paid_claim: "Paid?", completed: "Done" };

  /* ------------------------------------------------- Live AI calls (Bolna)
     Rows come from Supabase; Realtime repaints the moment a call changes or finishes. */
  const LIVE = { calls: [], notes: [], tab: "scheduled", loaded: false, stop: null, shop: null, error: "" };
  const LIVE_ACTIVE = new Set(["scheduled", "dispatching", "queued", "initiated", "ringing", "in-progress", "rescheduled", "call-disconnected", "start-unknown"]);
  const LIVE_STATUS = { scheduled: "Scheduled", dispatching: "Starting", queued: "Queued", "start-unknown": "Awaiting provider confirmation", initiated: "Dialling", ringing: "Ringing", "in-progress": "On call",
    rescheduled: "Rescheduled", "call-disconnected": "Finishing", completed: "Completed", "no-answer": "No answer", busy: "Busy", failed: "Failed",
    error: "Error", canceled: "Canceled", stopped: "Stopped", skipped: "Skipped", "balance-low": "Bolna balance low" };
  const LIVE_FLAG = { verify_payment: "Verify payment", dispute: "Dispute", opt_out: "Opted out", not_reachable: "Not reachable", analysis_failed: "Check recording" };
  const promised = (k) => Boolean(k.result?.promise?.date || k.result?.promise?.amount || k.promise_date);
  async function loadLive() {
    if (API.DEMO_MODE) return;
    try { Object.assign(LIVE, await API.liveCalls(), { loaded: true, error: "" }); }
    catch (error) { LIVE.error = error.message || "Could not load calls."; }
    paintLive();
  }
  let checkingStatus = false, lastStatusCheck = 0;
  async function checkProviderStatus() {
    if (API.DEMO_MODE || current !== "calls" || document.hidden || checkingStatus || Date.now() - lastStatusCheck < 30000) return;
    checkingStatus = true;
    lastStatusCheck = Date.now();
    try { await API.syncCallStatus(); await loadLive(); }
    catch (error) { LIVE.error = error.message; paintLive(); }
    finally { checkingStatus = false; }
  }
  setInterval(checkProviderStatus, 30000);
  function liveCard(k) {
    const c = cust(k.customer_id), r = k.result || {};
    const note = LIVE.notes.find((n) => n.call_id === k.id);
    const flags = [...new Set([...(note?.flags || []), ...(r.owner_flag?.required ? r.owner_flag.reasons || [] : [])])];
    const when = k.status === "scheduled" && k.scheduled_for ? `at ${fmtTime(k.scheduled_for)} · ${fmtDay(Date.parse(k.scheduled_for))}` : `${fmtDay(Date.parse(k.updated_at || k.created_at))} ${fmtTime(k.updated_at || k.created_at)}`;
    const summary = k.summary || r.summary_for_owner || (k.status === "start-unknown" ? "Check the call in the Bolna dashboard." : k.error ? `Not placed: ${k.error.replace(/_/g, " ")}` : LIVE_ACTIVE.has(k.status) ? "Waiting for the call…" : "");
    const promise = r.promise?.amount || r.promise?.date ? `${r.promise.amount ? m(r.promise.amount) : "Payment"}${r.promise.date ? " by " + new Date(r.promise.date + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : ""}` : "";
    return `<div class="live-card ${LIVE_ACTIVE.has(k.status) ? "is-active" : ""}">
      <div class="live-card__h"><span class="av" style="${avStyle(k.customer_id)}">${initials(c ? c.name : "?")}</span>
        <span class="row__t">${esc(c ? c.name : "Customer")}<small>${esc(when)}${k.attempt > 1 ? ` · try ${k.attempt}` : ""}${k.test_mode ? " · test" : ""}</small></span>
        <span class="tag ${k.status === "completed" ? "tag--fast" : LIVE_ACTIVE.has(k.status) ? "tag--slow" : "tag--dead"}">${esc(LIVE_STATUS[k.status] || k.status)}</span></div>
      ${summary ? `<p class="live-card__s">${esc(summary)}</p>` : ""}
      ${promise || flags.length ? `<div class="live-card__f">${promise ? `<span class="tag tag--fast">Promise ${esc(promise)}</span>` : ""}${flags.map((f) => `<span class="tag tag--dead">${esc(LIVE_FLAG[f] || f.replace(/_/g, " "))}</span>`).join("")}</div>` : ""}
      ${note?.audio_path || k.recording_url ? `<div class="live-card__a">${note?.audio_path ? `<button class="bx" data-note="${esc(note.audio_path)}" type="button"><span>Voice note</span><i>▶</i></button>` : ""}${k.recording_url ? `<a class="bx" href="${esc(k.recording_url)}" target="_blank" rel="noopener"><span>Recording</span><i>↗</i></a>` : ""}</div>` : ""}
    </div>`;
  }
  function paintLive() {
    const box = $("#liveCalls");
    if (!box) return;
    const lists = {
      scheduled: LIVE.calls.filter((k) => LIVE_ACTIVE.has(k.status)),
      completed: LIVE.calls.filter((k) => !LIVE_ACTIVE.has(k.status)),
      promised: LIVE.calls.filter((k) => k.status === "completed" && promised(k)),
    };
    const shown = lists[LIVE.tab];
    box.innerHTML = `
      <div class="live__h"><span class="label">AI calls · Bolna · live</span>
        <div class="live__tabs">${[["scheduled", "Upcoming / active"], ["completed", "Finished"], ["promised", "Promised"]].map(([k, l]) => `<button type="button" data-live-tab="${k}" class="${LIVE.tab === k ? "on" : ""}">${l} <b>${lists[k].length}</b></button>`).join("")}</div></div>
      ${LIVE.error ? `<div class="empty">${esc(LIVE.error)}</div>` : !LIVE.loaded ? `<div class="empty">Loading calls…</div>`
        : shown.length ? `<div class="live__grid">${shown.map(liveCard).join("")}</div>`
        : `<div class="empty">${{ scheduled: "No calls waiting. Use \"Call now\" on a customer's page, or the daily 10 am plan adds them.", completed: "Finished calls and their summaries appear here.", promised: "Customers who promised a date or amount appear here." }[LIVE.tab]}</div>`}`;
    $$("[data-live-tab]", box).forEach((b) => b.addEventListener("click", () => { LIVE.tab = b.dataset.liveTab; paintLive(); }));
    $$("[data-note]", box).forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      const url = await API.noteUrl(b.dataset.note);
      if (url) await VO.play(url, S.settings.rate); else toast("Voice note", "Could not open the voice note.", "warn");
      b.disabled = false;
    }));
  }
  function watchLive() {
    if (API.DEMO_MODE || !S.shopId) { if (LIVE.stop) { LIVE.stop(); LIVE.stop = null; LIVE.shop = null; } return; }
    if (LIVE.stop && LIVE.shop === S.shopId) return;
    if (LIVE.stop) LIVE.stop();
    LIVE.shop = S.shopId;
    LIVE.stop = API.watchCalls(S.shopId, (kind, change) => {
      if (kind === "note" && change.new) toast(change.new.title, change.new.body, change.new.kind === "call_summary" ? "ok" : "warn");
      loadLive();
      if (kind === "call" && change.new?.status === "completed") syncAfterSave();   // promise dates and flags on the customer
    });
    loadLive();
  }
  const CALL = { running: false, starting: false, timer: null };
  function pickOutcome(c) {
    if (ui.sim !== "auto") return ui.sim;
    const od = D.overdueDays(S, c.id), late = c.late || od >= 45;
    const w = late ? [["cant", 0.35], ["dispute", 0.2], ["part", 0.2], ["noanswer", 0.15], ["date", 0.1]] : [["date", 0.5], ["part", 0.3], ["cant", 0.15], ["stop", 0.05]];
    let x = Math.random(); for (const [k, p] of w) { if ((x -= p) <= 0) return k; } return w[0][0];
  }
  /* A signed-in shop places a real phone call through Bolna (start-call Edge Function).
     The result arrives later through Realtime and shows in the live Calls panel. */
  async function bolnaCall(c) {
    const body = $("#cwBody"), win = $("#callwin");
    const note = (text, role = "ai") => {
      if (!body) return;
      const n = document.createElement("div");
      n.className = `msg msg--${role}`;
      n.innerHTML = `<span class="msg__who">Bolna AI</span><span class="msg__text">${esc(text)}</span>`;
      body.appendChild(n); body.scrollTop = body.scrollHeight;
    };
    CALL.running = true;
    if (body) {
      $("#cwAv").textContent = initials(c.name);
      $("#cwWho").innerHTML = `${esc(c.name)}<small>Real phone call · Bolna AI</small>`;
      body.innerHTML = ""; win.classList.add("is-live");
    }
    note(`Starting a real call for ${c.short}…`);
    try {
      const started = await API.startCall(c.id);
      const message = started.test_mode ? "Test call requested for your configured test number." : `Call requested for ${c.short}.`;
      note(message + " The Calls panel will show whether anyone answers.");
      toast(LIVE_STATUS[started.status] || "Call requested", message);
      loadLive();
      return "started";
    } catch (error) {
      const title = error.code === "duplicate_call" ? "Call already requested"
        : ["bolna_down", "network"].includes(error.code) ? "Call status unconfirmed" : "Call not started";
      note(title + ": " + error.message, "cust");
      toast(title, error.message, "warn");
      return null;
    } finally {
      if (win) win.classList.remove("is-live");
      CALL.running = false;
    }
  }
  async function runCall(c) {
    if (!API.DEMO_MODE) return bolnaCall(c);
    const body = $("#cwBody"), win = $("#callwin");
    if (!body) return;
    const bal = D.balance(S, c.id);
    let remoteCall;
    const outcome = remoteCall?.outcome ?? pickOutcome(c);
    const d1 = new Date(Date.now() + 7 * D.DAY), d2 = new Date(Date.now() + 14 * D.DAY);
    const half = Math.max(100, Math.round(bal / 2 / 50) * 50);
    const OPEN = remoteCall?.transcript[0] ?? `Namaste ${c.short}, ${S.store.name} ki taraf se AI sahayak bol rahi hoon. Call record ho rahi hai. Aapke ${m(bal)} baaki hain. Kab tak de payenge?`;
    const S2 = remoteCall ? {
      lines: remoteCall.transcript.slice(1).map((text, i) => [i % 2 ? "a" : "c", text]),
      sum: remoteCall.summary, promise: remoteCall.promise,
      remoteLink: remoteCall.upiLink,
    } : {
      date: { lines: [["c", `Haan ji, ${d1.getDate()} tareekh tak de dunga.`], ["a", `Ji, ${d1.getDate()} tareekh likh liya. UPI link bhej rahi hoon.`]], sum: `${c.short} ne ${d1.getDate()} tareekh ka vaada kiya. UPI link bheja.`, promise: d1.getTime(), upi: bal },
      part: { lines: [["c", `Abhi poora nahi, ${half} de sakta hoon.`], ["a", `Koi baat nahi. Baaki ${m(bal - half)} kab tak?`], ["c", "Agle hafte."], ["a", `Theek hai, likh liya. ${m(half)} ka UPI link bhej rahi hoon.`]], sum: `${c.short}: ${m(half)} abhi, baaki ${m(bal - half)} agle hafte ka vaada.`, promise: d1.getTime(), upi: half },
      dispute: { lines: [["c", "Maine to pichhle hafte de diya tha!"], ["a", "Main dukaandar ji ko bata deti hoon."]], sum: `${c.short} hisaab se sehmat nahi. Khata ke voice clips sun kar baat kijiye.`, flag: "dispute" },
      cant: { lines: [["c", "Abhi haath tang hai, nahi de paunga."], ["a", "Samajh sakti hoon. Koi din bata dijiye?"], ["c", `${d2.getDate()} tareekh tak koshish karunga.`], ["a", `Ji, ${d2.getDate()} tareekh likh liya. Dhanyavaad.`]], sum: `${c.short} abhi nahi de sakte. ${d2.getDate()} tareekh ka vaada. Naya udhaar sambhal ke.`, promise: d2.getTime() },
      stop: { lines: [["c", "Mujhe call mat karo."], ["a", "Theek hai, aage se sirf WhatsApp."]], sum: `${c.short} ne call mana kiya. Ab sirf WhatsApp reminder jayenge.`, consentOff: true },
      wrong: { lines: [["c", "Kaun? Yeh galat number hai."], ["a", "Maaf kijiye, dhanyavaad."]], sum: `${c.name} ka number galat nikla. Sahi number update kijiye.`, flag: "wrong" },
      noanswer: { lines: [], sum: `${c.short} ne phone nahi uthaya. Kal phir koshish hogi.` },
    }[outcome];

    CALL.running = true;
    $("#cwAv").textContent = initials(c.name);
    $("#cwWho").innerHTML = `${esc(c.name)}<small>+91 ${esc(c.phone)} · ${esc(c.lang)}</small>`;
    body.innerHTML = ""; win.classList.add("is-live");
    let sec = 0; clearInterval(CALL.timer); CALL.timer = setInterval(() => { sec++; const t = $("#cwTimer"); if (t) t.textContent = `00:${String(sec).padStart(2, "0")}`; }, 1000);
    const line = async (role, text) => {
      const who = role === "a" ? "AI sahayak" : c.short;
      const n = document.createElement("div");
      n.className = `msg msg--${role === "a" ? "ai" : "cust"}`;
      n.innerHTML = `<span class="msg__who">${esc(who)}</span><span class="msg__text">${esc(text)}</span>`;
      body.appendChild(n); body.scrollTop = body.scrollHeight;
      if (role === "a" && ui.callSpeak) await say(text, true); else await sleep(Math.min(2200, 700 + text.length * 25));
    };
    if (outcome === "noanswer") { await line("a", "Ghanti ja rahi hai… koi jawab nahi."); }
    else { await line("a", OPEN); for (const [r, t] of S2.lines) await line(r, t); }
    win.classList.remove("is-live"); clearInterval(CALL.timer);

    if (remoteCall) await syncAfterSave();
    else {
    S.calls.push({ id: D.uid("k"), ts: Date.now(), customerId: c.id, outcome, summary: S2.sum, promise: S2.promise || null, transcript: [OPEN, ...S2.lines.map((l) => l[1])] });
    if (S2.flag && !c.flags.includes(S2.flag)) c.flags.push(S2.flag);
    if (S2.consentOff) c.consent.call = false;
    if (S2.upi) S.outbox.push({ ts: Date.now(), to: c.id, kind: "UPI link", text: `upi://pay?pa=${S.store.upi}&am=${S2.upi}` });
    store.save();
    }
    const n = document.createElement("div");
    n.className = "summary";
    n.innerHTML = `<span class="summary__ic" style="background:var(--haldi-soft);color:#8a5c00">🔊</span><span class="summary__k">Owner ko summary · ${esc(OUT_LABEL[outcome])}</span><span class="summary__t">${esc(S2.sum)}</span>${S2.remoteLink ? `<span class="upi"><span>${esc(S2.remoteLink)}</span><span style="color:var(--leaf)">Bheja ✓</span></span>` : S2.upi ? `<span class="upi"><span>upi://pay?pa=${esc(S.store.upi)}&amp;am=${S2.upi}</span><span style="color:var(--leaf)">Bheja ✓</span></span>` : ""}`;
    body.appendChild(n); body.scrollTop = body.scrollHeight;
    await say(S2.sum, true);
    CALL.running = false;
    return outcome;
  }
  function canCall(c, quiet) {
    if (!API.DEMO_MODE) return true;
    if (!callingNow()) { if (!quiet) toast("Call ka samay nahi", `Calls sirf ${S.settings.callStart}–${S.settings.callEnd} baje. Demo ke liye Calls page par toggle on kijiye.`, "warn"); return false; }
    const row = D.callList(S).find((r) => r.c.id === c.id);
    if (!row || !row.ok) { if (!quiet) toast("Call nahi hogi", row ? row.why : "Kuch baaki nahi", "warn"); return false; }
    return true;
  }
  async function callOne(cid) {
    const c = cust(cid);
    if (CALL.starting || CALL.running || !c || !canCall(c)) return;
    CALL.starting = true;
    try {
      if (current !== "calls") { location.hash = "#calls"; await sleep(300); }
      await runCall(c);
      refresh();
    } finally { CALL.starting = false; }
  }
  async function callBatch() {
    if (CALL.starting || CALL.running) return;
    if (API.DEMO_MODE && !callingNow()) return canCall({ id: "" });
    CALL.starting = true;
    try {
      const list = D.callList(S).filter((r) => r.ok);
      for (const r of list) { if (current !== "calls") break; await runCall(r.c); await sleep(900); }
      refresh();
    } finally { CALL.starting = false; }
  }
  async function voiceCall(run, r) {
    if (r.scope === "due") {
      const list = D.callList(S).filter((x) => x.ok);
      if (!list.length) { add(`<div class="vs-done grey"><span class="chk2">📞</span><span>${L("Abhi kisi ko call nahi karni.")}</span></div>`); await say("Abhi kisi ko call nahi karni."); return finishRun(run); }
      if (API.DEMO_MODE && !callingNow()) { const msg = T(`Abhi call ka samay nahi. Calls ${S.settings.callStart} se ${S.settings.callEnd} baje tak hi hoti hain.`, `It's outside calling hours. Calls happen only between ${S.settings.callStart}:00 and ${S.settings.callEnd}:00.`, `ఇప్పుడు కాల్ చేసే సమయం కాదు. కాల్స్ ${S.settings.callStart} నుండి ${S.settings.callEnd} గంటల మధ్యే చేస్తాము.`, `अभी कॉल का समय नहीं। कॉल ${S.settings.callStart} से ${S.settings.callEnd} बजे तक ही होती हैं।`); add(`<div class="vs-done grey"><span class="chk2">🕗</span><span>${esc(msg)}</span></div>`); await say(msg); return finishRun(run, 2600); }
      const a = await ask(run, T(`${list.length} ${list.length === 1 ? "vyakti hai" : "log hain"}. Call laga doon?`, `${list.length} ${list.length === 1 ? "customer" : "customers"} to call. Start the calls?`, `${list.length} మందికి కాల్ చేయాలి. కాల్స్ మొదలుపెట్టాలా?`, `${list.length} ${list.length === 1 ? "व्यक्ति है" : "लोग हैं"}। कॉल लगा दूँ?`), yesNo, { k: "AI calls", interpret: yn, note: list.map((x) => `${x.c.short} ${m(x.bal)}`).join(" · ") });
      if (a.value !== "yes") return cancelAll("Theek hai, abhi nahi.");
      finishRun(run, 600); location.hash = "#calls"; await sleep(400); callBatch(); return;
    }
    const c = await resolveCustomer(run, r); if (!c) return cancelAll("Theek hai.");
    if (!canCall(c, true)) { const row = D.callList(S).find((x) => x.c.id === c.id); const msg = !callingNow() ? "Abhi call ka samay nahi." : `${c.short} ko call nahi hogi: ${row ? row.why : "kuch baaki nahi"}.`; add(`<div class="vs-done grey"><span class="chk2">📞</span><span>${esc(msg)}</span></div>`); await say(msg); return finishRun(run, 2400); }
    const a = await ask(run, T(`${c.short} ko call laga doon?`, `Should I call ${c.short}?`, `${c.short} కి కాల్ చేయాలా?`, `${c.short} को कॉल लगा दूँ?`), yesNo, { k: "AI call", interpret: yn });
    if (a.value !== "yes") return cancelAll("Theek hai.");
    finishRun(run, 600); callOne(c.id);
  }

  /* ========================================================================
     Wiring
     ======================================================================== */
  micBtn.addEventListener("click", () => {
    if (VC.finish && !VC.listening) { // answer the pending question by voice
      const run = VC.run;
      capture(run, { silenceMs: 2200, record: false, label: L("Jawab sun rahi hoon…") }).then((res) => { if (res.text && VC.interpret) { const v = VC.interpret(res.text); if (v) VC.finish({ ...v, via: "voice", text: res.text }); else toast(U("Samajh nahi aaya"), `Suna: “${res.text}”`, "warn"); } }).catch(() => {});
      return;
    }
    begin();
  });
  $("#vsClose").addEventListener("click", () => cancelAll());
  $("#typeForm").addEventListener("submit", (e) => { e.preventDefault(); const v = $("#typeInput").value.trim(); if (!v) return; $("#typeInput").value = ""; $("#typeForm").classList.remove("flash"); runText(v); });
  addEventListener("keydown", (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (e.key === "Escape") { cancelAll(VC.busy ? T("Ruk gaye.", "Stopped.", "ఆపేశాను.", "रुक गए।") : null); return; }
    if (e.code === "Space" && !typing && !e.repeat) { e.preventDefault(); if (!VC.busy) begin(); else if (VC.finish && !VC.listening) micBtn.click(); }
  });
  addEventListener("keyup", (e) => { const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName); if (e.code === "Space" && !typing && VC.listening) VO.stop(); });
  $("#btnPlan").addEventListener("click", () => spoken("plan"));
  $("#btnSummary").addEventListener("click", () => spoken("summary"));
  $("#btnSound").addEventListener("click", async () => {
    const on = !(S.settings.tts || S.settings.sound);
    if (!on) { speechRequest?.abort(); VO.hush(); }
    if (API.DEMO_MODE) { S.settings.tts = on; S.settings.sound = on; store.save(); soundIcon(); }
    else {
      try { await API.patchShop({ settings: { tts: on, sound: on } }); await syncAfterSave(); }
      catch (error) { apiError(error); return; }
    }
    toast(on ? "Sound on" : "Sound off", on ? T("Jawab bol kar sunaye jayenge.", "Replies will be spoken aloud.", "సమాధానాలు చదివి వినిపిస్తాను.", "जवाब बोलकर सुनाए जाएँगे।") : T("Sirf screen par dikhega.", "Replies will only show on screen.", "స్క్రీన్‌పై మాత్రమే చూపిస్తాను.", "सिर्फ़ स्क्रीन पर दिखेगा।"));
  });

  store.on(() => { if (API.DEMO_MODE) { S = store.state; badges(); } });
  sideInfo(); net(); clock(); soundIcon(); setInterval(clock, 30000);
  window.__kathai = { S: () => S, runText, store };
  route();
  let sessionOwner = null;
  async function sessionChanged() {
    if (VC.busy && sessionOwner !== API.user) cancelAll();
    sessionOwner = API.user;
    if (API.DEMO_MODE) S = store.state;
    else if (S.shopId) S = store.state;
    sideInfo(); soundIcon(); render();
    if (!API.DEMO_MODE) {
      await syncAfterSave();
      if (navigator.onLine && S.shopId && S.queue.length) void processQueued(S.queue[0].id);
    }
    watchLive();
  }
  API.init().then(() => { API.onSession(sessionChanged); return sessionChanged(); });
})();
