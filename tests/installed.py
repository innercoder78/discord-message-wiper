"""Installed toolbar smoke test using Chrome for Testing's extension test interface."""
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from time import monotonic

from playwright.sync_api import sync_playwright

from diagnostics import SECRETS
from live import ACCOUNT, PEER, account_strip_markup, hidden_toolbar, masked_account_markup, scene_markup, wire_delete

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
            def close_popup(target):
                browser.send("Target.closeTarget", {"targetId": target})
                limit = monotonic() + 5
                while monotonic() < limit:
                    if all(t["targetId"] != target for t in browser.send("Target.getTargets")["targetInfos"]):
                        return
                    page.wait_for_timeout(50)
                raise AssertionError("Previous toolbar popup stayed open")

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
                        const commands = [...document.querySelectorAll('.commands button')].filter(e => e.checkVisibility()).map(rect);
                        const last = document.querySelector(selector);
                        last.scrollIntoView({block: 'center'});
                        const reachable = rect(last).top >= 0 && rect(last).bottom <= innerHeight;
                        body.scrollTop = 0;
                        return {
                            width: innerWidth,
                            height: innerHeight,
                            fits: root.scrollWidth === root.clientWidth && body.scrollWidth === body.clientWidth &&
                                controls.every(e => rect(e).left >= 0 && rect(e).right <= body.clientWidth),
                            titleLines: title.getClientRects().length,
                            datesAligned: from.top === to.top && from.right < to.left && from.width === to.width && from.width >= 150,
                            controlHeights: controls.filter(e => !e.matches('progress')).every(e => rect(e).height >= 40),
                            commandsAligned: commands.every(r => r.top === commands[0].top && r.width === commands[0].width),
                            reachable,
                            background: getComputedStyle(root).backgroundColor
                        };
                    })(""" + json.dumps(last_control) + ")")
                    assert layout["width"] == 480, layout
                    assert layout["height"] >= 400 and layout["titleLines"] == 1, layout
                    assert layout["fits"] and layout["datesAligned"] and layout["controlHeights"], layout
                    assert layout["commandsAligned"] and layout["reachable"], layout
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
            assert evaluate("!field('debug-mode').checked && field('diagnostics').hidden")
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
                field('scan').disabled && field('start').disabled && field('export-diagnostics').disabled""")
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
            evaluate("fill('display-name','same name'); field('scan').click()")
            wait_for("field('status').textContent.includes('Conversation type mismatch')")
            assert evaluate("field('plan').hidden && field('start').disabled")
            evaluate("fill('kind','server-text'); field('scan').click()")
            wait_for("!field('plan').hidden")
            assert evaluate("field('counts').textContent.startsWith('0 messages · 2 standalone reactions')")
            evaluate("fill('display-name','Same name')")
            assert evaluate("field('plan').hidden && field('start').disabled")
            evaluate("field('all').click(); field('scan').click()")
            wait_for("!field('plan').hidden")
            assert evaluate("field('counts').textContent.startsWith('1 message · 1 standalone reaction')"), evaluate("field('counts').textContent")
            assert evaluate("field('targets').textContent.includes('Remove normal reaction 👍')")
            check_layout("#start")
            evaluate("field('ack').click(); fill('typed','DELETE'); field('debug-mode').click()")
            assert evaluate("field('plan').hidden && !field('ack').checked && field('typed').value === '' && field('start').disabled")
            evaluate("field('debug-mode').click(); field('scan').click()")
            wait_for("!field('plan').hidden")

            def start_reaction():
                evaluate("""field('targets').querySelectorAll('input')[1].click();
                    field('trial').click(); fill('typed','DELETE');""")
                assert evaluate("field('start').disabled")
                evaluate("field('ack').click(); fill('typed','delete')")
                assert evaluate("field('start').disabled")
                evaluate("fill('typed','DELETE')")
                assert evaluate("!field('start').disabled")
                evaluate("field('start').click()")

            start_reaction()
            page.wait_for_function("window.clicks===1")
            close_popup(popup)
            popup, session = open_popup()
            wait_for("document.readyState==='complete'")
            bind_fields()
            evaluate("fill('kind','server-text'); fill('display-name','Same name'); field('all').click(); field('scan').click()")
            wait_for("!field('plan').hidden && !field('reconciliation').hidden")
            assert evaluate("field('counts').textContent.startsWith('1 message · 0 standalone reactions')")
            assert evaluate("field('unknown-actions').querySelector('button').disabled")
            check_layout("#unknown-actions button")
            assert page.evaluate("window.clicks") == 1
            evaluate("field('unknown-actions').querySelector('input').click(); field('unknown-actions').querySelector('button').click()")
            wait_for("field('reconciliation').hidden && field('plan').hidden")
            assert page.evaluate("window.clicks") == 1
            chip.evaluate("e=>e.onclick=()=>{window.clicks++;e.setAttribute('aria-pressed','false')}")
            evaluate("field('scan').click()")
            wait_for("!field('plan').hidden")
            start_reaction()
            wait_for("!field('progress').hidden && !field('pause').disabled")
            evaluate("field('pause').click()")
            wait_for("!field('resume').disabled")
            assert evaluate("field('debug-mode').disabled && !field('debug-mode').checked")
            evaluate("field('debug-mode').click()")
            assert evaluate("field('diagnostics').hidden")
            assert evaluate("field('meter').value === 0 && field('meter').max === 1")
            check_layout("#stop")
            evaluate("field('resume').click()")
            wait_for("field('outcomes').textContent.includes('Confirmed')")
            assert evaluate("field('meter').value === 1 && field('done').textContent.startsWith('1 of 1 settled')")
            check_layout("#outcomes li:last-child")
            assert chip.get_attribute("aria-pressed") == "false" and page.evaluate("window.clicks") == 2
            close_popup(popup)
            path, html = scene_markup(True)
            url = "https://discord.com" + path
            page.goto(url)
            page.locator("aside").evaluate("(el,html)=>el.outerHTML=html", masked_account_markup())
            popup, session = open_popup()
            wait_for("document.readyState==='complete'")
            bind_fields()
            evaluate("fill('display-name','Same name'); field('all').click(); field('scan').click()")
            wait_for("!field('plan').hidden")
            assert evaluate("field('scope').textContent.startsWith('One-on-one DM') && field('counts').textContent.startsWith('1 message')")
            evaluate("fill('kind','server-text')")
            assert evaluate("field('plan').hidden && field('start').disabled")
            def start_message():
                evaluate("field('scan').click()")
                wait_for("!field('plan').hidden")
                evaluate("""field('targets').querySelector('input').click(); field('trial').click();
                    field('ack').click(); fill('typed','DELETE'); field('start').click()""")

            evaluate("fill('kind','one-to-one')")
            hidden_toolbar(page, "hover")
            wire_delete(page, "unlinked")
            page.evaluate("""window.actionLog = [];
                document.addEventListener('click', e => actionLog.push(e.target.getAttribute('aria-label') || e.target.textContent))""")
            start_message()
            wait_for("field('status').textContent.includes('hover over')")
            page.locator("ol > li").last.hover()
            page.wait_for_timeout(350)
            assert page.evaluate("actionLog.length") == 0
            groups = page.locator("ol > li .buttons_fixture")
            assert groups.evaluate_all("els => els.map(el => getComputedStyle(el).opacity)") == ["0", "1"]
            page.locator("ol > li").first.hover()
            wait_for("field('outcomes').textContent.includes('Failed')")
            assert page.evaluate("actionLog") == ["More"]
            close_popup(popup)
            page.locator('[role=menu]').evaluate("el => el.remove()")
            popup, session = open_popup()
            wait_for("document.readyState==='complete'")
            bind_fields()
            evaluate("field('debug-mode').click(); field('run-diagnostics').click()")
            wait_for("!field('export-diagnostics').disabled")
            report_file.unlink()
            evaluate("field('export-diagnostics').click()")
            deadline = monotonic() + 8
            while monotonic() < deadline and not report_file.exists():
                page.wait_for_timeout(50)
            report_text = report_file.read_text(encoding="utf-8")
            assert not any(secret in report_text for secret in SECRETS + ("Same name",))
            trace = json.loads(report_text)["lastExecutionFailure"]
            assert trace["beforeReveal"]["hidden"] == 1 and trace["controls"]["available"] == 1
            assert trace["phase"] == "menu" and trace["menu"]["fresh"], trace
            assert trace["menu"]["controlsLink"] == trace["menu"]["labelLink"] == "absent"
            assert trace["outcome"] == "Failed" and page.evaluate("actionLog") == ["More"]
            print("PASS  installed pointer hover on reviewed row and sanitized failed menu evidence after popup reopen")

            # Fresh view, same focusable wrapper, now supported by :focus-within.
            close_popup(popup)
            page.goto(url)
            popup, session = open_popup()
            wait_for("document.readyState==='complete'")
            bind_fields()
            hidden_toolbar(page, "focus-within")
            wire_delete(page, "receipt")
            evaluate("fill('display-name','Same name'); field('all').click()")
            start_message()
            wait_for("field('outcomes').textContent.includes('Confirmed')")
            assert page.locator("ol > li").count() == 1
            print("PASS  installed native message focus, confirmation and target-specific fixture receipt")
            assert not unexpected, unexpected
            print("PASS  installed 480 CSS px toolbar popup in both themes, DM and server fixture scans, type mismatch, date controls, confirmation, progress, closure, manual reconciliation and confirmed fixture reaction")


if __name__ == "__main__":
    run()
