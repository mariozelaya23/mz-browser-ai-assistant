// Vitest coverage for the tool registry (AD-7): single declaration of get_page,
// registry-only schema output, and error-string dispatch behavior.

import { describe, expect, it } from 'vitest';
import { dispatchTool, TOOL_REGISTRY, toolSchemas } from './tools';
import { PAGE_DATA_CLOSE, unavailablePageNote, wrapPageData } from './context';
import type { PageExtraction } from '@/types';

const page: PageExtraction = {
  title: 'Docs',
  url: 'https://example.com/docs',
  text: 'Rendered docs text.',
};

function ctxWith(result: PageExtraction | null, pageTokens = 1_000_000) {
  return { extractPage: () => Promise.resolve(result), pageTokens };
}

describe('TOOL_REGISTRY (AD-7)', () => {
  it('declares get_page once as a non-mutating tool with an object schema', () => {
    const tool = TOOL_REGISTRY['get_page'];
    expect(tool).toBeDefined();
    expect(tool?.mutates).toBe(false);
    expect(tool?.parameters.type).toBe('object');
    expect(Object.keys(TOOL_REGISTRY)).toEqual(['get_page']);
  });

  it('exposes the model-facing schema from registry output only', () => {
    const tool = TOOL_REGISTRY['get_page'];
    expect(tool).toBeDefined();
    expect(toolSchemas()).toEqual([
      {
        type: 'function',
        function: {
          name: 'get_page',
          description: tool?.description,
          parameters: tool?.parameters,
        },
      },
    ]);
  });
});

describe('dispatchTool', () => {
  it('returns the wrapped page extraction for get_page', async () => {
    const result = await dispatchTool('get_page', '{}', ctxWith(page));
    expect(result).toBe(wrapPageData(page));
    expect(result).toContain(PAGE_DATA_CLOSE);
    expect(result).toContain('Rendered docs text.');
  });

  it('accepts empty-string arguments', async () => {
    await expect(dispatchTool('get_page', '', ctxWith(page))).resolves.toBe(wrapPageData(page));
  });

  it('GET_PAGE_TRUNCATION: truncates an oversized page to the context page-token budget', async () => {
    const big: PageExtraction = { ...page, text: 'b'.repeat(300) };
    const result = await dispatchTool('get_page', '{}', ctxWith(big, 25)); // 100 chars

    expect(result).toContain('b'.repeat(100));
    expect(result).not.toContain('b'.repeat(101));
    expect(result).toContain('[Truncated: page text exceeds the 25-token budget');
    expect(result).toContain(PAGE_DATA_CLOSE);
  });

  it('returns the unavailable note when extraction fails', async () => {
    await expect(dispatchTool('get_page', '{}', ctxWith(null))).resolves.toBe(
      unavailablePageNote(),
    );
    await expect(
      dispatchTool('get_page', '{}', {
        extractPage: () => Promise.reject(new Error('gone')),
        pageTokens: 1_000_000,
      }),
    ).resolves.toBe(unavailablePageNote());
  });

  it('returns an error string for unknown tools', async () => {
    const result = await dispatchTool('click', '{}', ctxWith(page));
    expect(result).toMatch(/^Error: unknown tool "click"/);
    expect(result).toContain('get_page');
  });

  it('returns an error string for malformed arguments', async () => {
    await expect(dispatchTool('get_page', '{not json', ctxWith(page))).resolves.toBe(
      'Error: tool arguments are not valid JSON.',
    );
    await expect(dispatchTool('get_page', '[1,2]', ctxWith(page))).resolves.toBe(
      'Error: tool arguments must be a JSON object.',
    );
    await expect(dispatchTool('get_page', 'null', ctxWith(page))).resolves.toBe(
      'Error: tool arguments must be a JSON object.',
    );
  });
});
