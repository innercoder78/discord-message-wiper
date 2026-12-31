"""Decision evidence in disposable intercepted DMs. No action is authorized here."""
import json
import os
from statistics import median
from time import perf_counter

from playwright.sync_api import sync_playwright

from diagnostics import SECRETS
from first_scan import simplified_dm, span_history
from live import NORMAL_CHIP, SUPER_CHIP, ROOT, scene_markup, unselected


def lifecycle_checks(browser):
    path, html = scene_markup(True)
    errors = []
    count = 0
    with browser.new_context(offline=True, service_workers="block", timezone_id="UTC") as ctx:
        def local(route):
            if route.request.is_navigation_request() and route.request.url == "https://discord.com" + path:
                route.fulfill(body=html, content_type="text/html; charset=utf-8")
            elif route.request.resource_type == "image":
                route.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>',
                              content_type="image/svg+xml")
            else:
                errors.append(route.request.resource_type)
                route.abort()

        ctx.route("**/*", local)
        page = ctx.new_page()
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.clock.install()
        ev = page.evaluate
        advance = page.clock.run_for
        normal = NORMAL_CHIP.replace("eyes", "thumb").replace("👀", "👍")
        mixed = unselected(SUPER_CHIP) + normal
        custom = (NORMAL_CHIP.replace('data-name="👀"', 'data-id="100000000000000017"')
                  .replace("eyes", "PrivateEmoji").replace("👀", "PrivateEmoji")
                  .replace("/assets/emoji.svg", "https://cdn.discordapp.com/emojis/100000000000000017.png"))

        def start(chips=mixed, recording=True, setup="", multiple=False):
            page.mouse.move(1, 1)
            page.goto("https://discord.com" + path)
            simplified_dm(page)
            span_history(page, change="", preloaded=True, offset=1650)
            ev("""async ([markup,multiple]) => {
                window.strips=peers.map(el=>el.querySelector('[role=group]'));
                if (!multiple) strips.slice(0,2).forEach(el=>el.replaceChildren());
                window.strip=strips[2];
                strip.innerHTML=markup;
                await Promise.all([...document.images].map(i=>i.decode()));
                window.controls=[...strip.querySelectorAll('[aria-pressed]')];
                window.art=controls[0]?.querySelector('img');
                window.group=controls[0]?.parentElement;
                window.paint=()=>art.classList.add('hideEmoji_privateValue');
                window.clearPaint=()=>art.classList.remove('hideEmoji_privateValue');
            }""", [chips,multiple])
            for script in ("filters", "dom", "diagnostics", "trace", "session"):
                page.add_script_tag(content=(ROOT / "extension/live" / (script + ".js")).read_text(encoding="utf8"))
            page.clock.pause_at(ev("new Date(Date.now()+1000).toISOString()"))
            ev("""recordDiagnostics => {
                window.sent=[];
                window.filter={kind:'one-to-one',messages:false,reactions:true,everything:true,
                    displayName:'privateValue',zone:'UTC',recordDiagnostics};
                window.session=createDiscordWiperSession(m=>sent.push(m),()=>{});
                window.reopen=()=>{session.close();window.session=createDiscordWiperSession(m=>sent.push(m),()=>{})};
                window.scan=()=>session.command({cmd:'scan',filter});
                window.report=()=>discordWiperDiagnostics.latest();
                window.attempt=()=>report().executionDiagnostics;
            }""", recording)
            if setup:
                ev("()=>{" + setup + "}")
            ev("scan()")

        def finish(label):
            nonlocal count
            ev("session.close()")
            advance(200)
            assert not errors, errors
            assert ev("!actions.length && !discordWiperActionInProgress() && !sent.some(m=>m.state==='running')")
            data = ev("report()")
            if data:
                encoded = json.dumps(data, ensure_ascii=False)
                assert not any(s in encoded for s in SECRETS + (
                    "Same name", "PrivateEmoji", "👀", "👍", "privateValue", "privatevalue",
                    "100000000000000017", "https://", "PrivateDiagnosticException"))
                assert not data["summary"]["dispatched"]
            page.clock.resume()
            print("PASS  lifecycle · " + label)
            count += 1

        # No selected provisional target on this row. This isolates the actual
        # pair comparator from earlier target-binding rejection paths.
        for mutation, failure in [
            ("controls[0].replaceWith(controls[0].cloneNode(true))", "original control replaced"),
            ("const next=group.cloneNode(false);group.after(next);group.className='';next.append(controls[0])", "control placement"),
            ("const wrap=document.createElement('div');group.parentElement.replaceWith(wrap);wrap.append(group)",
             "group parent"),
        ]:
            start(unselected(SUPER_CHIP), setup="paint()")
            advance(200)
            ev("clearPaint()")
            advance(10)
            ev("()=>{" + mutation + "}")
            advance(1300)
            observed = ev("attempt().rows.find(r=>r.stability).stability")
            assert observed["firstMismatch"]["failure"] == failure, observed["firstMismatch"]
            checks = observed["firstMismatch"]["checks"]
            assert "emoji" not in checks and "pressed" not in checks
            assert observed["last"]["matched"] and observed["last"]["separationMs"] >= 50
            finish("short-circuit mismatch then a new pair · " + failure)

        start(setup="paint()")
        advance(400)
        ev("clearPaint()")
        advance(10)
        ev("group.setAttribute('data-privateValue','privateValue')")
        advance(1700)
        pair = ev("attempt().rows.find(r=>r.stability).stability")
        assert pair["shortPair"]["separationMs"] == 10 and pair["shortPair"]["requiredMs"] == 50
        assert all(pair["last"]["checks"].values()) and pair["last"]["matched"]
        assert ev("attempt().inventory.some(c=>c.held && c.holdReason==='dynamic discovery')")
        ev("scan()")
        advance(1800)
        assert ev("attempt().inventory.some(c=>c.held && c.persistent && c.holdReason==='persistent hold')")
        finish("short interval, matching pair and persistent dynamic hold")

        start(setup="paint()")
        advance(1200)
        assert ev("sent.at(-1).state==='scanning' && !attempt().inventory.some(c=>c.admitted)")
        advance(4000)
        failed = ev("attempt().retained.firstStabilization")
        assert failed["usable"] == 0 and "animating" in failed["reason"] and failed["scheduledRan"]
        assert not failed["last"]["comparisonRan"] and not ev("attempt().stripFailure")
        finish("no complete sample or rejected node")

        start()
        ev("paint();scan()")
        advance(1100)
        assert ev("sent.at(-1).state==='scanning' && !attempt().inventory.some(c=>c.admitted)")
        advance(4100)
        assert ev("report().summary.retry.previouslyAffectedExcluded>0 && report().summary.retry.monitoringChanged")
        assert ev("report().summary.retry.changes.some(c=>c.animationAgain && !c.monitoredNow)")
        finish("previously monitored strip excluded on rescan")

        for chips,limit in ((unselected(NORMAL_CHIP)+normal,1000),(mixed,5000)):
            start(chips,setup=f"paint();setTimeout(clearPaint,{limit})")
            advance(limit+500)
            late = ev("attempt().retained.firstStabilization")
            assert late["reason"] == "late first sample" and not late["last"]["priorUsable"]
            assert not late["last"]["reserveEligible"] and not ev("attempt().inventory.some(c=>c.admitted)")
            finish(f"first usable reading at the {limit} ms cutoff")

        start(setup="paint()")
        advance(350)
        ev("clearPaint()")
        advance(10)
        ev("session.close()")
        cancelled = ev("attempt()")
        assert cancelled["lifecycle"]["scan"] == "cancelled" and cancelled["completeness"]["interrupted"]
        row, = [r for r in cancelled["rows"] if r.get("scheduled")]
        assert not row["scheduledRan"] and row["stability"]["usable"] == 1
        advance(3000)
        assert cancelled == ev("attempt()")
        finish("cancel before scheduled second sample and ignore stale callbacks")

        start()
        ev("document.querySelector('aside a').href='/users/100000000000097';scan()")
        advance(1500)
        assert ev("attempt().correlation==='unavailable' && report().summary.retry.continuity==='unknown'")
        finish("account change starts a new correlation namespace")

        # Compare complete outcomes, including explicit unknowns. A row with
        # an independent variant failure still admits the selected sibling.
        def compare(present, excluded, bindings, monitoring, rows, strips, unreadable=0, newly_verified=0,
                    complete=True, value=None):
            retry = value or ev("report().summary.retry")
            assert retry["continuity"] == "verified scope"
            expected = dict(complete=complete, present=present, previouslyAffectedExcluded=excluded,
                            changedBindings=bindings, monitoringChanged=monitoring, rowMonitoringChanged=rows,
                            stripMonitoringChanged=strips, becameUnreadable=unreadable, becameVerified=newly_verified)
            assert {key: retry[key] for key in expected} == expected, retry
            return retry["changes"]

        def check(change, **expected):
            assert {key: change[key] for key in expected} == expected, change

        start()
        ev("""reopen();window.good=controls[0].ariaLabel;
            controls[0].ariaLabel=good.replace('1 super reaction','1 reaction');scan()""")
        peer, own = compare(1, 1, 0, True, False, True, unreadable=1)
        assert peer["excluded"] and peer["rowExclusion"] == peer["excluded"]
        check(peer, presence="same control only", verifiedNow=False, reviewedNow=False, admittedNow=False,
              monitoredNow=False, stripExclusion=None, animationAgain=None)
        check(own, presence="verified identity", verifiedNow=True, reviewedNow=True, admittedNow=True,
              disposition="admitted", monitoredNow=False, rowNow=True, stripNow=False, excluded=None,
              stripExclusion=None, siblingExclusion=True, rowExclusion=peer["excluded"], animationAgain=None)
        assert ev("report().summary.admitted===1 && report().summary.reviewed===1")
        ev("reopen();controls[0].ariaLabel=good;scan()")
        recovered, own = compare(1, 0, 0, True, False, True, newly_verified=1)
        check(recovered, previousExclusion=peer["excluded"], excluded=None, verifiedNow=True, monitoredNow=True,
              presence="same control only", previouslyVerified=False)
        check(own, monitoredNow=True, admittedNow=True, excluded=None, siblingExclusion=False)
        finish("independent sibling exclusion, admission and restored strip coverage")

        # Preserve the exact row/control relationship through actual mutation
        # delivery. A peer can leave without invalidating the selected target.
        start()
        ev("scan();group.parentElement.remove()")
        peer, own = compare(1, 0, 0, True, False, False)
        check(peer, presence="lost binding", detached=True, monitoredNow=False, verifiedNow=None,
              rowNow=True, stripNow=True, current=None, animationAgain=None, excluded=None)
        check(own, monitoredNow=True, verifiedNow=True, admittedNow=True, monitoringChanged=False)
        assert ev("attempt().inventory[0].wasMonitored && !attempt().inventory[0].monitored")
        finish("detached peer on a monitored strip")

        for chips, label in [(mixed, "peer Super and own normal"),
                             (SUPER_CHIP + unselected(normal), "own Super and peer normal"),
                             (unselected(SUPER_CHIP) + SUPER_CHIP.replace("eyes", "thumb").replace("👀", "👍"),
                              "two distinct Super Reactions")]:
            start(chips)
            ev("scan();paint()")
            assert ev("attempt().review.suspended && !attempt().lifecycle.dispatched")
            active, other = ev("report().summary.retry.changes")
            check(active, animationAgain=True, monitoredNow=None, verifiedNow=False, groupAnimation=True)
            check(other, animationAgain=None, activity="sibling observed", groupAnimation=None)
            ev("clearPaint()")
            advance(200)
            active, other = compare(2, 0, 0, False, False, False)
            check(active, activity="control", rowAnimation=True, animationAgain=True, effectAtRetry=False,
                  monitoredNow=True, excluded=None, verifiedNow=True, groupAnimation=True)
            check(other, activity="sibling observed", rowAnimation=True, animationAgain=None, effectAtRetry=False,
                  monitoredNow=True, excluded=None, verifiedNow=True, groupAnimation=None, rowEffectAtRetry=False)
            assert ev("attempt().animation.recoveries===1 && attempt().review.admittedReactions===1")
            finish("activity and existing effects stay local · " + label)

        start()
        ev("""reopen();const layer=document.createElement('div');layer.className='effectsWrapper_privateValue';
            layer.ariaHidden='true';controls[0].append(layer);scan()""")
        advance(5200)
        active, other = compare(0, 2, 0, True, True, True, unreadable=2)
        check(active, effectAtRetry=True, rowEffectAtRetry=True, animationAgain=True, monitoredNow=False)
        check(other, effectAtRetry=False, rowEffectAtRetry=True, animationAgain=None, monitoredNow=False)
        finish("existing effect at retry belongs only to the affected group")

        start()
        ev("""scan();const extra=document.createElement('button');extra.ariaPressed='false';
            extra.textContent='privateValue';group.append(extra)""")
        ambiguous, other = ev("report().summary.retry.changes")
        check(ambiguous, rowAnimation=True, activity="ambiguous", animationAgain=None, groupAnimation=True)
        check(other, rowAnimation=True, animationAgain=None)
        assert ev("attempt().rows.some(r=>r.activity?.indicator==='temporary controls')")
        finish("temporary controls establish group activity only")

        parity = []
        for enabled in (False, True):
            start(recording=enabled)
            ev("paint()")
            advance(120)
            ev("reopen();group.parentElement.remove();scan()")
            parity.append(ev("sent.map(m=>[m.state,m.revision,m.suspended,m.counts,m.targets])"))
            if enabled:
                lost, remaining = compare(1, 0, 0, True, False, False)
                check(lost, presence="not rediscovered", wasMonitored=True, animationBefore=True,
                      monitoredNow=False, verifiedNow=None, animationAgain=None, current=None, rowNow=True,
                      stripNow=True, excluded=None, effectAtRetry=None)
                check(remaining, monitoredNow=True, verifiedNow=True, admittedNow=True, animationAgain=False,
                      animationBefore=None, rowAnimationBefore=True, activity="none observed")
            finish("animated peer disappears before retry · recording " + str(enabled))
        assert parity[0] == parity[1]

        start()
        ev("scan();paint()")
        advance(960)
        ev("clearPaint()")
        advance(40)
        # The first settled reading cannot survive a subsequent strip write.
        # Repeated style writes must never move the stabilization deadline.
        for i in range(3):
            advance(40)
            ev(f"art.style.marginLeft='{i+1}px'")
            assert ev("sent.at(-1).suspended")
        advance(30)
        assert ev("report().summary.animation.outcome==='excluded' && report().summary.reviewed===0")
        assert ev("attempt().retained.animationTimeout.rows===1 && !attempt().animation.recoveries")
        assert ev("attempt().rows.some(r=>r.recovery?.changed && r.recovery.outcome==='expired')")
        changes = compare(2, 2, 0, True, True, True)
        assert len(changes) == 2
        for c in changes:
            check(c, stripExclusion="stabilization deadline", excluded=None, admittedNow=False, reviewedNow=False,
                  monitoredNow=False, disposition="strip excluded", rowNow=False, stripNow=False)
        ev("scan()")
        peer, own = compare(2, 0, 0, True, True, True)
        check(own, previousExclusion="stabilization deadline", excluded=None, stripExclusion=None, admittedNow=True,
              reviewedNow=True, monitoredNow=True, disposition="admitted")
        check(peer, monitoredNow=True, excluded=None, previousExclusion="stabilization deadline")
        finish("deadline discards the whole strip then a fresh review admits the selected reaction")

        start()
        ev("""window.replaceStrip=async()=>{const copy=strip.cloneNode(true);
            await Promise.all([...copy.querySelectorAll('img')].map(i=>i.decode()));
            strip.replaceWith(copy);window.strip=copy};void 0""")
        ev("scan()")
        ev("replaceStrip()")
        ev("replaceStrip()")
        peer, own = compare(2, 0, 2, False, False, False)
        check(own, bindingChanged=True, verifiedNow=True, reviewedNow=True, heldNow=True, admittedNow=False,
              currentCandidates=1, monitoredNow=True, detached=True)
        check(peer, bindingChanged=True, verifiedNow=True, monitoredNow=True, reviewedNow=False)
        assert ev("""attempt().inventory.filter(c=>!c.connected && c.wasMonitored && !c.monitored &&
            !c.reviewed && !c.admitted).length===4""")
        assert ev("report().summary.holds['binding changed']===1")
        ev("scan()")
        advance(1800)
        prior = compare(2, 0, 0, False, False, False)
        assert len(prior) == 2
        for c in prior:
            check(c, previousControls=3, bindingChanged=False, monitoredNow=True, verifiedNow=True)
        finish("multiple historical replacements resolve once to the final verified bindings")

        start()
        ev("""reopen();art.dataset.name=art.alt='👍';controls[0].ariaLabel=controls[0].ariaLabel.replace('eyes','thumb');
            scan()""")
        old, own = compare(1, 0, 0, True, False, False)
        check(old, presence="identity changed", identityChanged=True, current=None, verifiedNow=None, excluded=None,
              monitoredNow=False, animationAgain=None, bindingChanged=None)
        check(own, verifiedNow=True, monitoredNow=True, bindingChanged=False)
        finish("recycled DOM control cannot stand in for its former identity")

        # Isolate the sanitized projection from session decisions. These
        # variants deliberately reorder history and simulate recorder loss.
        start()
        ev("scan()")

        def project(mutation):
            return ev("""()=>{
                const curr=structuredClone(attempt()),prev=structuredClone(report().previousAttempts.at(-1));
                const [peer,own]=curr.inventory, row=curr.rows.find(r=>r.row===own.row);
                """ + mutation + """
                return summarizeWiperAttempt(curr,prev).retry
            }""")

        projected = project("""
            row.exclusion='independent sibling';row.last.reasons=['independent sibling'];
            peer.last.verified=false;peer.monitored=false;peer.excluded='individual';
            prev.inventory.shift();
        """)
        own, = compare(1, 0, 0, False, False, False, value=projected)
        check(own, excluded=None, rowExclusion="independent sibling", rowIncomplete=True, siblingExclusion=True,
              stripExclusion=None, verifiedNow=True, monitoredNow=True, reviewedNow=True, admittedNow=True,
              bindingChanged=False, animationAgain=False, activity="none observed")
        finish("a monitored admitted reaction never inherits its sibling's exclusion")

        start()
        ev("scan()")
        for reverse in ("", "curr.inventory.reverse();prev.inventory.reverse()"):
            projected = project("""
                const past={...own,control:500,documentControl:500,connected:false,bound:false,
                    present:false,monitored:false,excluded:'old failure',reviewed:false,admitted:false};
                curr.inventory.push(past,{...past,control:501,documentControl:501});
                prev.inventory.push(past);own.documentControl=502;
            """ + reverse)
            changes = compare(2, 0, 1, False, False, False, value=projected)
            assert len(changes) == 2
            own, = [c for c in changes if c["reviewedNow"]]
            check(own, verifiedNow=True, bindingChanged=True, previousControls=2, currentCandidates=1,
                  admittedNow=True, excluded=None, previousExclusion=None, monitoredNow=True)
            projected = project("""
                curr.inventory.push({...own,control:501,documentControl:501});
            """ + reverse)
            changes = compare(1, 0, 0, None, False, False, value=projected)
            uncertain, = [c for c in changes if c["currentCandidates"] == 2]
            check(uncertain, presence="ambiguous", current=None, verifiedNow=None, bindingChanged=None,
                  reviewedNow=None, monitoredNow=None, excluded=None, animationAgain=None, monitoringChanged=None)
        finish("current binding wins in both orders and competing live bindings stay ambiguous")

        start()
        ev("scan()")
        for key in ("controlsOmitted", "rowsOmitted", "referenceExhausted", "correlationExhausted",
                    "collectionFailures", "serializationFailures", "interrupted"):
            projected = project(f"curr.inventory.shift();curr.completeness.{key}=1")
            missing, own = compare(1, 0, 0, None, None, None, complete=False, value=projected)
            check(missing, presence="unknown", current=None, monitoredNow=None, monitoringChanged=None,
                  verifiedNow=None, animationAgain=None, effectAtRetry=None, excluded=None)
            check(own, verifiedNow=True, monitoredNow=True, animationAgain=None)
        for change in ("curr.correlation='unavailable'", "curr.documentScan++"):
            assert project(change) == {"continuity": "unknown", "complete": False}
        projected = project("row.animationObserved=true")
        for c in compare(2, 0, 0, False, False, False, value=projected):
            check(c, rowAnimation=True, activity="ambiguous", groupAnimation=None, animationAgain=None)
        finish("omissions, unavailable correlation and unattributed row animation stay unknown")

        start()
        ev("scan()")
        projected = project("""
            Object.assign(peer,{present:false,bound:false,connected:false,monitored:false,
                excluded:'initial control changed',removedReason:'initial control changed',disposition:'detached'});
        """)
        lost, own = compare(1, 1, 0, True, False, False, value=projected)
        check(lost, presence="lost binding", detached=True, monitoredNow=False, excluded="initial control changed",
              disposition="detached", verifiedNow=None, stripExclusion=None)
        check(own, admittedNow=True, monitoredNow=True, excluded=None)
        projected = project("""
            Object.assign(prev.inventory[0],{present:false,connected:false,bound:false,monitored:false});
            curr.inventory.shift();
        """)
        lost, own = compare(1, 0, 0, False, False, False, value=projected)
        check(lost, previouslyVerified=True, verifiedBefore=False, wasMonitored=True, monitoredBefore=False,
              monitoredNow=False, monitoringChanged=False, excluded=None)
        finish("individual removal survives detachment and an old loss is counted only once")

        # Same controls and scope, then a replacement and an unreadable retry.
        start()
        assert ev("report().summary.admitted===1 && !report().summary.startRequested")
        peer, own = ev("attempt().inventory")
        assert peer["initial"]["ownership"] == "peer" and peer["initial"]["variant"] == "super"
        assert own["initial"]["kind"] == "Unicode sequence" and own["admitted"] and own["monitored"]
        ev("scan()")
        retry = ev("report().summary.retry")
        assert retry["continuity"] == "verified scope" and not any(retry["delta"].values())
        assert all(c["presence"] == "verified identity" and not c["bindingChanged"] for c in retry["changes"])
        ev("""async ()=>{reopen();const copy=strip.cloneNode(true);
            await Promise.all([...copy.querySelectorAll('img')].map(i=>i.decode()));
            strip.replaceWith(copy);window.strip=copy;scan()}""")
        advance(2000)
        assert ev("report().summary.retry.changes.some(c=>c.bindingChanged)")
        ev("reopen();strip.querySelector('img').alt='privateValue';scan()")
        advance(2000)
        retry = ev("report().summary.retry")
        assert retry["delta"]["reactions"] == -1 and retry["monitoringChanged"]
        assert any(c["verifiedBefore"] and not c["verifiedNow"] for c in retry["changes"])
        assert ev("report().previousAttempts.length===3")
        finish("adjacent inventory, replaced binding, unreadable sibling and lost monitoring")

        start(mixed, setup="controls[0].onpointerenter=paint;controls[0].onpointerleave=clearPaint")
        x, y = ev("()=>{const r=art.getBoundingClientRect();return [r.x+5,r.y+5]}")
        page.mouse.move(x, y)
        assert ev("art.classList.contains('hideEmoji_privateValue')")
        # Pointer entry and Chromium's observable CSS state can differ.
        assert ev("attempt().rows.some(r=>r.activity && r.activity.hovered===controls[0].matches(':hover'))")
        page.mouse.move(1, 1)
        advance(180)
        ev("paint()")
        advance(60)
        assert ev("attempt().animation.onsets===2")
        ev("window.dispatchEvent(new Event('blur'));window.dispatchEvent(new Event('focus'))")
        assert ev("attempt().lifecycle.focusChanges===2")
        finish("hover observation and repeated animation")

        start(custom)
        assert ev("attempt().inventory[0].initial.kind==='custom asset'")
        ev("window.dispatchEvent(new PopStateEvent('popstate'));scan()")
        assert ev("report().summary.retry.continuity==='unknown'")
        finish("custom identity and navigation invalidate continuity")

        for chips, block in [(NORMAL_CHIP + SUPER_CHIP, "ownership"), (normal + normal, "duplicate")]:
            start(chips)
            assert ev("report().summary.startBlocks.includes('zero admitted')")
            assert block in ev("attempt().inventory[0].initial.reason")
            finish(block + " conflict has no admission")

        start(normal + SUPER_CHIP)
        assert ev("report().summary.startBlocks.includes('single-target gate')")
        ev("session.command({cmd:'start',revision:0,typed:'privateValue'})")
        assert ev("report().summary.startRequested && report().summary.startBlocks[0]==='stale revision'")
        finish("single-target gate and stale revision")

        for args, reason in [("{ack:false,typed:'privateValue'}", "confirmation incomplete"),
                             ("{ack:true,typed:'DELETE',keys:[]}", "reviewed set changed")]:
            start()
            ev("session.command({cmd:'start',revision:sent.at(-1).revision,..." + args + "})")
            assert ev("report().summary.startBlocks[0]") == reason
            finish(reason)

        # Real deadlines on a virtual clock. Compare production messages with
        # recording off and on, including repeated window renewal and recovery.
        outcomes = []
        for enabled in (False, True):
            start(recording=enabled)
            ev("paint()")
            advance(3150)
            ev("session.command({cmd:'start',revision:sent.at(-1).revision})")
            if enabled:
                info = ev("attempt()")
                assert info["animation"]["renewals"] == 3 and info["animation"]["longestMs"] >= 3100
                assert info["lifecycle"]["startBlocks"] == ["animation"]
                row, = [r for r in info["rows"] if "activity" in r]
                assert row["activity"]["ownership"] == "peer" and row["hold"]["accepted"]
                assert not row["activity"]["hovered"] and not row["verification"]["matched"]
            ev("clearPaint()")
            advance(200)
            outcomes.append(ev("sent.map(m=>[m.state,m.revision,m.suspended,m.counts,m.targets])"))
            if enabled:
                assert ev("attempt().animation.outcome==='verified' && attempt().animation.recoveries===1")
                assert ev("attempt().rows.some(r=>r.verification?.matched)")
            finish("three renewals then complete pair · recording " + str(enabled))
        assert outcomes[0] == outcomes[1]

        start(SUPER_CHIP)
        ev("paint()")
        advance(2500)
        ev("session.close()")
        before = ev("JSON.stringify(report())")
        advance(5000)
        assert ev("JSON.stringify(report())") == before
        assert ev("attempt().retained.close.suspended && report().summary.review==='closed suspended'")
        assert ev("attempt().rows.some(r=>r.activity?.ownership==='own')")
        finish("close suspended preserves final state against stale callbacks")

        # Timer coalescing gives the first fresh reading 19 or 21 ms before
        # the fourth deadline. Deliver its shortened timer 10 or 12 ms late.
        other_super = SUPER_CHIP.replace("eyes", "star").replace("👀", "⭐")
        third = normal.replace("thumb", "laugh").replace("👍", "🤣")
        five = unselected(SUPER_CHIP + other_super) + normal + third + custom
        for gap, late in ((29, 10), (33, 12)):
            outcomes = []
            for enabled in (True, False):
                start(five, enabled, multiple=True)
                before = ev("sent.at(-1)")
                assert before["counts"]["reactions"] == before["counts"]["recognized"] == 6
                assert ev("controls.length===5 && controls.filter(c=>c.ariaPressed==='true').length===3")
                if enabled:
                    baseline = ev("attempt().inventory.map(c=>[c.control,c.identity,c.baseline,c.reviewed,c.admitted])")
                    assert len(baseline) == 8 and ev("report().summary.monitoredControls===8")
                ev("window.consent=()=>({cmd:'start',revision:sent.at(-1).revision,typed:'DELETE',ack:true,"
                   "keys:sent.at(-1).targets.map(t=>t.key)});window.original=consent();paint()")
                advance(3900)
                assert ev("sent.at(-1).suspended && sent.at(-1).counts.reactions===6")
                if enabled:
                    assert ev("attempt().animation.renewals===3 && attempt().rows.some(r=>r.lastAcceptedHold?.accepted)")
                ev("clearPaint()")
                page.clock.fast_forward(100 + late - gap)
                page.clock.fast_forward(gap)
                short = ev("sent.at(-1)")
                assert short["suspended"] and short["counts"]["reactions"] == 6
                assert short["targets"] == before["targets"]
                ev("window.queued=consent();session.command(queued);session.command(original)")
                if enabled:
                    row, = ev("attempt().rows.filter(r=>r.recovery)")
                    assert row["activity"]["ownership"] == "peer" and row["activity"]["variant"] == "super"
                    assert row["verification"]["verified"] == row["verification"]["controls"] == 5
                    assert row["verification"]["complete"] and not row["verification"]["matched"]
                    assert row["recovery"]["outcome"] == "pending" and row["recovery"]["extended"]
                    assert row["recovery"]["originalRemainingMs"] == gap - late
                    assert row["recovery"]["shortPair"]["separationMs"] == gap
                    assert row["recovery"]["shortPair"]["originalRemainingMs"] == -late
                    assert ev("attempt().animation.timeouts===4 && !attempt().animation.recoveries")
                advance(50)
                ev("session.command(queued);session.command(original)")
                after = ev("sent.at(-1)")
                assert after["state"] == "review" and not after["suspended"]
                assert after["revision"] == before["revision"] + 2 and after["targets"] == before["targets"]
                assert after["counts"]["reactions"] == after["counts"]["recognized"] == 6
                assert not after["counts"]["excludedReactions"]
                outcomes.append(ev("sent.map(m=>[m.state,m.revision,m.suspended,m.counts,m.targets])"))
                if enabled:
                    assert baseline == ev("attempt().inventory.map(c=>[c.control,c.identity,c.baseline,c.reviewed,c.admitted])")
                    assert ev("attempt().inventory.every(c=>c.monitored && c.verified && c.connected)")
                    # Force timeline eviction after the decision.
                    ev("()=>{for(let i=0;i<240;i++)session.command(original)}")
                    assert ev("attempt().omitted>0 && !attempt().events.some(e=>e.type==='review recovered')")
                    result, = ev("attempt().rows.filter(r=>r.recovery).map(r=>r.recovery)")
                    assert result["matched"] and not result["changed"] and result["outcome"] == "verified"
                    assert result["secondMs"] - result["firstMs"] == result["separationMs"] == gap + 50
                    assert ev("attempt().animation.renewals===3 && attempt().animation.recoveries===1")
                    ev("scan()")
                    assert ev("report().summary.retry.changes.every(c=>c.monitoredNow && !c.bindingChanged"
                              " && !c.identityChanged && c.verifiedNow && c.verifiedBefore)")
                finish(f"five controls, six targets, {gap} ms at presentation expiry · recording {enabled}")
            assert outcomes[0] == outcomes[1]

        # Two active strips share the presentation timer. A has five controls,
        # including three targets. B has two targets. A third strip has one.
        def overlap(record=True, held=False):
            start(five, record, multiple=True)
            if held:
                ev("""async ()=>{const copy=controls[4].cloneNode(true);
                    await copy.querySelector('img').decode();controls[4].replaceWith(copy);controls[4]=copy}""")
            initial = ev("sent.at(-1)")
            assert initial["counts"]["recognized"] == initial["counts"]["reactions"] == 6
            assert initial["counts"]["held"] == int(held)
            ev("""window.inventory=()=>attempt().inventory.filter(c=>c.present).map(c=>[
                    c.row,c.control,c.identity,c.baseline,c.monitored,c.reviewed,c.held,c.admitted]);
                window.rowA=()=>attempt().rows.find(r=>r.verification?.controls===5);
                window.rowB=()=>attempt().rows.find(r=>r.verification?.controls===2);
                window.other=strips[0].querySelector('img');
                window.endB=()=>other.classList.remove('hideEmoji_fixture');
                window.write=()=>art.style.marginLeft=(parseInt(art.style.marginLeft||0)+1)+'px';
                window.consent=()=>({cmd:'start',revision:sent.at(-1).revision,typed:'DELETE',ack:true,
                    keys:sent.at(-1).targets.filter(t=>!t.held).map(t=>t.key)});
                window.original=consent()""")
            baseline = ev("inventory()") if record else None
            ev("other.classList.add('hideEmoji_fixture');paint()")
            advance(800)
            page.clock.fast_forward(80)
            advance(35)
            ev("clearPaint()")  # 915
            advance(15)
            if record:
                assert ev("rowA().recovery.firstMs===930 && rowB().verification.active")
            advance(50)
            if record:
                assert ev("rowA().recovery.secondMs===980 && rowA().recovery.matched && rowB().verification.active")
            ev("window.queued=consent();session.command(queued)")
            assert ev("sent.at(-1).suspended && sent.at(-1).counts.reactions===6")
            return initial["targets"], baseline

        def check_overlap(initial, baseline, excluded=False):
            ev("session.command(original);session.command(queued)")
            result = ev("sent.at(-1)")
            assert result["state"] == "review" and not result["suspended"]
            assert result["targets"] == (initial[:3] if excluded else initial)
            counts = result["counts"]
            assert counts["recognized"] == 6 and counts["reactions"] == (3 if excluded else 6)
            assert counts["excludedReactions"] == (3 if excluded else 0)
            assert counts["held"] == sum(t["held"] for t in result["targets"])
            assert counts["admittedReactions"] == counts["reactions"] - counts["held"]
            if baseline is None:
                assert not ev("report()")
                return
            assert len(baseline) == 8
            assert ev("rowB().recovery.matched && rowB().monitored && rowB().rowMonitored")
            assert ev("attempt().animation.excludedRows") == int(excluded)
            assert ev("attempt().animation.recoveries") == int(not excluded)
            if excluded:
                row = ev("rowA()")
                assert not row["monitored"] and not row["rowMonitored"]
                assert row["stripExclusion"] == "stabilization deadline"
                assert row["recovery"]["outcome"] == "expired" and not row["recovery"]["matched"]
                assert row["previousRecovery"]["secondMs"] == 980
                assert ev("attempt().inventory.filter(c=>c.row===rowA().row && c.present).every(c=>"
                          "!c.monitored && !c.admitted && !c.reviewed && c.disposition==='strip excluded')")
                assert ev("inventory().filter(c=>c[0]!==rowA().row)") == [c for c in baseline if c[0] != row["row"]]
            else:
                assert ev("inventory()") == baseline
                assert ev("rowA().recovery.matched && rowA().monitored && !rowA().stripExclusion")
                assert ev("attempt().inventory.filter(c=>c.present).every(c=>c.monitored && c.verified)")

        for writes in ((), (990,), (999,), (1001,), (985, 990, 999)):
            parity = []
            for record in (True, False):
                initial, baseline = overlap(record, held=len(writes)>1)
                now = 980
                for at in sorted((*writes, 995, 1000)):
                    advance(at-now)
                    now = at
                    if at == 995:
                        ev("endB()")
                    elif at == 1000:
                        assert ev("sent.at(-1).suspended && sent.at(-1).counts.reactions===6")
                        if record:
                            assert ev("rowB().recovery.firstMs===1000 && !rowB().recovery.matched")
                    else:
                        ev("write()")
                        if record:
                            row = ev("rowA()")
                            assert row["previousRecovery"]["matched"] and row["previousRecovery"]["secondMs"] == 980
                            assert row["previousRecovery"]["revokedMs"] == writes[0]
                            current = row["recovery"]
                            assert current["outcome"] == "pending" and not current["matched"] and current["firstMs"] is None
                            assert current["ms"] == 930 and current["resetRemainingMs"] == 1080-at
                            assert current["windowOpenAtReset"] and not row["verification"]["matched"]
                advance((1052 if now > 1000 else 1050)-now)
                check_overlap(initial, baseline)
                if record:
                    pair = ev("rowA().recovery")
                    expected_first = 1002 if now > 1000 else 1000
                    assert pair["firstMs"] == (expected_first if writes else 930)
                    assert pair["separationMs"] == 50 and pair["outcome"] == "verified"
                    assert pair["changed"] == bool(writes) and pair["secondMs"] < 1080
                parity.append(ev("sent.map(m=>[m.state,m.revision,m.suspended,m.counts,m.targets])"))
                finish(f"overlap · style writes {writes} · recording {record}")
            assert parity[0] == parity[1]

        for writes in ((990, 1010, 1030, 1050, 1070), (1031,), (3010,)):
            parity = []
            for record in (False, True):
                initial, baseline = overlap(record)
                now = 980
                for at in writes:
                    advance(at-now)
                    now = at
                    ev("write()")
                if record:
                    assert ev("rowA().recovery.windowOpenAtReset") == (now < 1080)
                advance(max(1080, now+50)-now)
                assert ev("sent.at(-1).suspended && sent.at(-1).counts.reactions===3")
                advance(3100-max(1080, now+50))
                if record:
                    assert ev("attempt().animation.renewals===3 && !rowA().verification.matched")
                ev("endB()")
                advance(150)
                check_overlap(initial, baseline, excluded=True)
                parity.append(ev("sent.map(m=>[m.state,m.revision,m.suspended,m.counts,m.targets])"))
                if record:
                    ev("()=>{for(let i=0;i<240;i++)session.command(original)}")
                    assert ev("attempt().omitted>0 && rowA().previousRecovery.matched && rowB().recovery.matched")
                    assert ev("rowA().recovery.outcome==='expired' && rowA().recovery.endMs") == (3050 if now > 1080 else 1080)
                finish(f"overlap · sibling renewals cannot extend A · writes {writes} · recording {record}")
            assert parity[0] == parity[1]

        initial, baseline = overlap()
        advance(10)
        ev("paint()")
        advance(120)
        assert ev("rowA().lastInterruption.outcome==='interrupted' && rowA().previousRecovery.secondMs===980")
        ev("clearPaint();endB()")
        advance(100)
        check_overlap(initial, baseline)
        assert ev("rowA().recovery.ms===1150 && rowA().recovery.secondMs===1200")
        finish("overlap · timed renewed animation on A earns a distinct interval")

        for order in ((0, 1, 2), (2, 0, 1), (1, 2, 0)):
            start(five, multiple=True)
            initial = ev("sent.at(-1).targets")
            before = ev("attempt().inventory.map(c=>[c.control,c.identity,c.baseline])")
            ev("""window.arts=strips.map(s=>s.querySelector('img'));
                arts.forEach(i=>i.classList.add('hideEmoji_fixture'))""")
            advance(910)
            for index in order:
                ev("i=>arts[i].classList.remove('hideEmoji_fixture')", index)
                advance(50)
                assert ev("sent.at(-1).suspended && sent.at(-1).counts.reactions===6")
            advance(50)
            assert ev("!sent.at(-1).suspended && sent.at(-1).targets") == initial
            assert ev("attempt().inventory.filter(c=>c.monitored && c.verified).map(c=>[c.control,c.identity,c.baseline])") == before
            assert ev("attempt().rows.filter(r=>r.recovery?.matched).length===3")
            finish(f"three independent strips · settlement order {order}")

        for label, change in (
            ("ownership", "controls[2].parentElement.classList.remove('reactionMe_fixture')"),
            ("identity", "art.alt='👍'"),
            ("selection", "controls[2].ariaPressed='false'"),
            ("navigation", "window.dispatchEvent(new PopStateEvent('popstate'))"),
            ("close", "session.close()"),
            ("retry", "endB();scan()"),
        ):
            initial, _ = overlap()
            advance(10)
            cancelled = label in ("close", "retry")
            if cancelled:
                ev("write()")
            ev(change)
            old = "report().previousAttempts[0]" if label == "retry" else "attempt()"
            row = ev(old + ".rows.find(r=>r.previousRecovery)")
            assert row["previousRecovery"]["secondMs"] == 980 and not row["recovery"]["matched"]
            assert row["recovery"]["outcome"] == ("closed suspended" if cancelled else "invalidated")
            observed = ev("JSON.stringify(sent)")
            advance(2000)
            assert ev("JSON.stringify(sent)") == observed
            if label == "retry":
                assert ev("sent.at(-1).documentScan===2 && !sent.at(-1).suspended && sent.at(-1).targets") == initial
            elif not cancelled:
                assert ev("sent.at(-1).state==='ended' && !attempt().animation.recoveries")
            finish("overlap · " + label + " after successful pair")

        # One row completes a pair while a second holds across the deadline,
        # then starts its own pair. Changes on the second row cannot erase the first.
        for unstable in (False, True):
            start(five, multiple=True)
            before = ev("sent.at(-1).targets")
            ev("window.other=strips[0].querySelector('img');other.classList.add('hideEmoji_fixture');paint()")
            advance(960)
            ev("clearPaint()")
            advance(40)
            assert ev("attempt().rows.filter(r=>r.recovery?.outcome==='pending').length===1")
            advance(50)
            assert ev("sent.at(-1).suspended && sent.at(-1).targets.length===6")
            assert ev("attempt().rows.some(r=>r.recovery?.matched && r.verification.controls===5)")
            ev("other.classList.remove('hideEmoji_fixture')")
            advance(50)
            if unstable:
                for i in range(3):
                    advance(40)
                    ev(f"other.style.marginTop='{i+1}px'")
                advance(30)
            else:
                advance(50)
            rows = ev("attempt().rows.filter(r=>r.recovery)")
            assert len(rows) == 2 and sum(r["recovery"]["matched"] for r in rows) == 2 - unstable
            assert ev("!sent.at(-1).suspended && attempt().animation.renewals===1")
            if unstable:
                assert ev("attempt().animation.outcome==='excluded' && !attempt().animation.recoveries")
                assert ev("sent.at(-1).targets") == [t for t in before if t["id"] != before[0]["id"]]
            else:
                assert ev("sent.at(-1).targets") == before
            assert ev("attempt().inventory.filter(c=>c.row===attempt().rows.find(r=>r.verification?.controls===5).row)"
                      ".every(c=>c.monitored && c.verified)")
            finish(f"independent stabilization across a sibling renewal · second row unstable {unstable}")

        for index in (0, 1, 4):
            start(five)
            ev("paint()")
            advance(960)
            ev("clearPaint()")
            advance(40)
            ev(f"window.secondArt=controls[{index}].querySelector('img');secondArt.classList.add('hideEmoji_fixture')")
            advance(200)
            assert ev("sent.at(-1).suspended && !attempt().animation.recoveries")
            ev("secondArt.classList.remove('hideEmoji_fixture')")
            advance(50)
            assert ev("sent.at(-1).suspended && attempt().rows.some(r=>r.lastInterruption && !r.recovery.matched)")
            advance(50)
            assert ev("!sent.at(-1).suspended && attempt().inventory.filter(c=>c.monitored).length===5")
            assert ev("attempt().rows.some(r=>r.recovery?.separationMs===50 && r.recovery.matched)")
            finish(f"second animation interrupts the first pair · control {index}")

        start(five)
        ev("paint();controls[1].querySelector('img').classList.add('hideEmoji_fixture')")
        advance(960)
        ev("clearPaint()")
        advance(100)
        assert ev("sent.at(-1).suspended && !attempt().rows.some(r=>r.recovery)")
        ev("controls[1].querySelector('img').classList.remove('hideEmoji_fixture')")
        advance(100)
        assert ev("attempt().animation.recoveries===1 && sent.at(-1).counts.reactions===3")
        finish("simultaneous Super Reactions require both controls to settle")

        start()
        ev("paint()")
        advance(960)
        ev("clearPaint()")
        advance(40)
        ev("session.close()")
        before = ev("JSON.stringify(report())")
        advance(2000)
        assert ev("JSON.stringify(report())") == before
        assert ev("attempt().rows.some(r=>r.recovery?.outcome==='closed suspended' && !r.recovery.matched)")
        finish("close cancels the pending second reading")

        start()
        ev("paint()")
        advance(960)
        ev("clearPaint()")
        advance(40)
        ev("scan()")
        advance(2000)
        assert ev("sent.at(-1).documentScan===2 && sent.length===3 && !sent.at(-1).suspended")
        assert ev("report().previousAttempts[0].rows.some(r=>r.recovery?.outcome==='closed suspended')")
        finish("retry cancels the pending second reading")

        for remaining in (100, 51, 50, 49, 25, 10, 1, 0, -1):
            start()
            ev("paint()")
            advance(1000 - remaining)
            ev("clearPaint()")
            advance(49)
            assert ev("sent.at(-1).suspended && sent.at(-1).counts.reactions===1")
            advance(101)
            assert ev("!sent.at(-1).suspended && sent.at(-1).counts.reactions===1")
            assert ev("attempt().rows.some(r=>r.recovery?.matched && r.recovery.separationMs>=50)")
            finish(f"animation clears with {remaining} ms left")

        for delay in (51, 99, 100, 149, 150, 190):
            start(SUPER_CHIP)
            ev("paint()")
            advance(960)
            ev("clearPaint()")
            advance(40)
            assert ev("sent.at(-1).suspended && attempt().rows.some(r=>r.recovery?.originalRemainingMs===0)")
            page.clock.fast_forward(delay)
            result, = ev("attempt().rows.filter(r=>r.recovery).map(r=>r.recovery)")
            assert not ev("sent.at(-1).suspended")
            assert result["budgetMs"] == 150 and result["matched"] == (delay < 150)
            if delay < 150:
                assert result["separationMs"] == delay and ev("sent.at(-1).counts.reactions===1")
            else:
                assert result["outcome"] == "expired" and result["reason"] == "stabilization deadline"
                assert ev("report().summary.reviewed===0 && !attempt().animation.recoveries")
            finish(f"post-animation callback delayed to {delay} ms")

        start()
        ev("paint()")
        advance(960)
        ev("clearPaint()")
        advance(100)
        assert ev("report().summary.animation.outcome==='verified' && report().summary.reviewed===1")
        assert ev("attempt().rows.some(r=>r.recovery?.separationMs===50 && r.recovery.matched)")
        finish("late animation receives a fresh pair across the old deadline")

        start()
        ev("paint()")
        advance(960)
        ev("clearPaint()")
        page.clock.fast_forward(52)
        assert ev("attempt().rows.some(r=>r.recovery?.originalRemainingMs===-12 && !r.recovery.matched)")
        advance(50)
        assert ev("report().summary.reviewed===1 && attempt().animation.recoveries===1")
        finish("first complete timer already beyond the presentation deadline")

        start()
        ev("""()=>{
            const layer=document.createElement('div');
            layer.className='effectsWrapper_privateValue';
            layer.ariaHidden='true';
            controls[0].append(layer);
            window.layer=layer;
        }""")
        ev("""()=>{
            const root=document.createElement('div');
            root.innerHTML='<span>'.repeat(50)+'<canvas tabindex="0" privateValue="privateValue"></canvas>'+'</span>'.repeat(50);
            const bad=root.querySelector('canvas');
            bad.setAttributeNS('urn:privateValue','privateValue:secret','privateValue');
            layer.append(root);
        }""")
        failure = ev("attempt().stripFailure.structure")
        assert failure["attributeName"] == "tabindex" and failure["attribute"] == "interaction"
        assert failure["failed"]["parents"] == ["span"] * 6 and failure["failed"]["other"] == 2
        assert failure["added"][0]["truncated"] and ev("attempt().completeness.structuralTruncations>0")
        ev("scan()")
        advance(1300)
        assert ev("report().previousAttempts[0].retained.invalidation.comparison==='reaction strip conflict'")
        finish("first failure beyond sample, unknown attributes and namespace redaction across retry")

        start()
        ev("""()=>{
            const el=document.createElement('privatevalue-widget');
            el.setAttribute('privatevalue','privateValue');
            el.id='privateValue'; el.textContent='privateValue'; el.ariaLabel='privateValue';
            el.setAttribute('href','https://privateValue.invalid/');
            art.classList.add('hideEmoji_privateValue');
            controls[0].append(el);
        }""")
        assert ev("attempt().stripFailure.structure.failed.tag==='other'")
        finish("unknown custom element and sensitive markup stay local")

        start()
        ev("""()=>{
            const native=window.structuredClone;
            window.structuredClone=()=>{throw Error('PrivateDiagnosticException')};
            scan();
            window.structuredClone=native;
        }""")
        assert ev("sent.at(-1).counts.admittedReactions===1 && attempt().completeness.serializationFailures>0")
        assert ev("report().summary.incomplete")
        finish("serialization failure is isolated")

        start()
        sizes = ev("""()=>{
            const t=createDiscordWiperTrace();
            const host={row:{}};
            for(let i=0;i<150;i++) {
                t.record('row',{}, {});
                t.record('failedVisit',host.row,'interruption');
                t.record('comparison',host.row,{result:'insufficient separation'});
                t.event('review animation detected');
            }
            return t.report;
        }""")
        assert len(sizes["rows"]) == 128 and sizes["completeness"]["rowsOmitted"]
        assert len(sizes["rows"][1]["stability"]["samples"]) == 8 and sizes["completeness"]["comparisonsOmitted"]
        assert len(sizes["retained"]["suspensions"]) == 12 and sizes["completeness"]["windowsOmitted"] == 138
        assert len(sizes["retained"]["findings"]) == 1 and sizes["retained"]["firstDecisive"]["occurrences"] == 150
        limits = ev("""()=>{
            const t=createDiscordWiperTrace();
            const host={row:{}};
            const readings=new Map(Array.from({length:150},()=>[{}, {reason:'unavailable'}]));
            t.record('observe',host,{readings,verified:[],groups:[],reasons:new Set(),simplified:[]},'initial');
            for(let i=0;i<50;i++) t.record('failedVisit',{},'no history scroller');
            return t.report;
        }""")
        assert len(limits["inventory"]) == 128 and limits["completeness"]["controlsOmitted"] == 22
        assert len(limits["retained"]["findings"]) == 32 and limits["completeness"]["findingsOmitted"] == 18
        bounded = ev("""()=>{
            const t=createDiscordWiperTrace();
            t.event('sample',()=>{throw Error('PrivateDiagnosticException')});
            for(let i=0;i<2200;i++) t.ref({});
            t.event('review strip comparison',()=>({category:'ownership',disposition:'invalidate'}));
            for(let i=0;i<600;i++) t.event('sample',()=>({i}));
            return t.report;
        }""")
        assert bounded["completeness"]["referenceExhausted"] and bounded["completeness"]["collectionFailures"] == 1
        assert bounded["retained"]["firstDecisive"]["reason"] == "ownership"
        assert bounded["omitted"] == 218 and len(bounded["events"]) == 384
        assert "PrivateDiagnosticException" not in json.dumps(bounded)
        finish("reference and event overflow retain decisive evidence")

        # Wall clock around the same synchronous, preloaded fixture. No
        # threshold on shared test hosts. Include the existing passive scan.
        start(recording=False)
        timings = {True: [], False: []}
        for index in range(12):
            for enabled in (bool(index % 2), not bool(index % 2)):
                begin = perf_counter()
                admitted = ev("enabled=>{filter.recordDiagnostics=enabled;scan();return sent.at(-1).counts.admitted}", enabled)
                elapsed = (perf_counter() - begin) * 1000
                assert admitted == 1
                timings[enabled].append(elapsed)
        print("Lifecycle median scan ms (12 each)", {k: round(median(v), 2) for k, v in timings.items()})
        finish("preloaded scan overhead and admission parity")
    return count


if __name__ == "__main__":
    with sync_playwright() as pw:
        with pw.chromium.launch(chromium_sandbox=True, executable_path=os.environ["CHROMIUM"]) as browser:
            print(lifecycle_checks(browser), "lifecycle checks passed")
