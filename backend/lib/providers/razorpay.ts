import { z } from "zod";
import { ApiError } from "../errors.ts";

export function razorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  const shopId = z.uuid().safeParse(process.env.RAZORPAY_SHOP_ID?.trim().toLowerCase());
  if (!keyId || !/^rzp_(test|live)_\w+$/.test(keyId) || !keySecret || !webhookSecret || !shopId.success) {
    throw new ApiError(503, "payments_disabled", "Razorpay payments are not configured.");
  }
  return { keyId, keySecret, webhookSecret, shopId: shopId.data, live: keyId.startsWith("rzp_live_") };
}

type RazorpayConfig = ReturnType<typeof razorpayConfig>;

export const paymentLinkId = z.string().regex(/^plink_[a-zA-Z0-9]+$/);
const hostedUrl = z.url().refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && url.hostname === "rzp.io" && !url.username && !url.password && !url.port;
});
const providerLink = z.object({
  id: paymentLinkId, short_url: hostedUrl, reference_id: z.string(), amount: z.number(), currency: z.literal("INR"),
});
const providerLinks = z.object({ payment_links: z.array(z.unknown()) });

type PendingLink = {
  id: string;
  amount_paise: number;
  expires_at: string;
  sms_requested: boolean;
  contact: string | null;
};

async function razorpayRequest(config: RazorpayConfig, query: string, payload?: object): Promise<unknown> {
  try {
    const authorization = Buffer.from(config.keyId + ":" + config.keySecret).toString("base64");
    const response = await fetch("https://api.razorpay.com/v1/payment_links" + query, {
      method: payload ? "POST" : "GET",
      headers: { Authorization: "Basic " + authorization, "Content-Type": "application/json" },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(9000),
      redirect: "error",
    });
    if (response.ok) return await response.json();
    console.error("KathAI Razorpay request failed", response.status);
  } catch {
    console.error("KathAI Razorpay request unavailable");
  }
  return null;
}

export async function createRazorpayLink(config: RazorpayConfig, request: PendingLink) {
  const matchingLink = (candidate: unknown) => {
    const result = providerLink.safeParse(candidate);
    if (result.success && result.data.reference_id === request.id && result.data.amount === request.amount_paise) {
      return result.data;
    }
  };
  const canSendSms = config.live && request.sms_requested && Boolean(request.contact);
  if (!request.sms_requested || canSendSms) {
    const created = matchingLink(await razorpayRequest(config, "", {
      amount: request.amount_paise, currency: "INR", reference_id: request.id,
      accept_partial: false, expire_by: Math.floor(Date.parse(request.expires_at) / 1000),
      description: "KathAI udhaar payment", reminder_enable: false,
      notify: { sms: canSendSms, email: false },
      ...(canSendSms && { customer: { contact: request.contact } }),
    }));
    if (created) return created;
  }

  // A timed-out or duplicate request may already have created the provider link.
  const found = providerLinks.safeParse(await razorpayRequest(config, "?" + new URLSearchParams({ reference_id: request.id })));
  if (found.success) {
    for (const candidate of found.data.payment_links) {
      const link = matchingLink(candidate);
      if (link) return link;
    }
  }
  if (request.sms_requested && !canSendSms && found.success) {
    throw new ApiError(409, "sms_not_allowed", "SMS requires a valid Indian mobile number and customer consent.");
  }
  throw new ApiError(502, "payment_provider_unavailable", "Razorpay could not confirm the payment link. Try again.");
}

