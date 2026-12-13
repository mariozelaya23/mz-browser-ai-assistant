// Voice-note transcoding (Phase 6, 2026-12-13): MediaRecorder produces WebM/Opus
// in Chrome, but the OpenAI `input_audio` wire shape only documents WAV/MP3.
// Recordings are decoded with the Web Audio API and re-encoded as mono 16-bit
// PCM WAV so audio-input models receive a format they accept. The encoder is
// pure and unit-tested; the decode step needs a browser context.

import type { AudioAttachment } from '@/types';

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let index = 0; index < text.length; index += 1) {
    view.setUint8(offset + index, text.charCodeAt(index));
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

/**
 * Encodes one or more float channel buffers as a 16-bit PCM WAV file returned
 * as base64 (no `data:` prefix). Channels are interleaved; samples clamp to
 * [-1, 1].
 */
export function encodeWavBase64(channels: Float32Array[], sampleRate: number): string {
  const channelCount = Math.max(1, channels.length);
  const frameCount = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = channelCount * bytesPerSample;
  const dataSize = frameCount * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channelCount, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      const raw = channels[channel]?.[frame] ?? 0;
      const sample = Math.max(-1, Math.min(1, raw));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return bytesToBase64(new Uint8Array(buffer));
}

/** Downmixes any channel layout to one mono track (averaged). */
export function downmixToMono(channels: Float32Array[]): Float32Array {
  if (channels.length <= 1) {
    return channels[0] ?? new Float32Array(0);
  }
  const length = channels[0]?.length ?? 0;
  const mono = new Float32Array(length);
  for (let frame = 0; frame < length; frame += 1) {
    let sum = 0;
    for (const channel of channels) {
      sum += channel[frame] ?? 0;
    }
    mono[frame] = sum / channels.length;
  }
  return mono;
}

/**
 * Decodes a recorded blob and returns a mono WAV voice note, or null when the
 * browser cannot decode it (caller falls back to the original recording).
 */
export async function transcodeRecordingToWav(blob: Blob): Promise<AudioAttachment | null> {
  let context: AudioContext | null = null;
  try {
    context = new AudioContext();
    const buffer = await context.decodeAudioData(await blob.arrayBuffer());
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
      buffer.getChannelData(index),
    );
    const mono = downmixToMono(channels);
    return { data: encodeWavBase64([mono], buffer.sampleRate), format: 'wav' };
  } catch {
    return null;
  } finally {
    await context?.close().catch(() => undefined);
  }
}
