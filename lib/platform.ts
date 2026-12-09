// AD-8 platform shim: the only module aware of Chromium `sidePanel` vs Firefox
// `sidebarAction` differences. Everything else calls through this adapter.

/** Opens the side panel / sidebar for the given window, falling back to the last focused one. */
export async function openSidePanel(windowId?: number): Promise<void> {
  const sidePanel = chrome?.sidePanel;
  if (sidePanel?.open) {
    const id =
      windowId ??
      (await new Promise<number | undefined>((resolve) => {
        chrome.windows.getLastFocused((win) => resolve(win?.id));
      }));
    if (id !== undefined) {
      await sidePanel.open({ windowId: id });
      return;
    }
  }

  const firefox = (globalThis as { browser?: { sidebarAction?: { toggle?: () => Promise<void> } } })
    .browser;
  if (firefox?.sidebarAction?.toggle) {
    await firefox.sidebarAction.toggle();
    return;
  }

  throw new Error('This browser has no side panel or sidebar API available.');
}

/** Best-effort: open the panel when the toolbar action is clicked (Chromium only). */
export async function setPanelBehaviorOnActionClick(): Promise<void> {
  try {
    await chrome?.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true });
  } catch {
    // Firefox or older Chromium: the panel opens through the browser UI instead.
  }
}
