import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { ApiError } from "../errors.ts";
import { endpoint, parseJson, rawJsonBody } from "../http.ts";
import { createRazorpayLink, paymentLinkId, razorpayConfig } from "../providers/razorpay.ts";
import { dbError, serviceClient, type Scope } from "../supabase.ts";

export async function requestPaymentLink(scope: Scope, customerId: string, sendSms: boolean) {
  const config = razorpayConfig();
  if (scope.shopId !== config.shopId) {
    throw new ApiError(503, "payments_disabled", "Razorpay payments are not configured for this shop.");
  }
  const { data, error } = await scope.db.rpc("kathai_prepare_payment_link", {
    p_shop: scope.shopId, p_customer: customerId, p_sms: config.live && sendSms, p_live: config.live,
  });
  if (error) dbError(error);

  let url = data.short_url as string | null;
  if (!url) {
    const link = await createRazorpayLink(config, data);
    const saved = await scope.db.from("payment_requests")
      .update({ provider_link_id: link.id, short_url: link.short_url })
      .eq("id", data.id).eq("shop_id", scope.shopId)
      .or("provider_link_id.is.null,provider_link_id.eq." + link.id)
      .select("id").maybeSingle();
    if (saved.error) dbError(saved.error);
    if (!saved.data) throw new ApiError(503, "payment_link_unavailable", "The shop could not confirm the saved link.");
    url = link.short_url;
  }
  return { url, amountPaise: data.amount_paise, mode: config.live ? "live" : "test", smsRequested: data.sms_requested };
}

const paidEvent = z.object({
  payload: z.object({
    payment_link: z.object({ entity: z.object({
      id: paymentLinkId, reference_id: z.uuid(), amount: z.int().positive(), amount_paid: z.int().positive(),
      currency: z.literal("INR"), status: z.literal("paid"),
    }) }),
    payment: z.object({ entity: z.object({
      id: z.string().regex(/^pay_[a-zA-Z0-9]+$/), amount: z.int().positive(), currency: z.literal("INR"),
      captured: z.literal(true), status: z.literal("captured"), method: z.string(),
    }) }),
  }),
});

export const razorpayWebhook = endpoint("POST", async (req) => {
  const config = razorpayConfig();
  const body = await rawJsonBody(req);
  const signature = req.headers["x-razorpay-signature"];
  const digest = createHmac("sha256", config.webhookSecret).update(body).digest();
  if (typeof signature !== "string" || !/^[a-fA-F0-9]{64}$/.test(signature)
    || !timingSafeEqual(digest, Buffer.from(signature, "hex"))) {
    throw new ApiError(401, "invalid_signature", "The Razorpay signature is invalid.");
  }

  const event = parseJson(body);
  const header = z.object({ event: z.string() }).parse(event);
  if (header.event !== "payment_link.paid") return { data: { received: true, recorded: false } };
  const paid = paidEvent.safeParse(event);
  if (!paid.success) return { data: { received: true, recorded: false } };
  const { payment_link: { entity: link }, payment: { entity: payment } } = paid.data.payload;
  if (payment.amount !== link.amount || link.amount_paid !== link.amount) {
    return { data: { received: true, recorded: false } };
  }

  const db = serviceClient();
  const { data, error } = await db.rpc("kathai_record_razorpay_payment", {
    p_shop: config.shopId, p_request: link.reference_id, p_live: config.live, p_link: link.id,
    p_payment: payment.id, p_amount: payment.amount, p_method: payment.method,
  });
  if (error) dbError(error);
  return { data: { received: true, recorded: data === true } };
});

