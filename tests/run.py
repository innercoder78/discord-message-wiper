"""Run in a disposable, offline Chromium context. Fulfill requests from this tree only."""
import json
import mimetypes
import os
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from preview import preview_checks
from live import live_checks
from panel import panel_checks, review_text_checks
from diagnostics import diagnostic_checks, debug_mode_checks
from first_scan import first_scan_checks
from review_animation import review_animation_checks
from lifecycle import lifecycle_checks

ORIGIN = "https://dm-fixture.invalid"
FILES = {
    "/tests/fixture.html", "/tests/fixture.css", "/tests/fixture.js", "/tests/simulator.js", "/tests/preview/guided.js",
    "/extension/live/filters.js", "/tests/preview/guided.css", "/content/evidence.js", "/extension/popup/popup.html", "/extension/popup/popup.css", "/extension/popup/popup.js",
}


def guided_checks(page):
    fixture_url = ORIGIN + "/tests/fixture.html"
    page.goto(fixture_url)
    conversation = page.get_by_label("Conversation", exact=True)
    for kind, scope in (
        ("one-to-one", "Fixture DM"), ("group-dm", "Fixture group DM"),
        ("server-text", "text channel"), ("server-announcement", "announcement channel"),
        ("public-thread", "public thread"), ("private-thread", "private thread"),
        ("forum-post", "parent forum"), ("voice-chat", "voice channel"),
    ):
        conversation.select_option(kind)
        assert scope in page.locator("#plan").inner_text()
        page.locator("#review").click()
        assert page.get_by_role("heading", name="Review loaded targets").is_visible()
        assert "1 message · 1 standalone reaction" in page.locator("#plan").inner_text()
        page.locator("#continue").click()
        assert page.get_by_role("heading", name="Confirm simulation").is_visible()
        assert page.locator("#confirm").is_disabled()
        page.locator("#back").click()
        page.locator("#edit").click()
    assert page.evaluate("fixture.ledger.length") == 0
    print("PASS  guided settings and reviewed scope for all eight conversation choices")

    page.goto(fixture_url)
    page.get_by_label("Everything currently loaded").uncheck()
    page.locator("#review").click()
    assert page.locator("#settings-error").inner_text() == "Enter a valid start date."
    assert page.locator("#from").get_attribute("aria-invalid") == "true"
    assert page.evaluate("document.activeElement.id") == "from"
    page.locator("#from").fill("2026-03-09")
    page.locator("#review").click()
    assert page.locator("#settings-error").inner_text() == "Enter a valid end date."
    page.locator("#to").fill("2026-03-08")
    page.locator("#review").click()
    assert "on or after" in page.locator("#settings-error").inner_text()
    assert page.evaluate("document.activeElement.id") == "to"
    page.locator("#to").fill("2026-03-09")
    page.locator("#review").click()
    scope = page.locator("#plan").inner_text()
    assert "2026-03-09 through 2026-03-09 · inclusive" in scope and "America/New_York" in scope
    assert "outside the selected date range" in page.locator("#review-lists").inner_text()
    page.get_by_role("button", name="View outcome").click()
    assert page.get_by_role("heading", name="Simulation outcome").is_visible()
    assert page.get_by_role("progressbar").get_attribute("aria-valuetext") == "0 of 0 settled"
    assert page.evaluate("fixture.ledger.length") == 0
    print("PASS  invalid and reversed dates, local time zone and zero-target outcome")

    page.goto(fixture_url)
    page.locator("#review").click()
    page.locator("#continue").click()
    page.locator("#irreversible").check()
    page.locator("#selected-conversation").check()
    page.locator("#typed").fill("DELETE")
    assert page.locator("#confirm").is_enabled()
    page.locator("#back").click()
    page.locator("#edit").click()
    page.locator("#reactions").uncheck()
    page.locator("#review").click()
    page.locator("#continue").click()
    assert not page.locator("#irreversible").is_checked() and not page.locator("#selected-conversation").is_checked()
    assert page.locator("#typed").input_value() == "" and page.locator("#confirm").is_disabled()
    page.locator("#irreversible").check()
    page.locator("#selected-conversation").check()
    page.locator("#typed").fill("DELETE")
    page.evaluate("document.getElementById('name').value = 'Unreviewed name'")
    page.locator("#confirm").click()
    assert page.locator("#progress").filter(has_text="Filters or author selection changed").is_visible()
    assert page.locator("#counts").get_by_text("Unattempted").locator("..").locator("dd").inner_text() == "1"
    assert page.evaluate("fixture.ledger.length") == 0
    print("PASS  changed settings clear confirmation and silent changes fail closed")

    page.goto(fixture_url + "?fixture=server-text")
    page.locator("#moderator").check()
    page.locator("#review").click()
    assert page.locator("#continue").is_disabled()
    author = page.locator("#authors input").last
    author.focus()
    page.keyboard.press("Space")
    assert author.is_checked() and author.evaluate("(input) => input === document.activeElement")
    page.locator("#continue").click()
    page.locator("#irreversible").check()
    page.locator("#selected-conversation").check()
    page.locator("#typed").fill("DELETE")
    page.locator("#moderator-ack").check()
    page.locator("#moderator-typed").fill("MODERATOR DELETE")
    assert page.locator("#confirm").is_enabled()
    page.evaluate("""() => {
        const permission = fixture.scene.querySelector('[aria-label="Effective Manage Messages"]');
        permission.dataset.effective = 'denied';
        permission.dataset.effective = 'granted';
    }""")
    assert page.locator("#progress").filter(has_text="Context changed").is_visible()
    assert page.locator("#confirm").is_disabled()
    assert page.evaluate("fixture.ledger.length") == 0
    print("PASS  moderator author keyboard selection and transient authorization loss")

    page.goto(fixture_url)
    page.keyboard.press("Tab")
    assert page.evaluate("document.activeElement.id") == "close"
    page.keyboard.press("Tab")
    assert page.evaluate("document.activeElement.id") == "conversation"
    page.keyboard.press("Tab")
    assert page.evaluate("document.activeElement.id") == "name"
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.id") == "review-heading"
    page.locator("#continue").focus()
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.id") == "confirm-heading"
    snapshot = page.locator("#ddmw-overlay").aria_snapshot()
    assert 'region "Confirm simulation"' in snapshot and 'textbox "Type DELETE to confirm"' in snapshot
    ax = page.context.new_cdp_session(page)
    tree = ax.send("Accessibility.getFullAXTree")["nodes"]
    assert "Synthetic test data" not in {node.get("name", {}).get("value") for node in tree if not node["ignored"]}
    ax.detach()
    page.locator("#irreversible").check()
    page.locator("#selected-conversation").check()
    page.locator("#typed").fill("DELETE")
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.id") == "run-heading"
    assert page.get_by_role("status").filter(has_text="Item 1 of 2").is_visible()
    page.locator("#pause").focus()
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.id") == "resume"
    assert page.get_by_role("status").filter(has_text="Simulation paused").is_visible()
    assert "Unavailable" in page.locator("#timing").inner_text()
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.id") == "pause"
    page.locator("#pause").click()
    page.locator("#skip").click()
    assert page.get_by_role("progressbar").get_attribute("aria-valuetext") == "1 of 2 settled"
    page.locator("#stop").click()
    assert page.evaluate("document.activeElement.id") == "run-heading"
    assert "Skipped by the operator" in page.locator("#outcomes").inner_text()
    assert "Unattempted" in page.locator("#outcomes").inner_text()
    page.locator("#close").focus()
    page.keyboard.press("Enter")
    assert page.evaluate("document.activeElement.textContent") == "Offline session closed"
    assert page.evaluate("fixture.ledger.length") == 0
    print("PASS  native keyboard flow, focus, announcements, partial completion and close")

    for theme in ("light", "dark"):
        page.emulate_media(color_scheme=theme)
        page.set_viewport_size({"width": 640, "height": 800})
        page.goto(fixture_url + "?fixture=server-text")
        page.locator("#moderator").check()
        page.locator("#close").focus()
        page.keyboard.press("Tab")
        assert page.locator("#conversation").evaluate("(input) => input.matches(':focus-visible')")
        contrasts = page.evaluate(r"""() => {
            function luminance(css) {
                const values = css.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
                return values.reduce((sum, value, i) => {
                    const channel = value / 255;
                    return sum + (channel <= 0.04045 ? channel / 12.92 :
                        ((channel + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i];
                }, 0);
            }
            const style = selector => getComputedStyle(document.querySelector(selector));
            function ratio(first, second) {
                const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
                return (values[0] + 0.05) / (values[1] + 0.05);
            }
            const card = style('.work').backgroundColor;
            const page = style('body').backgroundColor;
            const control = style('#conversation');
            const warning = style('#moderator-warning');
            const button = style('#review');
            const secondary = style('#close');
            return [
                Math.min(ratio(style('body').color, page), ratio(style('.work').color, card),
                    ratio(style('.muted').color, card), ratio(style('.error').color, card),
                    ratio(warning.color, warning.backgroundColor), ratio(button.color, button.backgroundColor),
                    ratio(secondary.color, secondary.backgroundColor), ratio(control.color, control.backgroundColor),
                    ratio(style('.steps [aria-current]').color, page)),
                Math.min(ratio(control.borderColor, card), ratio(control.outlineColor, card),
                    ratio(control.outlineColor, page), ratio(button.backgroundColor, card),
                    ratio(secondary.borderColor, page),
                    ratio(button.backgroundColor, style('progress').backgroundColor))
            ];
        }""")
        assert contrasts[0] >= 4.5 and contrasts[1] >= 3, (theme, contrasts)
        page.evaluate("document.documentElement.style.zoom = '2'")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator("#review").click()
        page.locator("#authors input").last.check()
        page.locator("#continue").click()
        assert page.locator("#moderator-typed").is_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator("#back").click()
        page.locator("#edit").click()
        page.evaluate("document.documentElement.style.zoom = ''")
        page.set_viewport_size({"width": 320, "height": 720})
        page.locator("#review").click()
        page.locator("#authors input").last.check()
        page.locator("#continue").click()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.locator("#confirm").is_visible()
        print(f"PASS  {theme} theme, 320px reflow and 200% CSS zoom "
              f"(text {contrasts[0]:.2f}:1, controls and focus {contrasts[1]:.2f}:1 minimum)")
    page.set_viewport_size({"width": 1280, "height": 720})
    page.emulate_media(color_scheme="light")
    return 7


