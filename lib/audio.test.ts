import { describe, expect, it } from 'vitest';
import { downmixToMono, encodeWavBase64 } from './audio';

function bytesOf(base64: string): Uint8Array {
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

describe('encodeWavBase64', () => {
  it('writes a mono 16-bit PCM WAV header and payload', () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1, -1]);
    const bytes = bytesOf(encodeWavBase64([samples], 16000));
    const view = new DataView(bytes.buffer);

    expect(ascii(bytes, 0, 4)).toBe('RIFF');
    expect(ascii(bytes, 8, 4)).toBe('WAVE');
    expect(ascii(bytes, 12, 4)).toBe('fmt ');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint16(34, true)).toBe(16); // bits per sample
    expect(ascii(bytes, 36, 4)).toBe('data');
    expect(view.getUint32(40, true)).toBe(samples.length * 2);
    expect(bytes.length).toBe(44 + samples.length * 2);
    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(16383);
    expect(view.getInt16(48, true)).toBe(-16384);
    expect(view.getInt16(50, true)).toBe(32767);
    expect(view.getInt16(52, true)).toBe(-32768);
  });

  it('interleaves stereo channels and clamps out-of-range samples', () => {
    const left = new Float32Array([2, -2]);
    const right = new Float32Array([0, 0.25]);
    const bytes = bytesOf(encodeWavBase64([left, right], 48000));
    const view = new DataView(bytes.buffer);

    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(40, true)).toBe(8);
    expect(view.getInt16(44, true)).toBe(32767); // left[0] clamped
    expect(view.getInt16(46, true)).toBe(0); // right[0]
    expect(view.getInt16(48, true)).toBe(-32768); // left[1] clamped
    expect(view.getInt16(50, true)).toBe(8191); // right[1]
  });
});

describe('downmixToMono', () => {
  it('averages channels and passes mono through', () => {
    const mono = new Float32Array([0.1, 0.2]);
    expect(downmixToMono([mono])).toBe(mono);

    const mixed = downmixToMono([
      new Float32Array([1, 0.5]),
      new Float32Array([0, -0.5]),
    ]);
    expect(Array.from(mixed)).toEqual([0.5, 0]);
  });
});
