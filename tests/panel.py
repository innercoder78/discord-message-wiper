"""Drive the closed review panel with browser input. No production test hooks."""
import json
from time import monotonic

from live import ACCOUNT, NORMAL_CHIP, OWN, ROOT, SUPER_CHIP, scene_markup, unselected, wire_delete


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

    def confirm(self):
        acknowledgment = self.evaluate("""function(){return [...this.querySelectorAll('label')]
            .find(el=>el.textContent.includes('understand these actions are irreversible')).textContent.trim()}""")
        self.click(acknowledgment)
        self.click('Type DELETE to confirm')
        self.page.keyboard.type('DELETE')
        self.click('Start')


def panel_checks(browser):
    passed = 0
    with browser.new_context(offline=True, service_workers="block", timezone_id="UTC") as ctx:
        page = ctx.new_page()
        ctx.route("**/*", lambda r: r.fulfill(body=html, content_type="text/html; charset=utf-8") if r.request.is_navigation_request() else r.abort())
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

            for script in ("filters","dom","diagnostics","trace","session","panel"):
                isolated((ROOT / "extension/live" / (script + ".js")).read_text())
            settings = dict(kind="one-to-one" if dm else "server-text",everything=dm,messages=True,reactions=False,
                            recordDiagnostics=True,displayName="Same name",zone="UTC",fromDate="2026-11-10",toDate="2026-11-10",
                            **{"from":1794268800000,"to":1794355199999})
            launch = "launchDiscordWiper(" + json.dumps(settings) + ",location.href)"
            mixed = {**settings, "reactions": True}
            assert isolated("launchDiscordWiper(" + json.dumps(mixed) + ",location.href)") == "opened"
            ui.wait("Messages:")
            mixed_text = ui.text()
            assert "Messages:" in mixed_text and "Reactions:" in mixed_text
            assert "Start requires exactly one eligible target" not in mixed_text
            assert "single-target gate" not in mixed_text
            ui.click("I confirm this is a controlled test conversation and understand these actions are irreversible.")
            ui.click("Type DELETE to confirm")
            page.keyboard.type("DELETE")
            assert ui.evaluate("""function(){return !this.querySelector('details,#targets') &&
                this.querySelectorAll('input[type=checkbox]').length===1 &&
                [...this.querySelectorAll('button')].find(b=>b.textContent==='Start').disabled}""")
            assert not page.evaluate("clicks.length")
            ui.click("Close review")
            assert isolated(launch) == "opened"
            assert isolated(launch) == "existing"
            assert "Messages: 1" in ui.text()
            assert page.evaluate("typeof launchDiscordWiper==='undefined' && document.documentElement.lastElementChild.shadowRoot===null")
            ui.evaluate("""function(){const b=[...this.querySelectorAll('button')].find(b=>b.textContent==='Start');
                b.disabled=false; b.click();}""")
            assert "Messages: 1" in ui.text() and not page.evaluate("clicks.length")
            # The reviewed toolbar occupies the panel's default corner while running.
            page.locator('ol > li').first.locator('[aria-label=More]').evaluate(
                "el=>{el.style.cssText='position:fixed;bottom:50px;right:50px;width:24px;height:24px'}")
            # Changing the reviewed revision clears both forms of consent.
            ui.click("I confirm this is a controlled test conversation and understand these actions are irreversible.")
            ui.click("Type DELETE to confirm")
            page.keyboard.type("DELETE")
            ui.click("Scan again")
            assert ui.evaluate("""function(){return !this.querySelector('input[type=checkbox]').checked
                && this.querySelector('input[type=text]').value===''
                && [...this.querySelectorAll('button')].find(b=>b.textContent==='Start').disabled}""")
            ui.confirm()
            ui.click('Pause')
            page.wait_for_timeout(1250)
            assert 'Paused.' in ui.text() and not page.evaluate("clicks.length")
            ui.click('Resume')
            ui.wait('Confirmed deletions: 1')
            assert 'Confirmed deletions: 1' in ui.text(), ui.text()
            assert page.evaluate("clicks") == ['More','Delete Message','Delete']
            assert page.locator('ol > li').count() == 1
            events = isolated("discordWiperDiagnostics.latest().executionDiagnostics.events")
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
            assert f"Messages: {expected}" in ui.text()
            assert ui.evaluate("""function(){return !this.querySelector('details,#targets')
                && this.querySelectorAll('input[type=checkbox]').length===1}""")
            assert all(mid not in ui.text() for mid in new_ids)
            ui.confirm()
            ui.wait(f"{expected} of {expected} settled")
            assert f"Confirmed deletions: {expected}" in ui.text() and page.locator('ol > li').count() == 4 - expected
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
            for script in ("filters","dom","diagnostics","trace","session","panel"):
                isolated((ROOT / "extension/live" / (script + ".js")).read_text())
            assert isolated(launch) == "opened"
            ui.confirm()
            page.evaluate("document.documentElement.lastElementChild.remove()")
            page.wait_for_timeout(1500)
            assert page.locator('ol > li').count() == 2 and not page.locator('[role=menu]').count()
            assert isolated(launch) == "opened"
            print("PASS  panel removal cancels pending dispatch · " + settings["kind"])
            passed += 1

            if dm:
                ui.click("Close review")
                ctx.route("**/assets/emoji.svg",lambda r: r.fulfill(content_type="image/svg+xml",
                          body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>'))
                page.evaluate("""async html=>{
                    for (const old of document.querySelectorAll('.reaction_test')) old.remove();
                    const wrapper=document.querySelector('ol > li:last-child > .message_fixture');
                    const id=wrapper.parentElement.id.split('-').at(-1);
                    wrapper.setAttribute('aria-describedby','message-reactions-'+id);
                    wrapper.insertAdjacentHTML('beforeend','<div id="message-accessories-'+id+'">' +
                        '<div class="reactions_fixture" role="group" id="message-reactions-'+id+'">'+html+'</div></div>');
                    await wrapper.querySelector('.reactionInner_fixture img').decode();
                }""",NORMAL_CHIP)
                reaction_only = {**settings,"messages":False,"reactions":True}
                assert isolated("launchDiscordWiper(" + json.dumps(reaction_only) + ",location.href)") == "opened"
                ui.wait("Reactions: 1")
                original = isolated("discordWiperDiagnostics.latest().executionDiagnostics.review")
                assert original["admittedReactions"]==1 and not original["held"]
                ui.click("I confirm this is a controlled test conversation and understand these actions are irreversible.")
                ui.click("Type DELETE to confirm")
                page.keyboard.type("DELETE")
                page.locator('.reactionInner_fixture').evaluate("""async el => {
                    const next = el.cloneNode(true);
                    await Promise.all([...next.querySelectorAll('img')].map(img => img.decode()));
                    el.replaceWith(next);
                }""")
                ui.wait("Reactions: 0")
                updated = isolated("discordWiperDiagnostics.latest().executionDiagnostics.review")
                assert updated["documentScan"]==original["documentScan"] and updated["revision"]==original["revision"]+1
                assert updated["held"]==1 and not updated["admittedReactions"]
                assert "Reactions: 0" in ui.text()
                assert "held for recognition only" not in ui.text()
                assert ui.evaluate("""function(){return this.querySelectorAll('input[type=checkbox]').length===1 &&
                    !this.querySelector('input[type=checkbox]').checked && this.querySelector('input[type=text]').value==='' &&
                    [...this.querySelectorAll('button')].find(b=>b.textContent==='Start').disabled}""")
                print("PASS  panel discloses the rebound hold and clears pending typed consent")
                passed += 1

                # Keep the rebound identity and the original loaded host across panel reopens.
                # Its fixed fixture control sits under the actual closed-shadow panel.
                ui.click("Close review")
                assert updated == isolated("discordWiperDiagnostics.latest().executionDiagnostics.review")
                page.locator('.reactionInner_fixture').evaluate("""el=>{
                    el.style.cssText='position:fixed;bottom:34px;right:32px;width:44px;height:38px';
                    const list=el.closest('ol');
                    list.style.cssText='overflow:auto;height:90px';
                    for (const row of list.children) row.style.minHeight='150px';
                    window.reactionClicks=0;
                    el.onclick=()=>reactionClicks++;
                }""")
                for recording in (False, True):
                    options = {**reaction_only,"recordDiagnostics":recording}
                    assert isolated("launchDiscordWiper(" + json.dumps(options) + ",location.href)") == "opened"
                    ui.wait("Reactions: 0")
                    assert ui.evaluate("""function(){
                        const close=[...this.querySelectorAll('button')].find(b=>b.textContent==='Close review');
                        const r=close.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
                        return document.elementFromPoint(x,y)===this.host && this.elementFromPoint(x,y)===close &&
                            this.host.getBoundingClientRect().left < 20;
                    }""")
                    assert "Reactions: 0" in ui.text()
                    assert "passed hit testing" not in ui.text()
                    if recording:
                        events = isolated("discordWiperDiagnostics.latest().executionDiagnostics.events")
                        before = next(e for e in events if e['type']=='revisit verified')
                        after = next(e for e in events if e['type']=='reaction positioning checked')
                        final = next(e for e in events if e['type']=='reaction preparation checked')
                        assert before['hit']=='extension-panel' and before['hitAncestry'][0]['panel']
                        assert after['adjustment']=='panel' and after['containsHit']
                        assert final['hit']=='available' and final['ready'] and final['executionHeld']
                        assert before['chip']==after['chip']==final['chip'] and final['ms']>after['ms']
                    ui.click("Close review")
                    assert not ui.root() and page.evaluate("reactionClicks===0")
                    print("PASS  verified reaction under review panel is cleared with cancellation accessible · recording",recording)
                    passed += 1
    return passed


def review_text_checks(browser):
    from first_scan import simplified_dm, span_history
    passed = 0
    path, html = scene_markup(True)
    with browser.new_context(offline=True, service_workers="block", timezone_id="UTC") as ctx:
        page = ctx.new_page()
        ctx.route("**/*", lambda r: r.fulfill(body=html, content_type="text/html; charset=utf-8") if r.request.is_navigation_request()
                  else r.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>', content_type="image/svg+xml")
                  if r.request.resource_type == "image" else r.abort())
        ui = Panel(page)

        def isolated_setup():
            page.goto("https://discord.com" + path)
            page.evaluate("window.clicks=0; document.addEventListener('click',e=>{if(e.target.closest('li,[role=menu],[role=dialog]')) clicks++})")
            frame = ui.cdp.send("Page.getFrameTree")["frameTree"]["frame"]["id"]
            world = ui.cdp.send("Page.createIsolatedWorld", {"frameId": frame, "worldName": "review-text"})["executionContextId"]

            def isolated(expression):
                result = ui.cdp.send("Runtime.evaluate", {"expression": expression, "contextId": world, "returnByValue": True})
                assert "exceptionDetails" not in result, result
                return result["result"].get("value")

            for script in ("filters", "dom", "diagnostics", "trace", "session", "panel"):
                isolated((ROOT / "extension/live" / (script + ".js")).read_text())
            return isolated

        def launch(isolated, debug=False, messages=True, reactions=True, record=False):
            settings = dict(kind="one-to-one", everything=True, messages=messages, reactions=reactions,
                            recordDiagnostics=record, debugMode=debug, displayName="Same name", zone="UTC")
            assert isolated("launchDiscordWiper(" + json.dumps(settings) + ",location.href)") == "opened"
            ui.wait("Messages:")
            return ui.text()

        def start_disabled():
            return ui.evaluate("""function(){return [...this.querySelectorAll('button')].find(b=>b.textContent==='Start').disabled}""")

        def watch_counts():
            return ui.evaluate("""function(){
                const counts=[...this.querySelectorAll('p')].find(el=>el.textContent.startsWith('Messages:'));
                this.__countRewrites=0;
                this.__countObserver?.disconnect();
                this.__countObserver=new MutationObserver(()=>{this.__countRewrites++});
                this.__countObserver.observe(counts,{characterData:true,childList:true,subtree:true});
                return counts.textContent;
            }""")

        def count_rewrites():
            return ui.evaluate("function(){return this.__countRewrites}")

        isolated = isolated_setup()
        normal = launch(isolated, debug=False)
        assert "Messages: 1" in normal and "Reactions: 1" in normal
        assert normal.split("Messages:")[1].count("\n") >= 1
        for banned in ("eligible", "excluded", "held", "inspected", "Exclusions:", "Status:",
                       "single-target gate", "Start requires exactly one", "standalone reaction",
                       "loaded row", "hit testing", "Start includes"):
            assert banned not in normal, banned
        assert start_disabled()
        assert page.evaluate("clicks") == 0
        print("PASS  normal mode shows only Messages and Reactions counts")
        passed += 1
        print("PASS  single-target gate stays silent in normal mode")
        passed += 1
        ui.click("Close review")

        isolated = isolated_setup()
        debug = launch(isolated, debug=True)
        assert "Messages: 1 eligible · 0 excluded" in debug
        assert "Reactions: 1 eligible · 0 held · 0 excluded" in debug
        assert "Rows: 2 inspected · 0 no evidence · 0 special type" in debug
        assert "Exclusions: none" in debug
        assert "Status: settled · Start blocked: single-target gate" in debug
        assert start_disabled()
        assert page.evaluate("clicks") == 0
        print("PASS  Debug Mode shows the structured diagnostic summary")
        passed += 1
        print("PASS  single-target gate appears as a Debug Mode status reason")
        passed += 1
        ui.click("Close review")

        isolated = isolated_setup()
        page.evaluate("document.querySelector('ol > li:last-child').classList.add('systemMessage_fixture')")
        excluded = launch(isolated, debug=True)
        assert "Messages: 1 eligible · 1 excluded" in excluded
        assert "Rows: 2 inspected · 0 no evidence · 1 special type" in excluded
        assert "Exclusions: Special message type (1)" in excluded
        assert page.evaluate("clicks") == 0
        print("PASS  Debug Mode lists exclusion categories and special-type rows")
        passed += 1
        ui.click("Close review")

        def animation_setup(debug):
            page.mouse.move(1, 1)
            page.goto("https://discord.com" + path)
            simplified_dm(page)
            span_history(page, change="", preloaded=True, offset=1650)
            markup = unselected(SUPER_CHIP) + NORMAL_CHIP.replace("eyes", "thumb").replace("👀", "👍")
            page.evaluate("""async markup => {
                window.strips = peers.map(el => el.querySelector('[role=group]'));
                strips.slice(0, 2).forEach(el => el.replaceChildren());
                strips[2].innerHTML = markup;
                await Promise.all([...document.images].map(img => img.decode()));
                window.controls = [...strips[2].querySelectorAll('[aria-pressed]')];
                window.art = controls[0].querySelector('img');
                controls[0].onpointerenter = () => art.classList.add('hideEmoji_fixture');
                controls[0].onpointerleave = () => art.classList.remove('hideEmoji_fixture');
                window.actions = window.actions || [];
            }""", markup)
            frame = ui.cdp.send("Page.getFrameTree")["frameTree"]["frame"]["id"]
            world = ui.cdp.send("Page.createIsolatedWorld", {"frameId": frame, "worldName": "review-text"})["executionContextId"]

            def isolated(expression):
                result = ui.cdp.send("Runtime.evaluate", {"expression": expression, "contextId": world, "returnByValue": True})
                assert "exceptionDetails" not in result, result
                return result["result"].get("value")

            for script in ("filters", "dom", "diagnostics", "trace", "session", "panel"):
                isolated((ROOT / "extension/live" / (script + ".js")).read_text())
            settings = dict(kind="one-to-one", everything=True, messages=False, reactions=True,
                            recordDiagnostics=True, debugMode=debug, displayName="Same name", zone="UTC")
            assert isolated("launchDiscordWiper(" + json.dumps(settings) + ",location.href)") == "opened"
            ui.wait("Messages:")
            return isolated

        def hover_chip():
            box = page.evaluate("""() => {
                const r = controls[0].getBoundingClientRect();
                return [r.left + r.width / 2, r.top + r.height / 2];
            }""")
            page.mouse.move(box[0], box[1])
            page.wait_for_timeout(80)

        isolated = animation_setup(False)
        settled = watch_counts()
        before = isolated("discordWiperDiagnostics.latest().executionDiagnostics.review")
        hover_chip()
        after = isolated("discordWiperDiagnostics.latest().executionDiagnostics.review")
        visible = ui.evaluate("""function(){return [...this.querySelectorAll('p')].find(el=>el.textContent.startsWith('Messages:')).textContent}""")
        assert visible == settled
        assert count_rewrites() == 0
        assert after["revision"] > before["revision"]
        assert after["messages"] == before["messages"]
        assert after["admittedReactions"] == before["admittedReactions"]
        assert after["held"] == before["held"]
        print("PASS  non-material revision does not rewrite settled review text")
        passed += 1
        hovered = ui.text()
        assert "verifying artwork" not in hovered and "Start blocked" not in hovered
        assert start_disabled()
        print("PASS  animation suspension blocks Start without rewriting settled counts")
        passed += 1
        page.mouse.move(1, 1)
        page.wait_for_timeout(200)
        ui.click("Close review")

        isolated = animation_setup(False)
        settled = watch_counts()
        page.evaluate("""async () => {
            const next = controls[1].cloneNode(true);
            await Promise.all([...next.querySelectorAll('img')].map(img => img.decode()));
            controls[1].replaceWith(next);
        }""")
        ui.wait("Reactions: 0")
        assert "Reactions: 0" in ui.text()
        assert count_rewrites() > 0
        print("PASS  material eligible-count change updates the review text")
        passed += 1
        ui.click("Close review")

        isolated = animation_setup(False)
        before = ui.text()
        page.evaluate("controls[0].closest('li').remove()")
        ui.wait("A reviewed row or reaction was replaced")
        after = ui.text()
        assert after != before
        assert "A reviewed row or reaction was replaced" in after
        print("PASS  material row removal updates the review text")
        passed += 1
        ui.click("Close review")

        isolated = animation_setup(True)
        settled_counts = ui.evaluate("""function(){return [...this.querySelectorAll('p')].find(el=>el.textContent.startsWith('Messages:')).textContent}""")
        hover_chip()
        hovered = ui.text()
        assert ui.evaluate("""function(){return [...this.querySelectorAll('p')].find(el=>el.textContent.startsWith('Messages:')).textContent}""") == settled_counts
        assert "Status: verifying artwork · Start blocked: animation" in hovered
        assert start_disabled()
        assert page.evaluate("!actions.length")
        print("PASS  Debug Mode animation keeps settled counts and reports the animation block")
        passed += 1
        ui.click("Close review")
        assert page.evaluate("!actions.length")
    return passed
