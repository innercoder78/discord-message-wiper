"""Drive the closed review panel with browser input. No production test hooks."""
import json
from time import monotonic

from live import ACCOUNT, OWN, ROOT, scene_markup, wire_delete


class Panel:
    def __init__(self, page):
        self.page = page
        self.cdp = page.context.new_cdp_session(page)

    def root(self):
        def visit(node):
            for shadow in node.get("shadowRoots", []):
                if any(child.get("nodeName") == "SECTION" and "Discord Message Wiper" in child.get("attributes", [])
                       for child in shadow.get("children", [])):
                    return shadow["nodeId"]
            for child in node.get("children", []):
                found = visit(child)
                if found:
                    return found
        tree = self.cdp.send("DOM.getDocument", {"depth": -1, "pierce": True})
        return visit(tree["root"])

    def evaluate(self, function, *args):
        node = self.root()
        assert node, "Missing in-page review"
        obj = self.cdp.send("DOM.resolveNode", {"nodeId": node})["object"]["objectId"]
        try:
            result = self.cdp.send("Runtime.callFunctionOn", {
                "objectId": obj, "functionDeclaration": function,
                "arguments": [{"value": arg} for arg in args], "returnByValue": True,
            })
            assert "exceptionDetails" not in result, result
            return result["result"].get("value")
        finally:
            self.cdp.send("Runtime.releaseObject", {"objectId": obj})

    def text(self):
        return self.evaluate("function(){return this.firstElementChild.innerText}")

    def wait(self, text):
        limit = monotonic() + 8
        while text not in self.text():
            assert monotonic() < limit, self.text()
            self.page.wait_for_timeout(80)

    def click(self, name):
        x, y = self.evaluate("""function(name){
            const el=[...this.querySelectorAll('button,label,summary')].find(el=>el.textContent.trim()===name);
            if (!el) throw new Error('Missing ' + name);
            const target=el.querySelector('input') || el;
            target.scrollIntoView({block:'center'});
            const r=target.getBoundingClientRect();
            return [r.left+r.width/2,r.top+r.height/2];
        }""", name)
        self.page.mouse.click(x,y)

    def confirm(self, trial=True):
        if trial:
            self.click('This is a controlled test conversation. Test one selected target.')
        self.click('I confirm this conversation and understand the selected actions cannot be undone by the extension.')
        self.click('Type DELETE to confirm')
        self.page.keyboard.type('DELETE')
        self.click('Act on reviewed targets')


