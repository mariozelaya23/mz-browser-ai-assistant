// Composer attachments (Phase 6, 2026-12-13): images, text documents, and one
// voice note per turn. The panel validates and reads files locally; these
// helpers keep the rules pure and shared with the background, which builds the
// model-facing user message. Attachment payloads are loop-internal: the stored
// transcript keeps only the text summary produced here (AD-6).

import { wrapDocumentData } from '@/lib/context';
import type { ChatMessage, DocumentAttachment, TurnAttachments } from '@/types';

/** At most this many images per turn. */
export const MAX_IMAGES = 4;
/** At most this many text documents per turn. */
export const MAX_DOCUMENTS = 5;
/** Upper bound on one image's raw file size (bytes). */
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
/** Upper bound on one document's raw file size (bytes). */
export const MAX_DOCUMENT_BYTES = 200 * 1024;
/** Per-document character cap sent to the model. */
export const MAX_DOCUMENT_CHARS = 60000;
/** Combined character cap across documents sent to the model. */
export const MAX_TOTAL_DOCUMENT_CHARS = 120000;
/** Upper bound on a recorded voice note (bytes). */
export const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
/** Upper bound on the base64 audio payload sent to the provider. */
export const MAX_AUDIO_BASE64_CHARS = 12 * 1024 * 1024;
/** Recording length cap; the UI stops the recorder at this point. */
export const MAX_AUDIO_SECONDS = 60;

/** Extensions accepted by the document picker (text-like files only). */
const DOCUMENT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'json',
  'csv',
  'tsv',
  'log',
  'html',
  'htm',
  'xml',
  'css',
  'js',
  'jsx',
  'ts',
  'tsx',
  'yaml',
  'yml',
  'toml',
  'ini',
  'conf',
  'sh',
  'ps1',
  'py',
  'rb',
  'java',
  'c',
  'h',
  'cpp',
  'hpp',
  'cs',
  'go',
  'rs',
  'sql',
]);

/** Audio formats the OpenAI `input_audio` wire shape accepts from this app. */
const AUDIO_FORMATS = new Set(['webm', 'ogg', 'mp3', 'wav', 'aac', 'flac', 'm4a']);

/** True for a base64 data URL of a raster image the provider can read. */
export function isSupportedImageDataUrl(value: string): boolean {
  return /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(value);
}

/** Lower-cased extension without the dot ('' when there is none). */
export function documentExtension(name: string): string {
  const at = name.lastIndexOf('.');
  return at >= 0 ? name.slice(at + 1).toLowerCase() : '';
}

/** True for a text-like document name accepted by the picker. */
export function isSupportedDocumentName(name: string): boolean {
  return DOCUMENT_EXTENSIONS.has(documentExtension(name));
}

/** Maps a recorder MIME type to the OpenAI `input_audio.format` value. */
export function audioFormatForMime(mime: string): string | null {
  const value = mime.toLowerCase();
  if (value.includes('webm')) return 'webm';
  if (value.includes('ogg')) return 'ogg';
  if (value.includes('mp4') || value.includes('m4a')) return 'm4a';
  if (value.includes('mpeg') || value.includes('mp3')) return 'mp3';
  if (value.includes('wav')) return 'wav';
  if (value.includes('aac')) return 'aac';
  if (value.includes('flac')) return 'flac';
  return null;
}

/** True when the format is one this app is willing to send. */
export function isSupportedAudioFormat(format: string): boolean {
  return AUDIO_FORMATS.has(format.toLowerCase());
}

/** True when at least one attachment is present. */
export function hasAttachments(attachments: TurnAttachments | undefined): boolean {
  if (!attachments) {
    return false;
  }
  return Boolean(
    (attachments.images && attachments.images.length > 0) ||
      (attachments.documents && attachments.documents.length > 0) ||
      attachments.audio,
  );
}

/** Total number of attachments (images + documents + one voice note). */
export function attachmentCount(attachments: TurnAttachments | undefined): number {
  if (!attachments) {
    return 0;
  }
  return (
    (attachments.images?.length ?? 0) +
    (attachments.documents?.length ?? 0) +
    (attachments.audio ? 1 : 0)
  );
}

function safeName(name: string): string {
  return name.replace(/[\r\n]+/g, ' ').trim().slice(0, 120) || 'attachment';
}

/**
 * Human-facing user message kept in the transcript and persistence. The typed
 * text comes first, then one bracket line per attachment; empty input with
 * attachments still yields a meaningful stored turn and conversation title.
 */
export function composeUserText(text: string, attachments?: TurnAttachments): string {
  const parts: string[] = [];
  const trimmed = text.trim();
  if (trimmed) {
    parts.push(trimmed);
  }
  const images = attachments?.images?.length ?? 0;
  if (images > 0) {
    parts.push(`[Attached image${images === 1 ? '' : 's'}: ${images}]`);
  }
  for (const document of attachments?.documents ?? []) {
    parts.push(`[Attached document: ${safeName(document.name)}]`);
  }
  if (attachments?.audio) {
    parts.push('[Attached voice note]');
  }
  return parts.join('\n\n');
}

/**
 * Builds the model-facing user message for one turn (Phase 6): the typed text,
 * document text inside labeled `<document_data>` blocks (INV-3), attached
 * images, and an optional voice note. Documents are capped per file and in
 * total; invalid images are dropped.
 */
export function buildUserTurnMessage(
  text: string,
  attachments?: TurnAttachments,
): ChatMessage {
  const images = (attachments?.images ?? [])
    .filter((url) => isSupportedImageDataUrl(url))
    .slice(0, MAX_IMAGES);

  const documents: DocumentAttachment[] = [];
  let remaining = MAX_TOTAL_DOCUMENT_CHARS;
  for (const document of attachments?.documents ?? []) {
    if (documents.length >= MAX_DOCUMENTS || remaining <= 0) {
      break;
    }
    const name = safeName(document.name);
    if (!isSupportedDocumentName(name)) {
      continue;
    }
    const content = document.content.slice(0, Math.min(MAX_DOCUMENT_CHARS, remaining));
    const truncated = content.length < document.content.length;
    const block = truncated
      ? `${content}\n[Truncated: attached document was shortened to fit the context limits.]`
      : content;
    documents.push({ name, content: block });
    remaining -= content.length;
  }

  const documentBlocks = documents
    .map((document) => wrapDocumentData(document.name, document.content))
    .join('\n\n');
  const trimmed = text.trim();
  const content = [
    trimmed || 'The user attached the following without a message.',
    documentBlocks,
  ]
    .filter((part) => part.length > 0)
    .join('\n\n');

  const message: ChatMessage = { role: 'user', content };
  if (images.length > 0) {
    message.imageUrls = images;
  }
  const audio = attachments?.audio;
  if (audio && audio.data.length > 0 && isSupportedAudioFormat(audio.format)) {
    message.audio = audio;
  }
  return message;
}
