import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { checkedAudio } from "../lib/audio.ts";
import { extractCommand } from "../lib/llm.ts";
import { speak, transcribe } from "../lib/sarvam.ts";

const file = process.argv[2];
if (!file) throw new Error("Usage: npm run smoke -- path/to/one-short-test.wav");
const { clip } = checkedAudio(await readFile(file), "audio/wav");

async function timed<T>(name: string, fn: () => Promise<T>) {
  const start = performance.now();
  const result = await fn();
  console.log(name + " " + Math.round(performance.now() - start) + " ms");
  return result;
}

const stt = await timed("Sarvam STT", () => transcribe(clip, { language: "unknown", keyterms: ["atta", "Fortune", "Sharma"] }));
const intent = await timed("NVIDIA NIM", () => extractCommand(stt.transcript, { customers: [], items: [] }));
if (!intent) throw new Error("Nemotron did not return valid command JSON in two attempts.");
await timed("Sarvam MP3 TTS", () => speak("Do kilo atta, sahi hai?", { language: "hi-IN" }));
console.log("Valid transcription, intent " + intent.intent + ", and MP3. Check Latin Hinglish pronunciation in the Counter.");
