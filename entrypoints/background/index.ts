// Agent core (AD-2): every provider call and the agent loop originate here. The
// side panel connects a runtime port named "chat"; a chat_send triggers one
// agent turn — fresh active-page extraction, streamed chat-completions rounds
// with tool dispatch, tokens flowing back over the port. Failures map to the
// { step, message } envelope; raw provider bodies are never logged and there is
// no automatic retry.

import { ProviderCallError, listModels } from '@/lib/client';
import { runAgentTurn } from '@/lib/agent-loop';
import { buildUserTurnMessage, composeUserText } from '@/lib/attachments';
import { isBlockedPageUrl } from '@/lib/context';
import { runningActivity } from '@/lib/activity';
import { deleteConversation, listConversations, loadMessages, persistTurn } from '@/lib/db';
import { openHttpLink } from '@/lib/links';
import { captureActiveTab } from '@/lib/screenshot';
import { loadSettings } from '@/lib/settings';
import { setPanelBehaviorOnActionClick } from '@/lib/platform';
import type { ConfirmDecision, TabOperations } from '@/lib/tools';
import type {
  ActionCategory,
  BackgroundToContent,
  BackgroundToPanel,
  ChatMessage,
  ContentToBackground,
  PageActionRequest,
  PageActionResult,
  PageExtraction,
  PanelToBackground,
  ProviderError,
} from '@/types';
import { STOPPED_REPLY_NOTE } from '@/types';

/** Upper bound on waiting for one content-script extraction. */
const PAGE_EXTRACT_TIMEOUT_MS = 10000;

/** Upper bound on waiting for one content-script page action (story 3.2). */
const PAGE_ACTION_TIMEOUT_MS = 10000;

/** Keepalive ping cadence and per-turn cap for the MV3 worker (2026-12-11). */
const KEEPALIVE_PING_MS = 20000;
const KEEPALIVE_WINDOW_MS = 10 * 60 * 1000;

/** Upper bound on waiting for the user to answer a confirmation prompt (5 minutes). */
const CONFIRM_TIMEOUT_MS = 300000;

type ConfirmSettler = (decision: ConfirmDecision) => void;

function settleAll(pending: Map<string, ConfirmSettler>, decision: ConfirmDecision): void {
  for (const settle of pending.values()) {
    settle(decision);
  }
  pending.clear();
}

/**
 * Asks the panel to confirm one mutating tool (AD-4). The background enforces
 * the gate; the panel only renders the prompt and replies. A timeout, port
 * disconnect, or turn abort resolves a decline (fail closed).
 */
function requestConfirmation(
  port: chrome.runtime.Port,
  sessionId: string,
  pending: Map<string, ConfirmSettler>,
  info: { tool: string; target: string; category: ActionCategory | null },
  signal: AbortSignal,
): Promise<ConfirmDecision> {
  const confirmId = crypto.randomUUID();
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined = undefined;
    const settle = (decision: ConfirmDecision): void => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer !== undefined) {
        clearTimeout(timer);
      }
      pending.delete(confirmId);
      // An approved tool is about to execute (story 1.4): replace the
      // "Waiting for confirmation…" line so the indicator names the current
      // activity while the action runs.
      if (decision.approved) {
        try {
          port.postMessage({
            type: 'stream_activity',
            sessionId,
            activity: runningActivity(info.tool),
          });
        } catch {
          // Panel disconnected mid-turn: drop the activity line.
        }
      }
      resolve(decision);
    };
    timer = setTimeout(() => settle({ approved: false, remember: false }), CONFIRM_TIMEOUT_MS);
    pending.set(confirmId, settle);
    if (signal.aborted) {
      settle({ approved: false, remember: false });
      return;
    }
    signal.addEventListener('abort', () => settle({ approved: false, remember: false }), {
      once: true,
    });
    // Working-indicator activity (story 1.4): the panel shows what the turn is
    // waiting on while the prompt is open (E01-REQ-06).
    try {
      port.postMessage({
        type: 'stream_activity',
        sessionId,
        activity: `Waiting for confirmation (${info.tool})…`,
      });
    } catch {
      // Panel disconnected mid-turn: drop the activity line.
    }
    try {
      port.postMessage({
        type: 'action_confirm',
        sessionId,
        confirmId,
        tool: info.tool,
        target: info.target,
        category: info.category,
      });
    } catch {
      settle({ approved: false, remember: false });
    }
  });
}

