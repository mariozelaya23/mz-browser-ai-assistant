// Tool registry (AD-7): each tool is declared exactly once — model-facing JSON
// schema, executor, and a `mutates` flag. The model sees only `toolSchemas()`
// output; dispatch resolves through the registry and returns error strings for
// unknown tools or malformed arguments instead of throwing.
// Read-only in story 2.1: no mutating tool ships here (epic 3 owns those and the
// confirmation gate the `mutates` flag will drive).

import { unavailablePageNote, wrapPageData } from '@/lib/context';
import type { ChatCompletionTool, PageExtraction } from '@/types';

/** Dependencies a tool executor may need; injected to keep the registry testable. */
export interface ToolContext {
  extractPage: () => Promise<PageExtraction | null>;
  /** Page-token budget (story 2.2, E02-REQ-04); tool results truncate to it. */
  pageTokens: number;
}

interface ToolDefinition {
  name: string;
  description: string;
  /** True for mutating tools; drives the epic-3 confirmation gate (AD-4). */
  mutates: boolean;
  parameters: ChatCompletionTool['function']['parameters'];
  execute: (args: Record<string, unknown>, ctx: ToolContext) => Promise<string>;
}

export const TOOL_REGISTRY: Record<string, ToolDefinition> = {
  get_page: {
    name: 'get_page',
    description:
      'Read the current live page (title, URL and rendered text). Use when the answer needs up-to-date page content.',
    mutates: false,
    parameters: { type: 'object', properties: {} },
    async execute(_args, ctx) {
      const page = await ctx.extractPage().catch(() => null);
      return page ? wrapPageData(page, ctx.pageTokens) : unavailablePageNote();
    },
  },
};

/** Model-facing tool schemas — registry output only (AD-7). */
export function toolSchemas(): ChatCompletionTool[] {
  return Object.values(TOOL_REGISTRY).map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    },
  }));
}

/**
 * Dispatches one tool call by name. Never throws: unknown tools, malformed
 * arguments, and executor failures come back as error strings the agent loop
 * feeds to the model as the tool result.
 */
export async function dispatchTool(
  name: string,
  argsJson: string,
  ctx: ToolContext,
): Promise<string> {
  const tool = TOOL_REGISTRY[name];
  if (!tool) {
    return `Error: unknown tool "${name}". Available tools: ${Object.keys(TOOL_REGISTRY).join(', ')}.`;
  }

  let args: Record<string, unknown> = {};
  const trimmed = argsJson.trim();
  if (trimmed.length > 0) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return 'Error: tool arguments are not valid JSON.';
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return 'Error: tool arguments must be a JSON object.';
    }
    args = parsed as Record<string, unknown>;
  }

  try {
    return await tool.execute(args, ctx);
  } catch (error) {
    return `Error: tool execution failed (${
      error instanceof Error ? error.message : 'unknown error'
    }).`;
  }
}
