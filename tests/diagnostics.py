"""Check the diagnostic snapshot on intercepted, local Discord Web markup."""
import json

from panel import Panel
from live import ACCOUNT, PEER, CHANNEL, GUILD, OWN, OTHER, ROOT, NORMAL_CHIP, SUPER_CHIP, WRAPPED_CHIP, unselected, account_strip_markup, grouped_markup, masked_account_markup, scene_markup


DIAGNOSTICS = (ROOT / "extension/live/diagnostics.js").read_text(encoding="utf-8")
SECRETS = (
    "PrivateDisplayName", "PrivateMessageBody", "PrivateConversation", "SecretSelector",
    "SecretAttribute", "SecretUrl", "PrivateAvatar", "PrivateEmoji", "abcdefab1234",
    "2026-11-10", "08:20", "🥷", "👀", "🤣", "rofl, ", "eyes, ", ACCOUNT, PEER, CHANNEL, GUILD, OWN, OTHER,
)


def diagnostic_checks(browser):
    checked = 0
    with browser.new_context(offline=True, service_workers="block") as ctx:
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        context_requests = []
        ctx.on("request", lambda request: context_requests.append(request.url))

        def route(request):
            if request.request.is_navigation_request():
                request.fulfill(body="<html><body></body></html>", content_type="text/html")
            else:
                request.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>',
                                content_type="image/svg+xml")

        ctx.route("**/*", route)

        def scene(dm=False, path_suffix=""):
            path, html = scene_markup(dm)
            page.goto("https://discord.com" + path + path_suffix)
            page.set_content(html)
            page.add_script_tag(content=(ROOT / "extension/live/dom.js").read_text(encoding="utf-8"))
            page.add_script_tag(content=DIAGNOSTICS)
            page.evaluate("""() => {
                window.discordActions = [];
                for (const event of ['click','mousedown','mouseover','keydown','focusin','scroll','submit','input']) {
                    document.addEventListener(event, () => discordActions.push(event), true);
                }
                window.diagnosticMutations = 0;
                new MutationObserver(records => { diagnosticMutations += records.length; }).observe(document,
                  {subtree:true, attributes:true, childList:true, characterData:true});
            }""")

        def run():
            page.wait_for_load_state("networkidle")
            page.evaluate("diagnosticMutations = 0")
            before = page.evaluate("() => [location.href, document.documentElement.outerHTML, document.activeElement.tagName]")
            requested = len(context_requests)
            result = page.evaluate("discordWiperDiagnostics.snapshot()")
            after = page.evaluate("() => [location.href, document.documentElement.outerHTML, document.activeElement.tagName]")
            assert before == after
            assert page.evaluate("() => diagnosticMutations === 0 && discordActions.length === 0")
            assert len(context_requests) == requested and not errors, errors
            assert result["status"] == "complete", result
            report = result["report"]
            serialized = json.dumps(report, ensure_ascii=False)
            assert not any(secret in serialized for secret in SECRETS), serialized
            return report

        def record(label):
            nonlocal checked
            checked += 1
            print("PASS  diagnostics · " + label)

        scene()
        good = run()
        assert good["account"]["check"]["result"] == "matched"
        assert good["conversation"]["check"]["result"] == "matched"
        assert good["conversation"]["route"] == "/channels/<id>/<id>"
        assert good["messages"]["selectorMatches"] == 2
        assert all(row["check"]["result"] == "matched" for row in good["messages"]["rows"])
        assert all(row["actions"]["matchedMore"]["count"] == 1 for row in good["messages"]["rows"])
        assert all(row["reactions"]["chips"][0]["variant"] == "normal" for row in good["messages"]["rows"])
        record("existing account, scope, row, reaction and action selectors agree on supported markup")

        scene()
        page.locator("aside").evaluate("(el,html) => el.outerHTML = html", masked_account_markup())
        late = str(int(OTHER) + 50)
        page.locator("ol").evaluate("""(list,html) => {
            const head = list.firstElementChild;
            const wrapper = document.createElement('div');
            wrapper.className = 'message_fixture groupStart_fixture';
            wrapper.append(...head.childNodes);
            head.append(wrapper);
            for (let i = 0; i < 30; i++) list.append(document.createElement('li'));
            list.append(head);
            head.insertAdjacentHTML('afterend',html);
        }""", grouped_markup(late, OWN, selected_chip=False))
        report = run()
        panel = report["account"]["panels"][0]
        assert panel["matchedExplicitProfiles"]["count"] == panel["matchedWrappers"]["count"] == 0
        by_ref = {n["ref"]: n for n in report["nodes"]}
        avatar_ref, = panel["matchedMaskedAvatars"]["nodes"]
        path = []
        ref = avatar_ref
        while ref:
            path.append(ref)
            ref = by_ref[ref]["parent"]
        assert panel["matchedStrips"]["nodes"][0] in path and panel["node"] in path and by_ref[path[-1]]["tag"] == "body"
        continuation = report["messages"]["rows"][-1]
        origin = by_ref[continuation["verifiedAuthorRow"]]
        assert origin["messageRef"] == by_ref[continuation["verifiedAuthorHeader"]]["messageRef"]

        assert continuation["verifiedAuthorRef"] == by_ref[avatar_ref]["accountRef"]
        wrapper = by_ref[continuation["labelOwners"]["nodes"][0]]
        links = wrapper["attributes"]["aria-labelledby"]["links"]
        assert links[0]["targetCount"] == 1 and links[0]["node"] == continuation["verifiedAuthorHeader"]
        assert by_ref[links[2]["node"]]["visible"] is False
        assert by_ref[links[2]["node"]]["messageRef"] == by_ref[continuation["node"]]["messageRef"]
        assert by_ref[links[0]["node"]]["messageRef"] != by_ref[links[2]["node"]]["messageRef"]
        reactions = continuation["reactions"]
        assert reactions["matchedGroups"]["count"] == reactions["addControls"]["count"] == 1
        assert reactions["matchedControls"]["count"] == 0 and not reactions["incomplete"]
        assert reactions["groupContents"][0]["stateAndArtwork"]["count"] >= 2
        page.locator("li h3").last.evaluate("h => h.after(h.cloneNode(true))")
        ambiguous = run()
        row = ambiguous["messages"]["rows"][-1]
        wrapper = ambiguous["nodes"][row["labelOwners"]["nodes"][0] - 1]
        link = wrapper["attributes"]["aria-labelledby"]["links"][0]
        assert link["targetCount"] == 2 and link["node"] is None and row["verifiedAuthorRef"] is None
        record("complete masked avatar ancestry, anonymous author bindings, duplicate labels and late accessory samples")

        scene(dm=True)
        page.locator("li").last.evaluate("""(row, [html, markup]) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'message_fixture groupStart_fixture';
            wrapper.append(...row.childNodes);
            row.append(wrapper);
            row.insertAdjacentHTML('afterend', html);
            const container = row.nextElementSibling.querySelector('[id^=message-reactions]');
            container.insertAdjacentHTML('afterbegin', markup);
            const chip = container.firstElementChild.firstElementChild;
            function copy() {
                const clone = chip.cloneNode(true);
                chip.parentElement.append(clone);
                return clone.firstElementChild;
            }
            copy().setAttribute('aria-label', 'PrivateEmoji, normal reaction');
            copy().setAttribute('aria-label', '👍, SecretAttribute');
            copy().setAttribute('aria-pressed', 'mixed');
            copy().setAttribute('aria-pressed', 'false');
            const unselected = copy();
            unselected.parentElement.classList.remove('reactionMe_fixture');
            unselected.setAttribute('aria-pressed','false');
            copy().removeAttribute('aria-pressed');
            container.append(chip.firstElementChild.cloneNode(true));
        }""", [grouped_markup(late, OTHER, selected_chip=False), WRAPPED_CHIP])
        sampled_row = run()["messages"]["rows"][-1]
        assert sampled_row["check"]["result"] == "matched"
        reactions = sampled_row["reactions"]
        assert reactions["ambiguousSelectedIdentity"] and reactions["matchedControls"]["count"] == 6
        assert [chip["reason"] for chip in reactions["chips"]] == [
            "A reaction has duplicate emoji and variant evidence.", "Reaction emoji identity could not be verified.", "Reaction variant could not be verified.",
            "Reaction selected state could not be verified.", "Reaction selection signals conflict.", "Reaction is unselected.",
        ]
        assert {entry["reason"] for entry in reactions["excludedControls"]} == {
            "Reaction structure or row binding could not be verified.",
            "Reaction selected state could not be verified.", "Add Reaction control.",
        }
        record("wrapped control diagnostics distinguish structure, identity, variant and selection with redacted evidence")

        strip = page.locator("li").last.locator('[id^="message-reactions-"]')
        strip.evaluate("(el,html) => el.innerHTML=html", NORMAL_CHIP + SUPER_CHIP.replace("eyes", "rofl").replace("👀", "🤣"))
        reaction = run()["messages"]["rows"][-1]["reactions"]
        assert not reaction["incomplete"] and not reaction["reasons"]
        assert [(c["variant"], c["reason"]) for c in reaction["chips"]] == [("normal", None), ("super", None)]
        record("both selected variants reported without private artwork, counts or action labels")
        strip.evaluate("(el,html) => el.innerHTML=html", NORMAL_CHIP + unselected(SUPER_CHIP))
        reaction = run()["messages"]["rows"][-1]["reactions"]
        assert not reaction["incomplete"] and [(c["identity"], c["selection"]) for c in reaction["chips"]] == [
            ("Unicode sequence", "selected"), ("Unicode sequence", "unselected")]
        record("mixed ownership retains only fixed identity and selection categories")
        strip.evaluate("(el,html) => el.innerHTML=html", NORMAL_CHIP + SUPER_CHIP)
        reaction = run()["messages"]["rows"][-1]["reactions"]
        assert reaction["ambiguousSelectedIdentity"] and reaction["reasons"] == ["Both reaction variants claim current-account ownership."]
        record("dual ownership records the conflict without raw reaction evidence")
        strip.locator("img").last.evaluate("el => el.classList.add('hideEmoji_SecretSelector')")
        reaction = run()["messages"]["rows"][-1]["reactions"]
        assert reaction["incomplete"] and reaction["chips"][-1]["animating"] and reaction["chips"][-1]["selection"] == "uncertain"
        record("temporary animation is sampled passively and redacted")
        strip.evaluate("(el,html) => el.innerHTML=html", NORMAL_CHIP.replace("your reaction", "your super reaction"))
        reaction = run()["messages"]["rows"][-1]["reactions"]
        assert reaction["incomplete"] and reaction["reasons"] == ["Reaction variant could not be verified."]
        assert reaction["chips"][0]["reason"] == reaction["reasons"][0] and reaction["chips"][0]["variant"] is None
        record("contradictory selected emoji reports only the missing variant and redacts the action label and artwork")

        scene(path_suffix="?token=SecretUrl#PrivateConversation")
        page.locator("aside").evaluate("(el,html) => el.outerHTML = html", account_strip_markup())
        page.locator(".container_test").evaluate("""strip => {
            const wrap = document.createElement('div');
            wrap.className = 'accountPanel_SecretSelector unknown_SecretSelector avatar_abcdefab1234';
            wrap.setAttribute('data-SecretAttribute', 'PrivateDisplayName');
            strip.replaceWith(wrap);
            wrap.append(strip);
            strip.querySelector('img').src += '?token=SecretUrl';
            strip.querySelector('img').alt = 'PrivateAvatar';
            const control = strip.querySelector('.avatarWrapper_test');
            control.setAttribute('role', 'button');
            control.setAttribute('aria-label', 'PrivateDisplayName');
        }""")
        page.locator("nav a").evaluate("""el => {
            el.setAttribute('aria-label','PrivateConversation');
            const title = document.createElementNS('http://www.w3.org/2000/svg','title');
            title.textContent = 'Announcement Channel';
            el.querySelector('svg').append(title);
        }""")
        page.locator("li").first.evaluate("""row => {
            row.querySelector('a').textContent = 'PrivateDisplayName';
            row.querySelector('time').dateTime = '2026-11-10T08:20:00';
            row.querySelector('button').id = 'SecretSelector';
            const chip = row.querySelector('[aria-pressed]');
            chip.setAttribute('aria-label','PrivateEmoji, normal reaction');
            chip.querySelector('img').alt = '🥷';
            row.insertAdjacentHTML('beforeend', '<div class="markup_SecretSelector">PrivateMessageBody' +
                '<a href="https://SecretUrl.invalid/PrivateConversation">PrivateDisplayName</a></div>');
            document.body.insertAdjacentHTML('beforeend', '<div role="menu" id="' +
                row.querySelector('button').getAttribute('aria-controls') + '" aria-details="' + row.id +
                '" aria-labelledby="SecretSelector"><button role="menuitem" aria-label="Edit Message">Edit</button></div>');
        }""")
        page.locator("li [aria-pressed]").last.evaluate("el => el.removeAttribute('aria-pressed')")
        report = run()
        account, nav, messages, actions, nodes = (report[field] for field in
            ("account", "conversation", "messages", "actions", "nodes"))
        assert account["matchedPanels"]["count"] == 1
        assert "profile control could not be identified" in account["check"]["reason"]
        panel = account["panels"][0]
        assert panel["panelSelector"] == "matched"
        assert panel["matchedWrappers"]["count"] == 0 and panel["wrapperCandidates"]["count"] == 2
        by_ref = {node["ref"]: node for node in nodes}
        avatar = by_ref[panel["wrapperCandidates"]["nodes"][-1]]
        strip = by_ref[avatar["parent"]]
        assert "avatarWrapper_*" in avatar["classes"] and "container_*" in strip["classes"]
        parent = by_ref[strip["parent"]]
        assert "accountPanel_*" in parent["classes"] and parent["otherAttributeCount"] == 1
        assert sum(by_ref[ref]["suppliesAccountId"] for ref in panel["identityCandidates"]["nodes"]) == 2
        assert nav["selectedLinks"]["count"] == 1 and nav["matchedComposers"]["count"] == 1
        assert nav["routeLinkEvidence"][0]["channelTypes"] == ["Text Channel", "Announcement Channel"]
        first, second = messages["rows"]
        assert messages["excludedInSample"] == {"Original sent time": 1}
        assert first["matchedHeaders"]["count"] == first["matchedTimestamps"]["count"] == 1
        assert second["check"]["result"] == "row evidence only"
        assert first["reactions"]["check"]["result"] == "failed" and second["reactions"]["incomplete"]
        assert first["actions"]["matchedMore"]["count"] == actions["surfaces"]["count"] == 1
        opener = by_ref[first["actions"]["matchedMore"]["nodes"][0]]
        surface = by_ref[actions["surfaces"]["nodes"][0]]
        assert opener["attributes"]["aria-controls"]["links"][0]["node"] == surface["ref"]
        assert surface["attributes"]["aria-details"]["links"][0]["node"] == first["node"]
        record("account failure still returns navigation, exclusions, malformed reactions, relationships and redacted evidence")

        scene(dm=True)
        page.locator("header").evaluate("""el => el.outerHTML = '<section aria-label="Channel header">' +
          '<div class="toolbar_fixture"><button aria-label="PrivateDisplayName">PrivateConversation</button></div></section>'""")
        report = run()
        conversation = report["conversation"]
        assert conversation["matchedHeaderRegions"]["count"] == 2
        assert conversation["headerControls"]["count"] == 1 and conversation["matchedDmProfileControls"]["count"] == 0
        assert conversation["check"]["result"] == "failed"
        assert all(item["controls"]["count"] == 1 for item in conversation["headerEvidence"])
        record("in-main section and nested toolbar expose private controls structurally while ambiguous DM stays blocked")
        page.locator("section button").evaluate("el => el.setAttribute('aria-label','Show User Profile')")
        assert run()["conversation"]["check"]["result"] == "matched"
        page.locator("section button").evaluate("""el => {
            el.removeAttribute('aria-label');
            el.innerHTML = '<span id="label">Hide User Profile</span>';
            el.setAttribute('aria-labelledby','label');
            el.setAttribute('aria-expanded','true');
        }""")
        assert run()["conversation"]["check"]["result"] == "matched"
        page.locator("section button span").evaluate("el => el.after(el.cloneNode(true))")
        assert run()["conversation"]["check"]["result"] == "failed"
        page.locator("section button span").last.evaluate("el => el.remove()")
        page.locator("nav a").evaluate("el=>el.setAttribute('aria-label','Group DM')")
        assert "Group DM" in run()["conversation"]["check"]["reason"]
        page.locator("nav a").evaluate("el=>el.removeAttribute('aria-label')")
        page.locator("section").evaluate("(el,id)=>el.insertAdjacentHTML('beforeend','<a href=/users/'+id+'>PrivateDisplayName</a>')", ACCOUNT)
        assert "disagree" in run()["conversation"]["check"]["reason"]
        page.locator("section a").evaluate("el=>el.remove()")
        page.locator("section").evaluate("el=>el.after(document.createElement('header'))")
        page.locator("main header").evaluate("el=>el.textContent='PrivateConversation'")
        assert run()["conversation"]["check"]["result"] == "failed"
        record("nested toolbar counts one profile toggle and explicit group evidence blocks it")

        def sibling_header_scene():
            scene(dm=True)
            page.locator("main").evaluate("""main => {
                const chat = document.createElement('div');
                chat.className = 'chat_fixture';
                chat.innerHTML = '<div class="SecretSelectorOuter"><section aria-label="Channel header">' +
                    '<div class="SecretSelectorInner"><div class="toolbar_fixture">' +
                    '<button aria-label="Show User Profile">Profile</button></div></div></section></div>' +
                    '<div class="content_fixture"></div>';
                main.querySelector('header').remove();
                main.replaceWith(chat);
                main.className = 'chatContent_fixture';
                chat.lastElementChild.append(main);
            }""")

        sibling_header_scene()
        page.locator(".chat_fixture").evaluate("""chat => chat.insertAdjacentHTML('beforebegin',
            '<div class="chat_decoy"><div><section aria-label="Channel header"><div class="toolbar_decoy">' +
            '<button aria-label="Hide User Profile">Profile</button></div></section></div>' +
            '<div class="content_decoy"><main class="chatContent_decoy">Other pane</main></div></div>')""")
        conversation = run()["conversation"]
        assert conversation["check"]["result"] == "matched", conversation["check"]
        assert conversation["matchedHeaderRegions"]["count"] == 2 and conversation["matchedDmProfileControls"]["count"] == 1
        assert all(not item["inMain"] for item in conversation["headerEvidence"] if item["matched"])
        record("Test 9 sibling header binds to the active history with an unrelated chat header outside its shell")

        page.locator(".toolbar_fixture button").evaluate("el=>el.setAttribute('aria-label','PrivateDisplayName')")
        page.locator(".chat_fixture section").evaluate("""el=>el.insertAdjacentHTML('afterbegin',
            '<button aria-label="Show User Profile">Outside the toolbar</button>')""")
        conversation = run()["conversation"]
        assert conversation["primaryHeader"] is not None
        assert conversation["matchedHeaderRegions"]["count"] == 2 and conversation["matchedDmProfileControls"]["count"] == 0
        assert conversation["check"]["result"] == "failed" and "toggle" in conversation["check"]["reason"]
        page.locator(".chat_fixture > div").first.evaluate("el=>el.remove()")
        conversation = run()["conversation"]
        assert conversation["primaryHeader"] is None
        assert conversation["matchedHeaderRegions"]["count"] == conversation["matchedDmProfileControls"]["count"] == 0
        assert conversation["check"]["result"] == "failed" and "header" in conversation["check"]["reason"]
        assert "toggle" not in conversation["check"]["reason"]
        record("unknown control and missing sibling header give distinct failures without borrowing the other chat's toggle")

        sibling_header_scene()
        page.locator(".chat_fixture section").evaluate("el=>el.insertAdjacentHTML('afterbegin','<h2>Group DM</h2>')")
        assert "Group DM" in run()["conversation"]["check"]["reason"]
        page.locator(".chat_fixture h2").evaluate("el=>el.remove()")
        page.locator(".chat_fixture section").evaluate(
            "(el,id)=>el.insertAdjacentHTML('afterbegin','<a href=/users/'+id+'>PrivateDisplayName</a>')", ACCOUNT)
        assert "disagree" in run()["conversation"]["check"]["reason"]
        record("group wording and conflicting peer identity in a sibling header each block the DM")

        sibling_header_scene()
        page.locator(".content_fixture").evaluate("""el=>el.insertAdjacentHTML('afterend',
            '<div class="content_secondary"><main class="chatContent_secondary">Other pane</main></div>')""")
        assert run()["conversation"]["check"]["result"] == "failed"
        page.locator(".content_secondary").evaluate("el=>el.remove()")
        page.locator(".content_fixture").evaluate("el=>el.setAttribute('role','complementary')")
        assert run()["conversation"]["check"]["result"] == "failed"
        page.locator(".content_fixture").evaluate("el=>el.removeAttribute('role')")
        page.locator(".chat_fixture > div").first.evaluate("el=>el.before(el.cloneNode(true))")
        assert run()["conversation"]["check"]["result"] == "failed"
        record("competing content panes and competing sibling header wrappers each block the DM")

        sibling_header_scene()
        header = page.locator(".chat_fixture section")
        toolbar = header.locator(".toolbar_fixture")
        toolbar.evaluate("el=>el.parentElement.after(el.cloneNode(true))")
        assert run()["conversation"]["matchedDmProfileControls"]["count"] == 0
        header.locator(":scope > .toolbar_fixture").evaluate("el=>el.remove()")
        toolbar.evaluate("el=>el.parentElement.after(el.parentElement.cloneNode(true))")
        assert run()["conversation"]["check"]["result"] == "failed"
        record("competing direct and wrapped toolbars or two wrapped toolbars block the DM")

        sibling_header_scene()
        toolbar.evaluate("""el=>{
            const extra = document.createElement('div');
            el.replaceWith(extra);
            extra.append(el);
        }""")
        conversation = run()["conversation"]
        assert conversation["primaryHeader"] is not None and conversation["matchedDmProfileControls"]["count"] == 0
        assert conversation["check"]["result"] == "failed"
        toolbar.evaluate("el=>el.parentElement.replaceWith(el)")
        toolbar.evaluate("el=>el.parentElement.setAttribute('role','complementary')")
        assert run()["conversation"]["check"]["result"] == "failed"
        record("extra depth and a toolbar under a complementary pane cannot supply a toggle")

        sibling_header_scene()
        toolbar.evaluate("""el=>{
            const nested = document.createElement('div');
            nested.setAttribute('role','toolbar');
            nested.append(el.firstElementChild);
            el.append(nested);
        }""")
        assert run()["conversation"]["check"]["result"] == "failed"
        record("an unrelated nested toolbar cannot supply the bound toolbar's toggle")

        sibling_header_scene()
        toolbar.evaluate("el=>el.parentElement.replaceWith(el)")
        header.evaluate("el=>el.parentElement.removeAttribute('class')")
        assert run()["conversation"]["check"]["result"] == "matched"
        record("the original direct-toolbar fixture remains supported")

        # Same generic wording as Test 20, with synthetic sources and ownership.
        sibling_header_scene()
        header.evaluate("h => h.prepend(document.querySelector('nav img').cloneNode())")
        toolbar.evaluate("""bar => {
            bar.innerHTML = '<div role="button" aria-label="Hide user profile" aria-expanded="true"></div>' +
              '<button aria-label="Pinned Messages" title="PrivateConversation">Pins</button>';
            bar.firstChild.textContent = 'PrivateDisplayName';
            document.querySelector('main').after(Object.assign(document.createElement('aside'),
              {textContent:'PrivateConversation'}));
        }""")
        toggle = toolbar.locator('[role="button"]')
        for opened in (True, False):
            if not opened:
                page.locator("main + aside").evaluate("el => el.remove()")
                toggle.evaluate("""el => {
                    el.setAttribute('aria-label','Show user profile');
                    el.setAttribute('aria-expanded','false');
                }""")
            conversation = run()["conversation"]
            profile = conversation["dmProfile"]
            assert conversation["check"]["result"] == "matched" and profile["result"] == "one match"
            assert profile["placement"] == "sibling" and profile["count"] == 2
            candidate, pins = profile["candidates"]
            assert candidate["node"] == conversation["matchedDmProfileControls"]["nodes"][0]
            assert candidate["toolbar"] == profile["requiredToolbars"]["nodes"][0]
            assert candidate["source"] == "aria-label" and candidate["label"] == ("hide" if opened else "show")
            assert candidate["rejection"] is None and pins["rejection"] == "unrecognized aria-label"
        record("open and closed sidebars with direct mixed-case profile labels and matching peer artwork")

        toggle.evaluate("el => el.after(el.cloneNode(true))")
        conversation = run()["conversation"]
        assert conversation["check"]["result"] == "failed" and conversation["dmProfile"]["result"] == "multiple matches"
        assert conversation["matchedDmProfileControls"]["count"] == 2
        toggle.last.evaluate("el => el.remove()")
        toggle.evaluate("""el => {
            el.setAttribute('aria-labelledby','SecretSelector');
            el.innerHTML = '<span id="SecretSelector">Hide user profile</span>';
        }""")
        conversation = run()["conversation"]
        candidate = conversation["dmProfile"]["candidates"][0]
        assert conversation["check"]["result"] == "failed" and candidate["agreement"] == "disagree"
        assert candidate["rejection"] == "conflicting labels" and candidate["source"] == "aria-labelledby"
        toggle.evaluate("el => el.removeAttribute('aria-label')")
        assert run()["conversation"]["dmProfile"]["candidates"][0]["rejection"] == "missing or inconsistent expanded state"
        toggle.evaluate("el => el.setAttribute('aria-expanded','true')")
        assert run()["conversation"]["check"]["result"] == "matched"
        toggle.locator("span").evaluate("span => span.after(span.cloneNode(true))")
        candidate = run()["conversation"]["dmProfile"]["candidates"][0]
        assert candidate["rejection"] == "duplicate label ID" and candidate["labelledBy"]["links"] == [{"target":"duplicate"}]
        record("duplicate toggles, contradictory labels, expanded state and duplicate ID references remain distinct")

        toolbar.evaluate("""bar => {
            bar.innerHTML = '<button aria-describedby="SecretSelector" title="Hide user profile" aria-description="Hide user profile"></button>' +
              '<button aria-label="Search" aria-describedby="PrivateAvatar" disabled>Search</button>' +
              '<button hidden aria-label="Show User Profile">Hidden</button>' +
              '<span tabindex="0" aria-label="Hide user profile">PrivateDisplayName</span>' +
              '<div role="toolbar"><button aria-label="Show User Profile">Nested</button></div>';
            bar.parentElement.before(Object.assign(document.createElement('button'), {ariaLabel:'Hide user profile'}));
            document.body.insertAdjacentHTML('beforeend',
              '<div role="tooltip" id="SecretSelector">Hide user profile</div>' +
              '<div role="tooltip" id="PrivateAvatar">PrivateMessageBody https://SecretUrl.invalid</div>' +
              '<div role="tooltip">Show user profile</div>');
        }""")
        report = run()
        conversation = report["conversation"]
        assert conversation["check"]["result"] == "failed" and conversation["matchedDmProfileControls"]["count"] == 0
        outside, tip, search, hidden, span, nested = conversation["dmProfile"]["candidates"]
        assert outside["rejection"] == "outside bound toolbar" and outside["toolbar"] is None
        assert tip["source"] == "innerText" and tip["title"] == tip["description"] == "hide"
        assert tip["agreement"] == "agree" and tip["rejection"] == "unrecognized label text"
        link, = tip["describedBy"]["links"]
        assert link["target"] == "external" and link["tooltip"] and link["text"] == "hide"
        assert link["node"] == report["nodes"][tip["node"]-1]["attributes"]["aria-describedby"]["links"][0]["node"]
        assert search["disabled"] and search["describedBy"]["links"][0]["text"] == "other"
        assert not hidden["visible"] and hidden["rejection"] == "not visible"
        assert span["rejection"] == "not a button" and nested["rejection"] == "different toolbar owner"
        toolbar.locator("button").first.evaluate("""el => {
            el.setAttribute('aria-labelledby','SecretSelector');
            el.setAttribute('aria-expanded','true');
            el.setAttribute('aria-describedby','PrivateConversation');
        }""")
        tip = run()["conversation"]["dmProfile"]["candidates"][1]
        assert tip["rejection"] == "external label target" and tip["labelledBy"]["links"][0]["tooltip"]
        assert tip["describedBy"]["links"] == [{"target":"missing"}]
        toolbar.evaluate("el => el.insertAdjacentHTML('beforeend','<button>PrivateDisplayName</button>'.repeat(20))")
        profile = run()["conversation"]["dmProfile"]
        assert profile["count"] == 26 and len(profile["candidates"]) == 12 and profile["omitted"] == 14
        record("tooltips, titles, non-buttons and wrong toolbar owners are bounded observations only")

        scene(dm=True)
        page.locator("aside").evaluate("el => el.remove()")
        page.locator("main ol").evaluate("""list => {
            const row = list.querySelector('li');
            const first = row.cloneNode(true);
            list.append(first);
            for (let i = 0; i < 28; i++) {
                const other = document.createElement('li');
                other.className = 'messageListItem_SecretSelector';
                other.textContent = 'PrivateMessageBody';
                list.append(other);
            }
        }""")
        report = run()
        assert report["conversation"]["routeFamily"] == "DM route"
        assert report["conversation"]["matchedDmProfileControls"]["count"] == 1
        assert report["account"]["matchedPanels"]["count"] == 0
        assert len(report["messages"]["rows"]) == report["limits"]["rows"]
        assert report["messages"]["excludedInSample"]["Duplicate row identity"] == 2
        assert report["messages"]["candidates"] == 31
        record("missing panel, DM profile control, duplicate rows and report sampling limit")

        scene(dm=True)
        page.locator("header button").evaluate("""button => {
            let parent = button.parentElement;
            for (let i=0;i<600;i++) parent = parent.appendChild(document.createElement('div'));
            parent.append(button);
        }""")
        bounded = run()
        assert len(bounded["nodes"]) == bounded["limits"]["nodes"] and bounded["omittedNodeVisits"] > 0
        record("deep sampled ancestry stops at the graph limit and reports omitted visits")

        scene()
        page.locator("nav svg").evaluate("el => el.setAttribute('aria-label','Voice Channel')")
        page.evaluate("(id) => history.replaceState(null, '', location.pathname + '/' + id)", OWN)
        report = run()
        assert report["account"]["check"]["result"] == "matched"
        assert report["conversation"]["route"] == "/channels/<id>/<id>/<id>"
        assert report["conversation"]["routeLinkEvidence"][0]["channelTypes"] == ["Voice Channel"]
        assert "does not identify an ordinary text channel" in report["conversation"]["check"]["reason"]
        assert report["messages"]["rows"][0]["check"]["result"] == "row evidence only"
        record("unsupported channel type and route suffix are reported without enabling an adapter")

        scene()
        page.evaluate("history.replaceState(null, '', '/channels/@me')")
        report = run()
        assert report["conversation"]["route"] == "/channels/@me"
        assert report["conversation"]["selectedLinks"]["count"] == 0
        assert report["messages"]["excludedInSample"] == {"Row identity or history": 2}
        record("channels home reports missing route evidence while retaining structural samples")

        # Exercise the packaged popup and real local download without requiring extension
        # installation. Only the Chrome tab/scripting transport and popup close are stubbed.
        scene(dm=True)
        page.locator("header button").evaluate("el => el.removeAttribute('aria-label')")
        popup_dir = ROOT / "extension/popup"
        fixture_url = "https://discord.com/popup/popup.html"
        for resource in ("popup.html","popup.css","popup.js"):
            ctx.route("https://discord.com/popup/" + resource, lambda r: r.fulfill(
                path=popup_dir / r.request.url.rsplit("/",1)[1]))
        ctx.route("https://discord.com/live/filters.js", lambda r: r.fulfill(path=ROOT / "extension/live/filters.js"))
        with page.expect_popup() as opened:
            page.evaluate("void window.open('about:blank')")
        popup = opened.value
        popup_js = (popup_dir / "popup.js").read_text()
        sources = {p.name:p.read_text() for p in (ROOT / "extension/live").glob("*.js")}

        def open_popup():
            popup.bring_to_front()
            popup.goto(fixture_url)
            popup.evaluate("""sources => {
                const target = globalThis.opener;
                globalThis.docId = 'fixture-document';
                const chrome = {
                    tabs:{query:async () => [{id:1, url:target.location.href}]},
                    scripting:{executeScript:async ({files,func,args,target:destination}) => {
                        if (destination.documentIds && destination.documentIds[0] !== globalThis.docId) throw Error();
                        if (globalThis.flipRecording) document.getElementById('record-diagnostics').checked = false;
                        if (globalThis.failRetrieval) throw Error();
                        for (const path of files || []) target.eval(sources[path.split('/').pop()]);
                        const result = func && target.eval('(' + func.toString() + ')')(...(args || []));
                        const documentId = globalThis.docId;
                        if (!destination.documentIds && globalThis.replaceDocument) globalThis.docId += '-next';
                        return [{documentId,result}];
                    }},
                    runtime:{getManifest:() => ({version:'fixture'})}
                };
                const location = {protocol:'chrome-extension:'};
                const window = {close:() => document.body.dataset.closed='true'};
            """ + popup_js + "}", sources)
            assert popup.get_by_label("Enable Debug Mode").is_visible()
            debug_on = popup.get_by_label("Enable Debug Mode").is_checked()
            assert popup.locator("#record-diagnostics-control").is_hidden() != debug_on
            assert popup.locator("#diagnostics").is_hidden() != debug_on
            assert popup.get_by_label("Record Diagnostics", exact=True).is_visible() == debug_on
            assert popup.get_by_text("Enable recording before opening review for a scan timeline. Export from this tab before reloading, or collect a read-only snapshot.", exact=True).is_visible() == debug_on
            assert popup.get_by_role("button", name="Collect snapshot").is_visible() == debug_on
            assert popup.get_by_role("button", name="Export Diagnostic Report").is_visible() == debug_on
            assert popup.get_by_role("checkbox").count() == (5 if debug_on else 4)
            if not debug_on:
                assert popup.locator("#kind option").evaluate_all("options => options.map(o => o.textContent)") == ["Direct Messages"]
            assert not popup.locator("#record-diagnostics").is_checked()

        def download():
            with popup.expect_download() as pending:
                popup.get_by_role("button", name="Export Diagnostic Report").click()
            file = pending.value
            assert file.suggested_filename == "discord-wiper-diagnostics.json"
            data = file.path().read_text()
            assert not any(secret in data for secret in SECRETS + ("Same name", "https://"))
            return json.loads(data)

        ui = Panel(page)
        open_popup()
        assert not popup.get_by_label("Enable Debug Mode").is_checked()
        assert popup.locator("#record-diagnostics-control").is_hidden()
        assert popup.locator("#diagnostics").is_hidden()
        popup.locator("#record-diagnostics").evaluate("el => { el.checked = true; }")
        popup.get_by_label("Everything currently loaded").check()
        popup.get_by_label("Exact Display Name for message deletion").fill("Same name")
        popup.get_by_role("button", name="Open review in Discord").click()
        popup.locator("body[data-closed=true]").wait_for(timeout=5000)
        page.bring_to_front()
        ui.wait("Cannot verify a one-on-one DM")
        assert "Scan diagnostics recorded for this tab." not in ui.text()
        ui.click("Close review")
        assert not page.evaluate("!!discordWiperDiagnostics.latest()")
        record("hidden diagnostic controls keep recording off even if the checkbox is forced on")
        for recording in (False, True):
            open_popup()
            if not popup.get_by_label("Enable Debug Mode").is_checked():
                popup.get_by_label("Enable Debug Mode").check()
            assert popup.get_by_label("Record Diagnostics").is_visible()
            popup.get_by_label("Everything currently loaded").check()
            popup.get_by_label("Exact Display Name for message deletion").fill("Same name")
            if recording:
                popup.get_by_label("Record Diagnostics").check()
                popup.evaluate("globalThis.flipRecording = true")
            popup.get_by_role("button", name="Open review in Discord").click()
            popup.locator("body[data-closed=true]").wait_for(timeout=5000)
            page.bring_to_front()
            ui.wait("Cannot verify a one-on-one DM")
            assert ("Scan diagnostics recorded for this tab." in ui.text()) == recording
            ui.click("Close review")
            assert page.evaluate("!!discordWiperDiagnostics.latest()") == recording
        open_popup()
        assert popup.get_by_label("Enable Debug Mode").is_checked()
        popup.get_by_label("Record Diagnostics").check()
        failed = download()
        assert failed["inspection"] == "complete" and failed["conversation"]["check"]["result"] == "failed"
        assert failed["executionDiagnostics"]["events"][-1]["type"] == "ended"
        assert failed["conversation"]["dmProfile"]["candidates"][0]["rejection"] == "text outside toolbar"
        record("popup records a failed scan only when enabled and exports it after closing the review")

        page.locator("header button").evaluate("el=>el.setAttribute('aria-label','Show User Profile')")
        page.locator("[aria-pressed]").first.evaluate("el=>el.setAttribute('aria-pressed','false')")
        page.locator("[aria-pressed]").last.evaluate("el=>el.onclick=()=>el.setAttribute('aria-pressed','false')")
        popup.get_by_label("Everything currently loaded").check()
        popup.get_by_label("Delete my messages").uncheck()
        popup.get_by_role("button", name="Open review in Discord").click()
        page.bring_to_front()
        ui.wait("Reactions:")
        ui.confirm()
        ui.wait("Confirmed reaction removals: 1")
        ui.click("Close review")
        open_popup()
        assert popup.get_by_role("button", name="Export Diagnostic Report").is_enabled()
        assert popup.get_by_role("button", name="Recover recorded scan").count() == 0
        assert not popup.get_by_label("Record Diagnostics").is_checked()
        assert popup.get_by_role("button", name="Collect snapshot").is_enabled()
        completed = download()
        assert "Recorded scan timeline" in popup.locator("#diagnostic-status").inner_text()
        popup.get_by_label("Record Diagnostics").check()
        record("direct export retrieves the retained timeline with recording off and no fresh inspection")
        assert completed["conversation"]["check"]["result"] == "matched"
        assert completed["summary"]["actionDispatched"] and completed["summary"]["outcomes"]["Confirmed"] == 1
        assert completed["executionDiagnostics"]["lifecycleVersion"] == 1
        assert completed["executionDiagnostics"]["retained"]["close"]["state"] == "ended"
        assert any(e.get("outcome") == "Confirmed" for e in completed["executionDiagnostics"]["events"])
        popup.get_by_role("button", name="Collect snapshot").click()
        refreshed = download()
        assert refreshed["currentSnapshot"]["conversation"]["check"]["result"] == "matched"
        assert refreshed["executionDiagnostics"] == completed["executionDiagnostics"]
        assert page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events.length") == len(completed["executionDiagnostics"]["events"])
        record("a read-only refresh exports current structure alongside the complete recorded scan and execution")
        # Hold the first viewport visit until a trusted Close, or render a full
        # chip in the scroll handler. Both reopen an unchecked, fresh popup.
        for cancel, delayed in ((False, False), (True, False), (False, True)):
            scene(dm=True)
            page.locator("li").last.evaluate("""(head,[html,interactive,cancel]) => {
                const wrapper = document.createElement('div');
                wrapper.className='message_fixture groupStart_fixture';
                wrapper.append(...head.childNodes);
                head.append(wrapper);
                const list=head.parentElement;
                for (let i=0;i<(cancel ? 8 : 1);i++) {
                    const row=html.replaceAll('100000000000099',String(100000000000099+i));
                    list.insertAdjacentHTML('beforeend',row);
                    list.lastElementChild.querySelector('.reaction_fixture').outerHTML =
                        '<div class="reaction_fixture reactionInner_fixture reactionMe_fixture">' +
                        '<img class="emoji" src="/assets/emoji.svg" alt="👀" width="16" height="16">' +
                        '<div class="reactionCount_fixture">1</div></div>';
                }
                list.style.cssText='height:100px;overflow-y:auto';
                for (const row of list.children) row.style.minHeight='150px';
                if (!cancel) list.scrollTo = options => {
                    Element.prototype.scrollTo.call(list,options);
                    const simple=list.querySelector('.reaction_fixture.reactionInner_fixture');
                    if (simple) simple.outerHTML=interactive;
                };
            }""", [grouped_markup("100000000000099", OTHER), NORMAL_CHIP, cancel])
            if delayed:
                # Simulate a slow popup handoff. Observe calls in the test world only.
                page.evaluate("document.hasFocus=()=>false")
                sources["session.js"] = """(() => {
                    window.pins=0;
                    window.claims=0;
                    const dom=DiscordWiperDOM;
                    globalThis.DiscordWiperDOM={...dom,prepareReaction(...args) {
                        const pin=dom.prepareReaction(...args);
                        if (!pin) return null;
                        pins++;
                        return {...pin, claim(){ claims++; return pin.claim(); }};
                    }};
                })();""" + sources["session.js"]
            open_popup()
            assert popup.get_by_label("Enable Debug Mode").is_checked()
            popup.get_by_label("Record Diagnostics").check()
            popup.get_by_label("Everything currently loaded").check()
            popup.get_by_label("Delete my messages").uncheck()
            popup.get_by_role("button", name="Open review in Discord").click()
            popup.locator("body[data-closed=true]").wait_for()
            page.bring_to_front()
            ui.wait("Recording scan diagnostics in this tab.")
            if delayed:
                ui.wait("Waiting for Discord to regain focus")
                assert page.evaluate("!pins && !claims && discordWiperActionInProgress()")
                page.evaluate("delete document.hasFocus")
            ui.wait("Checking reaction controls" if cancel else "Reactions:")
            panel_text = ui.text()
            ui.click("Close review")
            open_popup()
            attempt = download()["executionDiagnostics"]
            events = attempt["events"]
            assert any(e["type"] == ("scan cancelled" if cancel else "scan complete") for e in events)
            assert events[-1]["type"] == "review closed" and all(e["type"] != "dispatch" for e in events)
            if cancel:
                assert "review" not in attempt
                assert not attempt["summary"]["retry"]["complete"]
            else:
                review = attempt["review"]
                assert f"Messages: {review['messages']} eligible" in panel_text
                assert f"Reactions: {review['reactions']} eligible · {review['held']} held · {review['excludedReactions']} excluded" in panel_text
                assert "Rows:" in panel_text and "Exclusions:" in panel_text
                assert "Status:" in panel_text
                assert "standalone reactions" not in panel_text
                assert "passed hit testing" not in panel_text
                complete, = [e for e in events if e["type"]=="scan complete"]
                assert {k:complete[k] for k in review}==review
                assert sum(attempt["summary"]["holds"].values()) == review["held"]
                for control in attempt["inventory"]:
                    if control["monitored"]:
                        assert control["connected"] and control["bound"] and control["verified"]
                        assert control["baseline"]["identity"] == control["identity"]
                    if control["admitted"]:
                        assert control["reviewed"] and not control.get("excluded")
            if delayed:
                kinds = [e["type"] for e in events]
                assert kinds.index("focus readiness waiting") < kinds.index("document focus changed") < kinds.index("viewport stabilization began")
                assert page.evaluate("pins===1 && !claims")
                record("simulated delayed popup handoff through the shipped panel inspects once with zero claims")
                continue
            record(("cancelled" if cancel else "completed") + " scrolling timeline exports directly after closure")

        # Export must query the document anew even though this popup just downloaded a timeline.
        page.reload()
        def status_after_export(expected):
            button = popup.get_by_role("button", name="Export Diagnostic Report")
            button.click()
            popup.locator("#diagnostic-status").filter(has_text=expected).wait_for()
            assert button.is_enabled()

        unexpected_downloads = []
        popup.on("download", lambda _: unexpected_downloads.append(True))
        status_after_export("No diagnostic report")
        assert not page.evaluate("!!globalThis.discordWiperDiagnostics")
        record("a new document cannot export a stale timeline or implicitly collect a snapshot")
        popup.evaluate("window.replaceDocument = true")
        status_after_export("retrieval failed")
        popup.evaluate("window.replaceDocument = false")
        popup.evaluate("window.failRetrieval = true")
        status_after_export("retrieval failed")
        popup.evaluate("window.failRetrieval = false")
        page.evaluate("globalThis.discordWiperActionInProgress = () => true")
        status_after_export("active or paused")
        assert not unexpected_downloads
        record("document replacement during handoff, scripting failure and busy inspection start no downloads")

        page.evaluate("delete globalThis.discordWiperActionInProgress")
        assert not popup.get_by_label("Record Diagnostics").is_checked()
        popup.get_by_role("button", name="Collect snapshot").click()
        popup.locator("#diagnostic-status").filter(has_text="Passive snapshot only").wait_for()
        passive = download()
        assert passive["executionDiagnostics"] is None
        assert "Passive snapshot only" in popup.locator("#diagnostic-status").inner_text()
        record("explicit read-only collection with recording off exports distinctly labelled passive JSON")
        popup.evaluate("() => { URL.createObjectURL = () => { throw Error() }; }")
        status_after_export("Could not start the JSON download")
        assert len(unexpected_downloads) == 1
        record("an export failure is visible and leaves the retained report available")
    return checked