/** chrome.tabs-backed tool operations injected by the background (story 3.1). */
function createTabOperations(): TabOperations {
  return {
    async navigate(url) {
      const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      if (typeof tab?.id !== 'number') {
        throw new Error('no active tab to navigate');
      }
      await chrome.tabs.update(tab.id, { url });
      return `Navigated the active tab to ${url}.`;
    },
    async openTab(url) {
      await chrome.tabs.create({ url, active: true });
      return `Opened ${url} in a new tab.`;
    },
    async listTabs() {
      const tabs = await chrome.tabs.query({ currentWindow: true });
      return tabs
        .filter(
          (tab): tab is chrome.tabs.Tab & { id: number; url: string } =>
            typeof tab.id === 'number' && typeof tab.url === 'string',
        )
        .map((tab) => ({ id: tab.id, title: tab.title ?? '', url: tab.url }));
    },
    async activateTab(tabId) {
      const tab = await chrome.tabs.update(tabId, { active: true });
      if (typeof tab?.windowId === 'number') {
        await chrome.windows.update(tab.windowId, { focused: true }).catch(() => undefined);
      }
      return `Activated tab ${tabId}.`;
    },
    async get(tabId) {
      try {
        const tab = await chrome.tabs.get(tabId);
        return { title: tab.title ?? '', url: tab.url ?? '' };
      } catch {
        return null;
      }
    },
    async captureVisibleTab() {
      return captureActiveTab({
        query: () => chrome.tabs.query({ active: true, lastFocusedWindow: true }),
        capture: (windowId, options) => chrome.tabs.captureVisibleTab(windowId, options),
      });
    },
  };
}

export default defineBackground(() => {
  void setPanelBehaviorOnActionClick();

  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== 'chat') {
      return;
    }
    let controller: AbortController | null = null;
    // True when the user pressed Stop for the current turn (Phase 6). A plain
    // disconnect never persists partial output; an explicit stop does.
    let turnCancelled = false;
    // Confirmations pending on this panel port, keyed by confirmId (AD-4).
    const pendingConfirms = new Map<string, ConfirmSettler>();
    port.onDisconnect.addListener(() => {
      // Panel gone: stop the in-flight provider call so it cannot keep spending,
      // and fail closed any prompt the user never answered.
      settleAll(pendingConfirms, { approved: false, remember: false });
      controller?.abort();
      controller = null;
    });
    port.onMessage.addListener((message: PanelToBackground) => {
      if (message.type === 'keepalive') {
        // The incoming port event itself resets the MV3 worker's idle timer
        // (2026-12-11); nothing else to do.
        return;
      }
      if (message.type === 'chat_cancel') {
        // Stop button (Phase 6): abort the provider call; the catch path writes
        // the partial reply to the transcript instead of dropping the turn.
        turnCancelled = true;
        controller?.abort();
        return;
      }
      if (message.type === 'action_confirm_result') {
        const settle = pendingConfirms.get(message.confirmId);
        if (settle) {
          pendingConfirms.delete(message.confirmId);
          settle({
            approved: message.approved,
            remember: message.approved && Boolean(message.rememberCategory),
          });
        }
        return;
      }
      if (message.type === 'open_link') {
        console.log('[background] open_link received');
        // Not a model tool: only the user's click on a rendered Markdown link
        // reaches here. The shared helper re-validates http(s) before the tab
        // is created (story 1.5).
        void openHttpLink(message.url, (url) =>
          chrome.tabs.create({ url, active: true }),
        );
        return;
      }
      if (message.type === 'chat_send') {
        console.log('[background] chat_send received');
        // A new turn cancels any prompt left over from a previous turn.
        settleAll(pendingConfirms, { approved: false, remember: false });
        turnCancelled = false;
        const turnController = new AbortController();
        controller = turnController;
        void handleChatSend(
          port,
          message,
          turnController.signal,
          (info) =>
            requestConfirmation(
              port,
              message.sessionId,
              pendingConfirms,
              info,
              turnController.signal,
            ),
          () => turnCancelled,
        );
      } else if (message.type === 'conversation_delete') {
        console.log('[background] conversation_delete received');
        void handleConversationDelete(port, message);
      } else if (message.type === 'list_models') {
        console.log('[background] list_models received');
        void handleListModels(port, message);
      } else if (message.type === 'conversations_list') {
        console.log('[background] conversations_list received');
        void handleConversationsList(port, message);
      } else if (message.type === 'conversation_load') {
        console.log('[background] conversation_load received');
        void handleConversationLoad(port, message);
      }
    });
  });
});

