void (async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
    send = (msg) => browser.runtime.sendMessage(msg);
  const report = {},
    key = "openbot.client-browser.sharing-enabled.v1",
    asks = "openbot.client-browser.asks.v1",
    presence = () => send({ kind: "openbot-browser-presence" });
  try {
    await wait(1300);
    report.login = document.querySelectorAll("input[type=email]").length > 0;
    report.disabled = (await presence()).sharing === false;
    await browser.storage.local.set({ [key]: true });
    await browser.tabs.create({ url: `${base}/fixture?secret=test#fragment` });
    await wait(700);
    report.noGrant = (await presence()).tabs.length === 0;
    await send({ kind: "fixture-click" });
    const tab = (await presence()).tabs[0];
    report.sanitized = tab.title === "127.0.0.1" && tab.url === `${base}/fixture`;
    async function run(command, choice) {
      const evt = {
        type: "client-browser-command",
        agentId: "demo",
        agentName: "Demo",
        id: crypto.randomUUID(),
        command: { tabId: tab.id, ...command },
      };
      const reply = send({
        kind: "openbot-browser-run",
        event: evt,
        labels: { title: "QA", working: "QA", body: "QA" },
      });
      for (let i = 0; i < 80; i++) {
        await wait(50);
        const ask = (await browser.storage.local.get(asks))[asks]?.[0];
        if (ask) {
          if (choice === "off") await browser.storage.local.set({ [key]: false });
          await send({
            kind: "openbot-browser-answer",
            id: ask.id,
            choice: choice === "off" ? "once" : choice,
          });
          break;
        }
      }
      const ans = await reply;
      await wait(120);
      return ans;
    }
    report.denied = (await run({ kind: "snapshot" }, "deny")).code === "denied";
    const snapshot = await run({ kind: "snapshot" }, "once");
    report.text = snapshot.result?.text.includes("OpenBot sample") ?? snapshot.error;
    report.scroll = (await run({ kind: "scroll", deltaY: 300, deltaX: 0 }, "once")).ok;
    report.wait = (await run({ kind: "wait_for", text: "OpenBot sample" }, "once")).ok;
    report.revoked = !(await run({ kind: "snapshot" }, "off")).ok;
  } catch (e) {
    report.error = String(e);
  }
  await fetch(`${base}/result`, {
    method: "POST",
    body: JSON.stringify(report),
  });
})();
