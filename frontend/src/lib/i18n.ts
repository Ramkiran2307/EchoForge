import type { Lang } from '../data/types'

/**
 * UI strings in Hindi, English and Hinglish.
 * Owners pick their language in Settings; every screen reads from here.
 */
const dict = {
  home: { hi: 'होम', en: 'Home', hinglish: 'Home' },
  khata: { hi: 'खाता', en: 'Khata', hinglish: 'Khata' },
  stock: { hi: 'स्टॉक', en: 'Stock', hinglish: 'Stock' },
  calls: { hi: 'कॉल', en: 'Calls', hinglish: 'Calls' },
  passport: { hi: 'पासपोर्ट', en: 'Passport', hinglish: 'Passport' },
  settings: { hi: 'सेटिंग्स', en: 'Settings', hinglish: 'Settings' },

  greeting_morning: { hi: 'सुप्रभात', en: 'Good morning', hinglish: 'Namaste' },
  todaysSales: { hi: 'आज की बिक्री', en: "Today's sales", hinglish: 'Aaj ki bikri' },
  udhaarOutstanding: { hi: 'कुल उधार बाकी', en: 'Udhaar outstanding', hinglish: 'Kul udhaar baaki' },
  fromCustomers: { hi: 'ग्राहकों से', en: 'customers', hinglish: 'logon se' },
  vsYesterday: { hi: 'कल से', en: 'vs yesterday', hinglish: 'kal se' },
  alerts: { hi: 'आज के काम', en: "Today's alerts", hinglish: 'Aaj ke kaam' },
  reorder: { hi: 'मंगवाना है', en: 'Reorder soon', hinglish: 'Mangwana hai' },
  latePayers: { hi: 'देर से देने वाले', en: 'Late payers', hinglish: 'Late payers' },
  promisesToday: { hi: 'आज के वादे', en: 'Promises due today', hinglish: 'Aaj ke vaade' },
  daysLeft: { hi: 'दिन बचा', en: 'days left', hinglish: 'din bacha' },
  holdToTalk: { hi: 'दबाकर बोलिए', en: 'Hold to talk', hinglish: 'Dabaake boliye' },
  listening: { hi: 'सुन रहे हैं…', en: 'Listening…', hinglish: 'Sun rahe hain…' },
  releaseToStop: { hi: 'छोड़ते ही रुक जाएगा', en: 'Release to stop', hinglish: 'Chhodte hi ruk jayega' },
  isThisRight: { hi: 'सही है?', en: 'Is this right?', hinglish: 'Sahi hai?' },
  yesSave: { hi: 'हाँ, सेव करो', en: 'Yes, save', hinglish: 'Haan, save karo' },
  noCancel: { hi: 'नहीं', en: 'No', hinglish: 'Nahi' },
  saved: { hi: 'सेव हो गया', en: 'Saved', hinglish: 'Save ho gaya' },
  cancelled: { hi: 'रद्द किया', en: 'Cancelled', hinglish: 'Cancel kiya' },
  tryHint: { hi: 'बोलकर देखिए', en: 'Try saying', hinglish: 'Bolke dekhiye' },

  customers: { hi: 'ग्राहक', en: 'Customers', hinglish: 'Customers' },
  searchCustomer: { hi: 'ग्राहक खोजें', en: 'Search customer', hinglish: 'Customer dhoondhein' },
  balance: { hi: 'बाकी', en: 'Balance', hinglish: 'Baaki' },
  settled: { hi: 'हिसाब साफ़', en: 'Settled', hinglish: 'Hisaab saaf' },
  entries: { hi: 'एंट्री', en: 'Entries', hinglish: 'Entries' },
  udhaar: { hi: 'उधार', en: 'Credit', hinglish: 'Udhaar' },
  payment: { hi: 'जमा', en: 'Payment', hinglish: 'Jama' },
  bill: { hi: 'बिल', en: 'Bill', hinglish: 'Bill' },
  bharosa: { hi: 'भरोसा', en: 'Bharosa', hinglish: 'Bharosa' },
  oldestDue: { hi: 'सबसे पुराना बाकी', en: 'Oldest due', hinglish: 'Sabse purana baaki' },
  callNow: { hi: 'कॉल लगाओ', en: 'Call now', hinglish: 'Call lagao' },
  sendReminder: { hi: 'WhatsApp भेजो', en: 'WhatsApp reminder', hinglish: 'WhatsApp bhejo' },

  items: { hi: 'सामान', en: 'Items', hinglish: 'Items' },
  fast: { hi: 'तेज़', en: 'Fast', hinglish: 'Fast' },
  steady: { hi: 'ठीक', en: 'Steady', hinglish: 'Theek' },
  slow: { hi: 'धीमा', en: 'Slow', hinglish: 'Slow' },
  dead: { hi: 'रुका हुआ', en: 'Dead', hinglish: 'Dead' },
  all: { hi: 'सब', en: 'All', hinglish: 'Sab' },
  inStock: { hi: 'स्टॉक में', en: 'in stock', hinglish: 'stock mein' },
  noSale: { hi: 'दिन से नहीं बिका', en: 'days with no sale', hinglish: 'din se nahi bika' },
  stockValue: { hi: 'स्टॉक की कीमत', en: 'Stock value', hinglish: 'Stock ki keemat' },

  scheduled: { hi: 'तय', en: 'Scheduled', hinglish: 'Scheduled' },
  completed: { hi: 'हो गईं', en: 'Completed', hinglish: 'Ho gayi' },
  promised: { hi: 'वादा', en: 'Promised', hinglish: 'Vaada' },
  callsThisWeek: { hi: 'इस हफ़्ते', en: 'This week', hinglish: 'Is hafte' },
  recovered: { hi: 'वसूल हुआ', en: 'Recovered', hinglish: 'Vasool hua' },
  promisedAmt: { hi: 'वादा किया', en: 'Promised', hinglish: 'Vaada kiya' },
  hearSummary: { hi: 'सारांश सुनें', en: 'Hear summary', hinglish: 'Summary suniye' },

  lendingPassport: { hi: 'लेंडिंग पासपोर्ट', en: 'Lending Passport', hinglish: 'Lending Passport' },
  readiness: { hi: 'लोन तैयारी स्कोर', en: 'Readiness score', hinglish: 'Readiness score' },
  businessHealth: { hi: 'दुकान की सेहत', en: 'Business health', hinglish: 'Dukaan ki sehat' },
  shareWithBank: { hi: 'बैंक को भेजें', en: 'Share with a lender', hinglish: 'Bank ko bhejein' },

  language: { hi: 'भाषा', en: 'Language', hinglish: 'Bhasha' },
  callDay: { hi: 'कॉल का दिन', en: 'Call day', hinglish: 'Call ka din' },
  shopName: { hi: 'दुकान का नाम', en: 'Shop name', hinglish: 'Dukaan ka naam' },
  upiId: { hi: 'UPI ID', en: 'UPI ID', hinglish: 'UPI ID' },
  logout: { hi: 'लॉग आउट', en: 'Log out', hinglish: 'Log out' },
} as const

export type TKey = keyof typeof dict

export function translate(lang: Lang, key: TKey) {
  return dict[key][lang]
}
