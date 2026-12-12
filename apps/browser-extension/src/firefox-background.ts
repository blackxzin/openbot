import { startClientBrowser } from "./client-browser-worker";
import { shareFirefoxTab } from "./firefox-executor";
import { PANEL_PORT } from "./x-messages";

declare const browser: {
  sidebarAction: { open(): Promise<void> };
  action: {
    onClicked: { addListener(handler: (tab: chrome.tabs.Tab) => void): void };
  };
};

browser.action.onClicked.addListener((tab) => {
  void browser.sidebarAction.open();
  shareFirefoxTab(tab);
});
let panels = 0;
const worker = startClientBrowser({
  panelOpen: () => panels > 0,
  panelWindows: () => [],
  ensureOffscreen: async () => {},
  closeOffscreenIfIdle: async () => {},
});
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== PANEL_PORT || port.sender?.url !== chrome.runtime.getURL("sidepanel.html")) return;
  panels++;
  port.onDisconnect.addListener(() => {
    panels--;
    if (!panels) worker.panelClosed();
  });
});
