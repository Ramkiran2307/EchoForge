export interface WhatsAppProvider { reminder(name: string, shop: string, due: string, link: string | null): string }

export class SimulatedWhatsApp implements WhatsAppProvider {
  reminder(name: string, shop: string, due: string, link: string | null) {
    return "Namaste " + name + ", " + shop + " mein aapke " + due + " baaki hain." + (link ? " UPI: " + link : "");
  }
}