def panel_checks(browser):
    passed = 0
    with browser.new_context(offline=True, service_workers="block", timezone_id="UTC") as ctx:
        page = ctx.new_page()
        ctx.route("**/*", lambda r: r.fulfill(body=html, content_type="text/html") if r.request.is_navigation_request() else r.abort())
        for dm in (True, False):
            path, html = scene_markup(dm, "mouseover")
            page.goto("https://discord.com" + path)
            wire_delete(page, "receipt")
            page.evaluate("""window.clicks=[]; document.addEventListener('click',e=>{
                if(e.target.closest('li,[role=menu],[role=dialog]')) clicks.push(e.target.getAttribute('aria-label') || e.target.textContent)
            });""")
            ui = Panel(page)
            frame = ui.cdp.send("Page.getFrameTree")["frameTree"]["frame"]["id"]
            world = ui.cdp.send("Page.createIsolatedWorld", {"frameId": frame, "worldName":"panel-fixture"})["executionContextId"]

            def isolated(expression):
                result = ui.cdp.send("Runtime.evaluate", {"expression":expression,"contextId":world,"returnByValue":True})
                assert "exceptionDetails" not in result, result
                return result["result"].get("value")

            for script in ("filters","dom","trace","session","panel"):
                isolated((ROOT / "extension/live" / (script + ".js")).read_text())
            settings = dict(kind="one-to-one" if dm else "server-text",everything=dm,messages=True,reactions=False,
                            recordExecution=True,displayName="Same name",zone="UTC",fromDate="2026-11-10",toDate="2026-11-10",
                            **{"from":1794268800000,"to":1794355199999})
            launch = "launchDiscordWiper(" + json.dumps(settings) + ",location.href)"
            assert isolated(launch) == "opened"
            assert isolated(launch) == "existing"
            assert "1 message ·" in ui.text()
            assert page.evaluate("typeof launchDiscordWiper==='undefined' && document.documentElement.lastElementChild.shadowRoot===null")
            ui.evaluate("""function(){const b=[...this.querySelectorAll('button')].find(b=>b.textContent==='Act on reviewed targets');
                b.disabled=false; b.click();}""")
            assert "1 message ·" in ui.text() and not page.evaluate("clicks.length")
            # The reviewed toolbar occupies the panel's default corner while running.
            page.locator('ol > li').first.locator('[aria-label=More]').evaluate(
                "el=>{el.style.cssText='position:fixed;bottom:50px;right:50px;width:24px;height:24px'}")
            ui.confirm()
            ui.click('Pause')
            page.wait_for_timeout(1250)
            assert 'Paused.' in ui.text() and not page.evaluate("clicks.length")
            ui.click('Resume')
            ui.wait('Confirmed')
            assert 'Confirmed' in ui.text(), ui.text()
            assert page.evaluate("clicks") == ['More','Delete Message','Delete']
            assert page.locator('ol > li').count() == 1
            events = isolated("discordWiperExecutionReport().events")
            assert any(e['type'] == 'panel covers point' and e['panelHit'] for e in events)
            assert any(e['type'] == 'panel reposition checked' and not e['panelHit'] for e in events)
            # A new scan in this proven scope automatically includes all remaining
            # qualifying rows. The duplicate name on the peer still cannot authorize a deletion.
            new_ids = [str(int(OWN) + i) for i in (10, 11, 12)]
            page.evaluate("""([ids, account])=>{
                const peer=document.querySelector('ol > li');
                for (const [i,id] of ids.entries()) {
                    const copy=peer.cloneNode(true);
                    const old=peer.id.split('-').at(-1);
                    for (const el of [copy,...copy.querySelectorAll('[id]')]) el.id=el.id.replace(old,id);
                    copy.querySelector('h3 a').href='/users/'+account;
                    if(i===2) copy.querySelector('time').dateTime='2026-11-09T12:00:00Z';
                    peer.after(copy);
                }
            }""",[new_ids, ACCOUNT])
            for mid in new_ids:
                wire_delete(page, "receipt", message=mid)
            ui.click("Scan again")
            expected = 3 if dm else 2
            assert ui.evaluate("""function(){return [this.querySelectorAll('#targets p').length,
                this.querySelectorAll('#targets input').length]}""") == [expected, 0]
            ui.confirm(trial=False)
            ui.wait(f"{expected} of {expected} settled")
            assert ui.text().count("Confirmed") == expected and page.locator('ol > li').count() == 4 - expected
            print("PASS  confirmed trial enables automatic inclusion for " + ("Everything" if dm else "selected dates"))
            passed += 1
            ui.click('Close review')
            assert not ui.root()
            print("PASS  in-page trusted confirmation, pause/resume and automatic fixture deletion · " + settings["kind"])
            passed += 1

            # Removing the host while work is scheduled cancels the timer and frees the session.
            page.goto("https://discord.com" + path)
            wire_delete(page, "receipt")
            frame = ui.cdp.send("Page.getFrameTree")["frameTree"]["frame"]["id"]
            world = ui.cdp.send("Page.createIsolatedWorld", {"frameId":frame,"worldName":"panel-fixture"})["executionContextId"]
            for script in ("filters","dom","trace","session","panel"):
                isolated((ROOT / "extension/live" / (script + ".js")).read_text())
            assert isolated(launch) == "opened"
            ui.confirm()
            page.evaluate("document.documentElement.lastElementChild.remove()")
            page.wait_for_timeout(1500)
            assert page.locator('ol > li').count() == 2 and not page.locator('[role=menu]').count()
            assert isolated(launch) == "opened"
            print("PASS  panel removal cancels pending dispatch · " + settings["kind"])
            passed += 1
    return passed
