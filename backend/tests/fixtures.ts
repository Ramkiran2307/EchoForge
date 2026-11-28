import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import type { State } from "../lib/types.ts";

export const now = Date.parse("2026-11-28T10:00:00+05:30");
export function demo(): State {
  const context = { window: { KathAI: {} } };
  runInNewContext(readFileSync(new URL("../../frontend/assets/js/core/data.js", import.meta.url), "utf8"), context);
  const state = (context.window.KathAI as { data: { seed: (ts: number) => State } }).data.seed(now);
  state.items.forEach((item) => { item.slug = item.id; });
  state.ledger.forEach((entry) => { entry.items ||= []; });
  return state;
}

export function wav(seconds: number, rate = 8000) {
  const samples = Math.round(rate * seconds);
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples * 2, 40);
  return buffer;
}
