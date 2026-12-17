"""First review on intercepted DM markup. Installed tests reuse only the DOM fixture."""
from diagnostics import SECRETS
from live import ACCOUNT, NORMAL_CHIP, SUPER_CHIP, OTHER, OWN, PEER, ROOT, grouped_markup, scene_markup

CONTINUATION = "100000000000099"


def simplified_dm(page, fail=False):
    page.evaluate("""([html,chip,own,fail]) => {
        const side = document.createElement('aside');
        side.textContent = 'Profile';
        side.style.cssText = 'position:fixed;right:0;top:0;width:20%;height:100%';
        document.body.append(side);
        document.querySelector('header button').ariaLabel = 'Hide User Profile';
        window.list = document.querySelector('ol');
        window.head = list.lastElementChild;
        const wrapper = document.createElement('div');
        wrapper.className = 'message_fixture groupStart_fixture';
        wrapper.append(...head.childNodes);
        head.append(wrapper);
        list.insertAdjacentHTML('beforeend',html);
        window.row = list.lastElementChild;
        window.stamp = row.querySelector('time');
        window.author = head.querySelector('a');
        row.querySelector('.reaction_fixture').outerHTML =
            '<div class="reaction_fixture reactionInner_fixture reactionMe_fixture">' +
            '<img class="emoji" src="/assets/emoji.svg" alt="👀" width="16" height="16">' +
            '<div class="reactionCount_fixture">1</div></div>';
        list.style.cssText='height:140px;width:55%;overflow:auto;overflow-anchor:none';
        for (const el of list.children) el.style.minHeight='210px';
        window.moves = [];
        window.actions = [];
        document.addEventListener('click',e=>{ if (e.target.closest('li')) actions.push(e.type); });
        list.onscroll = () => {
            moves.push([list.scrollTop,document.hasFocus()]);
            if (list.scrollTop < 200) return;
            const simple = row.querySelector('.reaction_fixture.reactionInner_fixture');
            if (!simple) return;
            if (fail || !document.hasFocus()) {
                fail = false;
                stamp.replaceWith(stamp.cloneNode(true));
                list.scrollTop = 0;
                return;
            }
            simple.outerHTML = chip;
            list.insertAdjacentHTML('beforeend',list.firstElementChild.outerHTML.replaceAll(own,'100000000000098'));
            setTimeout(()=>{list.scrollTop -= 8;},55);
        };
    }""", [grouped_markup(CONTINUATION, OTHER), NORMAL_CHIP, OWN, fail])
    page.evaluate("Promise.all([...document.images].map(i=>i.decode()))")


