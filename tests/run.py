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
ORIGIN = "https://dm-fixture.invalid"
FILES = {
    "/tests/fixture.html", "/tests/fixture.js", "/content/content.js",
    "/content/content.css", "/content/evidence.js", "/popup/popup.html", "/popup/popup.css",
}


def run():
    manifest = json.loads((ROOT / "manifest.json").read_text())
    # Cover every extension entry point, including a future accidental injection.
    assert not any(k in manifest for k in ("content_scripts", "background", "web_accessible_resources"))
    popup = "/" + manifest["action"]["default_popup"]
    assert popup in FILES
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"))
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
                                "if they share the same Display Name.", exact=True).is_visible()
        authors = page.locator("#authors input")
        assert authors.count() == 2 and not authors.nth(0).is_checked() and not authors.nth(1).is_checked()
        intended = page.get_by_label("Account 100000000000002 · 1 message")
        intended.check()
        assert "1 message · 0 standalone reactions" in page.locator("#plan").inner_text()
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

        results = page.evaluate((ROOT / "tests/regression.js").read_text())
        for label, error in results:
            print(("FAIL  " if error else "PASS  ") + label + ("\n" + error if error else ""))
        failures = sum(bool(error) for _, error in results)

        page.goto(ORIGIN + popup)
        assert page.get_by_text("Live actions paused").is_visible()
        assert page.locator("script,button,input,form,iframe,object,embed,[onclick]").count() == 0
        print("PASS  manifest-declared popup has no script or action control")

        # Use intercepted production-looking origins, with no real Discord session.
        # Even manually loading the offline code and exact fixture markup must fail closed.
        production_scenarios = 0
        for host, path in [("discord.com", "/channels/@me/200000000000001"),
                           ("ptb.discord.com", "/channels/400000000000001/200000000000001"),
                           ("canary.discord.com", "/channels/@me/200000000000002")]:
            page.goto("https://" + host + path)
            page.evaluate("window.clicks = 0; document.addEventListener('click', () => window.clicks++)")
            for file in ["content/evidence.js", "content/content.js"]:
                page.add_script_tag(content=(ROOT / file).read_text())
            page.evaluate("(html) => {document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML}",
                          (ROOT / "tests/fixture.html").read_text())
            page.add_script_tag(content=(ROOT / "tests/fixture.js").read_text())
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
        ctx.close()
        browser.close()
    for error in errors:
        print("FAIL ", error)
    print(f"{len(results) + 11} checks, {failures + len(errors)} failures")
    return 1 if failures or errors else 0


if __name__ == "__main__":
    sys.exit(run())
