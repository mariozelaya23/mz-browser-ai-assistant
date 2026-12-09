// Typed read/write of app settings in chrome.storage.local (AD-6).
// Keys follow the arch spine §Consistency conventions.

import {
  DEFAULT_SETTINGS,
  PROVIDER_PRESETS,
  type AppSettings,
  type GateSettings,
  type ProviderPreset,
  type ProviderSettings,
} from '@/types';

export { DEFAULT_SETTINGS };

export const SETTING_KEYS = {
  preset: 'provider.preset',
  apiKey: 'provider.apiKey',
  model: 'provider.model',
  baseUrl: 'provider.baseUrl',
  confirmEnabled: 'gate.confirmEnabled',
} as const;

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function asPreset(value: unknown): ProviderPreset {
  return PROVIDER_PRESETS.includes(value as ProviderPreset)
    ? (value as ProviderPreset)
    : DEFAULT_SETTINGS.provider.preset;
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/** Returns null when the settings are complete enough to save, else an inline message. */
export function validateSettings(settings: AppSettings): string | null {
  if (!settings.provider.apiKey.trim()) {
    return 'Enter an API key before saving.';
  }
  if (!settings.provider.model.trim()) {
    return 'Enter a model id before saving.';
  }
  if (settings.provider.preset === 'custom' && !settings.provider.baseUrl.trim()) {
    return 'Enter a base URL for the custom provider before saving.';
  }
  return null;
}

export async function loadSettings(): Promise<AppSettings> {
  const stored = (await chrome.storage.local.get(Object.values(SETTING_KEYS))) as Record<
    string,
    unknown
  >;

  const provider: ProviderSettings = {
    preset: asPreset(stored[SETTING_KEYS.preset]),
    apiKey: asString(stored[SETTING_KEYS.apiKey], DEFAULT_SETTINGS.provider.apiKey),
    model: asString(stored[SETTING_KEYS.model], DEFAULT_SETTINGS.provider.model),
    baseUrl: asString(stored[SETTING_KEYS.baseUrl], DEFAULT_SETTINGS.provider.baseUrl),
  };
  const gate: GateSettings = {
    confirmEnabled: asBoolean(
      stored[SETTING_KEYS.confirmEnabled],
      DEFAULT_SETTINGS.gate.confirmEnabled,
    ),
  };

  return { provider, gate };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await chrome.storage.local.set({
    [SETTING_KEYS.preset]: settings.provider.preset,
    [SETTING_KEYS.apiKey]: settings.provider.apiKey.trim(),
    [SETTING_KEYS.model]: settings.provider.model.trim(),
    [SETTING_KEYS.baseUrl]: settings.provider.baseUrl.trim(),
    [SETTING_KEYS.confirmEnabled]: settings.gate.confirmEnabled,
  });
}