def first_scan_checks(browser):
    passed = 0
    with browser.new_context(offline=True, service_workers="block", timezone_id="UTC") as ctx:
        path, html = scene_markup(True)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.clock.install()

        def local(route):
            if route.request.is_navigation_request() and route.request.url == "https://discord.com" + path:
                route.fulfill(body=html, content_type="text/html; charset=utf-8")
            elif route.request.resource_type == "image":
                route.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>',
                              content_type="image/svg+xml")
            else:
                errors.append(route.request.url)
                route.abort()

        ctx.route("**/*", local)

        def start(record=True, focused=False, second_host=False):
            page.goto("https://discord.com" + path)
            simplified_dm(page)
            if second_host:
                page.evaluate("""id => row.insertAdjacentHTML('afterend',
                    row.outerHTML.replaceAll(id,'100000000000100'))""", CONTINUATION)
            for name in ("filters", "dom", "diagnostics", "trace", "session"):
                page.add_script_tag(content=(ROOT / "extension/live" / (name + ".js")).read_text(encoding="utf-8"))
            page.clock.pause_at(page.evaluate("new Date(Date.now()+1000).toISOString()"))
            page.evaluate("""([recordDiagnostics,focused])=>{
                window.focused=focused;
                document.hasFocus=()=>window.focused;
                window.sent=[];
                window.connect=()=>createDiscordWiperSession(m=>sent.push(m),()=>{});
                window.session=connect();
                window.scan=()=>session.command({cmd:'scan',filter:{kind:'one-to-one',messages:true,
                    reactions:true,everything:true,displayName:'Same name',zone:'UTC',recordDiagnostics}});
                scan();
            }""", [record, focused])

        def done(label):
            nonlocal passed
            assert not errors, errors
            assert page.evaluate("!actions.length && !discordWiperActionInProgress()")
            page.clock.resume()
            passed += 1
            print("PASS  first scan · " + label)

        def focus():
            page.evaluate("focused=true; window.dispatchEvent(new Event('focus'))")

        def assert_handoff_idle():
            assert page.evaluate("!moves.length && !list.scrollTop && !actions.length && !sent.some(m=>m.state==='review')")
            report = page.evaluate("discordWiperDiagnostics.latest()")
            if report:
                events = report["executionDiagnostics"]["events"]
                assert not any(e["type"] in ("recognition positioning requested", "recognition to preparation",
                    "inspection pin created", "reaction preparation checked", "dispatch") for e in events)
                assert not any(s in str(report) for s in SECRETS + ("Same name", "https://", "<div"))
                return [e for e in events if e["type"] == "reaction eligible" and e["source"] == "handoff"]

        def check_retry(variant):
            focus()
            page.evaluate("scan()")
            page.clock.run_for(1500)
            review = page.evaluate("sent.at(-1)")
            assert review["state"] == "review" and not any(review["dynamic"].values()), review
            assert [(t["id"],t["held"]) for t in review["targets"]] == [
                (OWN, False), (OTHER, False), (CONTINUATION, True)], review
            assert review["targets"][-1]["variant"] == variant
            report = page.evaluate("discordWiperDiagnostics.latest()")
            if report:
                events = report["executionDiagnostics"]["events"]
                assert any(e["type"]=="reaction preparation checked" and e["executionHeld"] for e in events)
                assert any(e["type"]=="scan complete" and e["held"]==1 and e["admitted"]==2 for e in events)
                assert not any(e["type"]=="dispatch" for e in events)
            return report

        # Simulate focus return while Chromium delivers actual DOM mutations
        # to the shipped observer. No test hooks in the session controller.
        for record in (False, True):
            for mode in ("close", "timeout", "stabilization", "invalidation"):
                start(record)
                page.clock.run_for(200)
                if mode == "stabilization":
                    focus()
                    page.clock.run_for(75)
                super_chip = mode in ("stabilization", "invalidation")
                page.evaluate("chip=>row.querySelector('.reaction_fixture').outerHTML=chip",
                              SUPER_CHIP if super_chip else NORMAL_CHIP)
                page.evaluate("Promise.all([...document.images].map(i=>i.decode()))")
                assert page.evaluate("discordWiperActionInProgress()")
                if mode in ("close", "stabilization"):
                    page.evaluate("session.close();session=connect()")
                elif mode == "timeout":
                    page.clock.run_for(1200)
                    assert page.evaluate("sent.at(-1).note.includes('did not regain focus')")
                else:
                    page.evaluate("stamp.replaceWith(stamp.cloneNode(true))")
                    assert page.evaluate("sent.at(-1).state==='ended'")
                promoted = assert_handoff_idle()
                report = check_retry("super" if super_chip else "normal")
                if record:
                    assert len(promoted)==1 and promoted[0]["executionHeld"]
                    if mode in ("timeout", "invalidation"):
                        first, = report["previousAttempts"]
                        assert first["failed"] and promoted[0] in first["events"]
                else:
                    assert report is None
                done(f"handoff promotion survives {mode}, recording {record}")

        # A cancellation can precede observer delivery. A simultaneous
        # invalidation can also stop processing before discovery is safe.
        for mode in ("same-turn close", "row replacement", "duplicate", "conflicting variants", "selection changed"):
            start()
            markup = NORMAL_CHIP
            if mode == "duplicate":
                markup += NORMAL_CHIP
            if mode == "conflicting variants":
                markup += SUPER_CHIP
            page.evaluate("""([html,mode]) => {
                row.querySelector('.reaction_fixture').outerHTML=html;
                if (mode==='same-turn close') session.close();
                if (mode==='row replacement') row.replaceWith(row.cloneNode(true));
            }""", [markup, mode])
            if mode == "selection changed":
                page.evaluate("row.querySelector('[aria-pressed]').ariaPressed='false'")
            if mode in ("selection changed", "row replacement"):
                assert page.evaluate("sent.at(-1).state==='ended'")
            promoted = assert_handoff_idle()
            if mode != "selection changed":
                assert not promoted
            page.evaluate("session.close()")
            if mode in ("duplicate", "conflicting variants"):
                page.evaluate("row.querySelectorAll('.reaction_fixture')[1].parentElement.remove()")
            if mode == "selection changed":
                page.evaluate("row.querySelector('[aria-pressed]').ariaPressed='true'")
            page.evaluate("session=connect()")
            check_retry("normal")
            done("interrupted handoff fails closed on " + mode)

        # Resolve an interrupted strip, then present a different initially
        # interactive chip on that host outside any review. Only the original
        # promoted identity should carry the hold into the third scan.
        start()
        page.evaluate("""chip=>{
            row.querySelector('.reaction_fixture').outerHTML=chip;
            session.close();
            session=connect();
        }""", NORMAL_CHIP)
        check_retry("normal")
        page.evaluate("""chip=>{
            session.close();
            row.querySelector('.reaction_fixture').parentElement.insertAdjacentHTML('afterend',chip);
        }""", SUPER_CHIP.replace("👀","👍").replace("eyes,", "thumb,"))
        page.evaluate("Promise.all([...document.images].map(i=>i.decode()))")
        page.evaluate("session=connect();scan()")
        page.clock.run_for(1500)
        review = page.evaluate("sent.at(-1)")
        assert review["state"]=="review"
        assert [(t["variant"],t["held"]) for t in review["targets"] if t["id"]==CONTINUATION] == [
            ("normal",True), ("super",False)]
        done("resolved handoff hold stays specific to the promoted identity")

        start(second_host=True)
        other_super = SUPER_CHIP.replace("👀","👍").replace("eyes,", "thumb,")
        page.evaluate("""([first,second,own]) => {
            list.lastElementChild.querySelector('.reaction_fixture').outerHTML=second;
            row.querySelector('.reaction_fixture').outerHTML=first+second;
            list.insertAdjacentHTML('beforeend',list.firstElementChild.outerHTML.replaceAll(own,'100000000000098'));
        }""", [NORMAL_CHIP,other_super,OWN])
        page.evaluate("Promise.all([...document.images].map(i=>i.decode()))")
        promoted = assert_handoff_idle()
        assert len(promoted)==3 and len({e["row"] for e in promoted})==2 and all(e["executionHeld"] for e in promoted)
        focus()
        page.clock.run_for(3000)
        review = page.evaluate("sent.at(-1)")
        assert review["state"]=="review" and review["loaded"]==4 and page.evaluate("list.children.length===5")
        assert {t["key"] for t in review["targets"] if t["held"]} == {
            CONTINUATION+"/👀/normal", CONTINUATION+"/👍/super", "100000000000100/👍/super"}
        assert [t["id"] for t in review["targets"] if not t["held"]] == [OWN, OTHER]
        events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
        types = [e["type"] for e in events]
        assert types.index("recognition viewport stable") < types.index("recognition to preparation") < types.index("inspection pin created")
        assert "dispatch" not in types and review["dynamic"]["selectedSuper"]==2
        done("two original hosts, three promoted identities, one unrelated late row")

        for delay, record in ((0, True), (280, False), (280, True), (850, True)):
            start(record, not delay)
            if delay:
                page.clock.run_for(delay)
                assert page.evaluate("!moves.length && !list.scrollTop && sent.at(-1).note.includes('regain focus')")
                focus()
                page.clock.run_for(95)
                page.evaluate("list.scrollTop=35")
                page.clock.run_for(90)
                assert page.evaluate("list.scrollTop===35")
            page.clock.run_for(250)
            # Scroll delivery and image decoding use real browser frames even
            # when the session's observation timers use Playwright's clock.
            page.wait_for_function("list.children.length===4", timeout=3000)
            page.evaluate("Promise.all([...document.images].map(i=>i.decode()))")
            page.clock.run_for(1200)
            page.wait_for_function("moves.length>=2", timeout=3000)
            review = page.evaluate("sent.at(-1)")
            assert review["state"] == "review" and review["loaded"] == 3, review
            assert [t["id"] for t in review["targets"]] == [OWN, OTHER, CONTINUATION]
            assert [t["held"] for t in review["targets"]] == [False, False, True]
            assert page.evaluate("list.children.length===4 && moves.length>=2 && moves.every(m=>m[1])")
            report = page.evaluate("discordWiperDiagnostics.latest()")
            if record:
                events = report["executionDiagnostics"]["events"]
                types = [e["type"] for e in events]
                if delay:
                    assert types.index("document focus changed") < types.index("recognition viewport stable") < types.index("recognition positioning requested")
                    assert types.count("history scroll changed") >= 2
                assert any(e["type"] == "reaction preparation checked" and e["ready"] and e["executionHeld"] for e in events), types
            else:
                assert report is None
            done(f"original grouped hosts only, focus delay {delay} ms, recording {record}")

        for label, mutation, category in (
            ("row replaced", "row.replaceWith(row.cloneNode(true))", "different row node"),
            ("row missing", "row.remove()", "missing original row"),
            ("duplicate", "list.append(row.cloneNode(true))", "duplicate row identity"),
            ("ID reversed", "const id=row.id;row.id+='0';row.id=id", "relevant ID attribute mutation"),
            ("stamp replaced", "stamp.replaceWith(stamp.cloneNode(true))", "timestamp node replacement"),
            ("date changed", "stamp.dateTime='2024-01-01T00:00:00Z'", "timestamp value mismatch"),
            ("date reversed", "const v=stamp.dateTime;stamp.dateTime='';stamp.dateTime=v", "repeated identity attribute"),
            ("header replaced", "author.replaceWith(author.cloneNode(true))", "header replacement"),
            ("group broken", "head.firstElementChild.classList.remove('groupStart_fixture')", "group ancestry change"),
            ("author", f"author.href='/users/{ACCOUNT}'", "author identity mismatch"),
            ("display name", "author.textContent='PrivateDisplayName'", "display name mismatch"),
            ("account", f"document.querySelector('aside a').href='/users/{PEER}'", "account or ownership mismatch"),
            ("permission", "document.querySelector('[contenteditable]').contentEditable='false'", "access mismatch"),
            ("navigation", "window.dispatchEvent(new PopStateEvent('popstate'))", "navigation or visibility change"),
            ("access reversal", "const c=document.querySelector('[contenteditable]');c.contentEditable='false';c.contentEditable='true'", "repeated scope attribute"),
        ):
            start()
            page.evaluate("() => {" + mutation + "}")
            focus()
            page.clock.run_for(1500)
            assert page.evaluate("!moves.length && sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')"), label
            events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
            invalid, = [e for e in events if e["type"] == "review invalidated"]
            assert invalid["stage"] == "handoff" and invalid["comparison"] == category, (label, invalid)
            assert not any(s in str(events) for s in SECRETS)
            done("reject " + label)

        for mode in ("timeout", "unstable", "focus loss", "close", "close during recognition", "relaunch"):
            start()
            if mode in ("unstable", "focus loss", "close during recognition"):
                focus()
                page.clock.run_for(60)
            if mode == "unstable":
                page.evaluate("setInterval(()=>list.scrollTop=list.scrollTop ? 0 : 5,50)")
            elif mode == "focus loss":
                page.evaluate("focused=false")
            elif mode.startswith("close") or mode == "relaunch":
                if mode == "close during recognition":
                    page.clock.run_for(165)
                    page.wait_for_function("moves.length>0", timeout=3000)
                    assert page.evaluate("discordWiperActionInProgress()")
                page.evaluate("session.close()")
                if mode == "relaunch":
                    focus()
                    page.evaluate("session=connect();scan()")
                    page.wait_for_function("list.children.length===4", timeout=3000)
            page.clock.run_for(2000)
            events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
            if mode == "relaunch":
                assert page.evaluate("sent.filter(m=>m.state==='review').length===1")
                assert sum(e["type"]=="recognition positioning requested" for e in events)==1
            elif mode.startswith("close"):
                assert events[-1]["type"] == "review closed" and events[-2]["type"] == "scan cancelled"
                assert not page.evaluate("sent.some(m=>m.state==='review')")
            else:
                assert page.evaluate("sent.at(-1).state==='ended' && list.scrollTop<10")
                failure, = [e for e in events if e["type"] == "review invalidated"]
                assert failure["comparison"] == {"timeout":"focus timeout","unstable":"viewport timeout","focus loss":"focus lost"}[mode]
            done(mode)

        start()
        page.evaluate("stamp.replaceWith(stamp.cloneNode(true))")
        focus()
        page.evaluate("scan()")
        page.wait_for_function("list.children.length===4", timeout=3000)
        page.clock.run_for(1300)
        assert page.evaluate("sent.at(-1).state==='review'")
        page.evaluate("session.close()")
        report = page.evaluate("discordWiperDiagnostics.latest()")
        first, = report["previousAttempts"]
        assert first["attempt"] == 1 and first["failed"] and first["events"][-1]["type"] == "ended"
        assert report["executionDiagnostics"]["attempt"] == 2
        assert report["executionDiagnostics"]["events"][-1]["type"] == "review closed"
        assert not any(s in str(report) for s in SECRETS + ("Same name", "https://", "2026-11-11", "<div"))
        done("failure and successful retry survive closure without raw evidence")

        start()
        lengths = []
        for _ in range(11):
            page.clock.run_for(1100)
            lengths.append(page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events.length"))
            page.evaluate("scan()")
        page.clock.run_for(1100)
        report = page.evaluate("discordWiperDiagnostics.latest()")
        assert [a["attempt"] for a in report["previousAttempts"]] == [1,10,11]
        assert report["executionDiagnostics"]["attempt"] == 12
        assert report["historyOmitted"] == dict(attempts=8, events=sum(lengths[1:9]), surfaceChanges=0)
        done("twelve attempts preserve first failure with exact omission counts")
    return passed


if __name__ == "__main__":
    import os
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ["CHROMIUM"], chromium_sandbox=True)
        print(first_scan_checks(browser), "first scan checks, 0 failures")
        browser.close()
