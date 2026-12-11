// Vitest coverage for the auto-approve settings UI (E03-REQ-14): the three
// category checkboxes render independently and are disabled when the master
// gate is off. Rendered to static markup so no DOM dependency is needed.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import SettingsForm from '@/entrypoints/sidepanel/SettingsForm';
import { DEFAULT_SETTINGS, type AppSettings } from '@/types';

function render(gateEnabled: boolean): string {
  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    provider: { ...DEFAULT_SETTINGS.provider, apiKey: 'test-key', model: 'test-model' },
    gate: { ...DEFAULT_SETTINGS.gate, confirmEnabled: gateEnabled },
  };
  return renderToStaticMarkup(
    <SettingsForm
      initial={settings}
      error={null}
      models={[]}
      modelsLoading={false}
      modelsError={null}
      onLoadModels={vi.fn()}
      onSave={vi.fn()}
      onCancel={vi.fn()}
    />,
  );
}

function disabledCount(html: string): number {
  return (html.match(/disabled=""/g) ?? []).length;
}

/** Whether the checkbox immediately before a label is disabled. */
function toggleDisabled(html: string, label: string): boolean {
  const labelAt = html.indexOf(label);
  const before = html.slice(0, labelAt);
  return before.slice(before.lastIndexOf('<input')).includes('disabled=""');
}

const AUTO_APPROVE_LABELS = [
  'Auto-approve navigation and tabs',
  'Auto-approve web search',
  'Auto-approve page actions (click, type, scroll)',
];

describe('SettingsForm auto-approve toggles (E03-REQ-14)', () => {
  it('renders the three independent auto-approve checkboxes', () => {
    const html = render(true);
    for (const label of AUTO_APPROVE_LABELS) {
      expect(html).toContain(label);
      expect(toggleDisabled(html, label)).toBe(false);
    }
  });

  it('renders the vision capability checkbox (story 3.3)', () => {
    const html = render(false);
    expect(html).toContain('Model supports vision (enables screenshots)');
    expect(toggleDisabled(html, 'Model supports vision (enables screenshots)')).toBe(false);
  });

  it('disables the auto-approve toggles while the master gate is off', () => {
    const html = render(false);
    for (const label of AUTO_APPROVE_LABELS) {
      expect(toggleDisabled(html, label)).toBe(true);
    }
    // The master toggle itself stays usable.
    expect(toggleDisabled(html, 'Confirm before browser actions')).toBe(false);
    // Only the three auto-approve boxes are added to the two baseline disabled controls
    // (model select + load-models button while no models are loaded).
    expect(disabledCount(html)).toBe(5);
  });
});
