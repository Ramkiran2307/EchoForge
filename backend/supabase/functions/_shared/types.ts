// Shared shapes for the start-call and bolna-webhook Edge Functions.
// Nothing here touches Deno directly, so the same code runs in the unit tests.

export type Env = (name: string) => string | undefined;

export interface Shop {
  id: string;
  name: string;
  owner_user_id: string;
  upi_id: string | null;
  settings: { reply?: string; lang?: string } | null;
}

export interface Customer {
  id: string;
  shop_id: string;
  name: string;
  short_name: string | null;
  phone: string | null;
  language: string | null;
  consent_call: boolean;
  consent_whatsapp: boolean;
  flags: string[];
  balance: number;
  oldest_due_date: string | null;
  last_promise_date: string | null;
  last_promise_amount: number | null;
  last_call_at: string | null;
  opted_out: boolean;
  open_dispute: boolean;
}

export interface CallRow {
  id: string;
  shop_id: string;
  customer_id: string;
  execution_id: string | null;
  status: string;
  attempt: number;
  retry_plan: string | null;
  retry_count: number;
  source: string;
  test_mode: boolean;
  scheduled_for: string | null;
  result: unknown;
}

export interface LogEntry {
  shop_id?: string | null;
  call_id?: string | null;
  execution_id?: string | null;
  direction: "request" | "response" | "webhook" | "error";
  endpoint?: string;
  http_status?: number | null;
  body?: unknown;
}

export interface Notification {
  shop_id: string;
  customer_id: string | null;
  call_id: string | null;
  kind: "call_summary" | "verify_payment" | "not_reachable" | "dispute" | "opt_out" | "bolna_problem";
  title: string;
  body: string;
  flags: string[];
  audio_path?: string | null;
}

/** Everything the functions need from the database. The real one wraps supabase-js (store.ts). */
export interface Store {
  userFromToken(token: string): Promise<string | null>;
  shopForUser(userId: string): Promise<Shop | null>;
  loadCall(callId: string): Promise<CallRow | null>;
  /** Refreshes the customer's balance and oldest due date from the ledger first. */
  loadCustomer(customerId: string): Promise<{ customer: Customer; shop: Shop } | null>;
  callsToCheck(shop: string): Promise<{execution_id: string; status: string}[]>;
  reserveCall(shop: string, customer: string, recipient: string, test: boolean, request: string | null, scheduled: string | null): Promise<string | null>;
  insertCall(row: Partial<CallRow> & { shop_id: string; customer_id: string; status: string }): Promise<CallRow>;
  updateCall(id: string, patch: Record<string, unknown>): Promise<void>;
  /** Marks the call processed; true only for the first caller. */
  claimCall(id: string): Promise<boolean>;
  updateCustomer(id: string, patch: Record<string, unknown>): Promise<void>;
  bolnaEvent(executionId: string, status: string, payload: unknown): Promise<{ call: CallRow; process: boolean } | null>;
  log(entry: LogEntry): Promise<void>;
  notify(notification: Notification): Promise<void>;
  outbox(shopId: string, customerId: string, kind: string, body: string): Promise<void>;
  uploadNote(path: string, audio: Uint8Array): Promise<string | null>;
}

export interface Deps {
  env: Env;
  store: Store;
  fetch: typeof fetch;
  now: () => Date;
}
