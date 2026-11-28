export interface PaymentProvider { link(upiId: string, amount: number): string | null }

export class SimulatedPayments implements PaymentProvider {
  link(upiId: string, amount: number) {
    if (!upiId || amount <= 0) return null;
    return "upi://pay?" + new URLSearchParams({ pa: upiId, am: String(amount) });
  }
}