DEBUG_KINDS = [
    ["one-to-one", "Direct Messages"],
    ["group-dm", "Group Direct Messages"],
    ["server-text", "Server Text Channels"],
    ["server-announcement", "Announcement Channels"],
    ["public-thread", "Public Threads"],
    ["private-thread", "Private Threads"],
    ["forum-post", "Forum Posts"],
    ["voice-chat", "Voice Channel Text Chat"],
]


def debug_mode_checks(browser):
    checked = 0

    def record(label):
        nonlocal checked
        checked += 1
        print("PASS  " + label)

    with browser.new_context(offline=True, service_workers="block") as ctx:
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        context_requests = []
        ctx.on("request", lambda request: context_requests.append(request.url))

        def route(request):
            if request.request.is_navigation_request():
                request.fulfill(body="<html><body></body></html>", content_type="text/html")
            else:
                request.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>',
                                content_type="image/svg+xml")

        ctx.route("**/*", route)
        popup_dir = ROOT / "extension/popup"
        fixture_url = "https://discord.com/popup/popup.html"
        for resource in ("popup.html", "popup.css", "popup.js"):
            ctx.route("https://discord.com/popup/" + resource, lambda r: r.fulfill(
                path=popup_dir / r.request.url.rsplit("/", 1)[1]))
        ctx.route("https://discord.com/live/filters.js", lambda r: r.fulfill(path=ROOT / "extension/live/filters.js"))
        popup_js = (popup_dir / "popup.js").read_text()
        sources = {p.name: p.read_text() for p in (ROOT / "extension/live").glob("*.js")}

        def scene(dm=True):
            path, html = scene_markup(dm)
            page.goto("https://discord.com" + path)
            page.set_content(html)
            page.evaluate("""() => {
                window.clicks = 0;
                document.addEventListener('click', event => {
                    if (event.target.closest('li,[role=menu],[role=dialog]')) window.clicks++;
                }, true);
            }""")

        def open_popup():
            with page.expect_popup() as opened:
                page.evaluate("void window.open('about:blank')")
            popup = opened.value
            popup.bring_to_front()
            popup.goto(fixture_url)
            popup.evaluate("""sources => {
                const target = globalThis.opener;
                globalThis.docId = 'fixture-document';
                const chrome = {
                    tabs:{query:async () => [{id:1, url:target.location.href}]},
                    scripting:{executeScript:async ({files,func,args,target:destination}) => {
                        if (destination.documentIds && destination.documentIds[0] !== globalThis.docId) throw Error();
                        for (const path of files || []) target.eval(sources[path.split('/').pop()]);
                        const result = func && target.eval('(' + func.toString() + ')')(...(args || []));
                        return [{documentId:globalThis.docId, result}];
                    }},
                    runtime:{getManifest:() => ({version:'2.0.0'})}
                };
                const location = {protocol:'chrome-extension:'};
                const window = {close:() => document.body.dataset.closed='true'};
            """ + popup_js + "}", sources)
            return popup

        def kinds(popup):
            return popup.locator("#kind option").evaluate_all(
                "options => options.map(o => [o.value, o.disabled, o.textContent])")

        def labels_clean(popup):
            return popup.locator("#kind").evaluate(
                """select => ![...select.options].some(o => /Planned Feature|unavailable/i.test(o.textContent))
                    && !/Planned Feature|unavailable/i.test(select.textContent)""")

        DIAGNOSTIC_HELP = "Enable recording before opening review for a scan timeline. Export from this tab before reloading, or collect a read-only snapshot."

        def diagnostic_controls_visible(popup):
            return (
                popup.get_by_label("Record Diagnostics", exact=True).is_visible()
                and popup.get_by_text(DIAGNOSTIC_HELP, exact=True).is_visible()
                and popup.get_by_role("button", name="Collect snapshot").is_visible()
                and popup.get_by_role("button", name="Export Diagnostic Report").is_visible()
                and popup.get_by_label("Enable Debug Mode").is_visible()
            )

        def diagnostic_controls_hidden(popup):
            return (
                popup.locator("#record-diagnostics-control").is_hidden()
                and popup.locator("#diagnostics").is_hidden()
                and not popup.get_by_label("Record Diagnostics", exact=True).is_visible()
                and not popup.get_by_text(DIAGNOSTIC_HELP, exact=True).is_visible()
                and not popup.get_by_role("button", name="Collect snapshot").is_visible()
                and not popup.get_by_role("button", name="Export Diagnostic Report").is_visible()
                and popup.get_by_label("Enable Debug Mode").is_visible()
            )

        scene(True)
        popup = open_popup()
        assert not popup.get_by_label("Enable Debug Mode").is_checked()
        assert kinds(popup) == [["one-to-one", False, "Direct Messages"]]
        assert labels_clean(popup)
        assert diagnostic_controls_hidden(popup)
        box = popup.locator("#debug-mode").bounding_box()
        label_size = popup.locator("label.debug-mode").evaluate("el => parseFloat(getComputedStyle(el).fontSize)")
        assert box and box["width"] <= 14 and box["height"] <= 14 and label_size <= 12
        record("default conversation-type control lists only Direct Messages with Debug Mode unchecked")
        record("default panel hides diagnostic controls while Enable Debug Mode stays visible")

        popup.get_by_label("Enable Debug Mode").check()
        assert popup.get_by_label("Enable Debug Mode").is_checked()
        assert kinds(popup) == [[value, False, label] for value, label in DEBUG_KINDS]
        assert labels_clean(popup)
        assert diagnostic_controls_visible(popup)
        record("checking Debug Mode lists recognized conversation types without unavailable labels")
        record("checking Enable Debug Mode shows the diagnostic controls")

        popup.get_by_label("Record Diagnostics").check()
        popup.get_by_label("Enable Debug Mode").uncheck()
        assert kinds(popup) == [["one-to-one", False, "Direct Messages"]]
        assert diagnostic_controls_hidden(popup)
        assert not popup.locator("#record-diagnostics").is_checked()
        popup.locator("#run-diagnostics").evaluate("el => el.click()")
        popup.locator("#export-diagnostics").evaluate("el => el.click()")
        assert popup.locator("#diagnostic-status").is_hidden()
        assert page.evaluate("window.clicks === 0")
        record("unchecking Debug Mode returns the conversation-type control to Direct Messages only")
        record("unchecking Enable Debug Mode hides the diagnostic controls and turns recording off")

        popup.get_by_label("Enable Debug Mode").check()
        popup.close()
        popup = open_popup()
        assert popup.get_by_label("Enable Debug Mode").is_checked()
        assert kinds(popup) == [[value, False, label] for value, label in DEBUG_KINDS]
        assert diagnostic_controls_visible(popup)
        record("Debug Mode checked state persists after closing and reopening the panel")
        record("diagnostic controls stay visible after closing and reopening with Debug Mode on")

        popup.close()
        restarted = ctx.new_page()
        page.close()
        page = restarted
        scene(True)
        popup = open_popup()
        assert popup.get_by_label("Enable Debug Mode").is_checked()
        assert kinds(popup) == [[value, False, label] for value, label in DEBUG_KINDS]
        assert diagnostic_controls_visible(popup)
        record("Debug Mode checked state persists across a simulated session restart")

        popup.locator("#kind").select_option("server-text")
        popup.get_by_label("Everything currently loaded").check()
        popup.get_by_label("Exact Display Name for message deletion").fill("Same name")
        assert popup.locator("#scan").is_enabled()
        popup.close()
        scene(False)
        popup = open_popup()
        assert popup.get_by_label("Enable Debug Mode").is_checked()
        popup.locator("#kind").select_option("server-text")
        popup.get_by_label("Everything currently loaded").check()
        popup.get_by_label("Exact Display Name for message deletion").fill("Same name")
        popup.get_by_role("button", name="Open review in Discord").click()
        popup.locator("body[data-closed=true]").wait_for(timeout=5000)
        page.bring_to_front()
        ui = Panel(page)
        ui.wait("Reactions:")
        panel_text = ui.text()
        assert "Moderator Mode" not in panel_text and "MODERATOR DELETE" not in panel_text
        assert page.evaluate("window.clicks === 0")
        ui.click("Close review")
        record("selecting a non-DM type in Debug Mode runs existing scan and review without Moderator Mode")

        popup = open_popup()
        popup.locator("#kind").select_option("group-dm")
        popup.get_by_label("Everything currently loaded").check()
        popup.get_by_label("Exact Display Name for message deletion").fill("Same name")
        assert popup.locator("#scan").is_disabled()
        assert page.evaluate("window.clicks === 0")
        popup.close()
        record("selecting an unrecognized adapter type in Debug Mode does not enable an unapproved path")

        popup = open_popup()
        popup.get_by_label("Enable Debug Mode").uncheck()
        popup.close()
        reviews = []
        for recording in (False, True):
            scene(True)
            popup = open_popup()
            if popup.get_by_label("Enable Debug Mode").is_checked():
                popup.get_by_label("Enable Debug Mode").uncheck()
            assert not popup.get_by_label("Enable Debug Mode").is_checked()
            assert kinds(popup) == [["one-to-one", False, "Direct Messages"]]
            popup.get_by_label("Everything currently loaded").check()
            popup.get_by_label("Exact Display Name for message deletion").fill("Same name")
            assert diagnostic_controls_hidden(popup)
            if recording:
                popup.get_by_label("Enable Debug Mode").check()
                assert diagnostic_controls_visible(popup)
                popup.get_by_label("Record Diagnostics").check()
            popup.get_by_role("button", name="Open review in Discord").click()
            popup.locator("body[data-closed=true]").wait_for(timeout=5000)
            page.bring_to_front()
            ui = Panel(page)
            ui.wait("Reactions:")
            text = ui.text()
            assert "Moderator Mode" not in text
            assert page.evaluate("window.clicks === 0")
            reviews.append(text)
            ui.click("Close review")
            popup.close()
        def counts(text):
            return [line for line in text.splitlines() if line.startswith(("Messages:", "Reactions:", "Rows:", "Exclusions:", "Status:"))]
        assert "Messages:" in reviews[0] and "Reactions:" in reviews[0]
        assert "eligible" not in reviews[0] and "held" not in reviews[0] and "Exclusions:" not in reviews[0]
        assert "Start requires exactly one eligible target" not in reviews[0]
        assert "Messages:" in reviews[1] and "eligible" in reviews[1] and "Status:" in reviews[1]
        recorded = []
        for recording in (False, True):
            scene(True)
            popup = open_popup()
            if not popup.get_by_label("Enable Debug Mode").is_checked():
                popup.get_by_label("Enable Debug Mode").check()
            popup.get_by_label("Everything currently loaded").check()
            popup.get_by_label("Exact Display Name for message deletion").fill("Same name")
            if recording:
                popup.get_by_label("Record Diagnostics").check()
            popup.get_by_role("button", name="Open review in Discord").click()
            popup.locator("body[data-closed=true]").wait_for(timeout=5000)
            page.bring_to_front()
            ui = Panel(page)
            ui.wait("Reactions:")
            recorded.append(counts(ui.text()))
            assert page.evaluate("window.clicks === 0")
            ui.click("Close review")
            popup.close()
        assert recorded[0] == recorded[1]
        record("existing Direct Message scan and review remain unchanged with recording parity and zero dispatches")

        scene(True)
        popup = open_popup()
        popup.get_by_label("Everything currently loaded").check()
        popup.get_by_label("Exact Display Name for message deletion").fill("Same name")
        popup.get_by_role("button", name="Open review in Discord").click()
        popup.locator("body[data-closed=true]").wait_for(timeout=5000)
        page.bring_to_front()
        ui = Panel(page)
        ui.wait("Reactions:")
        assert ui.evaluate("""function(){
            const start=[...this.querySelectorAll('button')].find(el=>el.textContent.trim()==='Start');
            const typed=[...this.querySelectorAll('label')].find(el=>el.textContent.includes('Type DELETE to confirm'));
            return Boolean(start && start.disabled && typed);
        }""")
        assert page.evaluate("window.clicks === 0")
        ui.click("Close review")
        popup.close()
        record("existing Direct Message confirmation path still gates Start")

        manifest = json.loads((ROOT / "extension/manifest.json").read_text())
        assert manifest["version"] == "2.0.0"
        assert manifest["permissions"] == ["activeTab", "scripting"] and manifest["host_permissions"] == []
        record("manifest.json version is 2.0.0 with unchanged permissions")

        assert not errors, errors
        unexpected = [url for url in context_requests if not url.startswith((
            "https://discord.com/", "https://cdn.discordapp.com/"))]
        assert not unexpected, unexpected
    return checked
