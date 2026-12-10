// Agent loop (AD-2): the background's per-turn engine. Every turn starts with a
// fresh page extraction (AD-5) wrapped as delimited data (AD-3), then streams
// model rounds; requested tool calls dispatch through the registry (AD-7) and
// their wrapped results are fed back until the model answers without tools.
// Only the background imports this module; tool messages are loop-internal and
// never persisted. A hardcoded round cap is the minimal safety floor (story 2.2
// owns the configurable cap + partial results, E02-REQ-07).

import { ProviderCallError, streamChatCompletion } from '@/lib/client';
import { buildTurnContext, unavailablePageNote, wrapPageData } from '@/lib/context';
import { dispatchTool, toolSchemas } from '@/lib/tools';
import type { AppSettings, ChatMessage, PageExtraction } from '@/types';

/** Hardcoded safety floor against a stuck loop; configurable in story 2.2. */
export const MAX_TOOL_ROUNDS = 10;

export interface AgentTurnOptions {
  settings: AppSettings;
  /** Stable uuid of the panel session (x-opencode-session on OpenCode Go). */
  sessionId: string;
  /** Conversation history including this turn's user message. */
  history: ChatMessage[];
  /** Fresh active-tab extraction; `null` (or a rejection) yields the unavailable note. */
  extractPage: () => Promise<PageExtraction | null>;
  onDelta: (text: string) => void;
  signal?: AbortSignal;
}

/**
 * Runs one full agent turn and returns the accumulated assistant text across
 * every round. Throws ProviderCallError (step `'tools'`) when the round cap is
 * hit without a final answer.
 */
export async function runAgentTurn(options: AgentTurnOptions): Promise<string> {
  const page = await options.extractPage().catch(() => null);
  const pageBlock = page ? wrapPageData(page) : unavailablePageNote();
  const messages: ChatMessage[] = buildTurnContext(options.history, pageBlock);
  const tools = toolSchemas();

  let assistantText = '';
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    let roundContent = '';
    const { toolCalls } = await streamChatCompletion({
      preset: options.settings.provider.preset,
      apiKey: options.settings.provider.apiKey,
      model: options.settings.provider.model,
      baseUrl: options.settings.provider.baseUrl,
      sessionId: options.sessionId,
      messages,
      tools,
      signal: options.signal,
      onDelta: (delta) => {
        roundContent += delta;
        assistantText += delta;
        options.onDelta(delta);
      },
    });

    if (toolCalls.length === 0) {
      return assistantText;
    }

    messages.push({ role: 'assistant', content: roundContent, toolCalls });
    for (const call of toolCalls) {
      const result = await dispatchTool(call.function.name, call.function.arguments, {
        extractPage: options.extractPage,
      });
      messages.push({ role: 'tool', toolCallId: call.id, content: result });
    }
  }

  throw new ProviderCallError(
    'tools',
    'The assistant exceeded the maximum number of tool rounds for this turn.',
  );
}