def calendar_checks(browser, local):
    cases = [
        ("America/St_Johns", "2009-10-31",
         ["2009-11-01T02:30:30Z", "2009-11-01T03:29:59.999Z"], [1]),
        ("America/St_Johns", "2009-11-01",
         ["2009-11-01T02:30:30Z", "2009-11-01T03:00:00Z"], [0]),
        ("America/Nuuk", "2026-03-28",
         ["2026-03-29T00:59:59.999Z", "2026-03-29T01:00:00Z"], [0]),
        ("Pacific/Apia", "2011-12-31",
         ["2011-12-30T12:00:00Z", "2011-12-29T12:00:00Z"], [0]),
    ]
    for zone, day, times, indices in cases:
        ctx = browser.new_context(offline=True, service_workers="block", timezone_id=zone)
        ctx.route("**/*", local)
        page = ctx.new_page()
        page.goto(ORIGIN + "/tests/fixture.html")
        result = page.evaluate("""([day, times]) => {
            const f = fixture;
            f.reset();
            const keys = [f.first, f.second];
            times.forEach((time, i) => f.addRow(keys[i], f.operator, 'River', time));
            const run = f.review({...f.settings, rangeMode: 'date', fromDate: day, toDate: day});
            const selected = run.targets.map(target => keys.indexOf(target.message));
            run.stop();
            return [selected, f.ledger];
        }""", [day, times])
        assert result == [indices, []], (zone, day, result)
        print(f"PASS  reviewed message identities across the local date change in {zone} on {day}")
        ctx.close()
    return len(cases)


