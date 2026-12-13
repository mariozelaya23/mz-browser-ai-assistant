// Agent loop (AD-2): the background's per-turn engine. Every turn starts with a
// rolling summary pass over the history (E02-REQ-05) and a fresh page
// extraction (AD-5) truncated to the page-token budget inside its data wrapper
// (AD-3/E02-REQ-04), then streams model rounds; requested tool calls dispatch
// through the registry (AD-7) and their wrapped results are fed back until the
// model answers without tools. The loop stops at the settings-driven cap
// (budget.maxToolCalls) with a visible partial-results report instead of an
// error (E02-REQ-07). Only the background imports this module; tool messages
// are loop-internal and never persisted.

import { streamChatCompletion } from '@/lib/client';
import { runningActivity } from '@/lib/activity';
import { buildTurnContext, unavailablePageNote, wrapPageData, wrapScreenshotData } from '@/lib/context';
import { applyRollingSummary } from '@/lib/summary';
import { dispatchTool, toolSchemas, type ConfirmDecision, type PageActionOperations, type TabOperations } from '@/lib/tools';
import type { ActionCategory, AppSettings, ChatMessage, PageExtraction } from '@/types';

export interface AgentTurnOptions {
  settings: AppSettings;
  /** Stable uuid of the panel session (x-opencode-session on OpenCode Go). */
  sessionId: string;
  /** Conversation history including this turn's user message. */
  history: ChatMessage[];
  /** Fresh active-tab extraction; `null` (or a rejection) yields the unavailable note. */
  extractPage: () => Promise<PageExtraction | null>;
  onDelta: (text: string) => void;
  /**
   * Human-facing working-indicator activity line (story 1.4, E01-REQ-06):
   * emitted around the summary pass, page extraction, each model round, each
   * tool dispatch, and the cap answer. Display-only; never persisted.
   */
  onActivity?: (activity: string) => void;
  /**
   * Display-only reasoning deltas (story 1.4, E01-REQ-06): forwarded from the
   * provider stream and never appended to `assistantText` or `messages`.
   */
  onReasoning?: (text: string) => void;
  signal?: AbortSignal;
  /** chrome.tabs-backed operations for the tab tools (story 3.1). */
  tabs?: TabOperations;
  /** Content-script page-actor runner for the click/type/scroll tools (story 3.2). */
  pageActions?: PageActionOperations;
  /**
   * Panel confirmation requester for non-auto-approved mutating tools (AD-4).
   * A missing requester fails closed (declined); the background resolves
   * declines on timeout or disconnect (story 3.1).
   */
  confirmAction?: (info: {
    tool: string;
    target: string;
    category: ActionCategory | null;
  }) => Promise<ConfirmDecision>;
}

/** Trailing note streamed when the turn is cut at the tool-call cap (E02-REQ-07). */
export function partialResultsNote(cap: number): string {
  return `\n[Note: reached the maximum of ${cap} tool calls for this turn — this answer is based on the results gathered so far and may be incomplete.]`;
}

/**
 * Runs one full agent turn and returns the accumulated assistant text across
 * every round. The turn completes even when the tool-call cap is hit: the
 * partial-results note is streamed through `onDelta` and included in the
 * returned text, so it persists with the assistant message.
 */
