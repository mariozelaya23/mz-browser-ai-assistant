import { useState } from 'react';
import { PROVIDER_PRESETS, type AppSettings, type ProviderPreset } from '@/types';

interface PresetLabel {
  id: ProviderPreset;
  label: string;
}

const PRESET_LABELS: PresetLabel[] = [
  { id: 'opencode-go', label: 'OpenCode Go' },
  { id: 'opencode-paygo', label: 'OpenCode Pay-as-you-go' },
  { id: 'openrouter', label: 'OpenRouter' },
  { id: 'custom', label: 'Custom' },
];

interface SettingsFormProps {
  initial: AppSettings;
  error: string | null;
  onSave: (settings: AppSettings) => void | Promise<void>;
  onCancel: () => void;
}

export default function SettingsForm({ initial, error, onSave, onCancel }: SettingsFormProps) {
  const [preset, setPreset] = useState<ProviderPreset>(initial.provider.preset);
  const [apiKey, setApiKey] = useState(initial.provider.apiKey);
  const [model, setModel] = useState(initial.provider.model);
  const [baseUrl, setBaseUrl] = useState(initial.provider.baseUrl);
  const [confirmEnabled, setConfirmEnabled] = useState(initial.gate.confirmEnabled);

  const labelFor = (id: ProviderPreset): string =>
    PRESET_LABELS.find((entry) => entry.id === id)?.label ?? id;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    await onSave({
      provider: { preset, apiKey, model, baseUrl },
      gate: { confirmEnabled },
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
          Model id
          <input
            type="text"
            value={model}
            placeholder="e.g. gpt-4o-mini"
            onChange={(event) => setModel(event.target.value)}
          />
        </label>

        <label className="checkbox">
          <input
            type="checkbox"
            checked={confirmEnabled}
            onChange={(event) => setConfirmEnabled(event.target.checked)}
          />
          Confirm before browser actions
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
