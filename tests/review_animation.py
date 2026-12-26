"""Established reviews in an intercepted DM with real Chromium hover transitions."""
from first_scan import simplified_dm, span_history
from diagnostics import SECRETS
from live import NORMAL_CHIP, SUPER_CHIP, PEER, ROOT, scene_markup, unselected
from panel import Panel


def review_animation_checks(browser):
    path, html = scene_markup(True)
    errors = []
    passed = 0
    with browser.new_context(offline=True, service_workers="block", timezone_id="UTC") as ctx:
        def local(route):
            url = route.request.url
            if route.request.is_navigation_request() and url == "https://discord.com" + path:
                route.fulfill(body=html, content_type="text/html; charset=utf-8")
            elif route.request.resource_type == "image":
                route.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>',
                              content_type="image/svg+xml")
            elif ("SecretUrl.invalid" in url or url.endswith("/sprite.svg") or
                  "/assets/sprite.svg" in url or url.endswith("/paint.png")):
                # Test-inserted external <use>/<image> probes. Abort the load;
                # the review decision is independent of whether the fetch starts.
                route.abort()
            else:
                errors.append(route.request.resource_type)
                route.abort()

        ctx.route("**/*", local)
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.clock.install()
        page.add_init_script("""
            window.readyReplace = async el => {
                const next = el.cloneNode(true);
                await Promise.all([...next.querySelectorAll('img')].map(img => img.decode().catch(() => {})));
                el.replaceWith(next);
                return next;
            };
        """)
        ev = page.evaluate
        advance = page.clock.run_for
        normal = NORMAL_CHIP.replace("eyes", "thumb").replace("👀", "👍")
        mixed = unselected(SUPER_CHIP) + normal

        def start(markup=mixed, record=True, panel=False, multiple=False, debug=False):
            page.mouse.move(1, 1)
            page.goto("https://discord.com" + path)
            simplified_dm(page)
            span_history(page, change="", preloaded=True, offset=1650)
            ev("""async ([markup,multiple])=>{
                window.strips=peers.map(el=>el.querySelector('[role=group]'));
                if (!multiple) strips.slice(0,2).forEach(el=>el.replaceChildren());
                strips[2].innerHTML=markup;
                await Promise.all([...document.images].map(i=>i.decode()));
                window.controls=[...strips[2].querySelectorAll('[aria-pressed]')];
                window.art=controls[0].querySelector('img');
                controls[0].onpointerenter=()=>art.classList.add('hideEmoji_fixture');
                controls[0].onpointerleave=()=>art.classList.remove('hideEmoji_fixture');
            }""", [markup, multiple])
            for script in ("filters", "dom", "diagnostics", "trace", "session", "panel"):
                page.add_script_tag(content=(ROOT / "extension/live" / (script + ".js")).read_text(encoding="utf-8"))
            page.clock.pause_at(ev("new Date(Date.now()+1000).toISOString()"))
            ev("""([recordDiagnostics,panel,multiple,debugMode])=>{
                window.sent=[];
                const filter={kind:'one-to-one',messages:multiple,reactions:true,everything:true,
                    displayName:'Same name',zone:'UTC',recordDiagnostics,debugMode};
                if (panel) return launchDiscordWiper(filter,location.href);
                window.session=createDiscordWiperSession(m=>sent.push(m),()=>{});
                window.scan=()=>session.command({cmd:'scan',filter});
                scan();
                window.consent=()=>({cmd:'start',revision:sent.at(-1).revision,ack:true,typed:'DELETE',
                    keys:sent.at(-1).targets.filter(t=>!t.held).map(t=>t.key)});
                window.original=consent();
            }""", [record, panel, multiple, debug])

        def done(label):
            nonlocal passed
            assert not errors, errors
            assert ev("!actions.length && !discordWiperActionInProgress() && !sent.some(m=>m.state==='running')")
            report = ev("discordWiperDiagnostics.latest()")
            if report:
                assert not any(value in str(report) for value in SECRETS + ("Same name", "PrivateEmoji", "👀", "👍"))
                attempt = report["executionDiagnostics"]
                assert not attempt["omitted"] and not any(e["type"] == "dispatch" for e in attempt["events"])
                if ev("sent.at(-1)?.state === 'review'"):
                    assert attempt["review"] == ev("sent.at(-1).counts")
            page.clock.resume()
            passed += 1
            print("PASS  review animation · " + label)

        def hover():
            x, y = ev("""()=>{const r=art.getBoundingClientRect();return [r.x+5,r.y+5]}""")
            page.mouse.move(x, y)
            assert ev("art.classList.contains('hideEmoji_fixture')")

        def effect(parent="art.parentElement", hidden=True):
            ev("""hidden=>{
                window.layer=document.createElement('div');
                layer.className='effectsWrapper_SecretSelector';
                if (hidden) layer.ariaHidden='true';
                """ + parent + """.append(layer);
            }""", hidden)
            assert ev("sent.at(-1).suspended")
            advance(42)

        attempt = "discordWiperDiagnostics.latest().executionDiagnostics"
        for markup in (SUPER_CHIP, unselected(NORMAL_CHIP) + normal):
            for record in (True, False):
                start(markup, record)
                ev("document.hasFocus=()=>false")
                effect()
                ev("""()=>{window.queued=consent();session.command(queued);
                    layer.innerHTML='<span> <svg><g><path/></g></svg> </span>'}""")
                assert ev("sent.at(-1).suspended")
                advance(12)
                ev("layer.firstChild.append(' ',document.createComment('SecretAttribute'))")
                advance(20)
                ev("layer.firstChild.className='transition_fixture'")
                ev("layer.firstChild.replaceChildren(document.createElement('canvas'))")
                ev("layer.append(' ')")
                ev("window.next=layer.cloneNode(false);layer.replaceWith(next)")
                ev("next.append(document.createComment('PrivateMessageBody'))")
                ev("next.remove()")
                advance(55)
                assert ev("sent.at(-1).suspended")
                advance(100)
                ev("session.command(original);session.command(queued)")
                assert ev("""sent.at(-1).state==='review' && !sent.at(-1).suspended &&
                    sent.at(-1).revision===3 && consent().keys[0]===original.keys[0]""")
                if record:
                    events = ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                    onset, paint, nested = events[:3]
                    assert onset["structure"]["wrapper"] == "self"
                    detail = paint["structure"]
                    assert paint["elapsedMs"] == 42 and not paint["documentFocus"]
                    assert detail["previous"] and detail["formatting"] and detail["layerRelation"] == "self"
                    assert detail["layer"] == paint["target"] == onset["structure"]["added"][0]["ref"]
                    assert detail["artwork"] == "sibling"
                    assert all(detail[k] == "descendant" for k in ("control", "wrapper", "group", "strip"))
                    assert nested["target"] == detail["added"][0]["ref"] != paint["target"]
                    assert nested["structure"]["layerRelation"] == "descendant"
                    assert [n["kind"] for n in nested["structure"]["added"]] == ["whitespace", "comment"]
                    replacement = next(e["structure"] for e in events if e.get("mutation") == "replacement"
                                       and e["structure"]["wrapper"] == "self")
                    assert replacement["removedCount"] == replacement["addedCount"] == 1
                    assert replacement["removed"][0]["ref"] == paint["target"] != replacement["added"][0]["ref"]
                else:
                    assert not ev("discordWiperDiagnostics.latest()")
                done(f"hidden effect formatting, replacement and cleanup · recording {record}")

        # The first failing node is not necessarily a direct child or even an element.
        for markup, rule, kind, attribute in (
            ("PrivateMessageBody", "non-element", "text", None),
            (" " * 129, "non-element", "long text", None),
            ('<svg><use href="javascript:SecretUrl"/></svg>', "resource element", "vector reference", "external resource"),
            ('<svg><image href="file:///SecretUrl.invalid/paint.png"/></svg>', "resource element", "vector reference", "external resource"),
            ("<svg><foreignObject><span></span></foreignObject></svg>", "resource element", "other vector", None),
            ("<sensitive-fixture/>", "unsupported element", "other", None),
            ("<span role=button></span>", "interactive element", "wrapper", None),
            ("<div class=reactionMe_fixture></div>", "ownership marker", "wrapper", None),
            ("<div class=reactionCount_fixture></div>", "count marker", "wrapper", None),
            ("<div class=reactionInner_fixture></div>", "reaction structure", "wrapper", None),
            ("<span tabindex=0></span>", "unsupported attribute", "wrapper", "interaction"),
            ("<span data-owner-id=SecretAttribute></span>", "unsupported attribute", "wrapper", "ownership"),
            ("<span data-count=1></span>", "unsupported attribute", "wrapper", "count"),
            ("<span aria-pressed=true></span>", "unsupported attribute", "wrapper", "selection"),
            ("<span id=SecretSelector></span>", "unsupported attribute", "wrapper", "identity"),
            ("<span aria-labelledby=SecretSelector></span>", "unsupported attribute", "wrapper", "accessibility"),
            ("<span href='https://SecretUrl.invalid'></span>", "unsupported attribute", "wrapper", "navigation"),
            ("<svg><path clip-path='inset(0)'/></svg>", "unsupported attribute", "path", "resource"),
            ("<svg focusable='false'><path/></svg>", "unsupported attribute", "vector", "interaction"),
            ("<svg xmlns:xlink='http://www.w3.org/1999/xlink'><use href='javascript:SecretUrl'/></svg>",
             "resource element", "vector reference", "external resource"),
            ("<canvas data-name=SecretAttribute></canvas>", "unsupported attribute", "canvas", "identity"),
        ):
            start()
            effect()
            ev("""markup=>layer.innerHTML='<span><canvas></canvas><!--SecretSelector-->'+markup+'</span>'""", markup)
            assert ev("sent.at(-1).state==='ended'"), rule
            ev("session.close()")
            failure = ev(attempt + ".stripFailure")
            # Earlier material checks take precedence over the mutation loop.
            expected = ("control count" if rule == "interactive element" else
                        "strip placement" if attribute == "selection" else "rejected child insertion")
            assert failure["elapsedMs"] == 42 and failure["category"] == expected, failure
            detail = failure["structure"]
            assert detail["rule"] == detail["layerRule"] == rule and detail.get("attribute") == attribute, detail
            assert detail["previous"] and detail["layerFailureInAddition"] and detail["source"] == "added"
            assert detail["location"] == "descendant" and detail["failed"]["ref"] == detail["layerFailed"]
            assert detail["root"] == detail["added"][0]["ref"]
            assert len({failure["target"], detail["root"], detail["failed"]["ref"]}) == 3
            assert detail["failed"].get("element", detail["failed"]["kind"]) == kind
            assert all(key not in str(failure) for key in ("private-fixture", "sensitive-fixture", "fixture", "https://"))
            done(f"nested failure · {rule}, {attribute or kind}")

        for change, rule, location in (
            ("layer.append(' ')", "non-element", "root"),
            ("layer.append(document.createComment('SecretAttribute'))", "non-element", "root"),
            ("art.parentElement.append(document.createElement('span'))", "missing layer", "root"),
            ("art.append(document.createElement('div'))", "missing layer", "root"),
            ("layer.append(document.createElement('span')); layer.append('PrivateMessageBody')",
             "non-element", "enclosing layer"),
            ("layer.setAttributeNS('urn:SecretAttribute','private-fixture','0')", "namespaced write", "target"),
            ("layer.classList.add('SecretSelector')", "class change", "target"),
            ("art.alt='PrivateMessageBody';art.alt='👀'", "attribute write", "target"),
            ("controls[1].parentElement.classList.remove('reactionMe_fixture');"
             "controls[1].parentElement.classList.add('reactionMe_fixture')", "class change", "target"),
            ("controls[0].lastElementChild.firstChild.data='2'", "text write", "target"),
        ):
            start()
            effect(hidden=False)
            ev("()=>{" + change + "}")
            assert ev("sent.at(-1).state==='ended'"), change
            detail = ev(attempt + ".stripFailure.structure")
            assert detail["rule"] == rule and detail["location"] == location, detail
            if rule == "missing layer":
                assert not detail["previous"] and detail["layerRelation"] == "absent"
            done(f"no formatting exception · {rule}, {location}")

        for record in (False, True):
            start(record=record)
            effect()
            ev("""()=>{const deep=document.createElement('div');
                deep.innerHTML='<span>'.repeat(60)+'<canvas tabindex=0></canvas>'+'</span>'.repeat(60);
                layer.append(deep,...Array.from({length:300},()=>document.createElement('div')))}""")
            assert ev("sent.at(-1).state==='ended'")
            if record:
                detail = ev(attempt + ".stripFailure.structure")
                assert detail["addedCount"] == 255 and len(detail["added"]) == 3
                sample = detail["added"][0]
                assert sample["visited"] == sample["elements"] == 32 and sample["depth"] == 31 and sample["truncated"]
                assert detail["failed"]["element"] == "canvas" and detail["attribute"] == "interaction"
                assert ev("""()=>{
                    const t=createDiscordWiperTrace();
                    const failure=discordWiperDiagnostics.latest().executionDiagnostics.stripFailure;
                    for(let i=0;i<40;i++) t.event('sample');
                    t.event(failure.type,()=>failure);
                    for(let i=0;i<500;i++) t.event('sample');
                    return t.report.events.length===384 && !t.report.events.some(e=>e.structure) &&
                        t.report.stripFailure.structure.attribute==='interaction';
                }""")
            done(f"bounded samples, full rejection and retained failure · recording {record}")

        for parent in ("art", "controls[0].lastElementChild"):
            start()
            effect(parent)
            ev("layer.append(' ')")
            assert ev("sent.at(-1).state==='ended'")
            detail = ev(attempt + ".stripFailure.structure")
            assert detail["previous"] and not detail["formatting"] and detail["failed"]["kind"] == "whitespace"
            done("no formatting inside original image or count")

        start()
        effect("controls[0]")
        ev("layer.append(' ')")
        assert ev("sent.at(-1).suspended")
        ev("layer.className=''")
        assert ev("sent.at(-1).state==='ended'")
        detail = ev(attempt + ".stripFailure.structure")
        assert detail["layerRelation"] == "absent" and detail["acceptedRelation"] == "self"
        assert detail["location"] == "enclosing layer" and detail["failed"]["kind"] == "whitespace"
        done("marker loss cannot leave formatted contents behind")

        start()
        ev("""()=>{const layer=document.createElement('div');layer.className='effect_fixture';
            layer.ariaHidden='true';controls[0].append(layer);layer.append(' ')}""")
        assert ev("sent.at(-1).state==='ended'")
        assert ev(attempt + ".stripFailure.structure.previous===false")
        done("one delivery cannot authorize its own formatting")

        start()
        effect()
        ev("""()=>{const deep=document.createElement('div');
            deep.innerHTML='<span>'.repeat(80)+'<span aria-pressed=true></span>'+'</span>'.repeat(80);
            layer.append(deep)}""")
        assert ev("sent.at(-1).state==='ended'")
        assert ev(attempt + ".stripFailure.structure.comparisonLimited")
        done("early placement rejection bounds optional follow-up")

        # A paint can also finish after the marker is removed. Keep the
        # original image and controls throughout the visibility transition.
        for record in (True, False):
            start(record=record)
            ev("readyReplace(controls[1])")
            hover()
            advance(40)
            ev("art.style.visibility='hidden'")
            page.mouse.move(1, 1)
            advance(120)
            assert ev("sent.at(-1).suspended"), ev("sent.at(-1)")
            ev("art.style.visibility=''")
            advance(49)
            assert ev("sent.at(-1).suspended")
            advance(101)
            assert ev("sent.at(-1).revision===4 && !sent.at(-1).suspended && sent.at(-1).counts.held===1")
            done(f"trailing artwork visibility after a held rebind · recording {record}")

        # Synthetic second paints, independent of the cause of any live mutation.
        third = NORMAL_CHIP.replace("eyes", "laugh").replace("👀", "🤣")
        selected = NORMAL_CHIP + normal + third
        for focused, delay, markup in ((False, 41, unselected(SUPER_CHIP) + selected), (True, 40, selected)):
            outcomes = []
            for record in (True, False):
                start(markup, record, multiple=True)
                ev("focus=>document.hasFocus=()=>focus", focused)
                hover()
                ev("""()=>{
                    window.layer=document.createElement('div');
                    layer.className='effectsWrapper_fixture';
                    controls[0].append(layer);
                    window.queued=consent();
                }""")
                advance(delay)
                ev("""()=>{
                    layer.innerHTML='<span><svg><g><path d="M0 0"/></g></svg></span>';
                    art.style.opacity='0';
                    session.command(queued);
                }""")
                assert ev("sent.at(-1).suspended"), ev("sent.at(-1)")
                advance(35)
                ev("""()=>{
                    layer.firstChild.className='transition_fixture';
                    layer.firstChild.replaceChildren(document.createElement('canvas'));
                    art.style.opacity='';
                }""")
                advance(70)
                ev("layer.firstChild.remove();layer.remove()")
                page.mouse.move(1, 1)
                advance(150)
                ev("session.command(original);session.command(queued)")
                result = ev("sent.at(-1)")
                assert result["state"] == "review" and result["revision"] == 3 and not result["suspended"]
                assert result["counts"]["reactions"] == result["counts"]["messages"] == 6
                assert result["loaded"] == 12 and not result["counts"]["held"]
                if record:
                    events = ev("discordWiperDiagnostics.latest().executionDiagnostics.events")
                    comparisons = [e for e in events if e["type"] == "review strip comparison"]
                    paint = next(e for e in comparisons if e["category"] == "verified decorative presentation")
                    assert paint["elapsedMs"] == delay and paint["phase"] == "mutation"
                    assert paint["mutation"] == "insertion" and paint["documentFocus"] == focused
                    assert paint["area"] == "control contents"
                    assert paint["revision"] == 2 and paint["documentScan"] == 1
                    assert paint["target"] and paint["chip"] and paint["strip"] and paint["row"]
                    assert comparisons[-1]["disposition"] == "verified"
                    assert all(e["row"] == paint["row"] and 0 <= e["elapsedMs"] <= 1000 for e in comparisons)
                    assert "transition_fixture" not in str(events) and "M0 0" not in str(events)
                outcomes.append(result["counts"])
                done(f"nested artwork at {delay} ms · focus {focused}, recording {record}")
            assert outcomes[0] == outcomes[1]

        start(mixed + NORMAL_CHIP.replace("eyes", "laugh").replace("👀", "🤣"), multiple=True)
        assert ev("sent.at(-1).counts.reactions===5 && !requests.length")
        hover()
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        page.mouse.move(1, 1)
        advance(150)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("unselected Super Reaction beside selected normal reactions")

        start(record=False)
        ev("document.hasFocus=()=>false")
        hover()
        assert ev("sent.at(-1).counts.suspended")
        page.mouse.move(1, 1)
        advance(150)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).counts.suspended")
        done("unfocused hover recovers without recording")

        for record in (True, False):
            for markup, variant in ((NORMAL_CHIP, "normal"), (SUPER_CHIP, "super")):
                start(markup, record)
                assert ev("original.keys.length===1 && sent.at(-1).targets[0].variant") == variant
                ev("""()=>{
                    art.classList.add('hideEmoji_fixture');
                    session.command(original);
                    window.queued=consent();
                    session.command(queued);
                }""")
                assert ev("sent.at(-1).suspended && queued.revision>original.revision")
                advance(300)
                ev("art.classList.remove('hideEmoji_fixture')")
                advance(60)
                assert ev("sent.at(-1).suspended")
                ev("art.classList.add('hideEmoji_fixture')")
                advance(140)
                ev("art.classList.remove('hideEmoji_fixture')")
                advance(150)
                ev("session.command(original);session.command(queued)")
                assert ev("""sent.at(-1).state==='review' && !sent.at(-1).suspended &&
                    sent.at(-1).revision>queued.revision && consent().keys[0]===original.keys[0]""")
                assert ev("!!discordWiperDiagnostics.latest()") == record
                done(f"selected {variant}, repeated animation and queued Start · recording {record}")

        start(panel=True, debug=True)
        ui = Panel(page)

        def consent_state():
            return ui.evaluate("""function(){
                const [ack,typed]=this.querySelectorAll('input');
                const start=[...this.querySelectorAll('button')].find(b=>b.textContent==='Start');
                return [ack.checked,typed.value,ack.disabled,typed.disabled,start.disabled];
            }""")

        def fill():
            ui.click("I confirm this is a controlled test conversation and understand these actions are irreversible.")
            ui.click("Type DELETE to confirm")
            page.keyboard.type("DELETE")
            assert consent_state() == [True, "DELETE", False, False, False]

        fill()
        settled = ui.text()
        hover()
        hovered = ui.text()
        assert "Messages:" in hovered and "Reactions:" in hovered
        assert "Status: verifying artwork · Start blocked: animation" in hovered
        assert [line for line in settled.splitlines() if line.startswith(("Messages:", "Reactions:", "Rows:", "Exclusions:"))] == [
            line for line in hovered.splitlines() if line.startswith(("Messages:", "Reactions:", "Rows:", "Exclusions:"))]
        assert consent_state() == [False, "", True, True, True]
        advance(960)
        page.mouse.move(1, 1)
        advance(40)
        assert consent_state() == [False, "", True, True, True]
        assert ev(attempt + ".rows.some(r=>r.recovery?.outcome==='pending')")
        advance(110)
        recovered = ui.text()
        assert "Status: verifying artwork" not in recovered
        assert "Status: settled" in recovered
        assert [line for line in settled.splitlines() if line.startswith(("Messages:", "Reactions:", "Rows:", "Exclusions:"))] == [
            line for line in recovered.splitlines() if line.startswith(("Messages:", "Reactions:", "Rows:", "Exclusions:"))]
        assert consent_state() == [False, "", False, False, True]
        fill()
        ui.click("Close review")
        done("completed panel consent cleared and required again")

        # Repeat panel.py's accepted replacement with an unselected Super
        # Reaction beside the replacement. Hover must use the new comparison.
        start(panel=True, debug=True)
        fill()
        ev("readyReplace(controls[1])")
        rebound = ui.text()
        assert "Reactions:" in rebound and "1 held" in rebound
        assert consent_state() == [False, "", False, False, True]
        hover()
        hovered = ui.text()
        assert "Status: verifying artwork · Start blocked: animation" in hovered, ev(
            "discordWiperDiagnostics.latest().executionDiagnostics.events.slice(-3)")
        assert [line for line in rebound.splitlines() if line.startswith(("Messages:", "Reactions:", "Rows:", "Exclusions:"))] == [
            line for line in hovered.splitlines() if line.startswith(("Messages:", "Reactions:", "Rows:", "Exclusions:"))]
        assert consent_state() == [False, "", True, True, True]
        page.mouse.move(1, 1)
        advance(150)
        recovered = ui.text()
        assert "1 held" in recovered and "Status: settled" in recovered
        assert consent_state() == [False, "", False, False, True]
        ui.click("Close review")
        done("unselected sibling hover after a panel rebind")

        # Replacing one selection must leave the other independently admitted.
        start(mixed + NORMAL_CHIP.replace("eyes", "laugh").replace("👀", "🤣"), panel=True, debug=True)
        ev("readyReplace(controls[1])")
        fill()
        hover()
        assert consent_state() == [False, "", True, True, True]
        page.mouse.move(1, 1)
        advance(150)
        recovered = ui.text()
        assert "1 held" in recovered and "Reactions:" in recovered
        assert consent_state() == [False, "", False, False, True]
        fill()
        ui.click("Close review")
        done("independent selection requires fresh consent after rebound recovery")

        def reviewed(revision, held, reactions, suspended=False, excluded=0):
            result = ev("sent.at(-1)")
            assert result["state"] == "review", result
            counts = result["counts"]
            assert counts["revision"] == result["revision"] == revision
            assert counts["documentScan"] == result["documentScan"]
            assert counts["suspended"] == result["suspended"] == suspended
            assert counts["held"] == sum(t["held"] for t in result["targets"]) == held
            assert counts["reactions"] == reactions == counts["admittedReactions"] + held
            assert counts["excludedReactions"] == excluded == counts["recognized"] - reactions
            assert counts["eligible"] == counts["admitted"] + held == len(result["targets"])
            if result["recording"]:
                attempt = ev("discordWiperDiagnostics.latest().executionDiagnostics")
                assert attempt["review"] == counts
                update = [e for e in attempt["events"] if e["type"] == "review updated"][-1]
                assert {key: update[key] for key in counts} == counts
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            return result["targets"]

        for record in (True, False):
            start(SUPER_CHIP, record)
            ev("""async ()=>{
                const next=await readyReplace(controls[0]);
                window.liveArt=next.querySelector('img');
                session.command(original);
            }""")
            held = reviewed(2, 1, 1)
            assert held[0]["variant"] == "super" and held[0]["key"] == ev("original.keys[0]")
            ev("window.stale=consent();liveArt.classList.add('hideEmoji_fixture');session.command(stale)")
            reviewed(3, 1, 1, True)
            ev("window.queued=consent();session.command(queued);liveArt.classList.remove('hideEmoji_fixture')")
            advance(60)
            reviewed(3, 1, 1, True)
            advance(90)
            ev("session.command(original);session.command(stale);session.command(queued)")
            assert reviewed(4, 1, 1) == held
            ev("scan()")
            advance(1500)
            assert ev("sent.at(-1).state==='review' && sent.at(-1).targets") == held
            ev("session.close();session=createDiscordWiperSession(m=>sent.push(m),()=>{});scan()")
            advance(1500)
            assert ev("sent.at(-1).state==='review' && sent.at(-1).targets") == held
            done(f"replacement stays held through recovery, rescan and reopen · recording {record}")

            start(multiple=True, record=record)
            ev("readyReplace(controls[1])")
            before = reviewed(2, 1, 4)
            ev("window.other=strips[0].querySelector('img');other.classList.add('hideEmoji_fixture')")
            reviewed(3, 1, 4, True)
            ev("other.classList.remove('hideEmoji_fixture')")
            advance(150)
            assert reviewed(4, 1, 4) == before
            # Replace the entire strip twice. Detached controls must cease
            # to matter, and even a same-turn class pulse must be observed.
            for revision in (5, 6):
                ev("""async ()=>{
                    window.old=strips[2];
                    strips[2]=await readyReplace(old);
                }""")
                ev("old.querySelector('img').classList.add('hideEmoji_fixture')")
                assert reviewed(revision, 1, 4) == before
            ev("""()=>{
                const img=strips[2].querySelector('[aria-pressed=true] img');
                img.classList.add('hideEmoji_fixture');
                img.classList.remove('hideEmoji_fixture');
            }""")
            reviewed(7, 1, 4, True)
            advance(150)
            assert reviewed(8, 1, 4) == before
            ev("strips[2].querySelector('[aria-pressed=true] img').classList.add('hideEmoji_fixture')")
            advance(799)
            reviewed(9, 1, 4, True)
            advance(1)
            remaining = reviewed(9, 1, 4, True)
            assert remaining == before
            ev("strips[2].querySelector('[aria-pressed=true] img').classList.remove('hideEmoji_fixture')")
            advance(160)
            assert reviewed(10, 1, 4) == before
            done(f"cross-row recovery, repeated strip replacement and continued hover · recording {record}")

        for restore in (mixed, normal, None):
            start(multiple=restore is None)
            ev("""()=>{
                strips[2].innerHTML='<div class="reaction_fixture reactionInner_fixture reactionMe_fixture">' +
                    '<img class="emoji" src="/assets/emoji.svg" alt="👀" width="16" height="16">' +
                    '<div class="reactionCount_fixture">1</div></div>';
            }""")
            if restore is None:
                reviewed(2, 1, 4)
                ev("strips[0].querySelector('img').classList.add('hideEmoji_fixture')")
                assert ev("sent.at(-1).state==='ended'")
                assert ev("""discordWiperDiagnostics.latest().executionDiagnostics.events.some(
                    e=>e.type==='review invalidated' && e.comparison==='reaction strip conflict')""")
                assert ev("""discordWiperDiagnostics.latest().executionDiagnostics.events.some(
                    e=>e.category==='missing comparison baseline' && e.evidence==='unavailable')""")
                done("another row cannot recover while a reviewed strip lacks controls")
                continue
            assert reviewed(2, 1, 1)[0]["controlState"] == "simplified"
            ev("""async html=>{
                const box=document.createElement('div');
                box.innerHTML=html;
                await Promise.all([...box.querySelectorAll('img')].map(img=>img.decode()));
                strips[2].replaceChildren(...box.childNodes);
            }""", restore)
            if restore == mixed:
                held = reviewed(3, 1, 1)
                ev("strips[2].querySelector('img').classList.add('hideEmoji_fixture')")
                reviewed(4, 1, 1, True)
                ev("strips[2].querySelector('img').classList.remove('hideEmoji_fixture')")
                advance(150)
                assert reviewed(5, 1, 1) == held
                done("simplified gap followed by a complete replacement and hover")
            else:
                assert ev("sent.at(-1).state==='ended'")
                done("simplified gap cannot hide a missing sibling")

        start()
        ev("""()=>{
            const old=strips[2];
            old.replaceWith(old.cloneNode(true));
            old.querySelector('img').classList.add('hideEmoji_fixture');
        }""")
        assert ev("sent.at(-1).state==='ended'")
        done("same-batch animation on the outgoing strip has no verified handoff")

        for label, change in (
            ("identity", "next.querySelector('img').alt='👀'"),
            ("selection", "next.ariaPressed='false'"),
            ("ownership", "next.parentElement.classList.remove('reactionMe_fixture')"),
            ("placement", "strips[2].append(next)"),
            ("ambiguous", "next.parentElement.after(next.parentElement.cloneNode(true))"),
            ("animating", "next.querySelector('img').classList.add('hideEmoji_fixture')"),
            ("sibling selection", """controls[0].ariaPressed='true';
                controls[0].parentElement.classList.add('reactionMe_fixture');
                controls[0].ariaLabel='eyes, 1 super reaction, press to remove your super reaction'"""),
        ):
            start()
            ev("""()=>{
                const next=controls[1].cloneNode(true);
                controls[1].replaceWith(next);
            """ + change + "}")
            assert ev("sent.length===2 && sent.at(-1).state==='ended'"), label
            done("replacement cannot establish a conflicting comparison · " + label)

        start()
        ev("readyReplace(controls[1])")
        hover()
        reviewed(3, 1, 1, True)
        ev("const live=strips[2].querySelector('[aria-pressed=true]');live.replaceWith(live.cloneNode(true))")
        advance(1100)
        assert ev("sent.at(-1).state==='ended'")
        done("another replacement during suspension invalidates the review")

        start(multiple=True)
        hover()
        advance(700)
        ev("strips[0].querySelector('img').classList.add('hideEmoji_fixture')")
        advance(299)
        assert ev("sent.at(-1).suspended")
        advance(1)
        counts = ev("sent.at(-1).counts")
        identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in ev("sent.at(-1).targets")
                      if t["kind"] == "reaction"]
        assert counts["messages"] == 6 and counts["reactions"] == 4 and counts["excludedReactions"] == 0
        assert counts["incompleteReactionRows"] == 0 and counts["recognized"] == 4
        assert ev("sent.at(-1).suspended")
        page.mouse.move(1, 1)
        ev("strips[0].querySelector('img').classList.remove('hideEmoji_fixture')")
        advance(160)
        recovered = ev("sent.at(-1)")
        assert recovered["state"] == "review" and not recovered["suspended"]
        assert recovered["counts"]["reactions"] == 4 and recovered["counts"]["excludedReactions"] == 0
        assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                if t["kind"] == "reaction"] == identities
        done("simultaneous continuous hover keeps recognized counts")

        start(multiple=True)
        hover()
        ev("window.other=strips[0].querySelector('img');other.classList.add('hideEmoji_fixture')")
        advance(300)
        ev("other.classList.remove('hideEmoji_fixture')")
        advance(700)
        counts = ev("sent.at(-1).counts")
        assert counts["reactions"] == 4 and counts["excludedReactions"] == 0
        assert counts["incompleteReactionRows"] == 0 and counts["recognized"] == 4
        assert ev("sent.at(-1).suspended")
        page.mouse.move(1, 1)
        advance(160)
        recovered = ev("sent.at(-1)")
        assert recovered["state"] == "review" and not recovered["suspended"]
        assert recovered["counts"]["reactions"] == 4 and recovered["counts"]["excludedReactions"] == 0
        done("stable sibling row survives continued presentation hover")

        start()
        ev("""()=>{
            art.classList.add('hideEmoji_fixture');
            art.classList.remove('hideEmoji_fixture');
            session.command(original);
        }""")
        assert ev("sent.at(-1).suspended")
        advance(150)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        hover()
        advance(850)
        assert ev("sent.at(-1).suspended")
        advance(50)
        held_counts = ev("sent.at(-1).counts")
        assert held_counts["excludedReactions"] == 0 and held_counts["reactions"] == 1
        assert ev("sent.at(-1).suspended")
        page.mouse.move(1, 1)
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        assert ev("sent.at(-1).counts.reactions===1 && sent.at(-1).counts.excludedReactions===0")
        ev("session.command(original)")
        assert ev("sent.at(-1).state==='review'")
        done("same-batch animation consumes part of the next hover budget")

        start()
        ev("""()=>{
            window.effects=document.createElement('div');
            effects.className='effectsWrapper_fixture';
            effects.append(document.createElement('canvas'));
            controls[0].append(effects);
        }""")
        assert ev("sent.at(-1).suspended")
        ev("effects.remove()")
        advance(150)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        ev("scan()")
        assert ev("""discordWiperDiagnostics.latest().previousAttempts[0].review.revision===3 &&
            sent.at(-1).documentScan===2""")
        done("decorative layer and matching recovery history")

        start(NORMAL_CHIP)
        ev("""()=>{
            controls[0].ariaPressed='false';
            controls[0].parentElement.classList.remove('reactionMe_fixture');
            controls[0].ariaLabel='eyes, 1 reaction, press to react';
        }""")
        assert ev("sent.at(-1).state==='ended'")
        assert ev("""discordWiperDiagnostics.latest().executionDiagnostics.events.some(
            e=>e.type==='reaction verification failed' && e.selection==='deselected')""")
        done("verified deselection is distinct from unavailable evidence")

        for category, change in (
            ("rejected attribute", "art.setAttribute('data-private-fixture','sensitive-fixture')"),
            ("rejected attribute", "controls[0].classList.add('unknown_fixture')"),
            ("rejected child insertion", "controls[0].append(document.createElement('div'))"),
            ("rejected child insertion", "layer.innerHTML='<span tabindex=0></span>'"),
            ("rejected child insertion", "layer.innerHTML='<span>private-fixture</span>'"),
            ("rejected child removal", "controls[0].querySelector('.burstGlow_fixture').remove()"),
            ("enabled state", "controls[0].ariaDisabled='true'"),
            ("selection", "controls[1].ariaPressed='false'"),
            ("ownership", "controls[1].parentElement.classList.remove('reactionMe_fixture')"),
            ("emoji identity write", "art.alt='👍';art.alt='👀'"),
            ("counted label write", "controls[0].ariaLabel=controls[0].ariaLabel.replaceAll('super ','')"),
            ("original control replaced", "controls[1].replaceWith(controls[1].cloneNode(true))"),
            ("control count", "controls[1].parentElement.parentElement.remove()"),
            ("control order", "strips[2].prepend(controls[1].parentElement.parentElement)"),
            ("control placement", "controls[1].parentElement.append(controls[1])"),
            ("strip identity", "strips[2].id+='0'"),
            ("removed monitored ancestor", "strips[2].parentElement.append(strips[2])"),
        ):
            start()
            hover()
            ev("""window.layer=document.createElement('div');layer.className='effectsWrapper_fixture';
                controls[0].append(layer)""")
            advance(40)
            ev("()=>{" + change + "}")
            assert ev("sent.at(-1).state==='ended'"), category
            failure, = ev("""discordWiperDiagnostics.latest().executionDiagnostics.events.filter(
                e=>e.type==='review strip comparison' && e.disposition==='invalidate')""")
            assert failure["elapsedMs"] == 40 and failure["category"] == category, failure
            assert "private-fixture" not in str(failure) and "sensitive-fixture" not in str(failure)
            done("second paint rejection · " + category)

        for label, change in (
            ("ownership", "controls[1].parentElement.classList.remove('reactionMe_fixture')"),
            ("selection", "controls[1].ariaPressed='false'"),
            ("identity", "art.alt='👍'"),
            ("reversed identity", "art.alt='👍';art.alt='👀'"),
            ("reversed ownership", "controls[1].ariaPressed='false';controls[1].ariaPressed='true'"),
            ("moved strip", "const s=strips[2];s.parentElement.append(s)"),
            ("variant", "controls[0].ariaLabel=controls[0].ariaLabel.replaceAll('super ','')"),
            ("duplicate", "strips[2].append(strips[2].lastElementChild.cloneNode(true))"),
            ("replacement", "controls[0].replaceWith(controls[0].cloneNode(true))"),
            ("date", "peers[2].querySelector('time').dateTime='2020-01-01T00:00:00Z'"),
            ("author", "peers[2].querySelector('.username_fixture').textContent='Changed'"),
            ("navigation", "window.dispatchEvent(new Event('popstate'))"),
            ("permission", "document.querySelector('[contenteditable]').contentEditable='false'"),
            ("account", f"document.querySelector('aside a').href='/users/{PEER}'"),
        ):
            start()
            hover()
            ev("()=>{" + change + "}")
            advance(1100)
            assert ev("sent.at(-1).state==='ended'"), label
            done("conflict during suspension · " + label)

            start()
            hover()
            advance(960)
            page.mouse.move(1, 1)
            advance(40)
            assert ev(attempt + ".rows.some(r=>r.recovery?.outcome==='pending')")
            ev("()=>{" + change + "}")
            advance(200)
            assert ev("sent.at(-1).state==='ended'"), label
            assert ev(attempt + ".rows.some(r=>r.recovery?.outcome==='invalidated' && !r.recovery.matched)")
            done("conflict between settled readings · " + label)

        start()
        hover()
        ev("session.close()")
        advance(1200)
        assert ev("sent.length===2 && sent.at(-1).suspended")
        done("close cancels recovery")

        start()
        hover()
        page.mouse.move(1, 1)
        ev("scan()")
        advance(1200)
        assert ev("sent.at(-1).documentScan===2 && !sent.at(-1).suspended && sent.length===3")
        done("rescan cancels recovery")

        def deep_svg(extra=""):
            paths = "".join('<path d="M0 0" fill="none" fill-opacity="1"/>' for _ in range(30))
            return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
                    'width="24" height="24" viewBox="0 0 24 24" preserveAspectRatio="xMidYMid meet"'
                    + extra + "><defs><linearGradient id=\"paint\"><stop offset=\"0\" stop-color=\"#fff\"/>"
                    "</linearGradient><mask id=\"fade\"><rect width=\"24\" height=\"24\" fill=\"white\"/></mask>"
                    "</defs><g><g><g>" + paths + "<circle cx=\"2\" cy=\"2\" r=\"1\"/></g></g></g></svg>")

        def nested_effect():
            ev("""()=>{
                window.layer=document.createElement('div');
                layer.className='effectsWrapper_fixture';
                layer.setAttribute('aria-hidden','true');
                art.parentElement.append(layer);
            }""")
            ev("""()=>{
                window.shell=document.createElement('span');
                window.nested=document.createElement('div');
                nested.className='effect_fixture';
                nested.setAttribute('aria-hidden','true');
                shell.append(nested);
                layer.append(shell);
            }""")

        # Recorded 41 ms focused and 47 ms unfocused sequences: accepted outer
        # effect, nested wrapper, then a delayed complex SVG.
        selected = NORMAL_CHIP + normal + NORMAL_CHIP.replace("eyes", "laugh").replace("👀", "🤣")
        for focused, delay, markup in (
            (False, 47, unselected(SUPER_CHIP) + selected),
            (True, 41, selected),
        ):
            for record in (True, False):
                start(markup, record, multiple=True)
                ev("focus=>document.hasFocus=()=>focus", focused)
                nested_effect()
                advance(delay)
                ev("html=>nested.innerHTML=html", deep_svg())
                assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended"), ev("sent.at(-1)")
                if record:
                    events = ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                    paint = next(e for e in events if e.get("mutation") == "insertion" and
                                 e["structure"]["added"] and e["structure"]["added"][0]["element"] == "vector")
                    detail = paint["structure"]
                    sample = detail["added"][0]
                    assert paint["elapsedMs"] == delay and paint["documentFocus"] == focused
                    assert paint["area"] == "control contents" and paint["disposition"] == "continue checking"
                    assert paint["category"] == "verified decorative presentation"
                    assert detail["previous"] and detail["nested"] and detail["formatting"]
                    assert detail["verifiedLayer"] and detail["effect"] == "nested" and detail["content"] == "presentation"
                    assert detail["layerRelation"] == "self"
                    assert detail["wrapper"] == "descendant" and detail["artwork"] == "outside"
                    assert sample["depth"] == 4 and sample["visited"] == sample["elements"] == 32 and sample["truncated"]
                    assert "focusable" not in str(events) and "xlink" not in str(events)
                    assert "linearGradient" not in str(events) and "circle" not in str(events)
                else:
                    assert not ev("discordWiperDiagnostics.latest()")
                ev("nested.replaceChildren();shell.remove();layer.remove()")
                advance(160)
                result = ev("sent.at(-1)")
                assert result["state"] == "review" and not result["suspended"]
                assert result["counts"]["messages"] == 6 and result["counts"]["reactions"] == 6
                identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in result["targets"]
                              if t["kind"] == "reaction"]
                assert len(identities) == 6
                done(f"nested presentation SVG at {delay} ms · focus {focused}, recording {record}")

        start()
        nested_effect()
        advance(47)
        ev("html=>nested.innerHTML=html", deep_svg(' overflow="visible"'))
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("rendering attribute on nested SVG remains presentation")

        start()
        nested_effect()
        advance(41)
        ev("html=>nested.innerHTML=html", deep_svg())
        ev("""()=>{
            const path=nested.querySelector('path');
            path.setAttribute('clip-path','url(#SecretAttribute)');
        }""")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        ev("""()=>{
            const path=nested.querySelector('path');
            path.setAttribute('clip-path','inset(0)');
        }""")
        assert ev("sent.at(-1).state==='ended'")
        assert ev(attempt + ".stripFailure.structure.attribute") == "resource"
        done("local paint-server write stays presentation and external resource write invalidates")

        start()
        nested_effect()
        advance(20)
        ev("html=>nested.innerHTML=html", deep_svg())
        ev("""()=>{
            const deep=document.createElement('div');
            deep.innerHTML='<span>'.repeat(40)+'<span tabindex=0></span>'+'</span>'.repeat(40);
            nested.append(deep);
        }""")
        assert ev("sent.at(-1).state==='ended'")
        detail = ev(attempt + ".stripFailure.structure")
        assert detail["attribute"] == "interaction" and detail["failed"]["element"] == "wrapper"
        done("unsafe descendant beyond the sampling limit still invalidates")

        start()
        nested_effect()
        advance(12)
        ev("html=>nested.innerHTML=html", deep_svg())
        ev("html=>{nested.replaceChildren(); nested.innerHTML=html}", deep_svg())
        assert ev("sent.at(-1).suspended")
        ev("nested.remove(); shell.remove(); layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("repeated nested presentation animation recovers")

        start()
        ev("document.hasFocus=()=>false")
        ev("window.dispatchEvent(new Event('blur'))")
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("focus loss alone does not invalidate review")

        start()
        hover()
        ev("document.hasFocus=()=>false")
        ev("window.dispatchEvent(new Event('blur'))")
        nested_effect()
        advance(47)
        ev("html=>nested.innerHTML=html", deep_svg())
        assert ev("sent.at(-1).suspended")
        ev("document.hasFocus=()=>true")
        ev("window.dispatchEvent(new Event('focus'))")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("focus loss and restoration during nested animation")

        start(unselected(SUPER_CHIP) + selected, multiple=True)
        hover()
        nested_effect()
        advance(8)
        ev("html=>nested.innerHTML=html", deep_svg())
        x, y = ev("""()=>{const r=controls[1].querySelector('img').getBoundingClientRect();return [r.x+5,r.y+5]}""")
        page.mouse.move(x, y)
        advance(20)
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        assert ev("sent.at(-1).state==='review' && sent.at(-1).counts.reactions===6")
        done("moving between reactions during nested presentation")

        start()
        ev("""()=>{
            const layer=document.createElement('div');
            layer.className='effectsWrapper_fixture';
            layer.setAttribute('aria-hidden','true');
            art.parentElement.append(layer);
        }""")
        assert ev("sent.at(-1).suspended")
        done("existing effect markup at review remains monitored")

        start()
        nested_effect()
        advance(41)
        ev("html=>nested.innerHTML=html", deep_svg(' focusable="false"'))
        assert ev("sent.at(-1).state==='ended'")
        detail = ev(attempt + ".stripFailure.structure")
        assert detail["rule"] == "unsupported attribute" and detail["attribute"] == "interaction"
        assert detail["failed"]["element"] == "vector" and detail["location"] == "root"
        done("interaction attribute on nested SVG remains rejected")

        for record in (True, False):
            start(unselected(SUPER_CHIP) + selected, record, multiple=True)
            first = ev("sent.at(-1)")
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                          if t["kind"] == "reaction"]
            assert first["counts"]["recognized"] == 6 and len(identities) == 6
            if record:
                monitoring = ev(attempt + ".events.filter(e=>e.type==='reaction monitoring')")
                assert monitoring[-1]["recognized"] == 6 and monitoring[-1]["reactions"] == 6
                assert monitoring[-1]["existingEffects"] == 0
            nested_effect()
            advance(47)
            ev("html=>nested.innerHTML=html", deep_svg())
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            recovered = ev("sent.at(-1)")
            assert recovered["state"] == "review" and not recovered["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                    if t["kind"] == "reaction"] == identities
            nested_effect()
            advance(41)
            ev("html=>nested.innerHTML=html", deep_svg())
            ev("nested.insertAdjacentHTML('beforeend','<span tabindex=0></span>')")
            assert ev("sent.at(-1).state==='ended'")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            ev("scan()")
            second = ev("sent.at(-1)")
            assert second["documentScan"] == 2 and second["state"] == "review"
            assert second["counts"]["recognized"] == 6 and second["counts"]["reactions"] == 6
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in second["targets"]
                    if t["kind"] == "reaction"] == identities
            hover()
            assert ev("sent.at(-1).suspended")
            page.mouse.move(1, 1)
            advance(150)
            hover()
            assert ev("sent.at(-1).suspended")
            page.mouse.move(1, 1)
            advance(150)
            ev("document.hasFocus=()=>false")
            ev("window.dispatchEvent(new Event('blur'))")
            assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
            ev("document.hasFocus=()=>true")
            ev("window.dispatchEvent(new Event('focus'))")
            final = ev("sent.at(-1)")
            assert final["state"] == "review" and final["counts"]["recognized"] == 6
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in final["targets"]
                    if t["kind"] == "reaction"] == identities
            if record:
                report = ev("discordWiperDiagnostics.latest()")
                scans = [a["documentScan"] for a in report["previousAttempts"]] + [
                    report["executionDiagnostics"]["documentScan"]]
                assert scans == [1, 2]
                monitoring = ev(attempt + ".events.filter(e=>e.type==='reaction monitoring')")
                assert monitoring[-1]["documentScan"] == 2 and monitoring[-1]["recognized"] == 6
                assert report["previousAttempts"][0]["failed"]
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            done(f"continuous scan, nested recovery, failure, rescan, hover and focus · recording {record}")

        start(selected, multiple=True)
        first = ev("sent.at(-1)")
        identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                      if t["kind"] == "reaction"]
        nested_effect()
        ev("html=>nested.innerHTML=html", deep_svg())
        ev("scan()")
        advance(1200)
        excluded = ev("sent.at(-1)")
        assert excluded["documentScan"] == 2 and excluded["state"] == "review"
        assert excluded["counts"]["recognized"] == 3 and excluded["counts"]["reactions"] == 3
        remaining = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in excluded["targets"]
                     if t["kind"] == "reaction"]
        assert remaining == identities[:3]
        report = ev("discordWiperDiagnostics.latest()")
        failure = [e for e in report["executionDiagnostics"]["events"] if e["type"] == "reaction excluded"][-1]
        assert failure["existingEffect"] and failure["animating"] and failure["decorativeSvg"]
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        ev("scan()")
        advance(1400)
        restored = ev("sent.at(-1)")
        assert restored["documentScan"] == 3 and restored["state"] == "review"
        assert restored["counts"]["recognized"] == 6 and restored["counts"]["reactions"] == 6
        assert [(t["id"], t["emoji"], t["variant"]) for t in restored["targets"]
                if t["kind"] == "reaction"] == [(i, e, v) for i, e, v, _ in identities]
        monitoring = ev(attempt + ".events.filter(e=>e.type==='reaction monitoring')")
        assert monitoring[-1]["documentScan"] == 3 and monitoring[-1]["recognized"] == 6
        done("rescan with existing nested effect markup then cleanup restores monitoring")

        complex_svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" overflow="visible">'
            '<defs><linearGradient id="g1"><stop offset="0" stop-color="#fff" stop-opacity="1"/></linearGradient>'
            '<mask id="m1"><rect width="24" height="24" fill="url(#g1)"/></mask>'
            '<clipPath id="c1"><circle cx="12" cy="12" r="10"/></clipPath></defs>'
            '<g mask="url(#m1)" clip-path="url(#c1)" filter="url(#g1)">'
            '<ellipse cx="8" cy="8" rx="4" ry="3"/><polygon points="1,1 2,2 3,1"/>'
            '<animate attributeName="opacity" values="1;0.4;1" dur="0.2s"/>'
            '<unknownPresentation data-fixture-paint="1"/>'
            '</g></svg>'
        )

        # Owner sequence: accepted outer effect, nested wrapper, delayed complex SVG,
        # focused hover. The previous closed element set rejected this paint.
        for record in (True, False):
            start(unselected(SUPER_CHIP) + selected, record, multiple=True)
            first = ev("sent.at(-1)")
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                          if t["kind"] == "reaction"]
            assert first["counts"]["recognized"] == 6 and first["loaded"] == 12 and not first["counts"]["held"]
            hover()
            nested_effect()
            advance(13)
            ev("html=>nested.innerHTML=html", deep_svg())
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended"), ev("sent.at(-1)")
            if record:
                events = ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                paint = next(e for e in events if e.get("mutation") == "insertion" and
                             e["structure"]["added"] and e["structure"]["added"][0]["element"] == "vector")
                detail = paint["structure"]
                sample = detail["added"][0]
                assert paint["elapsedMs"] == 13 and paint["documentFocus"]
                assert paint["category"] == "verified decorative presentation"
                assert paint["disposition"] == "continue checking" and paint["evidence"] == "presentation"
                assert detail["previous"] and detail["verifiedLayer"] and detail["nested"]
                assert detail["effect"] == "nested" and detail["content"] == "presentation"
                assert sample["element"] == "vector" and sample["depth"] == 4
                assert sample["visited"] == sample["elements"] == 32 and sample["truncated"]
                assert "linearGradient" not in str(events) and "circle" not in str(events)
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            ev("nested.querySelector('g').setAttribute('opacity','0.6')")
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            recovered = ev("sent.at(-1)")
            assert recovered["state"] == "review" and not recovered["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                    if t["kind"] == "reaction"] == identities
            done(f"owner nested complex SVG hover remains valid · recording {record}")

        for markup, label in (
            (NORMAL_CHIP, "selected normal Unicode"),
            (unselected(NORMAL_CHIP) + SUPER_CHIP, "unselected normal Unicode"),
            (SUPER_CHIP, "selected Super Reaction"),
            (unselected(SUPER_CHIP) + NORMAL_CHIP, "unselected Super Reaction"),
        ):
            start(markup)
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in ev("sent.at(-1).targets")
                          if t["kind"] == "reaction"]
            nested_effect()
            advance(16)
            ev("html=>nested.innerHTML=html", complex_svg)
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
            nested_effect_cleanup = "nested.replaceChildren();shell.remove();layer.remove()"
            ev(nested_effect_cleanup)
            advance(160)
            assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
            nested_effect()
            advance(12)
            ev("html=>nested.innerHTML=html", complex_svg)
            assert ev("sent.at(-1).suspended")
            ev(nested_effect_cleanup)
            advance(160)
            result = ev("sent.at(-1)")
            assert result["state"] == "review" and not result["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in result["targets"]
                    if t["kind"] == "reaction"] == identities
            done("repeated complex animation · " + label)

        custom = (NORMAL_CHIP.replace('data-name="👀"', 'data-id="100000000000000017"')
                  .replace("eyes", "PrivateEmoji").replace("👀", "PrivateEmoji")
                  .replace("/assets/emoji.svg", "https://cdn.discordapp.com/emojis/100000000000000017.png"))
        start(custom)
        custom_targets = [t for t in ev("sent.at(-1).targets") if t["kind"] == "reaction"]
        assert custom_targets and custom_targets[0]["emoji"].startswith("custom/")
        nested_effect()
        advance(12)
        ev("html=>nested.innerHTML=html", complex_svg)
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        recovered = [t for t in ev("sent.at(-1).targets") if t["kind"] == "reaction"]
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered] == [
            (t["id"], t["emoji"], t["variant"], t["held"]) for t in custom_targets]
        done("custom emoji complex animation remains valid")

        for change, content in (
            ("nested.insertAdjacentHTML('beforeend','<button></button>')", "interactive"),
            ("nested.insertAdjacentHTML('beforeend','<svg><foreignObject><span></span></foreignObject></svg>')", "resource"),
            ("nested.insertAdjacentText('beforeend','PrivateMessageBody')", "rejected presentation"),
            ("nested.querySelector('svg').setAttribute('data-owner-id','SecretAttribute')", "ownership"),
            ("nested.querySelector('svg').setAttribute('data-name','SecretAttribute')", "identity"),
        ):
            start()
            nested_effect()
            advance(10)
            ev("html=>nested.innerHTML=html", complex_svg)
            assert ev("sent.at(-1).suspended")
            ev("()=>{" + change + "}")
            assert ev("sent.at(-1).state==='ended'"), change
            detail = ev(attempt + ".stripFailure.structure")
            assert detail["verifiedLayer"] and detail["effect"] == "nested"
            assert detail["content"] == content, detail
            assert "SecretAttribute" not in str(detail) and "PrivateMessageBody" not in str(detail)
            done("verified layer still rejects " + content)

        start()
        ev("document.hasFocus=()=>false")
        ev("window.dispatchEvent(new Event('blur'))")
        nested_effect()
        advance(14)
        ev("html=>nested.innerHTML=html", complex_svg)
        assert ev("sent.at(-1).suspended")
        ev("document.hasFocus=()=>true")
        ev("window.dispatchEvent(new Event('focus'))")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("focus loss and restoration during complex animation")

        start(selected, multiple=True)
        first = ev("sent.at(-1)")
        identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                      if t["kind"] == "reaction"]
        hover()
        nested_effect()
        advance(9)
        ev("html=>nested.innerHTML=html", complex_svg)
        assert ev("sent.at(-1).suspended")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        recovered = ev("sent.at(-1)")
        assert recovered["state"] == "review" and not recovered["suspended"]
        assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                if t["kind"] == "reaction"] == identities
        ev("scan()")
        advance(200)
        second = ev("sent.at(-1)")
        assert second["documentScan"] == 2 and second["state"] == "review"
        assert second["counts"]["recognized"] == 6 and second["counts"]["reactions"] == 6
        assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in second["targets"]
                if t["kind"] == "reaction"] == identities
        hover()
        nested_effect()
        advance(11)
        ev("html=>nested.innerHTML=html", complex_svg)
        assert ev("sent.at(-1).suspended")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        final = ev("sent.at(-1)")
        assert final["state"] == "review" and final["counts"]["recognized"] == 6
        assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in final["targets"]
                if t["kind"] == "reaction"] == identities
        done("first scan, complex hover, Scan again and continued hover")

        start()
        ev("""html=>{
            window.layer=document.createElement('div');
            layer.className='effectsWrapper_fixture';
            layer.setAttribute('aria-hidden','true');
            layer.innerHTML=html;
            art.parentElement.append(layer);
        }""", complex_svg)
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        if ev("discordWiperDiagnostics.latest()"):
            paint = next(e for e in ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                         if e.get("mutation") == "insertion")
            assert paint["structure"]["previous"] is False
            assert paint["structure"]["content"] == "unverified presentation"
            assert paint["category"] == "decorative layer"
        ev("layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("unverified effect still requires structural verification before acceptance")

        start()
        nested_effect()
        advance(15)
        ev("html=>nested.innerHTML=html", complex_svg)
        ev("nested.querySelector('unknownPresentation').setAttribute('opacity','0.5')")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        done("unknown presentation write inside verified layer stays accepted")

        def fragment_svg(reference='href="#spark"', extra=""):
            paths = "".join('<path d="M0 0" fill="none" fill-opacity="1"/>' for _ in range(30))
            return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
                    'width="24" height="24" viewBox="0 0 24 24"' + extra + ">"
                    '<defs><symbol id="spark"><circle cx="2" cy="2" r="1"/></symbol>'
                    '<g id="tile"><rect width="4" height="4"/></g></defs>'
                    "<g><g><g>" + paths + "<use " + reference + "/>"
                    '<image href="#tile" width="4" height="4"/></g></g></g></svg>')

        # Owner sequence after Test 33: accepted outer effect, nested wrapper,
        # delayed SVG containing a local <use>, focused hover.
        for record in (True, False):
            start(unselected(SUPER_CHIP) + selected, record, multiple=True)
            first = ev("sent.at(-1)")
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                          if t["kind"] == "reaction"]
            assert first["counts"]["recognized"] == 6 and first["loaded"] == 12 and not first["counts"]["held"]
            hover()
            nested_effect()
            advance(53)
            ev("html=>nested.innerHTML=html", fragment_svg())
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended"), ev("sent.at(-1)")
            if record:
                events = ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                paint = next(e for e in events if e.get("mutation") == "insertion" and
                             e["structure"]["added"] and e["structure"]["added"][0]["element"] == "vector")
                detail = paint["structure"]
                sample = detail["added"][0]
                assert paint["elapsedMs"] == 53 and paint["documentFocus"]
                assert paint["area"] == "control contents" and paint["phase"] == "mutation"
                assert paint["category"] == "verified decorative presentation"
                assert paint["disposition"] == "continue checking" and paint["evidence"] == "presentation"
                assert detail["previous"] and detail["verifiedLayer"] and detail["nested"]
                assert detail["effect"] == "nested" and detail["content"] == "local fragment"
                assert sample["element"] == "vector" and sample["depth"] == 4
                assert sample["visited"] == sample["elements"] == 32 and sample["truncated"]
                blob = str(events)
                assert "#spark" not in blob and "xlink" not in blob and "https://" not in blob
                assert "<use" not in blob and "<image" not in blob
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            recovered = ev("sent.at(-1)")
            assert recovered["state"] == "review" and not recovered["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                    if t["kind"] == "reaction"] == identities
            done(f"owner local fragment hover remains valid · recording {record}")

        for reference, label in (
            ('href="#spark"', "local href use"),
            ('xlink:href="#spark"', "local xlink href use"),
            ('href="#spark" xlink:href="#spark"', "equivalent local href and xlink"),
        ):
            start()
            nested_effect()
            advance(12)
            ev("html=>nested.innerHTML=html", fragment_svg(reference))
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended"), label
            if ev("discordWiperDiagnostics.latest()"):
                paint = next(e for e in ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                             if e.get("mutation") == "insertion" and e["structure"].get("content") == "local fragment")
                assert paint["structure"]["verifiedLayer"]
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
            done("verified layer accepts " + label)

        start()
        nested_effect()
        advance(10)
        ev("""()=>{
            nested.innerHTML='<svg xmlns="http://www.w3.org/2000/svg"><defs><g id="tile">' +
                '<rect width="4" height="4"/></g></defs><image href="#tile" width="4" height="4"/></svg>';
        }""")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        assert ev(attempt + ".events.filter(e=>e.type==='review strip comparison').at(-1).structure.content") == "local fragment"
        done("local fragment image accepted inside verified decorative layer")

        start()
        nested_effect()
        advance(11)
        ev("html=>nested.innerHTML=html", fragment_svg())
        ev("nested.querySelector('use').setAttribute('href','#tile')")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        assert ev(attempt + ".events.filter(e=>e.type==='review strip comparison').at(-1).structure.content") == "local fragment"
        ev("""()=>{
            nested.querySelector('use').setAttributeNS('http://www.w3.org/1999/xlink','href','#spark');
        }""")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        done("local fragment writes inside verified layer stay accepted")

        for markup, content, rule in (
            ('<svg><use href="javascript:SecretUrl"/></svg>', "external resource", "resource element"),
            ('<svg><image href="file:///SecretUrl.invalid/paint.png"/></svg>', "external resource", "resource element"),
            ("<svg><foreignObject><span></span></foreignObject></svg>", "resource", "resource element"),
            ("<button></button>", "interactive", "interactive element"),
            ("<span>PrivateMessageBody</span>", "rejected presentation", "non-element"),
            ('<svg data-owner-id="SecretAttribute"><use href="#spark"/></svg>', "ownership", "unsupported attribute"),
            ('<svg data-name="SecretAttribute"><image href="#tile"/></svg>', "identity", "unsupported attribute"),
        ):
            start()
            nested_effect()
            advance(10)
            ev("html=>nested.innerHTML=html", fragment_svg())
            assert ev("sent.at(-1).suspended")
            ev("html=>nested.insertAdjacentHTML('beforeend', html)", markup)
            assert ev("sent.at(-1).state==='ended'"), markup
            detail = ev(attempt + ".stripFailure.structure")
            assert detail["verifiedLayer"] and detail["effect"] == "nested"
            assert detail["content"] == content and detail["rule"] == rule, detail
            blob = str(detail)
            assert "SecretUrl" not in blob and "SecretAttribute" not in blob
            assert "PrivateMessageBody" not in blob and "https://" not in blob
            assert "#spark" not in blob and "/assets/" not in blob
            done("verified layer still rejects " + content + " · " + rule)

        start()
        nested_effect()
        advance(10)
        ev("html=>nested.innerHTML=html", fragment_svg())
        ev("nested.querySelector('use').setAttribute('href','javascript:SecretUrl')")
        assert ev("sent.at(-1).state==='ended'")
        detail = ev(attempt + ".stripFailure.structure")
        assert detail["verifiedLayer"] and "javascript:" not in str(detail) and "SecretUrl" not in str(detail)
        done("scripted fragment write invalidates a previously local reference")

        for markup, label in (
            (NORMAL_CHIP, "selected normal Unicode"),
            (unselected(NORMAL_CHIP) + SUPER_CHIP, "unselected normal Unicode"),
            (SUPER_CHIP, "selected Super Reaction"),
            (unselected(SUPER_CHIP) + NORMAL_CHIP, "unselected Super Reaction"),
        ):
            start(markup)
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in ev("sent.at(-1).targets")
                          if t["kind"] == "reaction"]
            nested_effect()
            advance(16)
            ev("html=>nested.innerHTML=html", fragment_svg())
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
            nested_effect()
            advance(12)
            ev("html=>nested.innerHTML=html", fragment_svg('xlink:href="#spark"'))
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            result = ev("sent.at(-1)")
            assert result["state"] == "review" and not result["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in result["targets"]
                    if t["kind"] == "reaction"] == identities
            done("repeated local fragment animation · " + label)

        start(custom)
        custom_targets = [t for t in ev("sent.at(-1).targets") if t["kind"] == "reaction"]
        assert custom_targets and custom_targets[0]["emoji"].startswith("custom/")
        nested_effect()
        advance(12)
        ev("html=>nested.innerHTML=html", fragment_svg())
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        recovered = [t for t in ev("sent.at(-1).targets") if t["kind"] == "reaction"]
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered] == [
            (t["id"], t["emoji"], t["variant"], t["held"]) for t in custom_targets]
        done("custom emoji local fragment animation remains valid")

        start()
        ev("document.hasFocus=()=>false")
        ev("window.dispatchEvent(new Event('blur'))")
        nested_effect()
        advance(14)
        ev("html=>nested.innerHTML=html", fragment_svg())
        assert ev("sent.at(-1).suspended")
        ev("document.hasFocus=()=>true")
        ev("window.dispatchEvent(new Event('focus'))")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("focus loss and restoration during local fragment animation")

        for record in (True, False):
            start(selected, record, multiple=True)
            first = ev("sent.at(-1)")
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                          if t["kind"] == "reaction"]
            hover()
            nested_effect()
            advance(9)
            ev("html=>nested.innerHTML=html", fragment_svg())
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            recovered = ev("sent.at(-1)")
            assert recovered["state"] == "review" and not recovered["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                    if t["kind"] == "reaction"] == identities
            ev("scan()")
            advance(200)
            second = ev("sent.at(-1)")
            assert second["documentScan"] == 2 and second["state"] == "review"
            assert second["counts"]["recognized"] == 6 and second["counts"]["reactions"] == 6
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in second["targets"]
                    if t["kind"] == "reaction"] == identities
            hover()
            nested_effect()
            advance(11)
            ev("html=>nested.innerHTML=html", fragment_svg())
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            hover()
            assert ev("sent.at(-1).suspended")
            page.mouse.move(1, 1)
            advance(160)
            final = ev("sent.at(-1)")
            assert final["state"] == "review" and final["counts"]["recognized"] == 6
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in final["targets"]
                    if t["kind"] == "reaction"] == identities
            if record:
                report = ev("discordWiperDiagnostics.latest()")
                scans = [a["documentScan"] for a in report["previousAttempts"]] + [
                    report["executionDiagnostics"]["documentScan"]]
                assert scans == [1, 2]
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            done(f"first scan, local fragment hover, Scan again and continued hover · recording {record}")

        start()
        ev("""html=>{
            window.layer=document.createElement('div');
            layer.className='effectsWrapper_fixture';
            layer.setAttribute('aria-hidden','true');
            layer.innerHTML=html;
            art.parentElement.append(layer);
        }""", fragment_svg())
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        if ev("discordWiperDiagnostics.latest()"):
            paint = next(e for e in ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                         if e.get("mutation") == "insertion")
            assert paint["structure"]["previous"] is False
            assert paint["structure"]["content"] == "local fragment"
            assert paint["category"] == "decorative layer"
        ev("layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("unverified effect with a local fragment still requires structural verification")

        start()
        ev("""()=>{
            window.layer=document.createElement('div');
            layer.className='effectsWrapper_fixture';
            layer.setAttribute('aria-hidden','true');
            layer.innerHTML='<svg><use href="https://SecretUrl.invalid/sprite.svg#spark"/></svg>';
            art.parentElement.append(layer);
        }""")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        if ev("discordWiperDiagnostics.latest()"):
            paint = next(e for e in ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                         if e.get("mutation") == "insertion")
            assert paint["structure"]["previous"] is False
            assert paint["structure"]["content"] == "presentation reference"
            assert "https://" not in str(paint) and "SecretUrl" not in str(paint)
        ev("layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("unverified effect with a presentation URL still requires structural verification")

        start()
        ev("""()=>{
            window.layer=document.createElement('div');
            layer.className='effectsWrapper_fixture';
            layer.setAttribute('aria-hidden','true');
            layer.innerHTML='<svg><use href="javascript:SecretUrl"/></svg>';
            art.parentElement.append(layer);
        }""")
        assert ev("sent.at(-1).state==='ended'")
        detail = ev(attempt + ".stripFailure.structure")
        assert detail["previous"] is False and detail["content"] == "external resource"
        assert detail.get("referenceShape") == "other-scheme"
        assert "javascript:" not in str(detail) and "SecretUrl" not in str(detail)
        done("unverified effect still rejects an unsafe fragment scheme")

        def presentation_svg(reference='href="/assets/sprite.svg#spark"', extra=""):
            paths = "".join('<path d="M0 0" fill="none" fill-opacity="1"/>' for _ in range(30))
            return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
                    'width="24" height="24" viewBox="0 0 24 24"' + extra + ">"
                    '<defs><symbol id="spark"><circle cx="2" cy="2" r="1"/></symbol>'
                    '<g id="tile"><rect width="4" height="4"/></g></defs>'
                    "<g><g><g>" + paths + "<use " + reference + "/>"
                    '<image href="/assets/paint.png" width="4" height="4"/></g></g></g></svg>')

        # Owner sequence after Test 34: accepted outer effect, nested wrapper,
        # delayed SVG containing a vector reference classified as external.
        for record in (True, False):
            start(unselected(SUPER_CHIP) + selected, record, multiple=True)
            first = ev("sent.at(-1)")
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                          if t["kind"] == "reaction"]
            assert first["counts"]["recognized"] == 6 and first["loaded"] == 12 and not first["counts"]["held"]
            hover()
            nested_effect()
            advance(72)
            ev("html=>nested.innerHTML=html", presentation_svg())
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended"), ev("sent.at(-1)")
            if record:
                events = ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                paint = next(e for e in events if e.get("mutation") == "insertion" and
                             e["structure"]["added"] and e["structure"]["added"][0]["element"] == "vector")
                detail = paint["structure"]
                sample = detail["added"][0]
                assert paint["elapsedMs"] == 72 and paint["documentFocus"]
                assert paint["area"] == "control contents" and paint["phase"] == "mutation"
                assert paint["category"] == "verified decorative presentation"
                assert paint["disposition"] == "continue checking" and paint["evidence"] == "presentation"
                assert detail["previous"] and detail["verifiedLayer"] and detail["nested"]
                assert detail["effect"] == "nested" and detail["content"] == "presentation reference"
                assert sample["element"] == "vector" and sample["depth"] == 4
                assert sample["visited"] == sample["elements"] == 32 and sample["truncated"]
                blob = str(events)
                assert "/assets/" not in blob and "sprite.svg" not in blob and "https://" not in blob
                assert "<use" not in blob and "<image" not in blob and "xlink" not in blob
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            recovered = ev("sent.at(-1)")
            assert recovered["state"] == "review" and not recovered["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                    if t["kind"] == "reaction"] == identities
            done(f"owner presentation reference hover remains valid · recording {record}")

        for reference, label in (
            ('href="#spark"', "local href use"),
            ('href="/assets/sprite.svg#spark"', "absolute path use"),
            ('href="sprite.svg#spark"', "relative path use"),
            ('href="https://SecretUrl.invalid/sprite.svg#spark"', "https use"),
            ('xlink:href="/assets/sprite.svg#spark"', "path xlink href use"),
            ('href="/assets/sprite.svg#spark" xlink:href="/assets/sprite.svg#spark"',
             "equivalent path href and xlink"),
        ):
            start()
            nested_effect()
            advance(12)
            ev("html=>nested.innerHTML=html", presentation_svg(reference))
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended"), label
            if ev("discordWiperDiagnostics.latest()"):
                expected = "local fragment" if reference == 'href="#spark"' else "presentation reference"
                paint = next(e for e in ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                             if e.get("mutation") == "insertion" and e["structure"].get("content") == expected)
                assert paint["structure"]["verifiedLayer"]
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
            done("verified layer accepts " + label)

        start()
        nested_effect()
        advance(10)
        ev("""()=>{
            nested.innerHTML='<svg xmlns="http://www.w3.org/2000/svg"><image href="/assets/paint.png" ' +
                'width="4" height="4"/></svg>';
        }""")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        assert ev(attempt + ".events.filter(e=>e.type==='review strip comparison').at(-1).structure.content") == (
            "presentation reference")
        done("presentation image accepted inside verified decorative layer")

        start()
        nested_effect()
        advance(11)
        ev("html=>nested.innerHTML=html", presentation_svg())
        ev("nested.querySelector('use').setAttribute('href','https://SecretUrl.invalid/sprite.svg#spark')")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        assert ev(attempt + ".events.filter(e=>e.type==='review strip comparison').at(-1).structure.content") == (
            "presentation reference")
        ev("""()=>{
            nested.querySelector('use').setAttributeNS('http://www.w3.org/1999/xlink','href','/assets/sprite.svg#spark');
        }""")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        done("presentation reference writes inside verified layer stay accepted")

        for markup, content, rule in (
            ('<svg><use href="javascript:SecretUrl"/></svg>', "external resource", "resource element"),
            ('<svg><image href="file:///SecretUrl.invalid/paint.png"/></svg>', "external resource", "resource element"),
            ('<svg><use href="vbscript:SecretUrl"/></svg>', "external resource", "resource element"),
            ('<svg><image href="about:blank"/></svg>', "external resource", "resource element"),
            ("<svg><foreignObject><span></span></foreignObject></svg>", "resource", "resource element"),
            ("<button></button>", "interactive", "interactive element"),
            ("<span>PrivateMessageBody</span>", "rejected presentation", "non-element"),
            ('<svg data-owner-id="SecretAttribute"><use href="/assets/sprite.svg#spark"/></svg>',
             "ownership", "unsupported attribute"),
            ('<svg data-name="SecretAttribute"><image href="/assets/paint.png"/></svg>',
             "identity", "unsupported attribute"),
            ('<svg aria-pressed="true"><use href="/assets/sprite.svg#spark"/></svg>',
             "identity", "unsupported attribute"),
        ):
            start()
            nested_effect()
            advance(10)
            ev("html=>nested.innerHTML=html", presentation_svg())
            assert ev("sent.at(-1).suspended")
            ev("html=>nested.insertAdjacentHTML('beforeend', html)", markup)
            assert ev("sent.at(-1).state==='ended'"), markup
            detail = ev(attempt + ".stripFailure.structure")
            assert detail["verifiedLayer"] and detail["effect"] == "nested"
            assert detail["content"] == content and detail["rule"] == rule, detail
            blob = str(detail)
            assert "SecretUrl" not in blob and "SecretAttribute" not in blob
            assert "PrivateMessageBody" not in blob and "https://" not in blob
            assert "/assets/" not in blob and "javascript:" not in blob
            assert "vbscript:" not in blob and "about:" not in blob and "file:" not in blob
            done("verified layer still rejects " + content + " · " + rule)

        for markup, label in (
            (NORMAL_CHIP, "selected normal Unicode"),
            (unselected(NORMAL_CHIP) + SUPER_CHIP, "unselected normal Unicode"),
            (SUPER_CHIP, "selected Super Reaction"),
            (unselected(SUPER_CHIP) + NORMAL_CHIP, "unselected Super Reaction"),
        ):
            start(markup)
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in ev("sent.at(-1).targets")
                          if t["kind"] == "reaction"]
            nested_effect()
            advance(16)
            ev("html=>nested.innerHTML=html", presentation_svg())
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
            nested_effect()
            advance(12)
            ev("html=>nested.innerHTML=html", presentation_svg('xlink:href="https://SecretUrl.invalid/s.svg#x"'))
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            result = ev("sent.at(-1)")
            assert result["state"] == "review" and not result["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in result["targets"]
                    if t["kind"] == "reaction"] == identities
            done("repeated presentation reference animation · " + label)

        start(custom)
        custom_targets = [t for t in ev("sent.at(-1).targets") if t["kind"] == "reaction"]
        assert custom_targets and custom_targets[0]["emoji"].startswith("custom/")
        nested_effect()
        advance(12)
        ev("html=>nested.innerHTML=html", presentation_svg())
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        recovered = [t for t in ev("sent.at(-1).targets") if t["kind"] == "reaction"]
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered] == [
            (t["id"], t["emoji"], t["variant"], t["held"]) for t in custom_targets]
        done("custom emoji presentation reference animation remains valid")

        start()
        ev("document.hasFocus=()=>false")
        ev("window.dispatchEvent(new Event('blur'))")
        nested_effect()
        advance(14)
        ev("html=>nested.innerHTML=html", presentation_svg())
        assert ev("sent.at(-1).suspended")
        ev("document.hasFocus=()=>true")
        ev("window.dispatchEvent(new Event('focus'))")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("focus loss and restoration during presentation reference animation")

        for record in (True, False):
            start(selected, record, multiple=True)
            first = ev("sent.at(-1)")
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                          if t["kind"] == "reaction"]
            hover()
            nested_effect()
            advance(9)
            ev("html=>nested.innerHTML=html", presentation_svg())
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            recovered = ev("sent.at(-1)")
            assert recovered["state"] == "review" and not recovered["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                    if t["kind"] == "reaction"] == identities
            ev("scan()")
            advance(200)
            second = ev("sent.at(-1)")
            assert second["documentScan"] == 2 and second["state"] == "review"
            assert second["counts"]["recognized"] == 6 and second["counts"]["reactions"] == 6
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in second["targets"]
                    if t["kind"] == "reaction"] == identities
            hover()
            nested_effect()
            advance(11)
            ev("html=>nested.innerHTML=html", presentation_svg())
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            hover()
            assert ev("sent.at(-1).suspended")
            page.mouse.move(1, 1)
            advance(160)
            final = ev("sent.at(-1)")
            assert final["state"] == "review" and final["counts"]["recognized"] == 6
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in final["targets"]
                    if t["kind"] == "reaction"] == identities
            if record:
                report = ev("discordWiperDiagnostics.latest()")
                scans = [a["documentScan"] for a in report["previousAttempts"]] + [
                    report["executionDiagnostics"]["documentScan"]]
                assert scans == [1, 2]
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            done(f"first scan, presentation reference hover, Scan again and continued hover · recording {record}")

        start()
        ev("""html=>{
            window.layer=document.createElement('div');
            layer.className='effectsWrapper_fixture';
            layer.setAttribute('aria-hidden','true');
            layer.innerHTML=html;
            art.parentElement.append(layer);
        }""", presentation_svg())
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        if ev("discordWiperDiagnostics.latest()"):
            paint = next(e for e in ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                         if e.get("mutation") == "insertion")
            assert paint["structure"]["previous"] is False
            assert paint["structure"]["content"] == "presentation reference"
            assert "/assets/" not in str(paint) and "https://" not in str(paint)
        ev("layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("unverified effect with a presentation reference still requires structural verification")

        def pending_svg(reference="", extra=""):
            paths = "".join('<path d="M0 0" fill="none" fill-opacity="1"/>' for _ in range(30))
            use = "<use" + ((" " + reference) if reference else "") + "/>"
            image = '<image width="4" height="4"/>' if not reference else '<image href="" width="4" height="4"/>'
            return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
                    'width="24" height="24" viewBox="0 0 24 24"' + extra + ">"
                    '<defs><symbol id="spark"><circle cx="2" cy="2" r="1"/></symbol>'
                    '<g id="tile"><rect width="4" height="4"/></g></defs>'
                    "<g><g><g>" + paths + use + image + "</g></g></g></svg>")

        # Owner sequence after Test 35: accepted outer effect, nested wrapper,
        # delayed SVG containing a vector reference that is empty or not yet set.
        for record in (True, False):
            start(unselected(SUPER_CHIP) + selected, record, multiple=True)
            first = ev("sent.at(-1)")
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                          if t["kind"] == "reaction"]
            assert first["counts"]["recognized"] == 6 and first["loaded"] == 12 and not first["counts"]["held"]
            hover()
            nested_effect()
            advance(15)
            ev("html=>nested.innerHTML=html", pending_svg())
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended"), ev("sent.at(-1)")
            if record:
                events = ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                paint = next(e for e in events if e.get("mutation") == "insertion" and
                             e["structure"]["added"] and e["structure"]["added"][0]["element"] == "vector")
                detail = paint["structure"]
                sample = detail["added"][0]
                assert paint["elapsedMs"] == 15 and paint["documentFocus"]
                assert paint["area"] == "control contents" and paint["phase"] == "mutation"
                assert paint["category"] == "verified decorative presentation"
                assert paint["disposition"] == "continue checking" and paint["evidence"] == "presentation"
                assert detail["previous"] and detail["verifiedLayer"] and detail["nested"]
                assert detail["effect"] == "nested" and detail["content"] == "pending reference"
                assert sample["element"] == "vector" and sample["depth"] == 4
                assert sample["visited"] == sample["elements"] == 32 and sample["truncated"]
                blob = str(events)
                assert "/assets/" not in blob and "sprite.svg" not in blob and "https://" not in blob
                assert "<use" not in blob and "<image" not in blob and "xlink" not in blob
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            ev("nested.querySelector('use').setAttribute('href','/assets/sprite.svg#spark')")
            ev("nested.querySelector('image').setAttribute('href','/assets/paint.png')")
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            recovered = ev("sent.at(-1)")
            assert recovered["state"] == "review" and not recovered["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                    if t["kind"] == "reaction"] == identities
            done(f"owner pending reference hover remains valid · recording {record}")

        for reference, label in (
            ("", "missing href use"),
            ('href=""', "empty href use"),
            ('href=" "', "blank href use"),
            ('xlink:href=""', "empty xlink href use"),
        ):
            start()
            nested_effect()
            advance(12)
            ev("html=>nested.innerHTML=html", pending_svg(reference))
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended"), label
            if ev("discordWiperDiagnostics.latest()"):
                paint = next(e for e in ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                             if e.get("mutation") == "insertion" and e["structure"].get("content") == "pending reference")
                assert paint["structure"]["verifiedLayer"]
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
            done("verified layer accepts " + label)

        start()
        nested_effect()
        advance(10)
        ev("""()=>{
            nested.innerHTML='<svg xmlns="http://www.w3.org/2000/svg"><image width="4" height="4"/></svg>';
        }""")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        assert ev(attempt + ".events.filter(e=>e.type==='review strip comparison').at(-1).structure.content") == (
            "pending reference")
        done("pending image accepted inside verified decorative layer")

        start()
        nested_effect()
        advance(11)
        ev("html=>nested.innerHTML=html", pending_svg())
        ev("nested.querySelector('use').setAttribute('href','')")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        assert ev(attempt + ".events.filter(e=>e.type==='review strip comparison').at(-1).structure.content") == (
            "pending reference")
        ev("""()=>{
            nested.querySelector('use').setAttributeNS('http://www.w3.org/1999/xlink','href','');
        }""")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        ev("nested.querySelector('use').setAttribute('href','https://SecretUrl.invalid/sprite.svg#spark')")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        done("pending reference writes inside verified layer stay accepted")

        start()
        nested_effect()
        advance(10)
        ev("html=>nested.innerHTML=html", pending_svg())
        assert ev("sent.at(-1).suspended")
        ev("nested.querySelector('use').setAttribute('href','javascript:SecretUrl')")
        assert ev("sent.at(-1).state==='ended'")
        detail = ev(attempt + ".stripFailure.structure")
        assert detail["verifiedLayer"] and detail["rule"] == "attribute write"
        assert "javascript:" not in str(detail) and "SecretUrl" not in str(detail)
        done("scripted write after a pending reference still invalidates")

        for markup, content, rule in (
            ('<svg><use href="javascript:SecretUrl"/></svg>', "external resource", "resource element"),
            ('<svg><image href="vbscript:SecretUrl"/></svg>', "external resource", "resource element"),
            ('<svg><use href="file:///SecretUrl.invalid/paint.svg"/></svg>', "external resource", "resource element"),
            ('<svg><image href="about:blank"/></svg>', "external resource", "resource element"),
            ('<svg><image href="data:text/html,SecretUrl"/></svg>', "external resource", "resource element"),
            ("<svg><foreignObject><span></span></foreignObject></svg>", "resource", "resource element"),
            ("<button></button>", "interactive", "interactive element"),
            ("<span>PrivateMessageBody</span>", "rejected presentation", "non-element"),
            ('<svg data-owner-id="SecretAttribute"><use/></svg>', "ownership", "unsupported attribute"),
            ('<svg data-name="SecretAttribute"><image/></svg>', "identity", "unsupported attribute"),
            ('<svg aria-pressed="true"><use/></svg>', "identity", "unsupported attribute"),
        ):
            start()
            nested_effect()
            advance(10)
            ev("html=>nested.innerHTML=html", pending_svg())
            assert ev("sent.at(-1).suspended")
            ev("html=>nested.insertAdjacentHTML('beforeend', html)", markup)
            assert ev("sent.at(-1).state==='ended'"), markup
            detail = ev(attempt + ".stripFailure.structure")
            assert detail["verifiedLayer"] and detail["effect"] == "nested"
            assert detail["content"] == content and detail["rule"] == rule, detail
            blob = str(detail)
            assert "SecretUrl" not in blob and "SecretAttribute" not in blob
            assert "PrivateMessageBody" not in blob and "https://" not in blob
            assert "javascript:" not in blob and "vbscript:" not in blob
            done("verified layer still rejects " + content + " · " + rule)

        for markup, label in (
            (NORMAL_CHIP, "selected normal Unicode"),
            (unselected(NORMAL_CHIP) + SUPER_CHIP, "unselected normal Unicode"),
            (SUPER_CHIP, "selected Super Reaction"),
            (unselected(SUPER_CHIP) + NORMAL_CHIP, "unselected Super Reaction"),
        ):
            start(markup)
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in ev("sent.at(-1).targets")
                          if t["kind"] == "reaction"]
            nested_effect()
            advance(16)
            ev("html=>nested.innerHTML=html", pending_svg())
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
            nested_effect()
            advance(12)
            ev("html=>nested.innerHTML=html", pending_svg('href=""'))
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            result = ev("sent.at(-1)")
            assert result["state"] == "review" and not result["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in result["targets"]
                    if t["kind"] == "reaction"] == identities
            done("repeated pending reference animation · " + label)

        start(custom)
        custom_targets = [t for t in ev("sent.at(-1).targets") if t["kind"] == "reaction"]
        assert custom_targets and custom_targets[0]["emoji"].startswith("custom/")
        nested_effect()
        advance(12)
        ev("html=>nested.innerHTML=html", pending_svg())
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        recovered = [t for t in ev("sent.at(-1).targets") if t["kind"] == "reaction"]
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered] == [
            (t["id"], t["emoji"], t["variant"], t["held"]) for t in custom_targets]
        done("custom emoji pending reference animation remains valid")

        start()
        ev("document.hasFocus=()=>false")
        ev("window.dispatchEvent(new Event('blur'))")
        nested_effect()
        advance(14)
        ev("html=>nested.innerHTML=html", pending_svg())
        assert ev("sent.at(-1).suspended")
        ev("document.hasFocus=()=>true")
        ev("window.dispatchEvent(new Event('focus'))")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("focus loss and restoration during pending reference animation")

        for record in (True, False):
            start(selected, record, multiple=True)
            first = ev("sent.at(-1)")
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                          if t["kind"] == "reaction"]
            hover()
            nested_effect()
            advance(9)
            ev("html=>nested.innerHTML=html", pending_svg())
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            recovered = ev("sent.at(-1)")
            assert recovered["state"] == "review" and not recovered["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                    if t["kind"] == "reaction"] == identities
            ev("scan()")
            advance(200)
            second = ev("sent.at(-1)")
            assert second["documentScan"] == 2 and second["state"] == "review"
            assert second["counts"]["recognized"] == 6 and second["counts"]["reactions"] == 6
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in second["targets"]
                    if t["kind"] == "reaction"] == identities
            hover()
            nested_effect()
            advance(11)
            ev("html=>nested.innerHTML=html", pending_svg())
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            hover()
            assert ev("sent.at(-1).suspended")
            page.mouse.move(1, 1)
            advance(160)
            final = ev("sent.at(-1)")
            assert final["state"] == "review" and final["counts"]["recognized"] == 6
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in final["targets"]
                    if t["kind"] == "reaction"] == identities
            if record:
                report = ev("discordWiperDiagnostics.latest()")
                scans = [a["documentScan"] for a in report["previousAttempts"]] + [
                    report["executionDiagnostics"]["documentScan"]]
                assert scans == [1, 2]
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            done(f"first scan, pending reference hover, Scan again and continued hover · recording {record}")

        start()
        ev("""html=>{
            window.layer=document.createElement('div');
            layer.className='effectsWrapper_fixture';
            layer.setAttribute('aria-hidden','true');
            layer.innerHTML=html;
            art.parentElement.append(layer);
        }""", pending_svg())
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        if ev("discordWiperDiagnostics.latest()"):
            paint = next(e for e in ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                         if e.get("mutation") == "insertion")
            assert paint["structure"]["previous"] is False
            assert paint["structure"]["content"] == "pending reference"
            assert "<use" not in str(paint) and "href" not in str(paint)
        ev("layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("unverified effect with a pending reference still requires structural verification")

        def unmarked_nested():
            ev("""()=>{
                window.layer=document.createElement('div');
                layer.className='effectsWrapper_fixture';
                art.parentElement.append(layer);
            }""")
            ev("""()=>{
                window.shell=document.createElement('span');
                window.nested=document.createElement('div');
                nested.className='effect_fixture';
                shell.append(nested);
                layer.append(shell);
            }""")

        def unmarked_svg(image='href="/assets/paint.png"', use='href="#spark"', extra=""):
            paths = "".join('<path d="M0 0" fill="none" fill-opacity="1"/>' for _ in range(30))
            return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" '
                    'width="24" height="24" viewBox="0 0 24 24"' + extra + ">"
                    '<defs><clipPath id="spark"><rect width="4" height="4"/></clipPath>'
                    '<linearGradient id="paint"><stop offset="0"/></linearGradient>'
                    '<mask id="fade"><rect width="4" height="4"/></mask>'
                    '<radialGradient id="glow"><stop offset="1"/></radialGradient></defs>'
                    "<g><g><g>" + paths + "<use " + use + "/>"
                    "<image " + image + ' width="4" height="4"/>'
                    '<image href="paint.png" width="4" height="4"/></g></g></g></svg>')

        # Previous rejection on verified main: unmarked nested wrapper, delayed SVG
        # with a relative image and a fragment use. The same sequence must now stay valid.
        for record in (True, False):
            start(unselected(SUPER_CHIP) + selected, record, multiple=True)
            first = ev("sent.at(-1)")
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                          if t["kind"] == "reaction"]
            assert first["counts"]["recognized"] == 6 and first["loaded"] == 12 and not first["counts"]["held"]
            hover()
            unmarked_nested()
            advance(15)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended"), ev("sent.at(-1)")
            if record:
                events = ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                paint = next(e for e in events if e.get("mutation") == "insertion" and
                             e["structure"]["added"] and e["structure"]["added"][0]["element"] == "vector")
                detail = paint["structure"]
                sample = detail["added"][0]
                assert paint["elapsedMs"] == 15 and paint["documentFocus"]
                assert paint["area"] == "control contents" and paint["phase"] == "mutation"
                assert paint["category"] == "verified decorative presentation"
                assert paint["disposition"] == "continue checking" and paint["evidence"] == "presentation"
                assert detail["previous"] and detail["verifiedLayer"] and detail["nested"]
                assert detail["unmarkedLayer"] and not detail["formatting"]
                assert detail["effect"] == "nested" and detail["content"] == "unmarked presentation reference"
                assert detail["referenceKinds"]["asset"] and detail["referenceKinds"]["fragment"]
                assert detail["evaluated"] and detail["added"][0]["svg"]
                assert sample["element"] == "vector" and sample["depth"] == 4
                assert sample["visited"] == sample["elements"] == 32 and sample["truncated"]
                blob = str(events)
                assert "/assets/" not in blob and "paint.png" not in blob and "https://" not in blob
                assert "<use" not in blob and "<image" not in blob and "xlink" not in blob
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            recovered = ev("sent.at(-1)")
            assert recovered["state"] == "review" and not recovered["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                    if t["kind"] == "reaction"] == identities
            done(f"owner unmarked presentation hover remains valid · recording {record}")

        start()
        unmarked_nested()
        advance(12)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        if ev("discordWiperDiagnostics.latest()"):
            paint = next(e for e in ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                         if e.get("mutation") == "insertion" and e["structure"].get("content") ==
                         "unmarked presentation reference")
            assert paint["structure"]["unmarkedLayer"] and paint["structure"]["verifiedLayer"]
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("unmarked wrapper accepts a relative image and a fragment use")

        start()
        unmarked_nested()
        advance(11)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        ev("nested.querySelector('image').setAttribute('href','/assets/other.png')")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        ev("nested.querySelector('use').setAttribute('href','#fade')")
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        done("presentation writes inside an unmarked wrapper stay accepted")

        start()
        unmarked_nested()
        advance(10)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        assert ev("sent.at(-1).suspended")
        ev("nested.querySelector('image').setAttribute('href','javascript:SecretUrl')")
        assert ev("sent.at(-1).state==='ended'")
        detail = ev(attempt + ".stripFailure.structure")
        assert detail["verifiedLayer"] and detail["unmarkedLayer"]
        assert detail["rule"] == "attribute write" and detail.get("referenceShape") == "other-scheme"
        assert "javascript:" not in str(detail) and "SecretUrl" not in str(detail)
        done("scripted write after an unmarked presentation reference still invalidates")

        for markup, content, rule, shape in (
            ('<svg><use href="javascript:SecretUrl"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><image href="vbscript:SecretUrl"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><use href="file:///SecretUrl.invalid/paint.svg"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><image href="about:blank"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><image href="data:text/html,SecretUrl"/></svg>', "external resource", "resource element", "data"),
            ("<svg><foreignObject><span></span></foreignObject></svg>", "resource", "resource element", None),
            ("<button></button>", "interactive", "interactive element", None),
            ("<span>PrivateMessageBody</span>", "rejected presentation", "non-element", None),
            ('<svg data-owner-id="SecretAttribute"><use href="#spark"/></svg>', "ownership", "unsupported attribute", None),
            ('<svg data-name="SecretAttribute"><image href="/assets/paint.png"/></svg>', "identity", "unsupported attribute", None),
            ('<svg aria-pressed="true"><use href="#spark"/></svg>', "identity", "unsupported attribute", None),
        ):
            start()
            unmarked_nested()
            advance(10)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            assert ev("sent.at(-1).suspended")
            ev("html=>nested.insertAdjacentHTML('beforeend', html)", markup)
            assert ev("sent.at(-1).state==='ended'"), markup
            detail = ev(attempt + ".stripFailure.structure")
            assert detail["verifiedLayer"] and detail["effect"] == "nested" and detail["unmarkedLayer"]
            assert detail["content"] == content and detail["rule"] == rule, detail
            if shape:
                assert detail.get("referenceShape") == shape, detail
            blob = str(detail)
            assert "SecretUrl" not in blob and "SecretAttribute" not in blob
            assert "PrivateMessageBody" not in blob and "https://" not in blob
            assert "javascript:" not in blob and "vbscript:" not in blob
            done("unmarked wrapper still rejects " + content + " · " + rule)

        for markup, label in (
            (NORMAL_CHIP, "selected normal Unicode"),
            (unselected(NORMAL_CHIP) + SUPER_CHIP, "unselected normal Unicode"),
            (SUPER_CHIP, "selected Super Reaction"),
            (unselected(SUPER_CHIP) + NORMAL_CHIP, "unselected Super Reaction"),
        ):
            start(markup)
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in ev("sent.at(-1).targets")
                          if t["kind"] == "reaction"]
            unmarked_nested()
            advance(16)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
            unmarked_nested()
            advance(12)
            ev("html=>nested.innerHTML=html", unmarked_svg('href="paint.png"', 'href="#fade"'))
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            advance(160)
            result = ev("sent.at(-1)")
            assert result["state"] == "review" and not result["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in result["targets"]
                    if t["kind"] == "reaction"] == identities
            done("repeated unmarked presentation animation · " + label)

        start(custom)
        custom_targets = [t for t in ev("sent.at(-1).targets") if t["kind"] == "reaction"]
        assert custom_targets and custom_targets[0]["emoji"].startswith("custom/")
        unmarked_nested()
        advance(12)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        recovered = [t for t in ev("sent.at(-1).targets") if t["kind"] == "reaction"]
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered] == [
            (t["id"], t["emoji"], t["variant"], t["held"]) for t in custom_targets]
        done("custom emoji unmarked presentation animation remains valid")

        start()
        ev("document.hasFocus=()=>false")
        ev("window.dispatchEvent(new Event('blur'))")
        unmarked_nested()
        advance(14)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        assert ev("sent.at(-1).suspended")
        ev("document.hasFocus=()=>true")
        ev("window.dispatchEvent(new Event('focus'))")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("focus loss and restoration during unmarked presentation animation")

        for record in (True, False):
            start(selected, record, multiple=True)
            first = ev("sent.at(-1)")
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in first["targets"]
                          if t["kind"] == "reaction"]
            hover()
            unmarked_nested()
            advance(9)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            recovered = ev("sent.at(-1)")
            assert recovered["state"] == "review" and not recovered["suspended"]
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in recovered["targets"]
                    if t["kind"] == "reaction"] == identities
            ev("scan()")
            advance(200)
            second = ev("sent.at(-1)")
            assert second["documentScan"] == 2 and second["state"] == "review"
            assert second["counts"]["recognized"] == 6 and second["counts"]["reactions"] == 6
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in second["targets"]
                    if t["kind"] == "reaction"] == identities
            hover()
            unmarked_nested()
            advance(11)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            assert ev("sent.at(-1).suspended")
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            hover()
            assert ev("sent.at(-1).suspended")
            page.mouse.move(1, 1)
            advance(160)
            final = ev("sent.at(-1)")
            assert final["state"] == "review" and final["counts"]["recognized"] == 6
            assert [(t["id"], t["emoji"], t["variant"], t["held"]) for t in final["targets"]
                    if t["kind"] == "reaction"] == identities
            if record:
                report = ev("discordWiperDiagnostics.latest()")
                scans = [a["documentScan"] for a in report["previousAttempts"]] + [
                    report["executionDiagnostics"]["documentScan"]]
                assert scans == [1, 2]
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            done(f"first scan, unmarked presentation hover, Scan again and continued hover · recording {record}")

        start()
        ev("""html=>{
            window.layer=document.createElement('div');
            layer.className='effectsWrapper_fixture';
            layer.innerHTML=html;
            art.parentElement.append(layer);
        }""", unmarked_svg())
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        if ev("discordWiperDiagnostics.latest()"):
            paint = next(e for e in ev(attempt + ".events.filter(e=>e.type==='review strip comparison')")
                         if e.get("mutation") == "insertion")
            assert paint["structure"]["previous"] is False
            assert paint["structure"]["content"] == "unmarked presentation reference"
            assert "/assets/" not in str(paint) and "paint.png" not in str(paint)
        ev("layer.remove()")
        advance(160)
        assert ev("sent.at(-1).state==='review' && !sent.at(-1).suspended")
        done("unverified unmarked effect still requires structural verification")

        start()
        ev("""()=>{
            window.layer=document.createElement('div');
            layer.className='effectsWrapper_fixture';
            layer.innerHTML='<svg><image href="javascript:SecretUrl"/></svg>';
            art.parentElement.append(layer);
        }""")
        assert ev("sent.at(-1).state==='ended'")
        detail = ev(attempt + ".stripFailure.structure")
        assert detail["previous"] is False and detail["content"] == "external resource"
        assert detail.get("referenceShape") == "other-scheme"
        assert "javascript:" not in str(detail) and "SecretUrl" not in str(detail)
        done("unverified unmarked effect still rejects an unsafe scheme")

        start()
        hover()
        unmarked_nested()
        advance(15)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        assert ev("sent.at(-1).suspended")
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        recovered = ev("sent.at(-1)")
        assert recovered["state"] == "review" and not recovered["suspended"]
        hover()
        unmarked_nested()
        advance(12)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        done("Scan again hover after an unmarked presentation insertion remains valid")

        def reaction_snapshot():
            result = ev("sent.at(-1)")
            counts = result["counts"]
            identities = [(t["id"], t["emoji"], t["variant"], t["held"]) for t in result["targets"]
                          if t["kind"] == "reaction"]
            return result, counts, identities

        def assert_stable(before_counts, before_identities, suspended=None, hits=True):
            result, counts, identities = reaction_snapshot()
            assert result["state"] == "review", result
            if suspended is not None:
                assert result["suspended"] is suspended
            assert counts["recognized"] == before_counts["recognized"]
            assert counts["reactions"] == before_counts["reactions"]
            assert counts["held"] == before_counts["held"]
            if hits:
                assert counts["hitTestable"] == before_counts["hitTestable"]
            assert counts["excludedReactions"] == 0
            assert counts["incompleteReactionRows"] == before_counts["incompleteReactionRows"]
            assert "Reaction artwork did not stabilize during review." not in counts["reactionExclusions"]
            assert identities == before_identities
            return result, counts, identities

        # Verified main kept the review open, then a continued presentation hover
        # reduced recognized reactions and marked one row unstable at 1000 ms.
        owner_markup = unselected(SUPER_CHIP) + normal
        six_markup = NORMAL_CHIP + normal + NORMAL_CHIP.replace("eyes", "laugh").replace("👀", "🤣")
        for record in (True, False):
            start(owner_markup, record, multiple=True)
            first, before, identities = reaction_snapshot()
            assert first["counts"]["messages"] == 6 and before["reactions"] == 4
            assert before["recognized"] == 4 and first["revision"] == 1
            hover()
            unmarked_nested()
            advance(15)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            during, during_counts, _ = reaction_snapshot()
            assert during["state"] == "review" and during["suspended"]
            assert during_counts["reactions"] == 4 and during_counts["recognized"] == 4
            advance(1100)
            held_review, held_counts, held_identities = assert_stable(before, identities, True)
            assert held_review["revision"] >= 2
            if record:
                events = ev(attempt + ".events")
                held_event = next(e for e in events if e["type"] == "presentation animation held")
                assert held_event["reactions"] == 4 and held_event["recognized"] == 4
                comparisons = [e for e in events if e["type"] == "review strip comparison"]
                assert any(e["category"] == "presentation hold" and e["disposition"] == "continue checking"
                           and e["evidence"] == "presentation" for e in comparisons)
                assert not any(e.get("disposition") == "exclude strip" for e in comparisons)
                blob = str(events)
                assert "/assets/" not in blob and "paint.png" not in blob and "https://" not in blob
                assert "<use" not in blob and "<image" not in blob and "xlink" not in blob
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            ev("port.scrollTop = Math.max(0, port.scrollTop - 80)")
            advance(80)
            assert_stable(before, identities, True, hits=False)
            hover()
            advance(1100)
            assert_stable(before, identities, True, hits=False)
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            recovered, recovered_counts, recovered_identities = assert_stable(
                before, identities, False, hits=False)
            assert recovered_identities == identities
            done(f"owner presentation hover keeps recognized counts · recording {record}")

        start(owner_markup, True, multiple=True)
        first, before, identities = reaction_snapshot()
        hover()
        unmarked_nested()
        advance(15)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        advance(1100)
        assert_stable(before, identities, True)
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(before, identities, False)
        hover()
        unmarked_nested()
        advance(11)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        advance(1100)
        assert_stable(before, identities, True)
        done("continued presentation hover keeps past and later reaction counts")

        start()
        ev("readyReplace(controls[1])")
        hover()
        advance(40)
        ev("art.style.visibility='hidden'")
        page.mouse.move(1, 1)
        advance(120)
        ev("art.style.visibility=''")
        advance(150)
        held_first, held_before, held_identities = reaction_snapshot()
        assert held_before["held"] >= 1
        hover()
        unmarked_nested()
        advance(14)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        advance(1100)
        assert_stable(held_before, held_identities, True)
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(held_before, held_identities, False)
        done("held reaction counts stay stable through presentation hover")

        for markup, content, rule, shape in (
            ('<svg><use href="javascript:SecretUrl"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><image href="vbscript:SecretUrl"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><use href="file:///SecretUrl.invalid/paint.svg"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><image href="about:blank"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><image href="data:text/html,SecretUrl"/></svg>', "external resource", "resource element", "data"),
            ("<svg><foreignObject><span></span></foreignObject></svg>", "resource", "resource element", None),
            ("<button></button>", "interactive", "interactive element", None),
            ("<span>PrivateMessageBody</span>", "rejected presentation", "non-element", None),
            ('<svg data-owner-id="SecretAttribute"><use href="#spark"/></svg>', "ownership", "unsupported attribute", None),
            ('<svg data-name="SecretAttribute"><image href="/assets/paint.png"/></svg>', "identity", "unsupported attribute", None),
            ('<svg aria-pressed="true"><use href="#spark"/></svg>', "identity", "unsupported attribute", None),
        ):
            start(owner_markup, True, multiple=True)
            hover()
            unmarked_nested()
            advance(10)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            advance(1100)
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
            ev("html=>nested.insertAdjacentHTML('beforeend', html)", markup)
            assert ev("sent.at(-1).state==='ended'"), markup
            detail = ev(attempt + ".stripFailure.structure")
            assert detail["content"] == content and detail["rule"] == rule, detail
            if shape:
                assert detail.get("referenceShape") == shape, detail
            blob = str(detail)
            assert "SecretUrl" not in blob and "SecretAttribute" not in blob
            assert "PrivateMessageBody" not in blob and "javascript:" not in blob
            done("continued presentation hover still rejects " + content + " · " + rule)

        for markup, label in (
            (NORMAL_CHIP, "selected normal Unicode"),
            (unselected(NORMAL_CHIP) + SUPER_CHIP, "unselected normal Unicode"),
            (SUPER_CHIP, "selected Super Reaction"),
            (unselected(SUPER_CHIP) + NORMAL_CHIP, "unselected Super Reaction"),
        ):
            start(markup)
            first, before, identities = reaction_snapshot()
            hover()
            unmarked_nested()
            advance(16)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            advance(1100)
            assert_stable(before, identities, True)
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            hover()
            unmarked_nested()
            advance(12)
            ev("html=>nested.innerHTML=html", unmarked_svg('href="paint.png"', 'href="#fade"'))
            advance(1100)
            assert_stable(before, identities, True)
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            assert_stable(before, identities, False)
            done("repeated presentation hover keeps counts · " + label)

        start(custom)
        custom_first, custom_before, custom_identities = reaction_snapshot()
        assert custom_identities and custom_identities[0][1].startswith("custom/")
        hover()
        unmarked_nested()
        advance(12)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        advance(1100)
        assert_stable(custom_before, custom_identities, True)
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(custom_before, custom_identities, False)
        done("custom emoji presentation hover keeps counts")

        start()
        first, before, identities = reaction_snapshot()
        ev("document.hasFocus=()=>false")
        ev("window.dispatchEvent(new Event('blur'))")
        hover()
        unmarked_nested()
        advance(14)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        advance(1100)
        assert_stable(before, identities, True)
        ev("document.hasFocus=()=>true")
        ev("window.dispatchEvent(new Event('focus'))")
        assert_stable(before, identities, True)
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(before, identities, False)
        done("focus loss and restoration during continued presentation hover")

        for record in (True, False):
            start(six_markup, record, multiple=True)
            first, before, identities = reaction_snapshot()
            hover()
            unmarked_nested()
            advance(9)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            advance(1100)
            assert_stable(before, identities, True)
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            assert_stable(before, identities, False)
            ev("scan()")
            advance(200)
            second, second_counts, second_identities = reaction_snapshot()
            assert second["documentScan"] == 2 and second_counts["recognized"] == before["recognized"]
            hover()
            unmarked_nested()
            advance(11)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            advance(1100)
            assert_stable(second_counts, second_identities, True)
            ev("port.scrollTop = Math.max(0, port.scrollTop - 60)")
            advance(50)
            assert_stable(second_counts, second_identities, True, hits=False)
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            hover()
            advance(1100)
            assert_stable(second_counts, second_identities, True)
            page.mouse.move(1, 1)
            advance(160)
            final, final_counts, final_identities = assert_stable(second_counts, second_identities, False)
            assert final_counts["recognized"] == before["recognized"]
            if record:
                report = ev("discordWiperDiagnostics.latest()")
                scans = [a["documentScan"] for a in report["previousAttempts"]] + [
                    report["executionDiagnostics"]["documentScan"]]
                assert scans == [1, 2]
                held_events = [e for e in report["executionDiagnostics"]["events"]
                               if e["type"] == "presentation animation held"]
                assert held_events and all(e["recognized"] == e["reactions"] for e in held_events)
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            done(f"first scan, presentation hover, Scan again and continued hover · recording {record}")

        start(owner_markup, True, multiple=True)
        first, before, identities = reaction_snapshot()
        hover()
        unmarked_nested()
        advance(15)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        advance(1100)
        assert_stable(before, identities, True)
        ev("controls[1].ariaPressed='false'")
        assert ev("sent.at(-1).state==='ended'")
        done("selection change after a held presentation hover still invalidates")

        def live_reading_count():
            return ev("""()=>{
                const row=strips[2].closest('li');
                const host={row, id:row.id.split('-').pop()};
                const d=DiscordWiperDOM;
                return d.visible(row,'button,[role="button"]').filter(el=>d.reactionPlacement(host,el)).length;
            }""")

        def drift_live_count():
            before = live_reading_count()
            assert before >= 1
            ev("""()=>{
                const target = controls[1] || controls[0];
                target.style.opacity = '0';
            }""")
            assert live_reading_count() == before - 1

        def restore_live_count():
            before_hidden = live_reading_count()
            ev("controls.forEach(control => control.style.opacity='')")
            assert live_reading_count() >= before_hidden

        # Verified main required the live reading to keep the prior control
        # count. A presentation hover whose live reading then dropped a control
        # ended review with a control-count conflict.
        for record in (True, False):
            start(owner_markup, record, multiple=True)
            first, before, identities = reaction_snapshot()
            assert first["counts"]["messages"] == 6 and before["reactions"] == 4
            hover()
            unmarked_nested()
            advance(15)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            during, during_counts, _ = reaction_snapshot()
            assert during["state"] == "review" and during["suspended"]
            drift_live_count()
            drifted, drifted_counts, drifted_identities = reaction_snapshot()
            assert drifted["state"] == "review" and drifted["suspended"]
            assert drifted_counts["reactions"] == 4 and drifted_counts["recognized"] == 4
            assert drifted_identities == identities
            advance(1100)
            held_review, held_counts, held_identities = assert_stable(
                before, identities, True, hits=False)
            assert held_review["revision"] >= 2
            assert live_reading_count() == 1
            if record:
                events = ev(attempt + ".events")
                held_event = next(e for e in events if e["type"] == "presentation animation held")
                assert held_event["reactions"] == 4 and held_event["recognized"] == 4
                assert held_event.get("controlCountChanged") is True
                comparisons = [e for e in events if e["type"] == "review strip comparison"]
                assert any(e["category"] == "presentation count drift" and e["disposition"] == "continue checking"
                           and e["evidence"] == "presentation" for e in comparisons)
                assert any(e["category"] == "presentation hold count drift" and e["disposition"] == "continue checking"
                           and e["evidence"] == "presentation" for e in comparisons)
                assert not any(e.get("disposition") == "exclude strip" for e in comparisons)
                blob = str(events)
                assert "/assets/" not in blob and "paint.png" not in blob and "https://" not in blob
                assert "<use" not in blob and "<image" not in blob and "xlink" not in blob
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            ev("port.scrollTop = Math.max(0, port.scrollTop - 80)")
            advance(80)
            assert_stable(before, identities, True, hits=False)
            hover()
            advance(1100)
            assert_stable(before, identities, True, hits=False)
            restore_live_count()
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            recovered, recovered_counts, recovered_identities = assert_stable(
                before, identities, False, hits=False)
            assert recovered_identities == identities
            done(f"owner presentation hover with live control-count drift · recording {record}")

        start(owner_markup, True, multiple=True)
        first, before, identities = reaction_snapshot()
        hover()
        unmarked_nested()
        advance(15)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        drift_live_count()
        advance(1100)
        assert_stable(before, identities, True, hits=False)
        restore_live_count()
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(before, identities, False)
        hover()
        unmarked_nested()
        advance(11)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        drift_live_count()
        advance(1100)
        assert_stable(before, identities, True, hits=False)
        done("continued presentation hover keeps counts through live control-count drift")

        start()
        ev("readyReplace(controls[1])")
        hover()
        advance(40)
        ev("art.style.visibility='hidden'")
        page.mouse.move(1, 1)
        advance(120)
        ev("art.style.visibility=''")
        advance(150)
        ev("""()=>{
            window.controls=[...strips[2].querySelectorAll('[aria-pressed]')];
            window.art=controls[0].querySelector('img');
        }""")
        held_first, held_before, held_identities = reaction_snapshot()
        assert held_before["held"] >= 1
        hover()
        unmarked_nested()
        advance(14)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        drift_live_count()
        advance(1100)
        assert_stable(held_before, held_identities, True, hits=False)
        restore_live_count()
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(held_before, held_identities, False)
        done("held reaction counts stay stable through live control-count drift")

        for markup, content, rule, shape in (
            ('<svg><use href="javascript:SecretUrl"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><image href="vbscript:SecretUrl"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><use href="file:///SecretUrl.invalid/paint.svg"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><image href="about:blank"/></svg>', "external resource", "resource element", "other-scheme"),
            ('<svg><image href="data:text/html,SecretUrl"/></svg>', "external resource", "resource element", "data"),
            ("<svg><foreignObject><span></span></foreignObject></svg>", "resource", "resource element", None),
            ("<button></button>", "interactive", "interactive element", None),
            ("<span>PrivateMessageBody</span>", "rejected presentation", "non-element", None),
            ('<svg data-owner-id="SecretAttribute"><use href="#spark"/></svg>', "ownership", "unsupported attribute", None),
            ('<svg data-name="SecretAttribute"><image href="/assets/paint.png"/></svg>', "identity", "unsupported attribute", None),
            ('<svg aria-pressed="true"><use href="#spark"/></svg>', "identity", "unsupported attribute", None),
        ):
            start(owner_markup, True, multiple=True)
            hover()
            unmarked_nested()
            advance(10)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            drift_live_count()
            advance(1100)
            assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
            ev("html=>nested.insertAdjacentHTML('beforeend', html)", markup)
            assert ev("sent.at(-1).state==='ended'"), markup
            detail = ev(attempt + ".stripFailure.structure")
            assert detail["content"] == content and detail["rule"] == rule, detail
            if shape:
                assert detail.get("referenceShape") == shape, detail
            blob = str(detail)
            assert "SecretUrl" not in blob and "SecretAttribute" not in blob
            assert "PrivateMessageBody" not in blob and "javascript:" not in blob
            done("live control-count drift still rejects " + content + " · " + rule)

        for markup, label in (
            (NORMAL_CHIP, "selected normal Unicode"),
            (unselected(NORMAL_CHIP) + SUPER_CHIP, "unselected normal Unicode"),
            (SUPER_CHIP, "selected Super Reaction"),
            (unselected(SUPER_CHIP) + NORMAL_CHIP, "unselected Super Reaction"),
        ):
            start(markup)
            first, before, identities = reaction_snapshot()
            hover()
            unmarked_nested()
            advance(16)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            drift_live_count()
            advance(1100)
            assert_stable(before, identities, True, hits=False)
            restore_live_count()
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            hover()
            unmarked_nested()
            advance(12)
            ev("html=>nested.innerHTML=html", unmarked_svg('href="paint.png"', 'href="#fade"'))
            drift_live_count()
            advance(1100)
            assert_stable(before, identities, True, hits=False)
            restore_live_count()
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            assert_stable(before, identities, False)
            done("repeated presentation hover with live control-count drift · " + label)

        start(custom)
        custom_first, custom_before, custom_identities = reaction_snapshot()
        assert custom_identities and custom_identities[0][1].startswith("custom/")
        hover()
        unmarked_nested()
        advance(12)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        drift_live_count()
        advance(1100)
        assert_stable(custom_before, custom_identities, True, hits=False)
        restore_live_count()
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(custom_before, custom_identities, False)
        done("custom emoji presentation hover with live control-count drift")

        start()
        first, before, identities = reaction_snapshot()
        ev("document.hasFocus=()=>false")
        ev("window.dispatchEvent(new Event('blur'))")
        hover()
        unmarked_nested()
        advance(14)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        drift_live_count()
        advance(1100)
        assert_stable(before, identities, True, hits=False)
        ev("document.hasFocus=()=>true")
        ev("window.dispatchEvent(new Event('focus'))")
        assert_stable(before, identities, True, hits=False)
        restore_live_count()
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(before, identities, False)
        done("focus loss and restoration during live control-count drift")

        for record in (True, False):
            start(six_markup, record, multiple=True)
            first, before, identities = reaction_snapshot()
            hover()
            unmarked_nested()
            advance(9)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            drift_live_count()
            advance(1100)
            assert_stable(before, identities, True, hits=False)
            restore_live_count()
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            assert_stable(before, identities, False)
            ev("scan()")
            advance(200)
            second, second_counts, second_identities = reaction_snapshot()
            assert second["documentScan"] == 2 and second_counts["recognized"] == before["recognized"]
            hover()
            unmarked_nested()
            advance(11)
            ev("html=>nested.innerHTML=html", unmarked_svg())
            drift_live_count()
            advance(1100)
            assert_stable(second_counts, second_identities, True, hits=False)
            ev("port.scrollTop = Math.max(0, port.scrollTop - 60)")
            advance(50)
            assert_stable(second_counts, second_identities, True, hits=False)
            restore_live_count()
            ev("nested.replaceChildren();shell.remove();layer.remove()")
            page.mouse.move(1, 1)
            advance(160)
            hover()
            advance(1100)
            assert_stable(second_counts, second_identities, True)
            page.mouse.move(1, 1)
            advance(160)
            final, final_counts, final_identities = assert_stable(second_counts, second_identities, False)
            assert final_counts["recognized"] == before["recognized"]
            if record:
                report = ev("discordWiperDiagnostics.latest()")
                scans = [a["documentScan"] for a in report["previousAttempts"]] + [
                    report["executionDiagnostics"]["documentScan"]]
                assert scans == [1, 2]
                held_events = [e for e in report["executionDiagnostics"]["events"]
                               if e["type"] == "presentation animation held"]
                assert held_events and all(e["recognized"] == e["reactions"] for e in held_events)
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            done(f"first scan, count-drift hover, Scan again and continued hover · recording {record}")

        start(owner_markup, True, multiple=True)
        first, before, identities = reaction_snapshot()
        hover()
        unmarked_nested()
        advance(15)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        drift_live_count()
        advance(1100)
        assert_stable(before, identities, True, hits=False)
        ev("controls[1].ariaPressed='false'")
        assert ev("sent.at(-1).state==='ended'")
        done("selection change after a held live control-count drift still invalidates")

        def group_node():
            ev("window.group=controls[0].parentElement")

        def insert_hidden_svg():
            ev("""()=>{
                window.temp=document.createElementNS('http://www.w3.org/2000/svg','svg');
                temp.setAttribute('aria-hidden','true');
                temp.setAttribute('width','16');
                temp.setAttribute('height','16');
                group.append(temp);
            }""")

        def insert_vector_svg():
            ev("""()=>{
                window.temp=document.createElementNS('http://www.w3.org/2000/svg','svg');
                temp.setAttribute('aria-hidden','true');
                temp.innerHTML='<use href="#spark"></use><image href="/assets/paint.png" width="4" height="4"></image>';
                group.append(temp);
            }""")

        def insert_extra_control():
            ev("""()=>{
                window.extra=document.createElement('div');
                extra.className='reactionInner_fixture';
                extra.setAttribute('role','button');
                extra.setAttribute('tabindex','0');
                extra.setAttribute('aria-pressed','false');
                extra.setAttribute('aria-expanded','false');
                extra.setAttribute('aria-disabled','false');
                group.append(extra);
            }""")

        def restore_group():
            ev("""()=>{
                window.temp?.remove();
                window.extra?.remove();
                group.classList.remove('shakeReaction_fixture');
                art.classList.remove('hideEmoji_fixture');
            }""")

        # Temporary animation shapes inside an already-verified group must not
        # invalidate a settled review or let the timeout exclude the strip.
        for record in (True, False):
            start(owner_markup, record, multiple=True)
            first, before, identities = reaction_snapshot()
            group_node()
            hover()
            insert_hidden_svg()
            during, during_counts, during_identities = reaction_snapshot()
            assert during["state"] == "review" and during["suspended"]
            assert during_counts["reactions"] == before["reactions"]
            assert during_counts["recognized"] == before["recognized"]
            assert during_identities == identities
            advance(1100)
            held_review, held_counts, held_identities = assert_stable(before, identities, True)
            assert held_review["revision"] >= 2
            if record:
                events = ev(attempt + ".events")
                assert any(e["type"] == "presentation animation held" for e in events)
                assert not any(e.get("disposition") == "exclude strip" for e in events
                               if e["type"] == "review strip comparison")
                assert not any(e["type"] == "review animation timeout" for e in events)
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            restore_group()
            page.mouse.move(1, 1)
            advance(160)
            recovered, recovered_counts, recovered_identities = assert_stable(
                before, identities, False)
            assert recovered_identities == identities
            done(f"settled review holds through temporary aria-hidden SVG · recording {record}")

        start(owner_markup, True, multiple=True)
        first, before, identities = reaction_snapshot()
        group_node()
        hover()
        insert_vector_svg()
        advance(1100)
        assert_stable(before, identities, True)
        ev("group.classList.add('shakeReaction_fixture')")
        advance(50)
        assert_stable(before, identities, True)
        restore_group()
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(before, identities, False)
        vector = ev(attempt + ".events.find(e=>e.structure?.added.some(n=>n.svg && n.use && n.image))")
        assert vector["structure"]["referenceKinds"]["fragment"] and vector["structure"]["referenceKinds"]["asset"]
        assert vector["structure"]["temporaryRoot"] and vector["structure"]["evaluated"]
        done("settled review holds through SVG with use or image and animation class")

        start(owner_markup, True, multiple=True)
        first, before, identities = reaction_snapshot()
        group_node()
        hover()
        insert_extra_control()
        during = ev("sent.at(-1)")
        assert during["state"] == "review" and during["suspended"]
        assert during["counts"]["reactions"] == before["reactions"]
        advance(1100)
        assert_stable(before, identities, True, hits=False)
        restore_group()
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(before, identities, False)
        assert ev(attempt + ".events.some(e=>e.category==='presentation hold count drift')")
        done("temporary control-count difference under the verified group stays held")

        start(owner_markup, True, multiple=True)
        first, before, identities = reaction_snapshot()
        group_node()
        hover()
        unmarked_nested()
        advance(15)
        ev("html=>nested.innerHTML=html", unmarked_svg())
        advance(1100)
        assert_stable(before, identities, True)
        ev("nested.replaceChildren();shell.remove();layer.remove()")
        insert_hidden_svg()
        advance(1100)
        assert_stable(before, identities, True)
        restore_group()
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(before, identities, False)
        done("animation timeout does not exclude a temporary group SVG after a held hover")

        start(custom)
        custom_first, custom_before, custom_identities = reaction_snapshot()
        group_node()
        hover()
        insert_vector_svg()
        advance(1100)
        assert_stable(custom_before, custom_identities, True)
        restore_group()
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(custom_before, custom_identities, False)
        done("custom emoji temporary group SVG keeps counts")

        start(owner_markup, True, multiple=True)
        group_node()
        hover()
        insert_hidden_svg()
        advance(1100)
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        ev("controls[1].ariaPressed='false'")
        assert ev("sent.at(-1).state==='ended'")
        done("selection change during a temporary group SVG still invalidates")

        start(owner_markup, True, multiple=True)
        group_node()
        hover()
        insert_hidden_svg()
        advance(200)
        ev("controls[1].closest('.reaction_fixture').classList.remove('reactionMe_fixture')")
        assert ev("sent.at(-1).state==='ended'")
        done("ownership change during a temporary group SVG still invalidates")

        start(owner_markup, True, multiple=True)
        group_node()
        hover()
        insert_hidden_svg()
        advance(200)
        ev("""()=>{
            const img=controls[1].querySelector('img');
            img.alt='👍';
            img.dataset.name='👍';
        }""")
        assert ev("sent.at(-1).state==='ended'")
        done("identity change during a temporary group SVG still invalidates")

        start(owner_markup, True, multiple=True)
        group_node()
        hover()
        insert_hidden_svg()
        ev("""()=>{
            temp.innerHTML='<use href="javascript:SecretUrl"></use>';
        }""")
        assert ev("sent.at(-1).state==='ended'")
        done("temporary group SVG still rejects an unsafe scheme")

        def peer_super_markup(kind="class"):
            chip = unselected(SUPER_CHIP)
            if kind == "class":
                marker = '<div class="reactionMe_fixture" aria-hidden="true"></div>'
            elif kind == "label":
                marker = '<div aria-label="Peer reacted" aria-hidden="true"></div>'
            else:
                marker = '<div class="reactionMe_fixture" aria-label="Peer reacted"></div>'
            # Place the marker inside the reaction group, beside the inner control.
            return chip.replace("</div></div></div>", "</div></div>" + marker + "</div>", 1) + normal

        def animate_peer(auto=False):
            group_node()
            if auto:
                ev("art.classList.add('hideEmoji_fixture'); group.classList.add('shakeReaction_fixture')")
            else:
                hover()

        def clear_peer_animation():
            ev("""()=>{
                window.temp?.remove();
                group.classList.remove('shakeReaction_fixture');
                art.classList.remove('hideEmoji_fixture');
            }""")

        start(peer_super_markup(), multiple=True)
        _, before, identities = reaction_snapshot()
        group_node()
        for cycle in range(2):
            hover()
            insert_hidden_svg()
            insert_extra_control()
            advance(960)
            assert_stable(before, identities, True, hits=False)
            restore_group()
            page.mouse.move(1, 1)
            advance(40)
            assert_stable(before, identities, True, hits=False)
            if cycle == 0:
                ev("window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'))")
            advance(50)
            assert_stable(before, identities, False)
            assert ev(attempt + ".animation.recoveries") == cycle + 1
        done("repeated late hover with inner ownership, SVG, temporary control and focus changes")

        # A peer Super Reaction can carry an inner ownership class or label.
        # That marker is presentation while the animation runs, including when
        # the animation starts on its own. The timeout must not exclude it.
        for record in (True, False):
            start(peer_super_markup("class"), record, multiple=True)
            first, before, identities = reaction_snapshot()
            assert first["counts"]["messages"] == 6 and before["reactions"] == 4
            animate_peer(auto=True)
            during, during_counts, during_identities = reaction_snapshot()
            assert during["state"] == "review" and during["suspended"]
            assert during_counts["reactions"] == before["reactions"]
            assert during_identities == identities
            advance(1100)
            held_review, held_counts, held_identities = assert_stable(before, identities, True)
            assert held_review["revision"] >= 2
            if record:
                events = ev(attempt + ".events")
                assert any(e["type"] == "presentation animation held" for e in events)
                assert not any(e.get("disposition") == "exclude strip" for e in events
                               if e["type"] == "review strip comparison")
                assert not any(e["type"] == "review animation timeout" for e in events)
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            clear_peer_animation()
            page.mouse.move(1, 1)
            advance(160)
            recovered, recovered_counts, recovered_identities = assert_stable(
                before, identities, False)
            assert recovered_identities == identities
            if record:
                row = ev(attempt + ".rows.find(r=>r.firstActivity)")
                assert row["firstActivity"]["ownership"] == "peer" and not row["firstActivity"]["selected"]
                assert row["lastAcceptedHold"]["innerPresentation"] and row["lastAcceptedHold"]["originalsUnchanged"]
                assert row["hold"]["reason"] == "no temporary shape"
                assert any(m["innerClass"] and not m["owner"] for m in row["markersAtBinding"])
            done(f"peer Super Reaction ownership class stays held on automatic animation · recording {record}")

        for record in (True, False):
            start(peer_super_markup("class"), record, multiple=True)
            first, before, identities = reaction_snapshot()
            animate_peer(auto=False)
            during = ev("sent.at(-1)")
            assert during["state"] == "review" and during["suspended"]
            advance(1100)
            assert_stable(before, identities, True)
            if record:
                events = ev(attempt + ".events")
                assert any(e["type"] == "presentation animation held" for e in events)
                assert not any(e["type"] == "review animation timeout" for e in events)
            else:
                assert not ev("discordWiperDiagnostics.latest()")
            page.mouse.move(1, 1)
            advance(160)
            assert_stable(before, identities, False)
            done(f"peer Super Reaction ownership class stays held on hover · recording {record}")

        start(peer_super_markup("label"), True, multiple=True)
        first, before, identities = reaction_snapshot()
        animate_peer(auto=True)
        advance(1100)
        assert_stable(before, identities, True)
        clear_peer_animation()
        advance(160)
        assert_stable(before, identities, False)
        done("peer Super Reaction ownership label stays held on automatic animation")

        start(peer_super_markup("label"), True, multiple=True)
        first, before, identities = reaction_snapshot()
        animate_peer(auto=False)
        advance(1100)
        assert_stable(before, identities, True)
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(before, identities, False)
        done("peer Super Reaction ownership label stays held on hover")

        start(peer_super_markup("both"), True, multiple=True)
        first, before, identities = reaction_snapshot()
        animate_peer(auto=False)
        advance(1100)
        assert_stable(before, identities, True)
        done("peer Super Reaction ownership class and label stay held together")

        start(owner_markup, True, multiple=True)
        first, before, identities = reaction_snapshot()
        group_node()
        hover()
        ev("""()=>{
            window.temp=document.createElement('div');
            temp.className='reactionMe_fixture';
            temp.setAttribute('aria-hidden','true');
            group.append(temp);
        }""")
        during = ev("sent.at(-1)")
        assert during["state"] == "review" and during["suspended"]
        advance(1100)
        assert_stable(before, identities, True)
        ev("temp.remove()")
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(before, identities, False)
        done("temporary ownership marker inserted during peer Super Reaction animation stays held")

        start(SUPER_CHIP, True)
        own_first, own_before, own_identities = reaction_snapshot()
        group_node()
        hover()
        insert_hidden_svg()
        advance(1100)
        assert_stable(own_before, own_identities, True)
        restore_group()
        page.mouse.move(1, 1)
        advance(160)
        assert_stable(own_before, own_identities, False)
        done("own Super Reaction path stays unchanged")

        start(peer_super_markup("class"), True, multiple=True)
        animate_peer(auto=False)
        advance(1100)
        assert ev("sent.at(-1).state==='review' && sent.at(-1).suspended")
        ev("controls[1].ariaPressed='false'")
        assert ev("sent.at(-1).state==='ended'")
        done("selection change during a peer Super Reaction ownership marker still invalidates")

        start(peer_super_markup("class"), True, multiple=True)
        animate_peer(auto=True)
        advance(200)
        ev("""()=>{
            const img=controls[1].querySelector('img');
            img.alt='👍';
            img.dataset.name='👍';
        }""")
        assert ev("sent.at(-1).state==='ended'")
        done("identity change during a peer Super Reaction ownership marker still invalidates")

        start(peer_super_markup("class"), True, multiple=True)
        animate_peer(auto=False)
        advance(200)
        ev("controls[1].closest('.reaction_fixture').classList.remove('reactionMe_fixture')")
        assert ev("sent.at(-1).state==='ended'")
        done("group ownership change during a peer Super Reaction marker still invalidates")
    return passed