async function handleChatSend(
  port: chrome.runtime.Port,
  message: Extract<PanelToBackground, { type: 'chat_send' }>,
  signal: AbortSignal,
  confirmAction: (info: {
    tool: string;
    target: string;
    category: ActionCategory | null;
  }) => Promise<ConfirmDecision>,
  isCancelled: () => boolean,
): Promise<void> {
  const post = (out: BackgroundToPanel): void => {
    try {
      port.postMessage(out);
    } catch {
      // Panel disconnected mid-stream: drop the chunk, do not retry.
    }
  };

  // MV3 keepalive (2026-12-11): Chrome recycles the worker after ~30s without
  // events, and quiet turn gaps (the rolling-summary pass, a slow first token,
  // tool rounds, the confirmation wait) can exceed that with no panel traffic.
  // Ping the panel every 20s; its `keepalive` reply arrives as a port event and
  // resets the idle timer. Capped so a truly hung turn still fails visibly
  // instead of hanging forever.
  const pingStartedAt = Date.now();
  const pingTimer = setInterval(() => {
    if (Date.now() - pingStartedAt > KEEPALIVE_WINDOW_MS) {
      clearInterval(pingTimer);
      return;
    }
    post({ type: 'stream_ping', sessionId: message.sessionId });
  }, KEEPALIVE_PING_MS);

  // Attachments (Phase 6): the model gets a user message with document data
  // blocks plus image/audio parts; persistence keeps the text summary only
  // (AD-6). Unsupported or oversized payloads are dropped by the builder.
  // Declared before the try so the stop path can persist the partial turn.
  const userTurn = buildUserTurnMessage(message.text, message.attachments);
  const userText = composeUserText(message.text, message.attachments);
  let collected = '';

  try {
    const settings = await loadSettings();
    if (!settings.provider.apiKey.trim() || !settings.provider.model.trim()) {
      throw new ProviderCallError(
        'settings',
        'No provider configured yet — add an API key and model in settings.',
      );
    }

    const history: ChatMessage[] = [...message.history, userTurn];
    const assistantText = await runAgentTurn({
      settings,
      sessionId: message.sessionId,
      history,
      extractPage: extractActivePage,
      tabs: createTabOperations(),
      pageActions: { run: runPageAction },
      confirmAction,
      signal,
      onDelta: (delta) => {
        collected += delta;
        post({ type: 'stream_chunk', sessionId: message.sessionId, delta });
      },
      onActivity: (activity) => {
        post({ type: 'stream_activity', sessionId: message.sessionId, activity });
      },
      onReasoning: (delta) => {
        post({ type: 'stream_reasoning', sessionId: message.sessionId, delta });
      },
    });
    // Persist only on success (PERSIST_ON_SUCCESS): user + assistant messages in
    // one transaction. Tool calls/results and page text stay loop-internal and
    // are never persisted (AD-5). A failure here never breaks the stream — it is
    // logged and the turn is not retried.
    try {
      const persisted = await persistTurn(message.conversationId, userText, assistantText);
      if (persisted.conversationCreated) {
        post({
          type: 'conversation_created',
          sessionId: message.sessionId,
          conversationId: persisted.conversationId,
          title: persisted.title,
        });
      }
    } catch (storeError) {
      console.error(
        '[background] failed to persist turn:',
        storeError instanceof Error ? storeError.message : String(storeError),
      );
    }
    post({ type: 'stream_end', sessionId: message.sessionId });
  } catch (error) {
    if (isCancelled()) {
      // Stop button (Phase 6): the aborted turn becomes a stored turn with the
      // partial reply, so the user's message and what arrived so far survive a
      // reload. Persistence failures never block the cancelled signal.
      try {
        const persisted = await persistTurn(
          message.conversationId,
          userText,
          collected.trim() || STOPPED_REPLY_NOTE,
        );
        if (persisted.conversationCreated) {
          post({
            type: 'conversation_created',
            sessionId: message.sessionId,
            conversationId: persisted.conversationId,
            title: persisted.title,
          });
        }
      } catch (storeError) {
        console.error(
          '[background] failed to persist the stopped turn:',
          storeError instanceof Error ? storeError.message : String(storeError),
        );
      }
      post({ type: 'stream_cancelled', sessionId: message.sessionId });
      return;
    }
    const providerError = toProviderError(error);
    console.error('[background] provider call failed:', providerError.step, '-', providerError.message);
    post({ type: 'stream_error', sessionId: message.sessionId, error: providerError });
  } finally {
    clearInterval(pingTimer);
  }
}

