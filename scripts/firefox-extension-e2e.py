"""Install an instrumented build in disposable Firefox. See apps/browser-extension/FIREFOX.md."""

import json
import shutil
import socket
import subprocess
import tempfile
import time
from pathlib import Path

with tempfile.TemporaryDirectory() as d:
    root = Path(d)
    addon = root / "addon"
    shutil.copytree("apps/browser-extension/dist-firefox", addon)
    import http.server
    import threading

    results = []

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(
                b'<title>Test</title><div style="height:3000px">OpenBot sample</div>'
            )

        def do_POST(self):
            results.append(
                json.loads(self.rfile.read(int(self.headers["content-length"])))
            )
            self.send_response(200)
            self.end_headers()

        def log_message(self, *args):
            print(self.path, flush=True)

    http = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=http.serve_forever, daemon=True).start()
    base = "http://127.0.0.1:" + str(http.server_port)
    manifest = json.loads((addon / "manifest.json").read_text())
    manifest["host_permissions"] = ["http://127.0.0.1/*"]
    (addon / "manifest.json").write_text(json.dumps(manifest))
    f = addon / "background.js"
    f.write_text(
        f.read_text()
        .replace("browser.action.onClicked.addListener(", "const mockClick=(")
        .replace("browser.sidebarAction.open()", "undefined")
        + """
 browser.runtime.onMessage.addListener((m)=>{if(m.kind==="fixture-click")return browser.tabs.query({active:true,lastFocusedWindow:true}).then(([t])=>{mockClick(t);return true})})
 browser.runtime.onInstalled.addListener(()=>browser.tabs.create({url:browser.runtime.getURL("sidepanel.html")}));
 """
    )
    f = addon / "sidepanel.html"
    f.write_text(
        f.read_text().replace("</body>", '<script src="qa.js"></script></body>')
    )
    (addon / "qa.js").write_text(
        "const base="
        + json.dumps(base)
        + ";\n"
        + Path(__file__).with_name("firefox-extension-fixture.js").read_text()
    )
    profile = root / "profile"
    profile.mkdir()
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    prefs = {
        "browser.shell.checkDefaultBrowser": False,
        "browser.startup.homepage_override.mstone": "ignore",
        "marionette.port": port,
        "browser.startup.page": 0,
        "extensions.autoDisableScopes": 0,
    }
    (profile / "user.js").write_text(
        "".join(f'user_pref("{k}", {json.dumps(v)});\n' for k, v in prefs.items())
    )
    proc = subprocess.Popen(
        [
            "firefox",
            "--headless",
            "--marionette",
            "-no-remote",
            "-profile",
            str(profile),
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        for _ in range(80):
            try:
                s = socket.create_connection(("127.0.0.1", port), timeout=20)
                break
            except OSError:
                time.sleep(0.15)
        else:
            raise TimeoutError("Firefox did not start")

        def read():
            n = b""
            while (b := s.recv(1)) != b":":
                assert b
                n += b
            data = b""
            while len(data) < int(n):
                chunk = s.recv(int(n) - len(data))
                if not chunk:
                    raise EOFError()
                data += chunk
            return json.loads(data)

        read()

        def cmd(name, **args):
            msg = json.dumps([0, 1, name, args]).encode()
            s.sendall(str(len(msg)).encode() + b":" + msg)
            r = read()
            if r[2]:
                raise Exception(str(r[2])[:350])
            return r[3]

        cmd(
            "WebDriver:NewSession",
            capabilities={"alwaysMatch": {"acceptInsecureCerts": False}},
        )
        print(cmd("Addon:Install", path=str(addon), temporary=True))
        for i in range(260):
            if results:
                break

            time.sleep(0.15)
        print(results)
        assert (
            results
            and len(results[0]) == 9
            and all(x is True for x in results[0].values())
        )
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=15)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()
