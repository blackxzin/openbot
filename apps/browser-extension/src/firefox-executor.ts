import {
  CLIENT_BROWSER_LIMITS,
  type ClientBrowserCommand,
  type ClientBrowserResult,
} from "@openbot/contracts/team-protocol/client-browser-v1";
import { BrowserCommandError, isWebUrl } from "./client-browser-executor";
import { BROWSER_CHANGED_MESSAGE, sanitizePresenceUrl } from "./client-browser-messages";
import { readSharingEnabled } from "./extension-storage";

type PageTask = Extract<ClientBrowserCommand, { kind: "snapshot" | "scroll" | "wait_for" }>;
declare const browser: {
  scripting: {
    executeScript(options: {
      target: { tabId: number };
      func: typeof pageTask;
      args: [PageTask, string, number];
    }): Promise<Array<{ result?: string }>>;
  };
};
let grant: { id: number; url: string } | null = null;
export function shareFirefoxTab(tab: chrome.tabs.Tab) {
  grant = tab.id !== undefined && isWebUrl(tab.url) ? { id: tab.id, url: tab.url } : null;
  void chrome.runtime.sendMessage({ kind: BROWSER_CHANGED_MESSAGE }).catch(() => undefined);
}
export function forgetFirefoxTab(id?: number) {
  if (id === undefined || grant?.id === id) grant = null;
}
export async function firefoxTab() {
  if (!grant) return null;
  const [tab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true,
  });
  return tab && tab.id === grant?.id && tab.url === grant?.url ? tab : null;
}

// Firefox serializes this function into the isolated world. Do not close over extension state.
async function pageTask(task: PageTask, url: string, limit: number) {
  if (location.href !== url || document.hidden) throw new Error("The shared page changed.");
  if (task.kind === "scroll") {
    window.scrollBy(task.deltaX, task.deltaY);
    return "Scrolled";
  }
  if (task.kind === "wait_for") {
    const end = Date.now() + ("ms" in task ? Math.min(task.ms, 10000) : 10000);
    while (Date.now() < end) {
      if (location.href !== url || document.hidden) throw new Error("The shared page changed.");
      if ("text" in task && document.body.innerText.includes(task.text)) return "Found";
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if ("text" in task) throw new Error("Text not found.");
    return "Waited";
  }
  return document.body.innerText.slice(0, limit);
}

export async function runFirefoxCommand(
  command: ClientBrowserCommand,
  allow: (url: string, detail: string) => Promise<void>,
): Promise<ClientBrowserResult> {
  const before = grant;
  const tab = await firefoxTab();
  if (!before || !tab || !("tabId" in command) || command.tabId !== String(before.id))
    throw new BrowserCommandError("not-shared", "Click OpenBot on the active page to share it.");
  if (command.kind !== "snapshot" && command.kind !== "scroll" && command.kind !== "wait_for")
    throw new BrowserCommandError("failed", "Firefox supports reading visible text, scrolling and waiting.");
  await allow(before.url, "");
  if (!(await readSharingEnabled()) || !(await firefoxTab()) || grant !== before)
    throw new BrowserCommandError("denied", "The shared page changed.");
  const [out] = await browser.scripting.executeScript({
    target: { tabId: before.id },
    func: pageTask,
    args: [command, before.url, CLIENT_BROWSER_LIMITS.resultText],
  });
  if (typeof out?.result !== "string" || grant !== before || !(await readSharingEnabled()))
    throw new BrowserCommandError("failed", "Page unavailable.");
  return {
    text: out.result,
    image: null,
    tab: {
      id: String(before.id),
      title: new URL(before.url).hostname,
      url: sanitizePresenceUrl(before.url),
      active: true,
    },
  };
}
