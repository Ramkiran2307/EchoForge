import type { IncomingMessage, ServerResponse } from "node:http";
import { outbox } from "../lib/routes/outreach.ts";
import { razorpayWebhook } from "../lib/routes/payments.ts";

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname === "/api/webhooks/razorpay" || url.searchParams.get("webhook") === "razorpay") {
    return razorpayWebhook(req, res);
  }
  return outbox(req, res);
}