def date_widget_checks(page, start, end):
    # Inspect the rendered Chromium widget on our own popup fixture, independent
    # of Intl and of the extension's empty-state class.
    cdp = page.context.new_cdp_session(page)
    cdp.send("DOM.enable")
    cdp.send("CSS.enable")

    def descendants(node):
        yield node
        for child in node.get("children", []) + node.get("shadowRoots", []):
            yield from descendants(child)

    def widget(field, empty):
        field.scroll_into_view_if_needed()
        tree = cdp.send("DOM.getDocument", {"depth": -1, "pierce": True})["root"]
        field_id = field.get_attribute("id")
        control, = [node for node in descendants(tree) if node["nodeName"]=="INPUT" and
                    field_id in node.get("attributes", [])]
        parts = {attrs[attrs.index("pseudo")+1]:{"nodeId":node["nodeId"]}
                 for node in descendants(control) if "pseudo" in (attrs := node.get("attributes", []))}

        def opacity(part):
            styles = cdp.send("CSS.getComputedStyleForNode", parts[part])["computedStyle"]
            return next(item["value"] for item in styles if item["name"]=="opacity")

        picker = "-webkit-calendar-picker-indicator"
        assert opacity("-webkit-datetime-edit")==("0" if empty else "1") and opacity(picker)=="1"
        rect = cdp.send("DOM.getBoxModel", parts[picker])["model"]["border"]
        assert field.evaluate("""(el,[empty,[left,top,right,,,bottom]])=>{
            const cue=el.nextElementSibling, box=cue.getBoundingClientRect(), input=el.getBoundingClientRect();
            return cue.textContent==='Select date' && cue.getAttribute('aria-hidden')==='true' &&
                getComputedStyle(cue).pointerEvents==='none' && !!box.width===empty &&
                (!empty || (box.left>=input.left && box.right<left && box.top>=input.top && box.bottom<=input.bottom &&
                    document.elementFromPoint(box.left+5,box.top+5)===el)) &&
                left>input.left && right<=input.right && top>=input.top && bottom<=input.bottom &&
                input.left>=0 && input.right<=innerWidth && el.scrollWidth<=el.clientWidth &&
                document.elementFromPoint((left+right)/2,(top+bottom)/2)===el;
        }""", [empty, rect])
        return rect

    for theme in ("light", "dark"):
        page.emulate_media(color_scheme=theme)
        for width, zoom in ((478,1),(320,1),(480,2)):
            page.set_viewport_size({"width":width,"height":540})
            page.evaluate("zoom=>document.body.style.zoom=zoom", zoom)
            widget(start, True)
            widget(end, True)
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.evaluate("document.body.style.zoom=1")
    page.set_viewport_size({"width":480,"height":540})
    for field in (start, end):
        field.click(position={"x":22,"y":18})
        assert field.evaluate("el=>el.matches(':focus-within')")
        rect = widget(field, True)
        page.mouse.click((rect[0]+rect[2])/2, (rect[1]+rect[5])/2)
        assert field.evaluate("el=>el.matches(':open')")
        widget(field, True)
        page.keyboard.press("Escape")
        assert field.evaluate("el=>!el.matches(':open') && !el.value")
        widget(field, True)
    name = page.locator("#display-name")
    name.focus()
    page.keyboard.press("Tab")
    assert start.evaluate("el=>el.matches(':focus-within') && getComputedStyle(el).outlineStyle==='solid'")
    widget(start, False)
    page.keyboard.press("Alt+ArrowDown")
    assert start.evaluate("el=>el.matches(':open')")
    widget(start, True)
    page.keyboard.press("Escape")
    widget(start, True)
    page.keyboard.press("ArrowUp")
    widget(start, False)
    name.focus()
    assert start.evaluate("el=>!el.value && el.validity.badInput")
    widget(start, False)
    page.locator("#all").check()
    assert start.is_disabled() and end.is_disabled()
    widget(start, False)
    widget(end, True)
    page.locator("#all").uncheck()
    start.fill("2026-12-01")
    name.focus()
    widget(start, False)
    start.fill("")
    name.focus()
    widget(start, True)
    # Fill an impossible date in the native field order. Check the internal
    # calendar tab stop too, before blur or a complete value change fires.
    page.keyboard.press("Tab")
    tree = cdp.send("DOM.getDocument", {"depth": -1, "pierce": True})["root"]
    fields = {"-webkit-datetime-edit-month-field":"02", "-webkit-datetime-edit-day-field":"31",
              "-webkit-datetime-edit-year-field":"2026"}
    digits = [fields[attr] for node in descendants(tree) for attr in node.get("attributes", []) if attr in fields]
    assert len(digits)==6
    page.keyboard.type("".join(digits[:3]))
    page.keyboard.press("Tab")
    assert start.evaluate("el=>!el.value && el.validity.badInput")
    widget(start, False)
    name.focus()
    widget(start, False)
    assert page.locator("#scan").is_disabled()
    cdp.detach()


