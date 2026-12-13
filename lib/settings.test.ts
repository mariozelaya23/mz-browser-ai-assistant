import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveAutoApprove,
  saveSettings,
  SETTING_KEYS,
  validateSettings,
} from './settings';
import type { AppSettings } from '@/types';

class FakeStorageArea {
  private map = new Map<string, unknown>();

  async get(keys: string[] | string | null): Promise<Record<string, unknown>> {
    const requested =
      keys === null
        ? [...this.map.keys()]
        : typeof keys === 'string'
          ? [keys]
          : keys;
    const result: Record<string, unknown> = {};
    for (const key of requested) {
      if (this.map.has(key)) {
        result[key] = this.map.get(key);
      }
    }
    return result;
  }

  async set(items: Record<string, unknown>): Promise<void> {
    for (const [key, value] of Object.entries(items)) {
      this.map.set(key, value);
    }
  }
}

const settings: AppSettings = {
  provider: {
    preset: 'openrouter',
    apiKey: 'test-key',
    model: 'test-model',
    baseUrl: 'https://example.com/v1',
    vision: true,
    audioInput: true,
  },
  gate: {
    confirmEnabled: false,
    autoApprove: { navigation: true, search: false, 'page-actions': false },
  },
  budget: { pageTokens: 7000, summaryThreshold: 5000, maxToolCalls: 8 },
  search: { engine: 'https://example.com/search?q=' },
};

beforeEach(() => {
  vi.stubGlobal('chrome', { storage: { local: new FakeStorageArea() } });
});

