/**
 * Utilidades puras de Base64 y PCM <-> WAV para React Native (sin depender de Node Buffer).
 */

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  let pad = 0;
  if (clean.endsWith('==')) pad = 2;
  else if (clean.endsWith('=')) pad = 1;

  const byteLen = (clean.length * 3) / 4 - pad;
  const out = new Uint8Array(byteLen);
  let outIdx = 0;

  for (let i = 0; i < clean.length; i += 4) {
    const c1 = CHARS.indexOf(clean[i]);
    const c2 = CHARS.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === '=' ? 0 : CHARS.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === '=' ? 0 : CHARS.indexOf(clean[i + 3]);

    const triple = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (outIdx < byteLen) out[outIdx++] = (triple >> 16) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = (triple >> 8) & 0xff;
    if (outIdx < byteLen) out[outIdx++] = triple & 0xff;
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let result = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0;

    const triple = (b1 << 16) | (b2 << 8) | b3;
    result += CHARS[(triple >> 18) & 0x3f];
    result += CHARS[(triple >> 12) & 0x3f];
    result += i + 1 < bytes.length ? CHARS[(triple >> 6) & 0x3f] : '=';
    result += i + 2 < bytes.length ? CHARS[triple & 0x3f] : '=';
  }
  return result;
}

export function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  let s = '';
  for (let i = 0; i < len; i++) {
    s += String.fromCharCode(bytes[start + i] ?? 0);
  }
  return s;
}

export function stripWavHeader(bytes: Uint8Array): Uint8Array {
  if (bytes.length > 44 && readAscii(bytes, 0, 4) === 'RIFF') {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 12;
    while (offset + 8 <= bytes.length) {
      const id = readAscii(bytes, offset, 4);
      const size = view.getUint32(offset + 4, true);
      if (id === 'data') {
        return bytes.subarray(offset + 8, Math.min(bytes.length, offset + 8 + size));
      }
      offset += 8 + size;
    }
    return bytes.subarray(44);
  }
  return bytes;
}

export function wrapPcmAsWav(
  pcm: Uint8Array,
  sampleRate = 24000,
  channels = 1,
  bitsPerSample = 16
): Uint8Array {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = new Uint8Array(44);
  const view = new DataView(header.buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) header[offset + i] = str.charCodeAt(i);
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcm.length, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, pcm.length, true);

  return concatBytes([header, pcm]);
}
