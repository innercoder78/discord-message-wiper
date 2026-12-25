"""Audit the live package and exercise the archived preview offline."""
from html.parser import HTMLParser
import json
import mimetypes
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from tools.package import FILES, build


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []
        self.policy = ""

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        assert tag not in {"base", "iframe", "object", "embed", "img", "audio", "video"}
        assert all(not name.startswith("on") for name in attrs)
        if tag == "meta" and attrs.get("http-equiv") == "Content-Security-Policy":
            self.policy = attrs["content"]
        for name in ("href", "src", "action", "formaction"):
            if name in attrs:
                self.refs.append((tag, attrs[name]))


def audit(package):
    manifest = json.loads((package / "manifest.json").read_text())
    assert set(manifest) == {"manifest_version", "name", "version", "description", "permissions",
                             "host_permissions", "icons", "action"}
    assert set(manifest["action"]) == {"default_title", "default_icon", "default_popup"}
    assert manifest["manifest_version"] == 3 and manifest["version"] == "2.0.0"
    assert manifest["permissions"] == ["activeTab", "scripting"] and manifest["host_permissions"] == []
    assert manifest["action"]["default_popup"] == "popup/popup.html"
    assert {p.relative_to(package).as_posix() for p in package.rglob("*") if p.is_file()} == set(FILES)
    expected = {
        "popup/popup.html": [("link", "popup.css"), ("script", "../live/filters.js"), ("script", "popup.js")]
    }
    scripts = set()
    for name, refs in expected.items():
        parser = Resources()
        parser.feed((package / name).read_text())
        assert parser.refs == refs
        assert all(rule in parser.policy for rule in ("default-src 'none'", "connect-src 'none'", "form-action 'none'"))
        for tag, ref in refs:
            resource = ((package / name).parent / ref).resolve()
            assert resource.is_relative_to(package) and resource.is_file()
            if tag == "script":
                scripts.add(resource)
    scripts.update(package / "live" / name for name in ("dom.js", "trace.js", "session.js", "panel.js", "diagnostics.js"))
    assert scripts == set(package.rglob("*.js"))
    forbidden = re.compile(r"\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|"
                           r"sendBeacon|sessionStorage|indexedDB|cookie|caches|postMessage|"
                           r"innerHTML|outerHTML|insertAdjacentHTML|"
                           r"contentWindow|eval|Function|Worker|importScripts|import|require)\s*\b|"
                           r"\.(?:opener|parent)\s*\.|createElement\(['\"](?:script|iframe|a|img)['\"]")
    for script in scripts:
        source = script.read_text()
        if script.name == "popup.js":
            assert source.count("link.href =") == 1 and "link.href = url;" in source
            assert "URL.createObjectURL(file)" in source and "JSON.stringify(report,null,2)" in source
            assert 'download="discord-wiper-diagnostics.json"' in (package / "popup/popup.html").read_text()
        assert not forbidden.search(source), script.name
        if script.name == "popup.js":
            assert source.count("localStorage") == 3
            assert "discordWiperDebugMode" in source
            assert "localStorage.getItem(DEBUG_KEY)" in source
            assert "localStorage.setItem(DEBUG_KEY, '1')" in source
            assert "localStorage.removeItem(DEBUG_KEY)" in source
        else:
            assert "localStorage" not in source
    diagnostic = (package / "live/diagnostics.js").read_text()
    trace = (package / "live/trace.js").read_text()
    assert "new MutationObserver(" in trace
    diagnostic += trace.replace("new MutationObserver(", "", 1)
    assert not re.search(r"\b(?:dispatchEvent|MouseEvent|PointerEvent|scrollIntoView|click|focus|setAttribute|"
                         r"removeAttribute|MutationObserver|chrome|browser)\s*[(.]", diagnostic)
    archived = Path(__file__).parent / "preview"
    gesture = re.compile(r"\b(?:chrome|browser)\s*\.|\b(?:dispatchEvent|MouseEvent|PointerEvent)\b|\.click\s*\(")
    for script in archived.glob("*.js"):
        assert not forbidden.search(script.read_text()) and "localStorage" not in script.read_text() and not gesture.search(script.read_text()), script.name
    for css in package.rglob("*.css"):
        assert not re.search(r"@import|url\s*\(", css.read_text(), re.I)
    for image in [*manifest["icons"].values(), *manifest["action"]["default_icon"].values()]:
        assert image in FILES and (package / image).is_file()


