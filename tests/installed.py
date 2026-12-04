"""Installed toolbar smoke test using Chrome for Testing's extension test interface."""
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from time import monotonic

from playwright.sync_api import sync_playwright

from live import scene_markup

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools.package import build


def run():
    with TemporaryDirectory() as tmp, sync_playwright() as pw:
        package = Path(tmp) / "unpacked"
        build(package)
        with pw.chromium.launch_persistent_context(
            Path(tmp) / "profile", executable_path=os.getenv("CHROMIUM"), channel="chromium",
            ignore_default_args=["--disable-extensions"], args=["--enable-unsafe-extension-debugging"],
        ) as ctx:
            ctx.set_offline(True)
            page = ctx.pages[0]
            browser = ctx.browser.new_browser_cdp_session()
            ext = browser.send("Extensions.loadUnpacked", {"path": str(package)})["id"]
            path, html = scene_markup(False)
            url = "https://discord.com" + path
            unexpected = []

            def local(route):
                if route.request.url == url and route.request.is_navigation_request():
                    route.fulfill(body=html, content_type="text/html; charset=utf-8")
                elif route.request.url == "https://discord.com/assets/emoji.svg":
                    route.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>', content_type="image/svg+xml")
                else:
                    unexpected.append(route.request.url)
                    route.abort()

            ctx.route("https://**/*", local)
            page.goto(url)
            chip = page.locator("[aria-pressed]").last
            chip.evaluate("e=>{ window.clicks=0; e.onclick=()=>{window.clicks++} }")
            [tab] = browser.send("Target.getTargets", {"filter": [{"type": "tab"}]})["targetInfos"]
            def open_popup():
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

            def evaluate(expression):
                nonlocal sequence
                sequence += 1
                command = {"id": sequence, "method": "Runtime.evaluate",
                           "params": {"expression": expression, "returnByValue": True, "awaitPromise": True}}
                browser.send("Target.sendMessageToTarget", {"sessionId": session, "message": json.dumps(command)})
                limit = monotonic() + 10
                while sequence not in replies and monotonic() < limit:
                    page.wait_for_timeout(50)
                reply = replies.pop(sequence)["result"]
                assert "exceptionDetails" not in reply, reply
                return reply["result"].get("value")

            def wait_for(condition):
                limit = monotonic() + 8
                while monotonic() < limit:
                    if evaluate(condition):
                        return
                    page.wait_for_timeout(80)
                raise AssertionError(evaluate("document.querySelector('#status').textContent"))

            wait_for("document.readyState==='complete'")
            evaluate("window.field = id => document.getElementById(id); true")
            assert evaluate("field('scan').disabled && !field('all').checked && field('from').checkVisibility() && field('to').checkVisibility()")
            evaluate("""window.fill = (id, value) => {
                field(id).value=value; field(id).dispatchEvent(new Event('input',{bubbles:true}));
            }; fill('from','2026-11-09'); fill('to','2026-11-11'); field('all').click()""")
            assert evaluate("field('from').disabled && field('to').disabled && field('scan').disabled && field('from').checkVisibility() && field('to').checkVisibility()")
            evaluate("field('all').click()")
            assert evaluate("!field('from').disabled && !field('to').disabled && field('from').value==='2026-11-09' && field('to').value==='2026-11-11'")
            evaluate("fill('display-name','same name'); field('scan').click()")
            wait_for("!field('plan').hidden")
            assert evaluate("field('counts').textContent.startsWith('0 messages · 2 standalone reactions')")
            evaluate("fill('display-name','Same name')")
            assert evaluate("field('plan').hidden && field('start').disabled")
            evaluate("field('all').click(); field('scan').click()")
            wait_for("!field('plan').hidden")
            assert evaluate("field('counts').textContent.startsWith('1 message · 1 standalone reaction')"), evaluate("field('counts').textContent")
            assert evaluate("field('targets').textContent.includes('Remove normal reaction 👍')")
            def start_reaction():
                evaluate("""field('targets').querySelectorAll('input')[1].click();
                    field('trial').click(); field('ack').click(); field('typed').value='DELETE';
                    field('typed').dispatchEvent(new Event('input',{bubbles:true}));""")
                assert evaluate("!field('start').disabled")
                evaluate("field('start').click()")

            start_reaction()
            page.wait_for_function("window.clicks===1")
            browser.send("Target.closeTarget", {"targetId": popup})
            popup, session = open_popup()
            wait_for("document.readyState==='complete'")
            evaluate("""window.field = id => document.getElementById(id);
                field('display-name').value='Same name'; field('all').click(); field('scan').click()""")
            wait_for("!field('plan').hidden && !field('reconciliation').hidden")
            assert evaluate("field('counts').textContent.startsWith('1 message · 0 standalone reactions')")
            assert evaluate("field('unknown-actions').querySelector('button').disabled")
            assert page.evaluate("window.clicks") == 1
            evaluate("field('unknown-actions').querySelector('input').click(); field('unknown-actions').querySelector('button').click()")
            wait_for("field('reconciliation').hidden && field('plan').hidden")
            assert page.evaluate("window.clicks") == 1
            chip.evaluate("e=>e.onclick=()=>{window.clicks++;e.setAttribute('aria-pressed','false')}")
            evaluate("field('scan').click()")
            wait_for("!field('plan').hidden")
            start_reaction()
            wait_for("field('outcomes').textContent.includes('Confirmed')")
            assert chip.get_attribute("aria-pressed") == "false" and page.evaluate("window.clicks") == 2
            assert not unexpected, unexpected
            print("PASS  installed toolbar, activeTab grant, isolated script injection, popup closure, blocked rescan, manual reconciliation and confirmed fixture reaction")


if __name__ == "__main__":
    run()
