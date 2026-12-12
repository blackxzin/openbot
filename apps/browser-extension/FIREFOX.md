# Experimental Firefox sidebar

Fork prototype based on OpenBot 0.85.0 (63dca0a76). Unsigned, tested on Firefox 162 on Linux. Firefox 140 is the declared minimum, not a tested version.

From the repository root with the project dependencies installed:

```sh
bun run --cwd apps/browser-extension build:firefox
python3 scripts/firefox-extension-e2e.py
```

In Firefox, open `about:debugging#/runtime/this-firefox`, select **Load Temporary Add-on**, then choose `apps/browser-extension/dist-firefox/manifest.json`. Firefox removes temporary add-ons on restart. The regular Chromium build still uses `dist`.

## Manual checks

1. Click the toolbar icon and sign in using the account code. Verify chat with a disposable agent.
2. Enable browser sharing in settings and click the icon on an HTTP(S) test page. Sharing starts off. The agent can receive the host and URL path, so avoid sensitive pages.
3. Ask for a summary. Deny once, then request again and approve once. A snapshot sends rendered body text, including text below the fold. Scroll and wait are also supported. Each command needs approval.
4. Disable sharing during a request and check that the pending action fails. Closing the last panel, navigating or removing the tab clears the in-memory selection.

No debugger, cross-tab automation, screenshots, clicking, typing or persistent site approvals. The production manifest grants host access to the OpenBot API and uses activeTab for the selected page.

## Test scope

The Python smoke test uses Firefox Marionette with a disposable profile and an instrumented copy. It replaces API host permission with loopback access, opens the panel as an extension page, simulates the toolbar handler and answers approval requests through runtime messages. It checks the login field, sharing default, absent grant, URL redaction, denial, snapshot, scroll response, text wait and revocation. It does not validate native sidebar opening, activeTab permission issuance, live Firefox authentication or a full Firefox agent conversation.

Separate Linux checks on this fork included desktop and API tests, terminal and GPU fallback scenarios, Chromium extension tests and simple desktop agent tasks. These do not establish Firefox parity or coverage of every platform and provider.
