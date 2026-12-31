"""Installed toolbar smoke test using Chrome for Testing's extension test interface."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import subprocess
import sys
import playwright
from tempfile import TemporaryDirectory
from time import monotonic, sleep

from playwright.sync_api import sync_playwright

from diagnostics import SECRETS
from panel import Panel
from first_scan import EARLY, FIVE, PEER_SUPER, THUMB, heading_history, moving_history, simplified_dm, span_history
from live import ACCOUNT, PEER, NORMAL_CHIP, SUPER_CHIP, account_strip_markup, masked_account_markup, scene_markup, wire_delete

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
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    process.terminate()
            process.wait(timeout=10)


@contextmanager
def native_focus(endpoint):
    # Playwright 1.66 sends the focus override even with no_defaults. It
    # belongs to its private page session, so a separate CDP session cannot
    # undo it. Forward the original session traffic with that override off.
    driver = Path(playwright.__file__).parent / "driver"
    node = driver / ("node.exe" if sys.platform == "win32" else "node")
    with subprocess.Popen([node, Path(__file__).with_name("native-focus.js"), endpoint,
                           driver / "package/lib/utilsBundle.js"], stdout=subprocess.PIPE, text=True) as relay:
        try:
            address = relay.stdout.readline().strip()
            assert address.startswith("ws://127.0.0.1:"), "Local CDP relay failed to start"
            yield address
        finally:
            if relay.poll() is None:
                relay.terminate()
            relay.wait(timeout=10)


def run():
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        package = Path(tmp) / "unpacked"
        build(package)
        chromium = os.getenv("CHROMIUM") or pw.chromium.executable_path
        with launch_chrome(chromium, Path(tmp) / "profile") as chrome_endpoint, native_focus(chrome_endpoint) as endpoint:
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
                    "https://discord.com/assets/media.svg",
                    "https://cdn.discordapp.com/emojis/100000000000000001.png",
                    "https://media.discordapp.net/avatar-decoration-presets/a_cafe.webp",
                    "https://media.discordapp.net/avatar-decoration-presets/a_cafe.webp?size=64",
                    f"https://cdn.discordapp.com/avatars/{ACCOUNT}/abcd.png",
                    f"https://cdn.discordapp.com/avatars/{PEER}/abcd.png",
                    f"https://cdn.discordapp.com/avatars/{PEER}/abcd.png?size=64",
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
            assert evaluate("!field('record-diagnostics').checked && !field('debug-mode').checked && document.querySelectorAll('label:has(input[type=checkbox])').length === 5 && field('record-diagnostics-control').hidden && field('diagnostics').hidden && field('debug-mode').checkVisibility() && !field('record-diagnostics').checkVisibility() && !field('run-diagnostics').checkVisibility() && !field('export-diagnostics').checkVisibility()")
            print("PASS  default panel hides diagnostic controls while Enable Debug Mode stays visible")
            evaluate("field('debug-mode').click()")
            wait_for("field('debug-mode').checked && !field('record-diagnostics-control').hidden && !field('diagnostics').hidden && field('record-diagnostics').checkVisibility() && field('run-diagnostics').checkVisibility() && field('export-diagnostics').checkVisibility()")
            print("PASS  checking Enable Debug Mode shows the diagnostic controls")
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
            evaluate("field('record-diagnostics').click()")
            assert evaluate("""!field('diagnostics').hidden && !field('operation').hidden &&
                field('scan').disabled && !field('start') && !field('export-diagnostics').disabled""")
            wait_for("!field('run-diagnostics').disabled")
            evaluate("field('run-diagnostics').click()")
            wait_for("!field('export-diagnostics').disabled")
            assert evaluate("field('diagnostic-status').textContent.includes('Passive snapshot only')")
            assert page.evaluate("window.clicks === 0 && window.diagnosticClicks === 0")
            assert page.evaluate("document.body.outerHTML") == before_debug
            downloads = Path(tmp) / "downloads"
            browser.send("Browser.setDownloadBehavior", {"behavior": "allow", "downloadPath": str(downloads)})
            evaluate("field('export-diagnostics').click()")
            report_file = downloads / "discord-wiper-diagnostics.json"

            def read_download():
                # On Windows the final filename can appear before the
                # browser releases its write handle. Never repeat the export.
                deadline = monotonic() + 8
                while True:
                    try:
                        return report_file.read_text(encoding="utf-8")
                    except (FileNotFoundError, PermissionError):
                        if monotonic() >= deadline:
                            raise
                        page.wait_for_timeout(50)

            report_text = read_download()
            assert not any(secret in report_text for secret in SECRETS + ("Same name",)), report_text
            report = json.loads(report_text)
            assert report["schemaVersion"] == 2 and report["extensionVersion"] == "2.0.0"
            assert "profile control could not be identified" in report["account"]["check"]["reason"]
            assert report["messages"]["selectorMatches"] == 2
            assert report["messages"]["rows"][0]["actions"]["matchedMore"]["count"] == 1
            assert page.evaluate("window.clicks === 0 && window.diagnosticClicks === 0")
            assert page.evaluate("document.body.outerHTML") == before_debug
            assert len(requests) == before_requests
            evaluate("field('record-diagnostics').click()")
            assert evaluate("field('debug-mode').checked && !field('diagnostics').hidden && !field('operation').hidden && !field('export-diagnostics').disabled")
            page.locator(".container_test").evaluate("el => el.parentElement.replaceWith(el)")
            print("PASS  installed diagnostics and local JSON download after account detection failure, zero fixture actions")
            check_layout("#debug-mode")
            evaluate("field('debug-mode').click()")
            wait_for("!field('debug-mode').checked && field('kind').options.length === 1 && field('record-diagnostics-control').hidden && field('diagnostics').hidden")
            print("PASS  unchecking Enable Debug Mode hides the diagnostic controls")
            assert evaluate("[...field('kind').options].map(o => [o.value, o.disabled, o.textContent])") == [
                ["one-to-one", False, "Direct Messages"],
            ]
            evaluate("field('debug-mode').click()")
            wait_for("field('debug-mode').checked && field('kind').options.length === 8 && !field('diagnostics').hidden")
            assert evaluate("[...field('kind').options].map(o => [o.value, o.disabled, o.textContent])") == [
                ["one-to-one", False, "Direct Messages"], ["group-dm", False, "Group Direct Messages"],
                ["server-text", False, "Server Text Channels"], ["server-announcement", False, "Announcement Channels"],
                ["public-thread", False, "Public Threads"], ["private-thread", False, "Private Threads"],
                ["forum-post", False, "Forum Posts"], ["voice-chat", False, "Voice Channel Text Chat"],
            ]
            assert evaluate("![...field('kind').options].some(o => /Planned Feature|unavailable/i.test(o.textContent))")
            evaluate("field('debug-mode').click()")
            wait_for("!field('debug-mode').checked && field('kind').options.length === 1 && field('diagnostics').hidden")
            print("PASS  default Direct Messages only, Debug Mode reveals recognized types without unavailable labels")
            evaluate("field('debug-mode').click()")
            wait_for("field('debug-mode').checked && field('kind').options.length === 8 && !field('diagnostics').hidden")
            browser.send("Target.closeTarget", {"targetId": popup})
            wait_closed(popup)
            popup, session = open_popup()
            wait_for("document.readyState==='complete'")
            bind_fields()
            assert evaluate("field('debug-mode').checked && field('kind').options.length === 8 && field('kind').value === 'one-to-one' && !field('record-diagnostics-control').hidden && !field('diagnostics').hidden && field('export-diagnostics').checkVisibility()")
            evaluate("field('debug-mode').click()")
            wait_for("!field('debug-mode').checked && field('kind').options.length === 1 && field('diagnostics').hidden")
            print("PASS  Debug Mode checkbox state persists after closing and reopening the panel")
            assert evaluate("field('scan').disabled && !field('all').checked && field('from').checkVisibility() && field('to').checkVisibility()")
            evaluate("fill('from','2026-11-09'); fill('to','2026-11-11'); field('all').click()")
            assert evaluate("field('from').disabled && field('to').disabled && field('scan').disabled && field('from').checkVisibility() && field('to').checkVisibility()")
            evaluate("field('all').click()")
            assert evaluate("!field('from').disabled && !field('to').disabled && field('from').value==='2026-11-09' && field('to').value==='2026-11-11'")
            def click_popup(control, indicator=False):
                x, y = evaluate("""(id => {
                    const control = field(id);
                    control.scrollIntoView({block: 'center'});
                    const rect = control.getBoundingClientRect();
                    return [rect.x + rect.width / 2, rect.y + rect.height / 2];
                })(""" + json.dumps(control) + ")")
                if indicator:
                    x = evaluate("field('" + control + "').getBoundingClientRect().right - 18")
                for event in ("mousePressed", "mouseReleased"):
                    popup_command("Input.dispatchMouseEvent", {
                        "type": event, "x": x, "y": y, "button": "left", "clickCount": 1,
                    })

            def picker_key(key, code):
                for event in ("rawKeyDown","keyUp"):
                    popup_command("Input.dispatchKeyEvent", {"type":event, "key":key, "code":key,
                                                          "windowsVirtualKeyCode":code})

            for field in ("from","to"):
                evaluate(f"fill('{field}','')")
                empty = f"!field('{field}').value && field('{field}').nextElementSibling.offsetWidth > 0"
                opened = f"field('{field}').matches(':open')"
                click_popup(field)
                assert evaluate(empty)
                click_popup(field, indicator=True)
                wait_for(opened)
                assert evaluate(empty)
                picker_key("Escape",27)
                wait_for("!" + opened)
                assert evaluate(empty)
                click_popup(field, indicator=True)
                wait_for(opened)
                picker_key("Enter",13)
                wait_for("!" + opened)
                value = evaluate(f"field('{field}').value")
                assert value and evaluate(f"field('{field}').nextElementSibling.offsetWidth === 0")
                click_popup(field, indicator=True)
                wait_for(opened)
                picker_key("Escape",27)
                wait_for("!" + opened)
                assert evaluate(f"field('{field}').value") == value
                print("PASS  native picker cue, cancellation, selection and reopening · " + field)

            def launch(kind, dates=False, reactions=False, record=False, both=False):
                # A real form click focuses the popup document if the toolbar opened
                # with focus still in Chrome's UI.
                evaluate("field('display-name').addEventListener('click',e=>window.trusted=e.isTrusted,{once:true})")
                click_popup("display-name")
                wait_for("document.hasFocus() && window.trusted")
                assert not page.evaluate("document.hasFocus()"), "The Discord fixture retained focus behind the toolbar popup."
                if kind != "one-to-one" or record:
                    evaluate("if (!field('debug-mode').checked) field('debug-mode').click()")
                    wait_for("field('debug-mode').checked && [...field('kind').options].some(o => o.value === " + json.dumps(kind) + ") && !field('record-diagnostics-control').hidden")
                evaluate("fill('kind'," + json.dumps(kind) + "); fill('display-name','Same name')")
                if dates:
                    evaluate("fill('from','2026-11-10'); fill('to','2026-11-10')")
                elif not evaluate("field('all').checked"):
                    evaluate("field('all').click()")
                if reactions:
                    evaluate("field('messages').click()")
                elif not both:
                    evaluate("field('reactions').click()")
                if record:
                    evaluate("field('record-diagnostics').click()")
                wait_for("!field('scan').disabled")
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
            page.locator("[aria-pressed]").first.evaluate("el=>el.setAttribute('aria-pressed','false')")
            launch("server-text", dates=True, reactions=True)
            ui.wait("Reactions:")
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
            ui.confirm()
            ui.click("Pause")
            ui.wait("Paused.")
            ui.click("Resume")
            ui.wait("Confirmed reaction removals: 1")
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
                ui.wait("Messages: 1")
                ui.confirm()
                ui.wait(("Confirmed deletions" if outcome == "Confirmed" else outcome) + ": 1")
                assert page.evaluate("contexts.length") == 0
                assert page.evaluate("actions") == expected_actions
                ui.click("Close review")
                reopen()
                evaluate("if (!field('debug-mode').checked) field('debug-mode').click()")
                wait_for("field('debug-mode').checked && !field('diagnostics').hidden && !field('export-diagnostics').disabled")
                assert evaluate("!field('record-diagnostics').checked && !field('recover-diagnostics')")
                report_file.unlink(missing_ok=True)
                evaluate("field('export-diagnostics').click()")
                execution = read_download()
                assert evaluate("field('diagnostic-status').textContent.includes('Recorded scan timeline')")
                assert not any(s in execution for s in SECRETS + ("Same name","https://","<div"))
                recorded = json.loads(execution)
                assert recorded["inspection"] == "complete" and recorded["messages"]["selectorMatches"] == 2
                events = recorded["executionDiagnostics"]["events"]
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
                if mode == "unlinked":
                    trace = recorded["lastExecutionFailure"]
                    assert trace["phase"] == "menu" and trace["beforeReveal"]["hidden"] == 1
                    assert trace["menu"]["linked"] is False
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
                ui.wait("Messages: 1")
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

            for case in ("first scan", "positioning failure", "handoff promotion"):
                fail = case != "first scan"
                handoff = case == "handoff promotion"
                path, html = scene_markup(True)
                url = "https://discord.com" + path
                page.goto(url)
                simplified_dm(page, case == "positioning failure")
                if handoff:
                    # Render on native focus return. Invalidate the timestamp
                    # after observer delivery, before the first scroll.
                    page.evaluate("""chip=>window.addEventListener('focus',event=>{
                        if (!event.isTrusted || !document.hasFocus()) return;
                        row.querySelector('.reaction_fixture').outerHTML=chip;
                        queueMicrotask(()=>stamp.replaceWith(stamp.cloneNode(true)));
                    },{once:true})""", NORMAL_CHIP)
                page.evaluate("""window.focusEvents=[];
                    for (const type of ['blur','focus']) window.addEventListener(type,event=>{
                        if(event.isTrusted) focusEvents.push([type,document.hasFocus()]);
                    });""")
                reopen()
                launch("one-to-one", both=True, record=True)
                assert page.evaluate("focusEvents") == [["blur",False],["focus",True]], page.evaluate("focusEvents")
                if fail:
                    ui.wait("A reviewed row or reaction was replaced")
                    if handoff:
                        assert page.evaluate("!moves.length && !list.scrollTop && !actions.length")
                    ui.click("Scan again")
                ui.wait("1 held" if handoff else "Rows: 3 inspected")
                assert "1 held" in ui.text() and "Rows: 3 inspected" in ui.text()
                assert page.evaluate("!actions.length && moves.length && moves.every(m=>m[1])")
                assert page.evaluate("list.children.length") == (3 if handoff else 4)
                ui.click("Close review")
                reopen()
                evaluate("if (!field('debug-mode').checked) field('debug-mode').click()")
                wait_for("field('debug-mode').checked && !field('diagnostics').hidden")
                assert evaluate("!field('record-diagnostics').checked")
                report_file.unlink(missing_ok=True)
                click_popup("export-diagnostics")
                execution = read_download()
                assert not any(s in execution for s in SECRETS + ("Same name","https://","<div","2026-11-11"))
                report = json.loads(execution)
                current = report["executionDiagnostics"]
                assert current["attempt"] == (2 if fail else 1)
                assert current["lifecycleVersion"] == 1 and report["reportType"] == "recorded scan"
                assert report["summary"]["review"] == "closed" and not report["summary"]["dispatched"]
                assert any(c["held"] and c["reviewed"] for c in current["inventory"])
                assert current["events"][-1]["type"] == "review closed"
                assert any(e["type"]=="reaction preparation checked" and e["ready"] and e["executionHeld"]
                           for e in current["events"])
                first = report["previousAttempts"][0] if fail else current
                assert first["events"][0]["documentFocus"] is False
                kinds = [e["type"] for e in first["events"]]
                if handoff:
                    promoted, = [e for e in first["events"] if e.get("source")=="handoff"]
                    assert promoted["executionHeld"] and "document focus changed" in kinds
                    assert not {"recognition positioning requested","recognition to preparation","inspection pin created"} & set(kinds)
                    assert any(e["type"]=="scan complete" and e["held"]==1 and e["admitted"]==2 for e in current["events"])
                else:
                    assert kinds.index("document focus changed") < kinds.index("recognition viewport stable") < kinds.index("recognition positioning requested")
                assert "dispatch" not in kinds and not any(e["type"]=="dispatch" for e in current["events"])
                assert page.evaluate("!actions.length")
                if fail:
                    assert any(e.get("comparison")=="timestamp node replacement" for e in first["events"])
                    print("PASS  installed failed attempt and successful retry in one downloaded report · " + case)
                else:
                    assert not report["previousAttempts"] and "review invalidated" not in kinds
                    print("PASS  installed first recognition after native focus return with visible profile")
                browser.send("Target.closeTarget", {"targetId":popup})
                wait_closed(popup)

            # The extension runs in its installed isolated world. Only the
            # intercepted page supplies the delayed movement and DOM changes.
            page.goto(url)
            simplified_dm(page)
            moving_history(page, native=True)
            reopen()
            assert page.evaluate("!requests.length && list.children.length===10 && Math.abs(port.scrollTop-1903)<1")
            # The preceding recorded retry persists Debug Mode across popup opens.
            # Establish Normal Mode for the existing simplified-count assertions.
            evaluate("if (field('debug-mode').checked) field('debug-mode').click()")
            wait_for("!field('debug-mode').checked && field('diagnostics').hidden")
            launch("one-to-one", both=True)
            ui.wait("Messages: 6")
            text = ui.text()
            assert "Messages: 6" in text and "Reactions: 3" in text
            assert "held" not in text and "loaded rows" not in text
            assert "Start requires exactly one eligible target" not in text
            assert "single-target gate" not in text
            assert page.evaluate("!actions.length && !recycled && stamp.isConnected && list.children.length===11")
            ui.click("Close review")
            print("PASS  installed first review with delayed history movement and three execution holds")

            for case in ("removal","regrouping","avatar","combined","peer burst","multiple","early","preloaded"):
                page.goto(url)
                simplified_dm(page)
                preloaded = case=="preloaded"
                early = case=="early"
                combined = case in ("combined","peer burst","multiple","early")
                change = "regroup()" if combined or case in ("regrouping","avatar") else "heading.remove()"
                if combined and not early:
                    change += """;setTimeout(()=>{
                        const art=peers[1].querySelector('[aria-pressed] img');
                        window.burstStarted=true;
                        art.classList.add('hideEmoji_fixture');
                        setTimeout(()=>art.classList.remove('hideEmoji_fixture'),125);
                    },400)"""
                chips = PEER_SUPER+THUMB if case=="peer burst" else SUPER_CHIP if combined and not early else NORMAL_CHIP
                span_history(page, change=change, height=560, preloaded=preloaded, native=True, middle_chips=chips,
                             setup=EARLY if early else "",last_chips=FIVE if early else None)
                page.evaluate("""window.focusEvents=[];
                    for (const type of ['blur','focus']) window.addEventListener(type,event=>{
                        if(event.isTrusted) focusEvents.push([type,document.hasFocus()]);
                    });""")
                if combined:
                    page.evaluate("""async ()=>{
                        document.documentElement.className='initial_fixture';
                        const photo=document.querySelector('nav img');
                        photo.insertAdjacentHTML('beforebegin','<div><div><div><svg width="24" height="24">'+
                            '<foreignObject width="24" height="24"></foreignObject></svg></div></div></div>');
                        document.querySelector('nav foreignObject').append(photo);
                        await photo.decode();
                    }""")
                if case=="multiple" or early:
                    page.evaluate("""async early=>{
                        const original=document.querySelector('nav img');
                        for(const element of document.querySelectorAll('nav svg,nav foreignObject'))
                            element.setAttribute('width','40');
                        window.secondary=original.cloneNode();
                        secondary.alt='';
                        if(early){
                            secondary.role='presentation';
                            secondary.src='https://media.discordapp.net/avatar-decoration-presets/a_cafe.webp';
                        } else secondary.ariaHidden='true';
                        secondary.style.pointerEvents='none';
                        original.after(secondary);
                        await secondary.decode();
                    }""",early)
                if case=="avatar" or combined:
                    page.evaluate("""combined=>window.addEventListener('focus',event=>{
                        if (!event.isTrusted || !document.hasFocus()) return;
                        window.avatarAtFocus=window.secondary || document.querySelector('nav img');
                        window.beforePositioning=!requests.length;
                        avatarAtFocus.src+='?size=64';
                        if(window.secondary) setTimeout(()=>{
                            document.documentElement.className='first_fixture initial_fixture second_fixture';
                        },15);
                        else if(combined) setTimeout(()=>document.documentElement.classList.add('first_fixture','second_fixture'),10);
                    },{once:true})""",combined)
                reopen()
                launch("one-to-one", both=True, record=True)
                ui.wait("Peer heading changed during discovery" if case=="removal" else "Reactions: 6 eligible")
                text = ui.text()
                assert page.evaluate("focusEvents") == [["blur",False],["focus",True]], page.evaluate("focusEvents")
                assert page.evaluate("!actions.length && document.querySelector('header button').ariaLabel==='Hide User Profile'")
                if preloaded:
                    assert "Messages: 6 eligible" in text and "Reactions: 6 eligible" in text
                    assert "Rows: 12 inspected" in text
                    assert page.evaluate("!heading && !requests.length")
                elif combined or case in ("regrouping","avatar"):
                    if combined:
                        assert page.evaluate("burstStarted && document.documentElement.classList.contains('second_fixture')")
                        assert page.evaluate("peers[1].querySelector('[aria-pressed]').ariaPressed")==(
                            "false" if case=="peer burst" else "true")
                    if case=="avatar" or combined:
                        if early:
                            assert page.evaluate("""performance.now()-burstStarted>=4138 &&
                                !art.classList.contains('hideEmoji_fixture') && art.closest('[aria-pressed]').ariaPressed==='false' &&
                                peers[2].querySelectorAll('[aria-pressed]').length===5""")
                        if case=="multiple" or early:
                            assert page.evaluate("""document.querySelectorAll('nav img').length===2 &&
                                avatarAtFocus===secondary && !document.querySelector('nav img').src.includes('?') &&
                                document.documentElement.className.startsWith('first_fixture ')""")
                        else:
                            assert page.evaluate("avatarAtFocus===document.querySelector('nav img')")
                        assert page.evaluate("""beforePositioning &&
                            avatarAtFocus.complete && avatarAtFocus.naturalWidth && avatarAtFocus.currentSrc.endsWith('?size=64')""")
                    assert "Messages: 6 eligible" in text and "Reactions: 6 eligible" in text
                    assert "6 held" in text and "Rows: 10 inspected" in text
                    assert page.evaluate("""requests.length>0 && list.children.length===12 && row.isConnected &&
                        row.previousElementSibling===older && !heading.isConnected && !stamp.isConnected""")
                else:
                    assert "Messages: 6 eligible" in text and "Reactions: 4 eligible" in text
                    assert "4 held" in text and "Rows: 10 inspected" in text
                    assert page.evaluate("requests.length===1 && row.isConnected && !heading.isConnected && !stamp.isConnected")
                ui.click("Close review")
                print("PASS  installed SPAN heading with native focus return ·", case)

            page.goto(url)
            reopen()
            assert abs(evaluate("chrome.tabs.setZoom(1.1).then(()=>chrome.tabs.getZoom())") - 1.1) < 0.01
            browser.send("Target.closeTarget", {"targetId":popup})
            wait_closed(popup)
            simplified_dm(page)
            moving_history(page)
            heading_history(page, 1731, 560, 1, "swap()", native=True)
            reopen()
            assert page.evaluate("heading.isConnected")
            launch("one-to-one", both=True, record=True)
            ui.wait("3 held")
            assert "Messages: 6 eligible" in ui.text() and "Reactions: 6 eligible" in ui.text()
            assert "Rows: 10 inspected" in ui.text()
            assert page.evaluate("!heading.isConnected && avatar.isConnected && stamp.isConnected && !actions.length")
            ui.click("Close review")
            print("PASS  installed heading transition at 110% browser zoom")

            assert not unexpected, unexpected
            print("PASS  installed popup focus handoff and direct recorded export after panel closure")
            browser.send("Browser.close")
            print("31 installed checks, 0 failures")


if __name__ == "__main__":
    run()
