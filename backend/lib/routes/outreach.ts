import { z } from "zod";
import { ApiError } from "../errors.ts";
import { endpoint, jsonBody } from "../http.ts";
import { balance, callList, timezone } from "../ledger.ts";
import { SimulatedPayments } from "../providers/payments.ts";
import { outcomes, SimulatedTelephony } from "../providers/telephony.ts";
import { SimulatedWhatsApp } from "../providers/whatsapp.ts";
import { authorize, dbError, mapCall, mapOutbox, readState } from "../supabase.ts";

import { requestPaymentLink } from "./payments.ts";

const payments = new SimulatedPayments();
const telephony = new SimulatedTelephony();
const whatsapp = new SimulatedWhatsApp();

const callInput = z.object({ customer_id: z.uuid(), simulate_outcome: z.enum(outcomes).optional() });
export const calls = endpoint("POST", async (req) => {
  const scope = await authorize(req.headers.authorization);
  const input = callInput.parse(await jsonBody(req));
  const state = await readState(scope);
  const due = callList(state).find((item) => item.c.id === input.customer_id);
  if (!due?.ok) throw new ApiError(409, "call_not_allowed", due?.why || "The customer is not eligible for a collection call.");
  const customer = due.c;
  const canWhatsApp = customer.consent.whatsapp && Boolean(state.store.upi);
  const outcome = input.simulate_outcome ?? (due.od >= 45 ? "noanswer" : "date");
  const call = telephony.simulate({
    name: customer.name, short: customer.short, shop: state.store.name, balance: due.bal, outcome, canWhatsApp, now: Date.now(),
  });
  const upiLink = canWhatsApp && call.upiAmount ? payments.link(state.store.upi, call.upiAmount) : null;
  const { data, error } = await scope.db.rpc("kathai_record_call", {
    p_shop: scope.shopId, p_revision: state.revision, p_customer: customer.id, p_timezone: timezone(),
    p_call: { ...call, upiLink },
  });
  if (error) dbError(error);
  return { data: { ...mapCall(data), upiLink }, status: 201 };
});

const outboxInput = z.discriminatedUnion("kind", [
  z.object({ customer_id: z.uuid(), kind: z.enum(["reminder", "UPI link", "voice receipt"]) }),
  z.object({ customer_id: z.uuid(), kind: z.literal("payment_link"), send_sms: z.boolean().default(false) }),
]);
export const outbox = endpoint("POST", async (req) => {
  const scope = await authorize(req.headers.authorization);
  const input = outboxInput.parse(await jsonBody(req));
  if (input.kind === "payment_link") {
    return { data: await requestPaymentLink(scope, input.customer_id, input.send_sms), status: 201 };
  }
  const state = await readState(scope);
  const customer = state.customers.find((record) => record.id === input.customer_id);
  if (!customer) throw new ApiError(404, "customer_not_found", "Customer not found.");
  const due = Math.max(0, balance(state, customer.id));
  const formatted = "₹" + due.toLocaleString("en-IN");
  const link = payments.link(state.store.upi, due);
  const body = input.kind === "UPI link" ? link : whatsapp.reminder(customer.short, state.store.name, formatted, link);
  if (!body) throw new ApiError(400, "upi_not_available", "Configure a UPI ID and confirm a balance first.");
  const { data, error } = await scope.db.rpc("kathai_record_outbox", {
    p_shop: scope.shopId, p_customer: customer.id, p_kind: input.kind, p_body: body,
  });
  if (error) dbError(error);
  return { data: mapOutbox(data), status: 201 };
});