def regional_date_checks(browser, local, popup):
    # Intl examples illustrate regional formats independently of the OS date widget.
    cases = [
        ("en-GB", "01/12/2026"), ("en-US", "12/01/2026"), ("sv-SE", "2026-12-01"),
        ("en-IN", "01-Dec-2026"), ("de-DE", "01.12.2026"),
    ]
    popup_js = (ROOT / "extension/popup/popup.js").read_text()
    for locale, example in cases:
        with browser.new_context(offline=True, service_workers="block", locale=locale,
                                 timezone_id="America/New_York", viewport={"width":480, "height":540}) as ctx:
            ctx.route("**/*", local)
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(ORIGIN + popup)
            # Capture the actual filter at the Chrome scripting boundary.
            page.evaluate("""() => {
                const location = {protocol:'chrome-extension:'};
                const window = {close() {}};
                const chrome = {
                    tabs:{query:async () => [{id:1,url:'https://discord.com/channels/@me/200000000000001'}]},
                    scripting:{executeScript:async ({args}) => {
                        if (args) globalThis.sentFilter = args[0];
                        return [{documentId:'fixture',result:args ? 'opened' : true}];
                    }}
                };
            """ + popup_js + "}")
            start, end = [page.get_by_label(name, exact=True) for name in ("From", "To")]
            scan = page.locator("#scan")
            if locale == "en-US":
                date_widget_checks(page, start, end)
                print("PASS  native empty cue, editing, invalid segments, clearing, picker hits and scaled reflow")
            page.locator("#display-name").fill("River")
            assert scan.is_disabled()
            page.keyboard.press("Tab")
            assert start.evaluate("el => el === document.activeElement")
            start.fill("2026-12-02")
            assert scan.is_disabled()
            end.fill("2026-12-01")
            assert scan.is_disabled()
            page.locator("#all").check()
            assert start.is_disabled() and end.is_disabled() and scan.is_enabled()
            scan.click()
            assert page.evaluate("sentFilter.everything && sentFilter.from === null && sentFilter.to === null")
            page.locator("#all").uncheck()
            assert start.input_value() == "2026-12-02" and end.input_value() == "2026-12-01" and scan.is_disabled()
            start.fill("2026-12-01")
            assert scan.is_enabled()
            page.locator("#display-name").focus()
            page.keyboard.press("Tab")
            page.keyboard.press("ArrowUp")
            assert start.input_value() != "2026-12-01"
            page.keyboard.press("ArrowDown")
            assert start.input_value() == "2026-12-01"
            for theme in ("light", "dark"):
                page.emulate_media(color_scheme=theme)
                assert page.evaluate("""theme => {
                    const help = document.querySelector('#date-help');
                    const dates = [...document.querySelectorAll('input[type=date]')];
                    const [a,b] = dates.map(el => el.getBoundingClientRect());
                    return matchMedia('(prefers-color-scheme: '+theme+')').matches &&
                      a.top === b.top && a.right < b.left && a.width === b.width && a.width >= 180 &&
                      document.body.scrollWidth <= innerWidth && help.offsetHeight > 0 &&
                      [help,...dates].every(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight);
                }""", theme), (locale, theme)
            ax = ctx.new_cdp_session(page)
            tree = ax.send("Accessibility.getFullAXTree")["nodes"]
            dates = {node["name"]["value"]:node["description"]["value"] for node in tree
                     if node.get("role", {}).get("value") == "Date"}
            ax.detach()
            assert set(dates) == {"From","To"} and all("calendar" in text and "regional" in text and
                "local time zone" in text for text in dates.values()), dates
            scan.click()
            sent = page.evaluate("sentFilter")
            assert sent["fromDate"] == sent["toDate"] == "2026-12-01" and sent["zone"] == "America/New_York"
            result = page.evaluate("""f => {
                const day = new Date(f.from);
                const short = navigator.language === 'en-IN';
                const fmt = new Intl.DateTimeFormat(undefined,
                    {day:'2-digit', month:short ? 'short' : '2-digit', year:'numeric'});
                const display = short ? fmt.formatToParts(day).filter(p=>p.type !== 'literal').map(p=>p.value).join('-') :
                    fmt.format(day);
                const messages = ['2026-12-01T04:59:59.999Z','2026-12-01T05:00:00Z',
                    '2026-12-02T04:59:59.999Z','2026-12-02T05:00:00Z'];
                return [display, messages.map(time => ReviewFilters.inDateRange(Date.parse(time),f)),
                    display === f.fromDate || Number.isNaN(ReviewFilters.boundary(display,false))];
            }""", sent)
            assert result == [example, [False, True, True, False], True] and not errors, (locale, result, errors)
            print(f"PASS  {locale} example {example}, native date inputs, canonical filter and local message set")

    with browser.new_context(offline=True, service_workers="block", timezone_id="America/New_York") as ctx:
        ctx.route("**/*", local)
        page = ctx.new_page()
        page.goto(ORIGIN + popup)
        assert page.evaluate("""() => {
            const {boundary, dateBounds, inDateRange} = ReviewFilters;
            const bad = ['', '2026-02-29', '2026-04-31', '2024-13-01', '2026-12-1', '1900-02-29'];
            return bad.every(value => [true,false].every(end => Number.isNaN(boundary(value,end)))) &&
              [['2024-02-29','2024-03-01',48], ['2000-02-29','2000-02-29',24],
               ['2026-12-31','2027-01-01',48], ['2026-03-08','2026-03-08',23],
               ['2026-11-01','2026-11-01',25]].every(([fromDate,toDate,hours]) => {
                const f = dateBounds({rangeMode:'date',fromDate,toDate});
                return f.to - f.from + 1 === hours * 3600000 &&
                  !inDateRange(f.from-1,f) && inDateRange(f.from,f) && inDateRange(f.to,f) && !inDateRange(f.to+1,f);
              });
        }""")
        print("PASS  invalid dates, leap days, month/year boundaries and 23/25-hour inclusive local days")
    return len(cases) + 2


