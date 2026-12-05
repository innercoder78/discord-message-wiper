"""Installed toolbar smoke test using Chrome for Testing's extension test interface."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from time import monotonic, sleep

from playwright.sync_api import sync_playwright

from diagnostics import SECRETS
from panel import Panel
from live import ACCOUNT, PEER, account_strip_markup, masked_account_markup, scene_markup, wire_delete

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools.package import build


@contextmanager
def launch_chrome(chromium, profile):
    # These checks need a real toolbar and native document focus.
    with subprocess.Popen([
        chromium, f"--user-data-dir={profile}", "--remote-debugging-port=0",
        "--enable-unsafe-extension-debugging", "--disable-background-networking",
        "--no-first-run", "--no-default-browser-check", "about:blank",
    ]) as process:
        try:
            endpoint = profile / "DevToolsActivePort"
            deadline = monotonic() + 15
            while monotonic() < deadline and process.poll() is None:
                try:
                    lines = endpoint.read_text(encoding="utf-8").splitlines()
                except (FileNotFoundError, PermissionError):
                    lines = []
                if len(lines) == 2:
                    yield f"ws://127.0.0.1:{lines[0]}{lines[1]}"
                    return
                sleep(0.05)
            raise RuntimeError("Chrome for Testing did not open its local debugging endpoint.")
        finally:
            if process.poll() is None:
                process.terminate()
            process.wait(timeout=10)


def run():
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        package = Path(tmp) / "unpacked"
        build(package)
        chromium = os.getenv("CHROMIUM") or pw.chromium.executable_path
        with launch_chrome(chromium, Path(tmp) / "profile") as endpoint:
            # no_defaults keeps Playwright from enabling focus emulation on its
            # own CDP session, where a later command on another session cannot undo it.
            chrome = pw.chromium.connect_over_cdp(endpoint, no_defaults=True)
            ctx = chrome.contexts[0]
            ctx.set_offline(True)
            page = ctx.pages[0] if ctx.pages else ctx.wait_for_event("page")
            ui = Panel(page)
            browser = chrome.new_browser_cdp_session()
            ext = browser.send("Extensions.loadUnpacked", {"path": str(package)})["id"]
            path, html = scene_markup(False)
            url = "https://discord.com" + path
            unexpected, requests = [], []

            def local(route):
                requests.append(route.request.url)
                if route.request.url == url and route.request.is_navigation_request():
                    route.fulfill(body=html, content_type="text/html; charset=utf-8")
                elif route.request.url in (
                    "https://discord.com/assets/emoji.svg",
                    f"https://cdn.discordapp.com/avatars/{ACCOUNT}/abcd.png",
                    f"https://cdn.discordapp.com/avatars/{PEER}/abcd.png",
                ):
                    route.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>', content_type="image/svg+xml")
                else:
                    unexpected.append(route.request.url)
                    route.abort()

            ctx.route("https://**/*", local)
            page.goto(url)
            page.locator("aside").evaluate("(el,html)=>el.outerHTML=html", account_strip_markup())
            chip = page.locator("[aria-pressed]").last
            chip.evaluate("e=>{ window.clicks=0; e.onclick=()=>{window.clicks++} }")
            [tab] = browser.send("Target.getTargets", {"filter": [{"type": "tab"}]})["targetInfos"]
            def wait_closed(target):
                limit = monotonic() + 5
                while monotonic() < limit:
                    if all(t["targetId"] != target for t in browser.send("Target.getTargets")["targetInfos"]):
                        return
                    page.wait_for_timeout(50)
                raise AssertionError("Previous toolbar popup stayed open")

            def open_popup():
                # Restore the starting state before opening the toolbar, never after Scan.
                page.bring_to_front()
                page.wait_for_function("document.hasFocus()", timeout=5000)
                browser.send("Extensions.triggerAction", {"id": ext, "targetId": tab["targetId"]})
                # Toolbar popups are outside Playwright's page list.
                popup_url = f"chrome-extension://{ext}/popup/popup.html"
                deadline = monotonic() + 5
                while monotonic() < deadline:
                    targets = browser.send("Target.getTargets")["targetInfos"]
                    popup = next((t for t in targets if t["url"] == popup_url), None)
                    if popup:
                        target = popup["targetId"]
                        return target, browser.send("Target.attachToTarget", {"targetId": target})["sessionId"]
                    page.wait_for_timeout(50)
                raise AssertionError("Toolbar popup did not open")

            popup, session = open_popup()
            replies = {}

            def received(event):
                if event["sessionId"] == session:
                    message = json.loads(event["message"])
                    if "id" in message:
                        replies[message["id"]] = message

            browser.on("Target.receivedMessageFromTarget", received)
            sequence = 0

            def popup_command(method, params):
                nonlocal sequence
                sequence += 1
                command = {"id": sequence, "method": method, "params": params}
                browser.send("Target.sendMessageToTarget", {"sessionId": session, "message": json.dumps(command)})
                limit = monotonic() + 10
                while sequence not in replies and monotonic() < limit:
                    page.wait_for_timeout(50)
                assert sequence in replies, method
                response = replies.pop(sequence)
                assert "error" not in response, response
                return response["result"]

            def evaluate(expression):
                reply = popup_command("Runtime.evaluate", {
                    "expression": expression, "returnByValue": True, "awaitPromise": True,
                })
                assert "exceptionDetails" not in reply, reply
                return reply["result"].get("value")

            def wait_for(condition):
                limit = monotonic() + 8
                while monotonic() < limit:
                    if evaluate(condition):
                        return
                    page.wait_for_timeout(80)
                raise AssertionError(evaluate("document.querySelector('#status').textContent"))

            def check_layout(last_control):
                backgrounds = []
                for theme in ("light", "dark"):
                    popup_command("Emulation.setEmulatedMedia", {
                        "features": [{"name": "prefers-color-scheme", "value": theme}],
                    })
                    wait_for(f"matchMedia('(prefers-color-scheme: {theme})').matches")
                    layout = evaluate("""(selector => {
                        const root = document.documentElement;
                        const body = document.body;
                        const rect = e => e.getBoundingClientRect();
                        const title = document.createRange();
                        title.selectNodeContents(document.querySelector('h1'));
                        const controls = [...document.querySelectorAll('select, input:not([type=checkbox]), button, progress')]
                            .filter(e => e.checkVisibility());
                        const from = rect(field('from')), to = rect(field('to'));
                        const last = document.querySelector(selector);
                        last.scrollIntoView({block: 'center'});
                        const reachable = rect(last).top >= 0 && rect(last).bottom <= innerHeight;
                        body.scrollTop = 0;
                        return {
                            width: innerWidth,
                            scale: devicePixelRatio,
                            roundedWidth: Math.round(Math.floor(480 * devicePixelRatio) / devicePixelRatio),
                            height: innerHeight,
                            fits: root.scrollWidth === root.clientWidth && body.scrollWidth === body.clientWidth &&
                                controls.every(e => rect(e).left >= 0 && rect(e).right <= body.clientWidth),
                            titleLines: title.getClientRects().length,
                            // Compare exact rendered widths in device pixels.
                            datesAligned: from.top === to.top && from.right < to.left &&
                                Math.round(from.width * devicePixelRatio) === Math.round(to.width * devicePixelRatio) &&
                                Math.min(from.width, to.width) >= 150,
                            controlHeights: controls.filter(e => !e.matches('progress')).every(e => rect(e).height >= 40),
                            reachable,
                            background: getComputedStyle(root).backgroundColor
                        };
                    })(""" + json.dumps(last_control) + ")")
                    # Chrome can truncate the requested 480 CSS pixels to whole device pixels.
                    assert layout["width"] in (480, layout["roundedWidth"]), layout
                    assert layout["height"] >= 400 and layout["titleLines"] == 1, layout
                    assert layout["fits"] and layout["datesAligned"] and layout["controlHeights"], layout
                    assert layout["reachable"], layout
                    backgrounds.append(layout["background"])
                assert backgrounds[0] != backgrounds[1], backgrounds

            def bind_fields():
                evaluate("""window.field = id => document.getElementById(id);
                    window.fill = (id, value) => {
                        field(id).value = value;
                        field(id).dispatchEvent(new Event('input', {bubbles: true}));
                    }""")

            wait_for("document.readyState==='complete'")
            bind_fields()
            assert evaluate("!field('debug-mode').checked && !field('record-execution').checked && field('diagnostics').hidden")
            page.locator(".container_test").evaluate("""el => {
                const wrapper = document.createElement('div');
                el.replaceWith(wrapper);
                wrapper.append(el);
                document.addEventListener('click', () => window.diagnosticClicks++, true);
                document.addEventListener('mouseover', () => window.diagnosticClicks++, true);
                window.diagnosticClicks = 0;
            }""")
            page.wait_for_load_state("networkidle")
            before_requests = len(requests)
            before_debug = page.evaluate("document.body.outerHTML")
            evaluate("field('debug-mode').click()")
            assert evaluate("""!field('diagnostics').hidden && field('operation').hidden &&
                field('scan').disabled && !field('start') && field('export-diagnostics').disabled""")
            evaluate("field('run-diagnostics').click()")
            wait_for("!field('export-diagnostics').disabled")
            assert evaluate("field('status').textContent.includes('Diagnostics complete')")
            assert page.evaluate("window.clicks === 0 && window.diagnosticClicks === 0")
            assert page.evaluate("document.body.outerHTML") == before_debug
            downloads = Path(tmp) / "downloads"
            browser.send("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": str(downloads)})
            evaluate("field('export-diagnostics').click()")
            report_file = downloads / "discord-wiper-diagnostics.json"
            deadline = monotonic() + 8
            while monotonic() < deadline and not report_file.exists():
                page.wait_for_timeout(50)
            report_text = report_file.read_text(encoding="utf-8")
            assert not any(secret in report_text for secret in SECRETS + ("Same name",)), report_text
            report = json.loads(report_text)
            assert report["schemaVersion"] == 1 and report["extensionVersion"] == "1.2.0"
            assert "profile control could not be identified" in report["account"]["check"]["reason"]
            assert report["messages"]["selectorMatches"] == 2
            assert report["messages"]["rows"][0]["actions"]["matchedMore"]["count"] == 1
            assert page.evaluate("window.clicks === 0 && window.diagnosticClicks === 0")
            assert page.evaluate("document.body.outerHTML") == before_debug
            assert len(requests) == before_requests
            evaluate("field('debug-mode').click()")
            assert evaluate("field('diagnostics').hidden && !field('operation').hidden && field('export-diagnostics').disabled")
            page.locator(".container_test").evaluate("el => el.parentElement.replaceWith(el)")
            print("PASS  installed Debug Mode and local JSON download after account detection failure, zero fixture actions")
            check_layout("#scan")
            assert evaluate("[...field('kind').options].map(o => [o.value, o.disabled])") == [
                ["one-to-one", False], ["group-dm", True], ["server-text", False], ["server-announcement", True],
                ["public-thread", True], ["private-thread", True], ["forum-post", True], ["voice-chat", True],
            ]
            assert evaluate("field('scan').disabled && !field('all').checked && field('from').checkVisibility() && field('to').checkVisibility()")
            evaluate("fill('from','2026-11-09'); fill('to','2026-11-11'); field('all').click()")
            assert evaluate("field('from').disabled && field('to').disabled && field('scan').disabled && field('from').checkVisibility() && field('to').checkVisibility()")
            evaluate("field('all').click()")
            assert evaluate("!field('from').disabled && !field('to').disabled && field('from').value==='2026-11-09' && field('to').value==='2026-11-11'")
            def click_popup(control):
                x, y = evaluate("""(id => {
                    const control = field(id);
                    control.scrollIntoView({block: 'center'});
                    const rect = control.getBoundingClientRect();
                    return [rect.x + rect.width / 2, rect.y + rect.height / 2];
                })(""" + json.dumps(control) + ")")
                for event in ("mousePressed", "mouseReleased"):
                    popup_command("Input.dispatchMouseEvent", {
                        "type": event, "x": x, "y": y, "button": "left", "clickCount": 1,
                    })

            def launch(kind, dates=False, reactions=False, record=False):
                # A real form click focuses the popup document if the toolbar opened
                # with focus still in Chrome's UI.
                click_popup("display-name")
                wait_for("document.hasFocus()")
                assert not page.evaluate("document.hasFocus()"), "The Discord fixture retained focus behind the toolbar popup."
                evaluate("fill('kind'," + json.dumps(kind) + "); fill('display-name','Same name')")
                if dates:
                    evaluate("fill('from','2026-11-10'); fill('to','2026-11-10')")
                elif not evaluate("field('all').checked"):
                    evaluate("field('all').click()")
                if reactions:
                    evaluate("field('messages').click()")
                else:
                    evaluate("field('reactions').click()")
                if record:
                    evaluate("field('record-execution').click()")
                click_popup("scan")
                wait_closed(popup)
                page.wait_for_function("document.hasFocus()", timeout=5000)

            def reopen():
                nonlocal popup, session
                popup, session = open_popup()
                wait_for("document.readyState==='complete'")
                bind_fields()

            launch("one-to-one")
            ui.wait("Conversation type mismatch")
            ui.click("Close review")
            reopen()
            launch("server-text", dates=True, reactions=True)
            ui.wait("standalone reactions")
            # Exact test target belongs to the peer message. Both fixture chips
            # are selected, so use the temporary single-target choice in review.
            peer = ui.evaluate("function(){return [...this.querySelectorAll('#targets label')].at(-1).textContent.trim()}")
            ui.click(peer)
            ui.confirm()
            page.wait_for_function("window.clicks===1")
            ui.click("Close review")
            reopen()
            launch("server-text", reactions=True)
            ui.wait("Resolve unknown actions")
            check = ui.evaluate("""function(){return [...this.querySelectorAll('label')]
                .find(l=>l.textContent.includes('I checked and resolved')).textContent.trim()}""")
            ui.click(check)
            ui.click("Record manual reconciliation")
            ui.wait("Manual reconciliation recorded")
            ui.click("Scan again")
            chip.evaluate("e=>e.onclick=()=>{window.clicks++;e.setAttribute('aria-pressed','false')}")
            ui.click(peer)
            ui.confirm()
            ui.click("Pause")
            ui.wait("Paused.")
            ui.click("Resume")
            ui.wait("Confirmed")
            assert chip.get_attribute("aria-pressed") == "false" and page.evaluate("window.clicks") == 2
            ui.click("Close review")
            print("PASS  installed panel closure, unknown-action lock, reconciliation and confirmed reaction")

            for dm, mode, outcome, expected_actions in (
                (True, "unlinked", "Failed", ["…"]),
                (True, "receipt", "Confirmed", ["…","Delete Message","Delete"]),
                (False, "receipt", "Confirmed", ["…","Delete Message","Delete"]),
                (False, "undetected feedback", "Unknown", ["…","Delete Message","Delete"]),
            ):
                path, html = scene_markup(dm, "mouseover")
                url = "https://discord.com" + path
                page.goto(url)
                page.locator("aside").evaluate("(el,html)=>el.outerHTML=html", masked_account_markup())
                wire_delete(page, mode)
                page.evaluate("""window.actions=[];window.contexts=[];
                    document.addEventListener('contextmenu',e=>contexts.push(e.target.closest('li')?.id));
                    document.addEventListener('click',e=>{
                        if (e.target.closest('li,[role=menu],[role=dialog]')) actions.push(e.target.textContent);
                    })""")
                reopen()
                launch("one-to-one" if dm else "server-text", dates=not dm, record=True)
                ui.wait("1 message ·")
                ui.confirm()
                ui.wait(outcome)
                assert page.evaluate("contexts.length") == 0
                assert page.evaluate("actions") == expected_actions
                execution_file = downloads / "discord-wiper-execution.json"
                if execution_file.exists():
                    execution_file.unlink()
                ui.click("Export Execution Diagnostics")
                deadline = monotonic() + 8
                while not execution_file.exists() and monotonic() < deadline:
                    page.wait_for_timeout(50)
                execution = execution_file.read_text(encoding="utf-8")
                assert not any(s in execution for s in SECRETS + ("Same name","https://","<div"))
                events = json.loads(execution)["events"]
                assert events[-1]["type"] == "ended"
                assert any(e["type"] == "action surfaces" and e["phase"] == "menu" and
                           any(s["node"]["role"] == "menu" and
                               any(n.get("textLabel") == "Delete Message" for n in s["nodes"]) for s in e["samples"])
                           for e in events)
                if mode == "undetected feedback":
                    assert "SecretUrl" not in execution and "secret-status-id" not in execution
                    assert any(e["type"] == "action surfaces" and e["phase"] == "feedback" and
                               any(s["node"]["attributes"].get("aria-live") == "polite" and
                                   s["node"]["relationships"]["aria-details"]["links"][0]["reviewedRow"]
                                   for s in e["samples"]) for e in events)
                print(f"PASS  installed surface export · {'DM' if dm else 'server'} · {mode}")
                ui.click("Close review")
                if mode == "unlinked":
                    reopen()
                    evaluate("field('debug-mode').click(); field('run-diagnostics').click()")
                    wait_for("!field('export-diagnostics').disabled")
                    report_file.unlink()
                    evaluate("field('export-diagnostics').click()")
                    deadline = monotonic() + 8
                    while not report_file.exists() and monotonic() < deadline:
                        page.wait_for_timeout(50)
                    report_text = report_file.read_text(encoding="utf-8")
                    assert not any(s in report_text for s in SECRETS + ("Same name",))
                    trace = json.loads(report_text)["lastExecutionFailure"]
                    assert trace["phase"] == "menu" and trace["beforeReveal"]["hidden"] == 1
                    assert trace["menu"]["linked"] is False
                    events = json.loads(report_text)["executionDiagnostics"]["events"]
                    assert events == json.loads(execution)["events"]
                    browser.send("Target.closeTarget", {"targetId":popup})
                    wait_closed(popup)
            for cancel in ("Stop", "Close review", "Remove panel", "Lose focus"):
                path, html = scene_markup(True, "mouseover")
                url = "https://discord.com" + path
                page.goto(url)
                page.locator("aside").evaluate("(el,html)=>el.outerHTML=html", masked_account_markup())
                wire_delete(page, "receipt")
                page.evaluate("""window.actionEvents = [];
                    for (const type of ['contextmenu', 'click']) {
                        document.addEventListener(type, event => {
                            if (event.target.closest('li,[role=menu],[role=dialog]')) window.actionEvents.push(type);
                        }, true);
                    }""")
                reopen()
                launch("one-to-one")
                ui.wait("1 message ·")
                ui.confirm()
                if cancel == "Remove panel":
                    page.evaluate("document.documentElement.lastElementChild.remove()")
                elif cancel == "Lose focus":
                    # Opening and focusing the native toolbar blurs the running tab.
                    reopen()
                    click_popup("display-name")
                    assert not page.evaluate("document.hasFocus()")
                    browser.send("Target.closeTarget", {"targetId": popup})
                    wait_closed(popup)
                else:
                    ui.click(cancel)
                if cancel == "Lose focus":
                    ui.wait("lost focus")
                elif cancel == "Stop":
                    ui.wait("Stopped.")
                else:
                    assert not ui.root()
                page.wait_for_timeout(1500)
                assert page.evaluate("window.actionEvents") == []
                assert page.locator("ol > li").count() == 2
                assert not page.locator("[role=menu],[role=dialog]").count()
                print("PASS  installed pending-action cancellation via " + cancel)

            assert not unexpected, unexpected
            print("PASS  installed popup focus handoff and identical surface trace recovery in Debug Mode")
            print("11 installed checks, 0 failures")


if __name__ == "__main__":
    run()
