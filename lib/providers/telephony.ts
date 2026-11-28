import { timezone } from "../ledger.ts";

export const outcomes = ["date", "part", "dispute", "cant", "stop", "wrong", "noanswer"] as const;
export type Outcome = typeof outcomes[number];
export interface CallDetails {
  name: string; short: string; shop: string; balance: number; outcome: Outcome; canWhatsApp: boolean; now: number;
}
export interface Simulation {
  outcome: Outcome; summary: string; promiseDate: string | null; transcript: string[]; upiAmount?: number;
}
export interface TelephonyProvider { simulate(details: CallDetails): Simulation }

const money = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export class SimulatedTelephony implements TelephonyProvider {
  simulate({ name, short, shop, balance, outcome, canWhatsApp, now }: CallDetails): Simulation {
    const opening = "Namaste " + short + ", " + shop + " ki taraf se AI sahayak bol rahi hoon. Call record ho rahi hai. Aapke " +
      money(balance) + " baaki hain. Kab tak de payenge?";
    const date = (days: number) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone(), year: "numeric", month: "2-digit", day: "2-digit" })
      .format(new Date(now + days * 86400000));
    const promise = date(7);
    const promisedDay = Number(promise.slice(-2));
    const half = Math.min(balance, Math.max(100, Math.round(balance / 100) * 50));
    const linkReply = canWhatsApp ? " UPI link bhej rahi hoon." : "";
    const result: Record<Outcome, Omit<Simulation, "outcome">> = {
      date: { transcript: ["Haan ji, " + promisedDay + " tareekh tak de dunga.", "Ji, tareekh likh liya." + linkReply],
        summary: short + " ne " + promisedDay + " tareekh ka vaada kiya.", promiseDate: promise, upiAmount: balance },
      part: { transcript: ["Abhi " + money(half) + " de sakta hoon.", "Koi baat nahi. Baaki kab tak?", "Agle hafte.", "Theek hai, likh liya." + linkReply],
        summary: short + ": " + money(half) + " abhi, baaki agle hafte.", promiseDate: promise, upiAmount: half },
      dispute: { transcript: ["Maine pehle hi de diya tha.", "Main dukaandar ji ko bata deti hoon."],
        summary: short + " hisaab se sehmat nahi. Khata check kijiye.", promiseDate: null },
      cant: { transcript: ["Abhi haath tang hai.", "Samajh sakti hoon. Koi din bata dijiye?", "Do hafte mein koshish karunga.", "Theek hai, dhanyavaad."],
        summary: short + " do hafte mein koshish karenge.", promiseDate: date(14) },
      stop: { transcript: ["Mujhe call mat karo.", "Theek hai. Aage se call nahi hogi."],
        summary: short + " ne call mana kiya.", promiseDate: null },
      wrong: { transcript: ["Yeh galat number hai.", "Maaf kijiye, dhanyavaad."], summary: name + " ka number galat nikla.", promiseDate: null },
      noanswer: { transcript: [], summary: short + " ne phone nahi uthaya.", promiseDate: null },
    };
    const details = result[outcome];
    return { ...details, outcome, transcript: [opening, ...details.transcript] };
  }
}
