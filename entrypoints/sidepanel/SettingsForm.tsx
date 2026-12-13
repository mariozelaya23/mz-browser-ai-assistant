import { useState } from 'react';
import {
  BUDGET_MINIMUMS,
  PROVIDER_PRESET_LABELS,
  PROVIDER_PRESETS,
  type AppSettings,
  type ProviderPreset,
  type ProviderSettings,
} from '@/types';

interface SettingsFormProps {
  initial: AppSettings;
  error: string | null;
  models: string[];
  modelsLoading: boolean;
  modelsError: string | null;
  onLoadModels: (provider: ProviderSettings) => void;
  onSave: (settings: AppSettings) => void | Promise<void>;
  onCancel: () => void;
}

export default function SettingsForm({
  initial,
  error,
  models,
  modelsLoading,
  modelsError,
  onLoadModels,
  onSave,
  onCancel,
}: SettingsFormProps) {
  const [preset, setPreset] = useState<ProviderPreset>(initial.provider.preset);
  const [apiKey, setApiKey] = useState(initial.provider.apiKey);
  const [model, setModel] = useState(initial.provider.model);
  const [baseUrl, setBaseUrl] = useState(initial.provider.baseUrl);
  const [vision, setVision] = useState(initial.provider.vision);
  const [audioInput, setAudioInput] = useState(initial.provider.audioInput);
  const [confirmEnabled, setConfirmEnabled] = useState(initial.gate.confirmEnabled);
  const [autoApproveNavigation, setAutoApproveNavigation] = useState(
    initial.gate.autoApprove.navigation,
  );
  const [autoApproveSearch, setAutoApproveSearch] = useState(initial.gate.autoApprove.search);
  const [autoApprovePageActions, setAutoApprovePageActions] = useState(
    initial.gate.autoApprove['page-actions'],
  );
  const [pageTokens, setPageTokens] = useState(initial.budget.pageTokens);
  const [summaryThreshold, setSummaryThreshold] = useState(initial.budget.summaryThreshold);
  const [maxToolCalls, setMaxToolCalls] = useState(initial.budget.maxToolCalls);
  const [searchEngine, setSearchEngine] = useState(initial.search.engine);

  const labelFor = (id: ProviderPreset): string => PROVIDER_PRESET_LABELS[id];

  /** Keeps a cleared/invalid number field from submitting NaN. */
  const parseBudget = (value: string, fallback: number): number => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    await onSave({
      provider: { preset, apiKey, model, baseUrl, vision, audioInput },
      gate: {
        confirmEnabled,
        autoApprove: {
          navigation: autoApproveNavigation,
          search: autoApproveSearch,
          'page-actions': autoApprovePageActions,
        },
      },
      budget: { pageTokens, summaryThreshold, maxToolCalls },
      search: { engine: searchEngine },
    });
  };

  return (
    <form className="app settings-form" onSubmit={(event) => void submit(event)}>
      <header className="app-header">
        <span className="app-title">Settings</span>
        <button className="ghost" type="button" onClick={onCancel}>
          Back
        </button>
      </header>

      <main className="settings-body">
        <label>
          Provider preset
          <select value={preset} onChange={(event) => setPreset(event.target.value as ProviderPreset)}>
            {PROVIDER_PRESETS.map((id) => (
              <option key={id} value={id}>
                {labelFor(id)}
              </option>
            ))}
          </select>
        </label>

        {preset === 'custom' && (
          <label>
            Base URL
            <input
              type="text"
              value={baseUrl}
              placeholder="https://host/v1"
              onChange={(event) => setBaseUrl(event.target.value)}
            />
          </label>
        )}

        <label>
          API key
          <input
            type="password"
            value={apiKey}
            autoComplete="off"
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>

        <label>
          Model
          <span className="model-row">
            <select
              value={models.includes(model) ? model : ''}
              disabled={models.length === 0 || modelsLoading}
              onChange={(event) => setModel(event.target.value)}
            >
              <option value="" disabled>
                {models.length === 0 ? 'Load models to pick' : 'Select a model'}
              </option>
              {models.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={modelsLoading || !apiKey.trim()}
              onClick={() =>
                onLoadModels({ preset, apiKey, model, baseUrl, vision, audioInput })
              }
            >
              {modelsLoading ? 'Loading…' : 'Load models'}
            </button>
          </span>
        </label>

        {modelsError && (
          <div className="error-banner" role="alert">
            <span>{modelsError}</span>
          </div>
        )}

        <label>
          Model id (or type manually)
          <input
            type="text"
            value={model}
            placeholder="e.g. deepseek-v4.1-flash"
            onChange={(event) => setModel(event.target.value)}
          />
        </label>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={vision}
            onChange={(event) => setVision(event.target.checked)}
          />
          Model supports vision (enables screenshots)
        </label>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={audioInput}
            onChange={(event) => setAudioInput(event.target.checked)}
          />
          Model supports audio input (enables voice notes)
        </label>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={confirmEnabled}
            onChange={(event) => setConfirmEnabled(event.target.checked)}
          />
          Confirm before browser actions
        </label>

        <label className="checkbox settings-indent">
          <input
            type="checkbox"
            checked={autoApproveNavigation}
            disabled={!confirmEnabled}
            onChange={(event) => setAutoApproveNavigation(event.target.checked)}
          />
          Auto-approve navigation and tabs
        </label>

        <label className="checkbox settings-indent">
          <input
            type="checkbox"
            checked={autoApproveSearch}
            disabled={!confirmEnabled}
            onChange={(event) => setAutoApproveSearch(event.target.checked)}
          />
          Auto-approve web search
        </label>

        <label className="checkbox settings-indent">
          <input
            type="checkbox"
            checked={autoApprovePageActions}
            disabled={!confirmEnabled}
            onChange={(event) => setAutoApprovePageActions(event.target.checked)}
          />
          Auto-approve page actions (click, type, scroll)
        </label>

        <label>
          Page token budget
          <input
            type="number"
            value={pageTokens}
            min={BUDGET_MINIMUMS.pageTokens}
            step={100}
            onChange={(event) => setPageTokens(parseBudget(event.target.value, initial.budget.pageTokens))}
          />
        </label>

        <label>
          Summary threshold (tokens)
          <input
            type="number"
            value={summaryThreshold}
            min={BUDGET_MINIMUMS.summaryThreshold}
            step={100}
            onChange={(event) =>
              setSummaryThreshold(parseBudget(event.target.value, initial.budget.summaryThreshold))
            }
          />
        </label>

        <label>
          Max tool calls per turn
          <input
            type="number"
            value={maxToolCalls}
            min={BUDGET_MINIMUMS.maxToolCalls}
            step={1}
            onChange={(event) => setMaxToolCalls(parseBudget(event.target.value, initial.budget.maxToolCalls))}
          />
        </label>

        <label>
          Search engine URL prefix (blank = DuckDuckGo)
          <input
            type="text"
            value={searchEngine}
            placeholder="https://duckduckgo.com/?q="
            onChange={(event) => setSearchEngine(event.target.value)}
          />
        </label>

        {error && (
          <div className="error-banner" role="alert">
            <span>{error}</span>
          </div>
        )}
      </main>

      <footer className="settings-footer">
        <button type="submit">Save</button>
      </footer>
    </form>
  );
}