function toProviderError(error: unknown): ProviderError {
  if (error instanceof ProviderCallError) {
    return { step: error.step, message: error.message };
  }
  return {
    step: 'unknown',
    message: 'Unexpected background error while contacting the provider.',
  };
}

/** Max wait for a freshly opened/navigated tab to finish loading before extraction. */
const TAB_LOAD_TIMEOUT_MS = 15000;

/**
 * Waits for a tab to reach `status: 'complete'` (then a short settle so the
 * document_idle content script is injected) so `get_page` can read a page the
 * model just opened instead of returning "unavailable" while it is still
 * loading and burning tool calls on retries. Resolves on timeout or when the
 * tab disappears.
 */
async function waitForTabLoad(tabId: number): Promise<void> {
  const deadline = Date.now() + TAB_LOAD_TIMEOUT_MS;
  let waited = false;
  for (;;) {
    let status: string | undefined;
    try {
      status = (await chrome.tabs.get(tabId)).status;
    } catch {
      return;
    }
    if (status === 'complete') {
      if (waited) {
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      return;
    }
    waited = true;
    if (Date.now() >= deadline) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

/**
 * Fresh extraction of the active tab (AD-5, INV-4): resolves null for
 * browser-internal pages, missing tabs, no content-script receiver, timeouts,
 * or any other failure — the agent loop then uses the unavailable note. A tab
 * that is still loading (e.g. one the model just opened) is given time to load
 * first so the content script is present.
 */
async function extractActivePage(): Promise<PageExtraction | null> {
  try {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const tab = tabs[0];
    if (!tab?.id || !tab.url || isBlockedPageUrl(tab.url)) {
      return null;
    }
    if (tab.status === 'loading') {
      await waitForTabLoad(tab.id);
    }
    return await requestPageExtraction(tab.id);
  } catch {
    return null;
  }
}

/** Sends one page_extract request to the tab, resolving null on timeout or error. */
function requestPageExtraction(tabId: number): Promise<PageExtraction | null> {
  return new Promise((resolve) => {
    const requestId = crypto.randomUUID();
    const request: BackgroundToContent = { type: 'page_extract', requestId };
    const finish = (value: PageExtraction | null) => {
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), PAGE_EXTRACT_TIMEOUT_MS);
    try {
      chrome.tabs.sendMessage(
        tabId,
        request,
        (response: ContentToBackground | undefined) => {
          if (chrome.runtime.lastError) {
            finish(null);
            return;
          }
          if (
            response?.type === 'page_extract_result' &&
            response.requestId === requestId &&
            isPageExtraction(response.extraction)
          ) {
            finish(response.extraction);
          } else {
            finish(null);
          }
        },
      );
    } catch {
      finish(null);
    }
  });
}

function isPageExtraction(value: unknown): value is PageExtraction {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<PageExtraction>;
  return (
    typeof candidate.title === 'string' &&
    typeof candidate.url === 'string' &&
    typeof candidate.text === 'string' &&
    (candidate.links === undefined || Array.isArray(candidate.links))
  );
}

/**
 * Performs one page action on the active tab (story 3.2, INV-4): resolves
 * `ok: false` with a refusal reason when the tab is browser-internal, missing,
 * or unparseable — before any content-script message — and with "the page did
 * not respond" on no-receiver or timeout. The turn always continues; the tool
 * layer maps `ok: false` onto its failure path.
 */
async function runPageAction(action: PageActionRequest): Promise<PageActionResult> {
  try {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const tab = tabs[0];
    if (!tab?.id || !tab.url || isBlockedPageUrl(tab.url)) {
      return {
        ok: false,
        message: 'the active page is browser-internal or unavailable — page actions are refused',
      };
    }
    const result = await requestPageAction(tab.id, action);
    return result ?? { ok: false, message: 'the page did not respond to the action request' };
  } catch {
    return { ok: false, message: 'the page action could not be delivered to the page' };
  }
}

/** Sends one page_action request to the tab, resolving null on timeout or error. */
function requestPageAction(
  tabId: number,
  action: PageActionRequest,
): Promise<PageActionResult | null> {
  return new Promise((resolve) => {
    const requestId = crypto.randomUUID();
    const request: BackgroundToContent = { type: 'page_action', requestId, action };
    const finish = (value: PageActionResult | null) => {
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => finish(null), PAGE_ACTION_TIMEOUT_MS);
    try {
      chrome.tabs.sendMessage(
        tabId,
        request,
        (response: ContentToBackground | undefined) => {
          if (chrome.runtime.lastError) {
            finish(null);
            return;
          }
          if (
            response?.type === 'page_action_error' &&
            response.requestId === requestId
          ) {
            finish({ ok: false, message: response.message || 'the page action failed' });
            return;
          }
          if (
            response?.type === 'page_action_result' &&
            response.requestId === requestId &&
            isPageActionResult(response.result)
          ) {
            finish(response.result);
          } else {
            finish(null);
          }
        },
      );
    } catch {
      finish(null);
    }
  });
}

function isPageActionResult(value: unknown): value is PageActionResult {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<PageActionResult>;
  return typeof candidate.ok === 'boolean' && typeof candidate.message === 'string';
}

async function handleListModels(
  port: chrome.runtime.Port,
  message: Extract<PanelToBackground, { type: 'list_models' }>,
): Promise<void> {
  const post = (out: BackgroundToPanel): void => {
    try {
      port.postMessage(out);
    } catch {
      // Panel disconnected: drop the result.
    }
  };
  try {
    const models = await listModels({
      preset: message.provider.preset,
      apiKey: message.provider.apiKey,
      baseUrl: message.provider.baseUrl,
      sessionId: message.sessionId,
    });
    post({ type: 'models_result', sessionId: message.sessionId, models });
  } catch (error) {
    const providerError = toProviderError(error);
    console.error('[background] models list failed:', providerError.step, '-', providerError.message);
    post({ type: 'models_error', sessionId: message.sessionId, error: providerError });
  }
}

async function handleConversationsList(
  port: chrome.runtime.Port,
  message: Extract<PanelToBackground, { type: 'conversations_list' }>,
): Promise<void> {
  const post = (out: BackgroundToPanel): void => {
    try {
      port.postMessage(out);
    } catch {
      // Panel disconnected: drop the result.
    }
  };
  try {
    const conversations = await listConversations();
    post({ type: 'conversations_result', sessionId: message.sessionId, conversations });
  } catch (storeError) {
    const providerError = toStoreError(storeError);
    console.error('[background] conversation list failed:', providerError.message);
    post({ type: 'conversations_error', sessionId: message.sessionId, error: providerError });
  }
}

async function handleConversationLoad(
  port: chrome.runtime.Port,
  message: Extract<PanelToBackground, { type: 'conversation_load' }>,
): Promise<void> {
  const post = (out: BackgroundToPanel): void => {
    try {
      port.postMessage(out);
    } catch {
      // Panel disconnected: drop the result.
    }
  };
  try {
    const messages = await loadMessages(message.conversationId);
    post({
      type: 'conversation_loaded',
      sessionId: message.sessionId,
      conversationId: message.conversationId,
      messages,
    });
  } catch (storeError) {
    const providerError = toStoreError(storeError);
    console.error('[background] conversation load failed:', providerError.message);
    post({ type: 'conversations_error', sessionId: message.sessionId, error: providerError });
  }
}

async function handleConversationDelete(
  port: chrome.runtime.Port,
  message: Extract<PanelToBackground, { type: 'conversation_delete' }>,
): Promise<void> {
  const post = (out: BackgroundToPanel): void => {
    try {
      port.postMessage(out);
    } catch {
      // Panel disconnected: drop the result.
    }
  };
  try {
    await deleteConversation(message.conversationId);
    post({
      type: 'conversation_deleted',
      sessionId: message.sessionId,
      conversationId: message.conversationId,
    });
  } catch (storeError) {
    const providerError = toStoreError(storeError);
    console.error('[background] conversation delete failed:', providerError.message);
    post({ type: 'conversations_error', sessionId: message.sessionId, error: providerError });
  }
}

function toStoreError(error: unknown): ProviderError {
  return {
    step: 'store',
    message:
      error instanceof Error
        ? `Could not access stored conversations: ${error.message}`
        : 'Could not access stored conversations.',
  };
}