describe('loadSettings', () => {
  it('returns defaults when storage is empty', async () => {
    await expect(loadSettings()).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it('coerces an unknown preset back to the default', async () => {
    await chrome.storage.local.set({ [SETTING_KEYS.preset]: 'not-a-preset' });
    const loaded = await loadSettings();
    expect(loaded.provider.preset).toBe(DEFAULT_SETTINGS.provider.preset);
  });

  it('coerces a non-boolean gate toggle back to the default', async () => {
    await chrome.storage.local.set({ [SETTING_KEYS.confirmEnabled]: 'yes' });
    const loaded = await loadSettings();
    expect(loaded.gate.confirmEnabled).toBe(DEFAULT_SETTINGS.gate.confirmEnabled);
  });

  it('coerces a non-boolean vision flag back to false (story 3.3)', async () => {
    await chrome.storage.local.set({ [SETTING_KEYS.vision]: 'yes' });
    const loaded = await loadSettings();
    expect(loaded.provider.vision).toBe(false);
  });

  it('coerces a non-boolean audio-input flag back to false (Phase 6)', async () => {
    await chrome.storage.local.set({ [SETTING_KEYS.audioInput]: 'yes' });
    const loaded = await loadSettings();
    expect(loaded.provider.audioInput).toBe(false);
  });

  it('coerces non-boolean auto-approve values back to false', async () => {
    await chrome.storage.local.set({
      [SETTING_KEYS.autoApproveNavigation]: 'yes',
      [SETTING_KEYS.autoApproveSearch]: 1,
      [SETTING_KEYS.autoApprovePageActions]: null,
    });
    const loaded = await loadSettings();
    expect(loaded.gate.autoApprove).toEqual(DEFAULT_SETTINGS.gate.autoApprove);
  });

  it('falls back to the budget defaults for non-numeric stored values', async () => {
    await chrome.storage.local.set({
      [SETTING_KEYS.budgetPageTokens]: 'lots',
      [SETTING_KEYS.budgetSummaryThreshold]: null,
      [SETTING_KEYS.budgetMaxToolCalls]: Number.NaN,
    });
    const loaded = await loadSettings();
    expect(loaded.budget).toEqual(DEFAULT_SETTINGS.budget);
  });

  it('falls back to the budget defaults for values below the minimums', async () => {
    await chrome.storage.local.set({
      [SETTING_KEYS.budgetPageTokens]: 10,
      [SETTING_KEYS.budgetSummaryThreshold]: -5,
      [SETTING_KEYS.budgetMaxToolCalls]: 0,
    });
    const loaded = await loadSettings();
    expect(loaded.budget).toEqual(DEFAULT_SETTINGS.budget);
  });

  it('raises a stored legacy default tool-call cap (10) to the new default (#33)', async () => {
    await chrome.storage.local.set({ [SETTING_KEYS.budgetMaxToolCalls]: 10 });
    const loaded = await loadSettings();
    expect(loaded.budget.maxToolCalls).toBe(DEFAULT_SETTINGS.budget.maxToolCalls);
  });

  it('falls back to DuckDuckGo (blank engine) for a non-string search engine', async () => {
    await chrome.storage.local.set({ [SETTING_KEYS.searchEngine]: 42 });
    const loaded = await loadSettings();
    expect(loaded.search).toEqual(DEFAULT_SETTINGS.search);
  });
});

describe('saveSettings / loadSettings round-trip', () => {
  it('stores every field under the spine setting keys', async () => {
    await saveSettings(settings);

    expect(await loadSettings()).toEqual(settings);

    const raw = await chrome.storage.local.get(Object.values(SETTING_KEYS));
    expect(raw).toEqual({
      [SETTING_KEYS.preset]: 'openrouter',
      [SETTING_KEYS.apiKey]: 'test-key',
      [SETTING_KEYS.model]: 'test-model',
      [SETTING_KEYS.baseUrl]: 'https://example.com/v1',
      [SETTING_KEYS.vision]: true,
      [SETTING_KEYS.audioInput]: true,
      [SETTING_KEYS.confirmEnabled]: false,
      [SETTING_KEYS.autoApproveNavigation]: true,
      [SETTING_KEYS.autoApproveSearch]: false,
      [SETTING_KEYS.autoApprovePageActions]: false,
      [SETTING_KEYS.budgetPageTokens]: 7000,
      [SETTING_KEYS.budgetSummaryThreshold]: 5000,
      [SETTING_KEYS.budgetMaxToolCalls]: 8,
      [SETTING_KEYS.searchEngine]: 'https://example.com/search?q=',
    });
  });
});

describe('saveAutoApprove', () => {
  it('writes only the remembered category key and preserves other settings', async () => {
    await saveSettings(settings);
    await saveAutoApprove('search');

    const raw = await chrome.storage.local.get(Object.values(SETTING_KEYS));
    expect(raw[SETTING_KEYS.autoApproveSearch]).toBe(true);
    // The other category and unrelated settings are untouched (AD-6/no clobber).
    expect(raw[SETTING_KEYS.autoApproveNavigation]).toBe(true);
    expect(raw[SETTING_KEYS.autoApprovePageActions]).toBe(false);
    expect(raw[SETTING_KEYS.apiKey]).toBe('test-key');
    expect(raw[SETTING_KEYS.model]).toBe('test-model');

    const loaded = await loadSettings();
    expect(loaded.gate.autoApprove).toEqual({
      navigation: true,
      search: true,
      'page-actions': false,
    });
  });
});

describe('validateSettings', () => {
  it('blocks an empty key', () => {
    const problem = validateSettings({
      ...settings,
      provider: { ...settings.provider, apiKey: '   ' },
    });
    expect(problem).toMatch(/api key/i);
  });

  it('blocks an empty model', () => {
    const problem = validateSettings({
      ...settings,
      provider: { ...settings.provider, model: '' },
    });
    expect(problem).toMatch(/model/i);
  });

  it('blocks a custom preset without a base URL', () => {
    const problem = validateSettings({
      ...settings,
      provider: { ...settings.provider, preset: 'custom', baseUrl: '' },
    });
    expect(problem).toMatch(/base url/i);
  });

  it('blocks an unparseable search engine prefix', () => {
    const problem = validateSettings({
      ...settings,
      search: { engine: 'not a url' },
    });
    expect(problem).toMatch(/search engine/i);
  });

  it('blocks a non-http(s) search engine prefix', () => {
    const problem = validateSettings({
      ...settings,
      search: { engine: 'chrome://settings/?q=' },
    });
    expect(problem).toMatch(/http/i);
  });

  it('accepts a complete non-custom configuration', () => {
    expect(validateSettings(settings)).toBeNull();
  });

  it('accepts a blank search engine (DuckDuckGo default)', () => {
    expect(validateSettings({ ...settings, search: { engine: '' } })).toBeNull();
  });
});