export async function runAgentTurn(options: AgentTurnOptions): Promise<string> {
  const budget = options.settings.budget;
  options.onActivity?.('Summarizing the conversation…');
  const history = await applyRollingSummary(options.history, options.settings, {
    sessionId: options.sessionId,
    signal: options.signal,
  });

  options.onActivity?.('Reading the page…');
  const page = await options.extractPage().catch(() => null);
  const pageBlock = page ? wrapPageData(page, budget.pageTokens) : unavailablePageNote();
  const messages: ChatMessage[] = buildTurnContext(history, pageBlock);
  const tools = toolSchemas({ vision: options.settings.provider.vision });

  let assistantText = '';
  let callsUsed = 0;
  for (;;) {
    // Stop button (Phase 6): never start another model round after an abort.
    if (options.signal?.aborted) {
      throw new Error('the turn was stopped');
    }
    let roundContent = '';
    options.onActivity?.('Waiting for the model…');
    const { toolCalls } = await streamChatCompletion({
      preset: options.settings.provider.preset,
      apiKey: options.settings.provider.apiKey,
      model: options.settings.provider.model,
      baseUrl: options.settings.provider.baseUrl,
      sessionId: options.sessionId,
      messages,
      tools,
      signal: options.signal,
      onReasoning: options.onReasoning,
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
    let capped = false;
    const screenshots: string[] = [];
    for (const call of toolCalls) {
      // Stop button (Phase 6): a cancel between rounds must not execute the
      // batch's remaining acting tools (navigate, click, type, …) after the user
      // asked to stop.
      if (options.signal?.aborted) {
        throw new Error('the turn was stopped');
      }
      if (callsUsed >= budget.maxToolCalls) {
        // Past the cap (E02-REQ-07): still pair every requested call with a
        // result so the message list stays valid for the final answer round.
        capped = true;
        messages.push({
          role: 'tool',
          toolCallId: call.id,
          content:
            'Skipped: the tool-call limit for this turn was reached before this call could run.',
        });
        continue;
      }
      options.onActivity?.(runningActivity(call.function.name));
      const result = await dispatchTool(call.function.name, call.function.arguments, {
        extractPage: options.extractPage,
        pageTokens: budget.pageTokens,
        tabs: options.tabs,
        pageActions: options.pageActions,
        searchEngine: options.settings.search.engine,
        vision: options.settings.provider.vision,
        gate: {
          confirmEnabled: options.settings.gate.confirmEnabled,
          autoApprove: options.settings.gate.autoApprove,
          confirm: options.confirmAction,
          // The panel persists the remembered category (AD-6); updating the live
          // settings object here lets later calls in this same turn skip the
          // prompt (E03-REQ-13).
          onAutoApprove: (category) => {
            options.settings.gate.autoApprove[category] = true;
          },
        },
      });
      callsUsed += 1;
      // Action-log lines (E03-REQ-03) stream over the same channel and join the
      // assistant text, so existing turn persistence stores them with the
      // assistant message. The trailing newline keeps the model's answer on its
      // own line after the log.
      if (result.log) {
        const prefix = assistantText && !assistantText.endsWith('\n') ? '\n' : '';
        const chunk = `${prefix}${result.log}\n`;
        assistantText += chunk;
        options.onDelta(chunk);
      }
      messages.push({ role: 'tool', toolCallId: call.id, content: result.content });
      if (result.image) {
        screenshots.push(result.image);
      }
    }
    // Attach captured screenshots after the whole batch so every tool result
    // still immediately follows its assistant `tool_calls` message (story 3.3).
    // The image is page-derived data (INV-3) and stays loop-internal. Keep the
    // image context bounded: only the latest screenshot is retained, so repeated
    // captures cannot grow the request body without limit.
    for (const image of screenshots) {
      for (let i = messages.length - 1; i >= 0; i -= 1) {
        if (messages[i]?.imageUrl !== undefined) {
          messages.splice(i, 1);
        }
      }
      messages.push({
        role: 'user',
        content: wrapScreenshotData(),
        imageUrl: image,
      });
    }
    if (capped) {
      if (options.signal?.aborted) {
        throw new Error('the turn was stopped');
      }
      // Budget spent: ask for one final answer with tools disabled so the turn
      // completes with an answer from the results gathered so far instead of
      // stopping on the note alone (E02-REQ-07 stays a completed turn, not an
      // error). The note trails the answer to say it may be incomplete.
      options.onActivity?.('Writing the answer…');
      await streamChatCompletion({
        preset: options.settings.provider.preset,
        apiKey: options.settings.provider.apiKey,
        model: options.settings.provider.model,
        baseUrl: options.settings.provider.baseUrl,
        sessionId: options.sessionId,
        messages,
        signal: options.signal,
        onReasoning: options.onReasoning,
        onDelta: (delta) => {
          assistantText += delta;
          options.onDelta(delta);
        },
      });
      const note = partialResultsNote(budget.maxToolCalls);
      assistantText += note;
      options.onDelta(note);
      return assistantText;
    }
    // A fully dispatched batch may be followed by another streamed round: if
    // the model now answers with no further calls, the turn completes under
    // the cap; if it requests more calls, the dispatch check above fires.
  }
}