def preview_checks(browser, origin, host_origin, root):
    passed = []

    def record(label):
        passed.append(label)
        print("PASS  " + label)

    with TemporaryDirectory() as temp:
        package = Path(temp) / "unpacked"
        build(package)
        audit(package)
        assert len(FILES) == 16
        assert (package / "LICENSE").read_bytes() == (root / "LICENSE").read_bytes()
        record("package contains the complete, unchanged MIT license")
        record("allowlisted package, manifest entry points and complete local resource graph")
        ctx = browser.new_context(offline=True, service_workers="block")
        errors = []
        requests = []
        ctx.on("page", lambda p: p.on("pageerror", lambda error: errors.append(str(error))))

        host = ctx.new_page()
        opening_host = True

        def route(request_route):
            nonlocal opening_host
            req = request_route.request
            if req.url.startswith(origin + "/"):
                name = urlsplit(req.url).path.lstrip("/")
                legacy = {"tests/preview/" + asset.name: asset for asset in (root / "tests/preview").iterdir()}
                legacy["extension/live/filters.js"] = package / "live/filters.js"
                if name in legacy and req.method == "GET":
                    request_route.fulfill(path=legacy[name], content_type=mimetypes.guess_type(name)[0])
                    return
                if (name in FILES and req.method == "GET" and
                        req.resource_type in {"document", "stylesheet", "script"}):
                    request_route.fulfill(path=package / name, content_type=mimetypes.guess_type(name)[0])
                    return
            if (req.url == host_origin + "/scene" and req.method == "GET" and
                    req.is_navigation_request() and req.frame == host.main_frame and opening_host):
                opening_host = False
                request_route.fulfill(body='<button id="normal">Normal activity</button><output></output>',
                                      content_type="text/html")
                return
            requests.append((req.frame.url, req.method, req.url))
            if req.url == host_origin + "/normal-activity":
                request_route.fulfill(body="normal")
            else:
                request_route.abort()

        ctx.route("**/*", route)
        host.goto(host_origin + "/scene")
        host.evaluate("""() => {
            const button = document.querySelector('button');
            window.ledger = { clicks: [], gestures: [], writes: [] };
            document.addEventListener('click', e => ledger.clicks.push([e.target.id, e.isTrusted]), true);
            for (const name of ['mouseover', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'keydown']) {
                document.addEventListener(name, e => ledger.gestures.push([name, e.isTrusted]), true);
            }
            new MutationObserver(records => {
                for (const r of records) ledger.writes.push([r.type, r.target.tagName]);
            }).observe(document, {subtree: true, attributes: true, childList: true, characterData: true});
            button.onclick = () => {
                button.dispatchEvent(new MouseEvent('mouseover', {bubbles: true}));
                document.querySelector('output').textContent = 'Normal activity';
                fetch('/normal-activity');
            };
        }""")
        popup = ctx.new_page()
        popup.goto(origin + "/popup/popup.html")
        assert popup.locator("#scan").is_disabled() and popup.locator("#start").count() == 0
        assert popup.get_by_role("link").count() == 0
        page = ctx.new_page()
        page.goto(origin + "/tests/preview/index.html")
        assert page.locator("#ddmw-overlay").is_hidden()
        violations = []
        page.expose_function("recordViolation", lambda directive: violations.append(directive))
        page.add_init_script("document.addEventListener('securitypolicyviolation', e => recordViolation(e.violatedDirective))")

        def mount():
            # This intercepted origin has no extension privileges. Exercise the same mount explicitly.
            assert page.locator("#ddmw-overlay").is_hidden()
            page.evaluate("PreviewPage.mount(document.getElementById('ddmw-overlay'))")

        def review():
            page.locator("#review").click()
            page.locator("#continue").click()

        def consent():
            page.locator("#irreversible").check()
            page.locator("#selected-conversation").check()
            page.locator("#typed").fill("DELETE")

        page.reload()
        mount()
        cdp = ctx.new_cdp_session(page)
        cdp.send("Emulation.setTimezoneOverride", {"timezoneId": "America/New_York"})
        record("popup rejects a web origin and the isolated legacy preview requires explicit mounting")
        kinds = page.locator("#conversation option").evaluate_all("(options) => options.map(o => o.value)")
        assert len(kinds) == 10
        for kind in kinds[:8]:
            page.locator("#conversation").select_option(kind)
            review()
            assert page.locator("#confirm").is_disabled()
            assert "2 messages · 1 standalone reaction" in page.locator("#plan").inner_text()
            page.locator("#back").click()
            page.locator("#edit").click()
        for kind in kinds[8:]:
            page.locator("#conversation").select_option(kind)
            assert page.locator("#review").is_disabled() and page.locator("#settings-error").inner_text()
        record("eight invented scopes, two unavailable contexts and confirmation gates")

        page.locator("#conversation").select_option("public-thread")
        page.locator("#all").uncheck()
        page.locator("#from").fill("2026-03-08")
        page.locator("#to").fill("2026-03-08")
        page.locator("#review").click()
        assert "0 messages · 1 standalone reaction" in page.locator("#plan").inner_text()
        page.locator("#review-lists summary").filter(has_text="Exclusions").click()
        assert "outside the selected date range" in page.locator("#review-lists").inner_text()
        page.locator("#edit").click()
        page.locator("#from").fill("2027-01-01")
        page.locator("#to").fill("2027-01-01")
        review()
        assert page.get_by_role("heading", name="Simulation outcome").is_visible()
        assert page.locator("#meter").get_attribute("aria-valuetext") == "0 of 0 settled"
        page.locator("#restart").click()
        page.locator("#all").check()
        record("inclusive dates, excluded rows and empty dry-run outcome")

        page.locator("#conversation").select_option("server-text")
        warning = "Enabling this option may permanently delete messages from multiple users if they share the same Display Name."

        def check_warning(selector):
            message = page.locator(selector)
            assert message.is_visible()
            assert message.text_content() == warning
            assert "In-memory dry run · Zero live actions" in page.get_by_role("note").inner_text()

        assert page.locator("#moderator-warning").is_hidden()
        page.locator("#moderator").check()
        check_warning("#moderator-warning")
        page.locator("#review").click()
        check_warning("#moderator-options .warning")
        assert page.locator("#continue").is_disabled()
        page.locator("#authors input").last.check()
        page.locator("#continue").click()
        check_warning("#moderator-confirmation .warning")
        record("exact Moderator Mode warning in settings, review and confirmation")
        consent()
        assert page.locator("#confirm").is_disabled()
        page.locator("#moderator-ack").check()
        page.locator("#moderator-typed").fill("MODERATOR DELETE")
        page.locator("#confirm").click()
        # Calibrate all four host ledgers with ordinary page activity and its exact request.
        assert host.evaluate("ledger") == {"clicks": [], "gestures": [], "writes": []}
        assert not requests and not violations and not errors, (requests, violations, errors)
        with host.expect_response(lambda r: r.url.endswith("/normal-activity")):
            host.locator("#normal").click()
        normal_activity = host.evaluate("ledger")
        assert normal_activity["clicks"] == [["normal", True]]
        assert [name for name, trusted in normal_activity["gestures"] if not trusted] == ["mouseover"]
        assert normal_activity["writes"] == [["childList", "OUTPUT"]]
        assert requests == [(host.url, "GET", host_origin + "/normal-activity")]
        page.get_by_text("Simulation outcome", exact=True).wait_for()
        assert "confirmed 1" in page.locator("#progress").inner_text()
        assert "Zero live actions" in page.get_by_role("note").inner_text()
        record("moderator author selection, both phrases and real-timer completion")

        page.locator("#restart").click()
        page.locator("#conversation").select_option("one-to-one")
        review()
        consent()
        page.locator("#confirm").click()
        page.locator("#pause").click()
        page.locator("#skip").click()
        page.locator("#stop").click()
        assert page.locator("#meter").get_attribute("aria-valuetext") == "1 of 3 settled"
        assert "Unattempted" in page.locator("#outcomes").inner_text()
        record("pause, skip and stop retain the reviewed denominator")

        page.locator("#restart").click()
        for selector in ("#review-lists", "#authors", "#outcomes", "#progress", "#counts"):
            assert page.locator(selector).text_content() == ""
        assert page.locator("#typed").input_value() == "" and page.locator("#confirm").is_disabled()
        assert page.locator("#meter").get_attribute("aria-valuetext") is None
        record("restart clears prior target identities, outcomes and consent from the document")
        review()
        consent()
        cdp.send("Emulation.setTimezoneOverride", {"timezoneId": "UTC"})
        page.locator("#confirm").click()
        assert "time zone" in page.locator("#progress").inner_text() and page.locator("#confirm").is_disabled()
        record("browser time-zone change expires typed confirmation")
        page.locator("#restart").click()
        review()
        consent()
        page.locator("#confirm").click()
        page.evaluate("location.hash = 'next'")
        page.get_by_role("status").filter(has_text="Simulation stopped").wait_for()
        page.locator("#restart").click()
        review()
        consent()
        page.locator("#confirm").click()
        page.reload()
        mount()
        assert page.locator("#settings-step").is_visible() and page.locator("#typed").input_value() == ""
        record("navigation cancels a run and reload opens fresh settings")
        review()
        consent()
        page.locator("#confirm").click()
        page.locator("#close").click()
        page.get_by_role("heading", name="Offline session closed").wait_for()
        page.wait_for_timeout(800)
        assert page.locator("#run-panel").count() == 0
        assert page.evaluate("""async () => !localStorage.length && !sessionStorage.length &&
            !(await indexedDB.databases()).length && !(await caches.keys()).length""")
        assert not ctx.cookies()
        record("close cancels scheduled work and leaves no browser session records")

        for label in page.evaluate((root / "tests/preview-cases.js").read_text()):
            record(label)
        assert host.evaluate("ledger") == normal_activity
        assert requests == [(host.url, "GET", host_origin + "/normal-activity")]
        assert not violations and not errors, (violations, errors)
        record("zero host clicks, gestures, writes and outbound requests during archived preview dry runs")
        ctx.close()
    return len(passed)
