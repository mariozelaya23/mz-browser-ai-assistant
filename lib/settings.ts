// Typed read/write of app settings in chrome.storage.local (AD-6).
// Keys follow the arch spine §Consistency conventions.

import {
  BUDGET_MINIMUMS,
  DEFAULT_SETTINGS,
  PROVIDER_PRESETS,
  type ActionCategory,
  type AppSettings,
  type BudgetSettings,
  type GateSettings,
  type ProviderPreset,
  type ProviderSettings,
  type SearchSettings,
} from '@/types';

export { DEFAULT_SETTINGS };

export const SETTING_KEYS = {
  preset: 'provider.preset',
  apiKey: 'provider.apiKey',
  model: 'provider.model',
  baseUrl: 'provider.baseUrl',
  vision: 'provider.vision',
  audioInput: 'provider.audioInput',
  confirmEnabled: 'gate.confirmEnabled',
  autoApproveNavigation: 'gate.autoApprove.navigation',
  autoApproveSearch: 'gate.autoApprove.search',
  autoApprovePageActions: 'gate.autoApprove.pageActions',
  budgetPageTokens: 'budget.pageTokens',
  budgetSummaryThreshold: 'budget.summaryThreshold',
  budgetMaxToolCalls: 'budget.maxToolCalls',
  searchEngine: 'search.engine',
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

/** Clamps a stored number on load: non-finite or below the minimum falls back to the default. */
function asNumber(value: unknown, minimum: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= minimum
    ? value
    : fallback;
}

function asBudget(value: unknown, key: keyof BudgetSettings): number {
  return asNumber(value, BUDGET_MINIMUMS[key], DEFAULT_SETTINGS.budget[key]);
}

/**
 * The old default cap (10) starved research turns that read pages as well as
 * act. A stored value equal to it is the untuned default, not a deliberate
 * choice, so it adopts the raised default; any other value is respected.
 */
const LEGACY_DEFAULT_MAX_TOOL_CALLS = 10;

function asMaxToolCalls(value: unknown): number {
  if (value === LEGACY_DEFAULT_MAX_TOOL_CALLS) {
    return DEFAULT_SETTINGS.budget.maxToolCalls;
  }
  return asBudget(value, 'maxToolCalls');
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
  const engine = settings.search.engine.trim();
  if (engine) {
    let parsed: URL;
    try {
      parsed = new URL(engine);
    } catch {
      return 'Enter a valid search engine URL prefix, or leave it blank for DuckDuckGo.';
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'The search engine must be an http(s) URL prefix, or leave it blank for DuckDuckGo.';
    }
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
    vision: asBoolean(stored[SETTING_KEYS.vision], DEFAULT_SETTINGS.provider.vision),
    audioInput: asBoolean(
      stored[SETTING_KEYS.audioInput],
      DEFAULT_SETTINGS.provider.audioInput,
    ),
  };
  const gate: GateSettings = {
    confirmEnabled: asBoolean(
      stored[SETTING_KEYS.confirmEnabled],
      DEFAULT_SETTINGS.gate.confirmEnabled,
    ),
    autoApprove: {
      navigation: asBoolean(
        stored[SETTING_KEYS.autoApproveNavigation],
        DEFAULT_SETTINGS.gate.autoApprove.navigation,
      ),
      search: asBoolean(
        stored[SETTING_KEYS.autoApproveSearch],
        DEFAULT_SETTINGS.gate.autoApprove.search,
      ),
      'page-actions': asBoolean(
        stored[SETTING_KEYS.autoApprovePageActions],
        DEFAULT_SETTINGS.gate.autoApprove['page-actions'],
      ),
    },
  };
  const budget: BudgetSettings = {
    pageTokens: asBudget(stored[SETTING_KEYS.budgetPageTokens], 'pageTokens'),
    summaryThreshold: asBudget(stored[SETTING_KEYS.budgetSummaryThreshold], 'summaryThreshold'),
    maxToolCalls: asMaxToolCalls(stored[SETTING_KEYS.budgetMaxToolCalls]),
  };
  const search: SearchSettings = {
    engine: asString(stored[SETTING_KEYS.searchEngine], DEFAULT_SETTINGS.search.engine),
  };

  return { provider, gate, budget, search };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await chrome.storage.local.set({
    [SETTING_KEYS.preset]: settings.provider.preset,
    [SETTING_KEYS.apiKey]: settings.provider.apiKey.trim(),
    [SETTING_KEYS.model]: settings.provider.model.trim(),
    [SETTING_KEYS.baseUrl]: settings.provider.baseUrl.trim(),
    [SETTING_KEYS.vision]: settings.provider.vision,
    [SETTING_KEYS.audioInput]: settings.provider.audioInput,
    [SETTING_KEYS.confirmEnabled]: settings.gate.confirmEnabled,
    [SETTING_KEYS.autoApproveNavigation]: settings.gate.autoApprove.navigation,
    [SETTING_KEYS.autoApproveSearch]: settings.gate.autoApprove.search,
    [SETTING_KEYS.autoApprovePageActions]: settings.gate.autoApprove['page-actions'],
    [SETTING_KEYS.budgetPageTokens]: settings.budget.pageTokens,
    [SETTING_KEYS.budgetSummaryThreshold]: settings.budget.summaryThreshold,
    [SETTING_KEYS.budgetMaxToolCalls]: settings.budget.maxToolCalls,
    [SETTING_KEYS.searchEngine]: settings.search.engine.trim(),
  });
}

const AUTO_APPROVE_KEYS: Record<ActionCategory, string> = {
  navigation: SETTING_KEYS.autoApproveNavigation,
  search: SETTING_KEYS.autoApproveSearch,
  'page-actions': SETTING_KEYS.autoApprovePageActions,
};

/**
 * Persists one remembered auto-approve category (E03-REQ-13) without touching
 * other settings, so a mid-turn "Don't ask again" cannot clobber a concurrent
 * Settings save (AD-6 keeps settings writes in the panel).
 */
export async function saveAutoApprove(category: ActionCategory): Promise<void> {
  await chrome.storage.local.set({ [AUTO_APPROVE_KEYS[category]]: true });
}