def run():
    manifest = json.loads((ROOT / "extension/manifest.json").read_text())
    # Cover every extension entry point, including a future accidental injection.
    assert not any(k in manifest for k in ("content_scripts", "background", "web_accessible_resources"))
    popup = "/extension/" + manifest["action"]["default_popup"]
    assert popup in FILES
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(chromium_sandbox=True, executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
        ctx = browser.new_context(offline=True, service_workers="block", timezone_id="America/New_York")

        def local(route):
            uri = urlsplit(route.request.url)
            if uri.netloc == "dm-fixture.invalid" and uri.path in FILES:
                route.fulfill(path=ROOT / uri.path[1:], content_type=mimetypes.guess_type(uri.path)[0])
            elif uri.netloc in ("discord.com", "ptb.discord.com", "canary.discord.com") and route.request.is_navigation_request():
                route.fulfill(body='<button aria-label="Confirm delete message">Delete</button>', content_type="text/html")
            else:
                errors.append("Unexpected request " + uri.netloc + uri.path)
                route.abort()

        ctx.route("**/*", local)
        page = ctx.new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(ORIGIN + "/tests/fixture.html")
        # Exercise the visible review and confirmation before deterministic race tests.
        page.locator("#review").click()
        page.locator("#continue").click()
        page.get_by_label("I understand this cannot be undone.").check()
        page.get_by_label("I confirm this is a one-on-one DM.").check()
        page.get_by_label("Type DELETE to confirm").fill("delete")
        assert page.locator("#confirm").is_disabled()
        page.get_by_label("Type DELETE to confirm").fill("DELETE")
        page.locator("#confirm").click()
        page.locator("#progress").filter(has_text="confirmed 2").wait_for(timeout=15000)
        assert page.evaluate("fixture.records.get(fixture.first).deleted && fixture.records.get(fixture.second).reactions.size === 0")
        print("PASS  interactive review, typed confirmation and real timers")

        page.evaluate("""() => {
            fixture.reset('server-text');
            fixture.addRow(fixture.first);
            fixture.addReaction(fixture.addRow(fixture.second, fixture.peer));
        }""")
        page.locator("#review").click()
        assert "Fixture server 400000000000001 · text channel 200000000000001" in page.locator("#plan").inner_text()
        page.locator("#continue").click()
        page.get_by_label("I understand this cannot be undone.").check()
        page.get_by_label("Type DELETE to confirm").fill("DELETE")
        assert page.locator("#confirm").is_disabled()
        page.get_by_label("I confirm this is the selected server text channel.").check()
        page.locator("#confirm").click()
        page.locator("#progress").filter(has_text="confirmed 2").wait_for(timeout=15000)
        assert page.evaluate("fixture.ledger") == [
            ["more", "300000000000001"], ["menu", "300000000000001"], ["confirm", "300000000000001"],
            ["reaction", "300000000000002", "wave", "normal"],
        ]
        print("PASS  interactive server review and selected-channel confirmation")

        page.evaluate("""() => {
            fixture.reset('group-dm', true);
            fixture.addRow(fixture.first);
            fixture.addReaction(fixture.addRow(fixture.second, fixture.member));
        }""")
        page.locator("#review").click()
        assert "Fixture group DM 200000000000001 · Weekend plans" in page.locator("#plan").inner_text()
        page.locator("#continue").click()
        page.get_by_label("I understand this cannot be undone.").check()
        page.get_by_label("Type DELETE to confirm").fill("DELETE")
        assert page.locator("#confirm").is_disabled()
        page.get_by_label("I confirm this is the selected group DM.").check()
        page.locator("#confirm").click()
        page.locator("#progress").filter(has_text="confirmed 2").wait_for(timeout=15000)
        assert page.evaluate("fixture.ledger") == [
            ["more", "300000000000001"], ["menu", "300000000000001"], ["confirm", "300000000000001"],
            ["reaction", "300000000000002", "wave", "normal"],
        ]
        print("PASS  interactive group review and selected-group confirmation")

        page.evaluate("""() => {
            fixture.reset('server-announcement', true);
            fixture.addRow(fixture.first);
            fixture.addReaction(fixture.addRow(fixture.second, fixture.peer));
        }""")
        page.locator("#review").click()
        assert "Fixture server 400000000000001 · announcement channel 200000000000001" in page.locator("#plan").inner_text()
        page.locator("#continue").click()
        page.get_by_label("I understand this cannot be undone.").check()
        page.get_by_label("Type DELETE to confirm").fill("DELETE")
        assert page.locator("#confirm").is_disabled()
        page.get_by_label("I confirm this is the selected server announcement channel.").check()
        page.locator("#confirm").click()
        page.locator("#progress").filter(has_text="confirmed 2").wait_for(timeout=15000)
        assert page.evaluate("fixture.ledger") == [
            ["more", "300000000000001"], ["menu", "300000000000001"], ["confirm", "300000000000001"],
            ["reaction", "300000000000002", "wave", "normal"],
        ]
        print("PASS  interactive announcement review and selected-channel confirmation")

        for kind, layout, parent_kind, channel_type in [
            ("public", "thread-full", "server-text", "text"),
            ("private", "thread-side", "server-announcement", "announcement"),
        ]:
            page.evaluate("""([kind, layout, parentKind]) => {
                fixture.reset(kind + '-thread', true, { layout, parentKind });
                fixture.addRow(fixture.first);
                fixture.addReaction(fixture.addRow(fixture.second, fixture.peer));
            }""", [kind, layout, parent_kind])
            page.locator("#review").click()
            scope = f"parent {channel_type} channel 200000000000001 · {kind} thread 200000000000011"
            assert scope in page.locator("#plan").inner_text()
            page.locator("#continue").click()
            page.get_by_label("I understand this cannot be undone.").check()
            page.get_by_label("Type DELETE to confirm").fill("DELETE")
            assert page.locator("#confirm").is_disabled()
            page.get_by_label(f"I confirm this is the selected {kind} thread and parent channel.").check()
            page.locator("#confirm").click()
            page.locator("#progress").filter(has_text="confirmed 2").wait_for(timeout=15000)
            identities = ["400000000000001", "200000000000001", "200000000000011", "100000000000001"]
            assert page.evaluate("fixture.ledger") == [
                [action, *identities, "300000000000001"] for action in ("more", "menu", "confirm")
            ] + [["reaction", *identities, "300000000000002", "wave", "normal"]]
            print(f"PASS  interactive {kind} thread review and parent/child confirmation")

        page.evaluate("""() => {
            fixture.reset('forum-post', true, { layout: 'forum-gallery', postRoute: true });
            fixture.addRow(fixture.first);
            fixture.addReaction(fixture.addRow(fixture.second, fixture.peer));
        }""")
        page.locator("#review").click()
        assert "Fixture server 400000000000001 · parent forum 200000000000001 · post 200000000000021" in page.locator("#plan").inner_text()
        page.locator("#continue").click()
        page.get_by_label("I understand this cannot be undone.").check()
        page.get_by_label("Type DELETE to confirm").fill("DELETE")
        assert page.locator("#confirm").is_disabled()
        page.get_by_label("I confirm this is the selected post and parent forum.").check()
        page.locator("#confirm").click()
        page.locator("#progress").filter(has_text="confirmed 2").wait_for(timeout=15000)
        identities = ["400000000000001", "200000000000001", "200000000000021", "100000000000001"]
        assert page.evaluate("fixture.ledger") == [
            [action, *identities, "300000000000001"] for action in ("more", "menu", "confirm")
        ] + [["reaction", *identities, "300000000000002", "wave", "normal"]]
        assert page.evaluate("fixture.records.get(fixture.first).deleted && fixture.records.get(fixture.second).reactions.size === 0")
        print("PASS  interactive forum post review and parent forum confirmation")

        page.evaluate("""() => {
            fixture.reset('voice-chat');
            fixture.addRow(fixture.first);
            fixture.addReaction(fixture.addRow(fixture.second, fixture.peer));
        }""")
        page.locator("#review").click()
        assert "Fixture server 400000000000001 · voice channel 200000000000001 text chat" in page.locator("#plan").inner_text()
        page.locator("#continue").click()
        page.get_by_label("I understand this cannot be undone.").check()
        page.get_by_label("Type DELETE to confirm").fill("DELETE")
        assert page.locator("#confirm").is_disabled()
        page.get_by_label("I confirm this is the open text chat for the selected voice channel.").check()
        page.locator("#confirm").click()
        page.locator("#progress").filter(has_text="confirmed 2").wait_for(timeout=15000)
        identities = ["400000000000001", "200000000000001", "100000000000001", "voice-chat-200000000000001"]
        assert page.evaluate("fixture.ledger") == [
            [action, *identities, "300000000000001"] for action in ("more", "menu", "confirm")
        ] + [["reaction", *identities, "300000000000002", "wave", "normal"]]
        assert page.evaluate("fixture.records.get(fixture.first).deleted && fixture.records.get(fixture.second).reactions.size === 0")
        print("PASS  interactive voice text chat review and selected-chat confirmation")

        page.goto(ORIGIN + "/tests/fixture.html?fixture=server-text")
        mode = page.get_by_label("Server / Channel Moderator Mode")
        assert mode.is_enabled() and not mode.is_checked()
        mode.check()
        assert page.get_by_text("Enabling this option may permanently delete messages from multiple users "
                                "if they share the same Display Name.", exact=True).filter(visible=True).is_visible()
        page.locator("#review").click()
        authors = page.locator("#authors input")
        assert authors.count() == 2 and not authors.nth(0).is_checked() and not authors.nth(1).is_checked()
        intended = page.get_by_label("Account 100000000000002 · 1 message")
        intended.check()
        assert "1 message · 0 standalone reactions" in page.locator("#plan").inner_text()
        page.locator("#continue").click()
        page.get_by_label("I understand this cannot be undone.").check()
        page.get_by_label("I confirm this is the selected server text channel.").check()
        page.get_by_label("Type DELETE to confirm", exact=True).fill("DELETE")
        submit = page.locator("#confirm")
        assert submit.is_disabled()
        page.get_by_label("I acknowledge deletion for the selected authors in this channel.").check()
        page.get_by_label("Type MODERATOR DELETE to confirm", exact=True).fill("moderator delete")
        assert submit.is_disabled()
        page.get_by_label("Type MODERATOR DELETE to confirm", exact=True).fill("MODERATOR DELETE")
        submit.click()
        page.locator("#progress").filter(has_text="confirmed 1").wait_for(timeout=15000)
        assert page.evaluate("fixture.ledger") == [[action, "300000000000002"] for action in ("more", "menu", "confirm")]
        assert page.evaluate("!fixture.records.get(fixture.first).deleted && fixture.records.get(fixture.second).deleted")
        assert not mode.is_checked()
        print("PASS  interactive moderator author selection and both typed confirmations")

        guided_count = guided_checks(page)
        results = page.evaluate((ROOT / "tests/regression.js").read_text())
        for label, error in results:
            print(("FAIL  " if error else "PASS  ") + label + ("\n" + error if error else ""))
        failures = sum(bool(error) for _, error in results)
        calendar_count = calendar_checks(browser, local) + regional_date_checks(browser, local, popup)

        page.goto(ORIGIN + popup)
        assert page.get_by_label("From", exact=True).is_visible() and page.get_by_label("To", exact=True).is_visible()
        assert not page.get_by_label("Everything currently loaded").is_checked()
        assert page.locator("#start").count() == 0 and page.locator("#scan").is_disabled()
        assert page.locator("#kind option").evaluate_all("options => options.map(o => [o.value, o.textContent])") == [["one-to-one", "Direct Messages"]]
        assert page.locator("#debug-mode").count() == 1 and not page.locator("#debug-mode").is_checked()
        assert page.locator("#record-diagnostics-control").is_hidden() and page.locator("#diagnostics").is_hidden()
        assert page.get_by_label("Enable Debug Mode").is_visible()
        print("PASS  popup opens with visible dates and no authorized action")

        # Use intercepted production-looking origins, with no real Discord session.
        # Even manually loading the offline code and exact fixture markup must fail closed.
        production_scenarios = 0
        for host, path in [("discord.com", "/channels/@me/200000000000001"),
                           ("ptb.discord.com", "/channels/400000000000001/200000000000001"),
                           ("canary.discord.com", "/channels/@me/200000000000002")]:
            page.goto("https://" + host + path)
            page.evaluate("window.clicks = 0; document.addEventListener('click', () => window.clicks++)")
            for file in ["extension/live/filters.js", "content/evidence.js", "tests/simulator.js", "tests/preview/guided.js"]:
                page.add_script_tag(content=(ROOT / file).read_text())
            page.evaluate("(html) => {document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML}",
                          (ROOT / "tests/fixture.html").read_text())
            page.add_script_tag(content=(ROOT / "tests/fixture.js").read_text())
            assert page.evaluate("""() => {
                document.getElementById('settings').requestSubmit();
                return document.getElementById('review-step').hidden &&
                    document.getElementById('confirm').disabled && window.clicks === 0;
            }""")
            fixtures = [(kind, {}) for kind in ("one-to-one", "server-text", "group-dm", "server-announcement")]
            fixtures += [
                (kind, {"layout": layout, "parentKind": parent})
                for kind in ("public-thread", "private-thread")
                for layout in ("thread-full", "thread-side")
                for parent in ("server-text", "server-announcement")
            ]
            fixtures += [
                ("forum-post", {"layout": layout, "postRoute": post_route})
                for layout in ("forum-list", "forum-gallery")
                for post_route in (False, True)
            ]
            fixtures += [("voice-chat", {"connected": connected}) for connected in (False, True)]
            for kind, options in fixtures:
                assert page.evaluate("""([kind, options]) => {
                    fixture.reset(kind, true, options);
                    fixture.addRow(fixture.first);
                    fixture.addReaction(fixture.addRow(fixture.second, fixture.peer));
                    return fixture.review() === null && window.clicks === 0 && fixture.ledger.length === 0;
                }""", [kind, options])
                production_scenarios += 1
                assert page.evaluate("""() => {
                    const run = fixture.review({ ...fixture.settings, moderator: true, selectedAuthors: [fixture.peer] });
                    return run === null && document.getElementById('moderator').disabled &&
                        window.clicks === 0 && fixture.ledger.length === 0;
                }""")
                production_scenarios += 1
        print(f"PASS  zero automated clicks across {production_scenarios} intercepted production scenarios")
        page_host = urlsplit(page.url)._replace(path="", query="", fragment="").geturl()
        ctx.close()
        preview_count = preview_checks(browser, ORIGIN, page_host, ROOT)
        live_count = live_checks(browser) + panel_checks(browser) + review_text_checks(browser) + first_scan_checks(browser)
        live_count += review_animation_checks(browser)
        diagnostic_count = diagnostic_checks(browser) + debug_mode_checks(browser) + lifecycle_checks(browser)
        browser.close()
    for error in errors:
        print("FAIL ", error)
    print(f"{len(results) + 11 + guided_count + calendar_count + preview_count + live_count + diagnostic_count} checks, {failures + len(errors)} failures")
    return 1 if failures or errors else 0


if __name__ == "__main__":
    sys.exit(run())
