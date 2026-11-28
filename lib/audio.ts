import { ApiError } from "./errors.ts";

export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;

function wavDuration(data: Buffer) {
  if (data.length < 12 || data.toString("ascii", 0, 4) !== "RIFF" || data.toString("ascii", 8, 12) !== "WAVE") return 0;
  let byteRate = 0, size = 0;
  for (let i = 12; i + 8 <= data.length;) {
    const chunk = data.toString("ascii", i, i + 4);
    const length = data.readUInt32LE(i + 4);
    if (length > data.length - i - 8) return 0;
    if (chunk === "fmt " && length >= 16) byteRate = data.readUInt32LE(i + 16);
    if (chunk === "data") size += length;
    i += 8 + length + (length % 2);
  }
  return byteRate ? size / byteRate : 0;
}

function vint(data: Buffer, index: number, mode: "id" | "size" | "track", end: number) {
  const first = data[index];
  if (!first || index >= end) return null;
  let width = 1, mask = 128;
  while (width <= 8 && !(first & mask)) { width++; mask >>= 1; }
  if (index + width > end || width > (mode === "id" ? 4 : 8)) return null;
  let value = BigInt(mode === "id" ? first : first & (mask - 1));
  for (let i = 1; i < width; i++) value = (value << 8n) | BigInt(data[index + i]);
  const unknown = mode === "size" && value === (1n << BigInt(7 * width)) - 1n;
  if (!unknown && value > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return { width, value: unknown ? null : Number(value) };
}

function webmDuration(data: Buffer) {
  if (data.length < 12 || data.readUInt32BE(0) !== 0x1A45DFA3) return 0;
  let scale = 1_000_000, declared = 0, last = 0, blockCount = 0, cluster = 0;
  let invalid = false;
  function walk(start: number, end: number, parent: number) {
    for (let i = start; i < end;) {
      const id = vint(data, i, "id", end);
      if (!id || id.value === null) { invalid = true; return end; }
      const size = vint(data, i + id.width, "size", end);
      if (!size) { invalid = true; return end; }
      const offset = i + id.width + size.width;
      const next = size.value === null ? end : offset + size.value;
      if (next > end) { invalid = true; return end; }
      const value = id.value;
      if (parent === 0x1F43B675 && value === 0x1F43B675) return i;
      if (value === 0x18538067 && parent === 0) walk(offset, next, value);
      if (value === 0x1549A966 && parent === 0x18538067) walk(offset, next, value);
      if (value === 0x1F43B675 && parent === 0x18538067) {
        cluster = 0;
        i = walk(offset, next, value);
        continue;
      }
      if (value === 0xA0 && parent === 0x1F43B675) walk(offset, next, value);
      if (value === 0x2AD7B1 && parent === 0x1549A966 && next > offset && next - offset <= 6) scale = data.readUIntBE(offset, next - offset);
      if (value === 0x4489 && parent === 0x1549A966) {
        if (next - offset === 4) declared = data.readFloatBE(offset);
        if (next - offset === 8) declared = data.readDoubleBE(offset);
      }
      if (value === 0xE7 && parent === 0x1F43B675 && next > offset && next - offset <= 6) cluster = data.readUIntBE(offset, next - offset);
      if ((value === 0xA3 && parent === 0x1F43B675) || (value === 0xA1 && parent === 0xA0)) {
        const track = vint(data, offset, "track", next);
        if (!track || offset + track.width + 3 > next) { invalid = true; return end; }
        last = Math.max(last, cluster + data.readInt16BE(offset + track.width));
        blockCount++;
      }
      i = next;
    }
    return end;
  }
  walk(0, data.length, 0);
  if (invalid || !blockCount || scale <= 0 || !Number.isFinite(declared)) return 0;
  // Browsers omit Duration on many MediaRecorder WebMs. Use the last packet timestamp
  // plus a conservative maximum Opus packet duration when the header has no duration.
  const endSeconds = Math.max(last, declared) * scale / 1_000_000_000;
  return declared > last ? endSeconds : endSeconds + 0.12;
}

export function checkedAudio(data: Buffer, reportedType: string) {
  const mime = reportedType.toLowerCase().split(";")[0].trim();
  if (!["audio/webm", "audio/wav", "audio/x-wav"].includes(mime)) {
    throw new ApiError(415, "unsupported_audio", "Send a WebM/Opus or WAV recording.");
  }
  if (!data.length || data.length > MAX_AUDIO_BYTES) throw new ApiError(413, "audio_too_large", "Audio must be no more than 2 MB.");
  const seconds = mime === "audio/webm" ? webmDuration(data) : wavDuration(data);
  if (!seconds) throw new ApiError(422, "invalid_audio", "The audio container is invalid or empty.");
  if (seconds > 30) throw new ApiError(413, "audio_too_long", "Audio clips must be 30 seconds or shorter.");
  const type = mime === "audio/webm" ? mime : "audio/wav";
  return { clip: new Blob([new Uint8Array(data)], { type }), type, seconds: Math.max(0.01, Math.round(seconds * 100) / 100) };
}
