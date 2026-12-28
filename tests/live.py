"""Run the shipped live adapter on intercepted, local markup. No Discord session is used."""
from base64 import b64decode
from pathlib import Path
from secrets import randbelow
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
ACCOUNT, PEER, GUILD, CHANNEL, OWN, OTHER = [str(100000000000000 + i) for i in range(6)]


# Locally generated two-pixel images. GIF and WebP contain two frames.
CUSTOM_ARTWORK = {
    "png": (
        "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR42mNkYPjPwMAAAAQKAQF3emGmAAAAAElFTkSuQmCC"
    ),
    "jpeg": (
        "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcp"
        "LDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIy"
        "MjIyMjIyMjIyMjIyMjL/wAARCAABAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAA"
        "AAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAABQf/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCOALiMf//Z"
    ),
    "gif": (
        "R0lGODlhAgABAIEAAAAA/wAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFAAAACwAAAAAAgABAAAIBQABAAgIACH5"
        "BAEUAAEALAAAAAACAAEAgQCAAAAAAAAAAAAAAAgFAAEACAgAOw=="
    ),
    "webp": (
        "UklGRsIAAABXRUJQVlA4WAoAAAACAAAAAQAAAAAAQU5JTQYAAAAAAAAAAABBTk1GRgAAAAAAAAAAAAEAAAAAAMgAAAJWUDgg"
        "LgAAADABAJ0BKgIAAQABQCYloAADcAD++1Xj//9Lg//6XB//0uD/0uD/+tXlV6yroABBTk1GSAAAAAAAAAAAAAEAAAAAAMgA"
        "AABWUDggMAAAADQBAJ0BKgIAAQAAACYloAADcAD+82mX//mwP/IP/kH3+///TSP/6aR//TSPlNAAAA=="
    ),
}


def account_strip_markup():
    # Sanitized structural case for the account wrapper beside User Settings.
    # The voice/avatar decoy deliberately has the same name and another account.
    def avatar(uid):
        return f'<img class="avatar_test" width="16" height="16" src="https://cdn.discordapp.com/avatars/{uid}/abcd.png">'
    return f"""<section class="panels_test">
        <div class="voice_test"><div class="avatarWrapper_test">{avatar(PEER)}</div></div>
        <div class="container_test"><div class="avatarWrapper_test">{avatar(ACCOUNT)}Same name</div>
        <button aria-label="User Settings">Settings</button></div></section>"""


def masked_account_markup():
    return f'''<section class="panels_fixture">
      <div class="container_fixture"><div role="button" aria-label="Synthetic profile">
      <svg class="mask_fixture" width="24" height="24" aria-hidden="true">
      <foreignObject width="24" height="24"><div class="avatarStack_fixture">
      <img class="avatar_fixture" aria-hidden="true" width="16" height="16"
        src="https://cdn.discordapp.com/avatars/{ACCOUNT}/abcd.png"></div></foreignObject></svg></div>
      <div><button aria-label="User Settings">Settings</button></div></div></section>'''


# Test 10 supplied the hierarchy only. The artwork, alt and label reuse local test data.
WRAPPED_CHIP = """<div><div class="reaction_fixture reactionMe_fixture">
    <div class="reactionInner_fixture" role="button" aria-label="👍, normal reaction"
      aria-pressed="true" aria-disabled="false"><div></div>
      <div><img width="16" height="16" alt="👍" src="/assets/emoji.svg"></div>
      <div class="reactionCount_fixture">2</div></div></div></div>"""


NORMAL_CHIP = """<div><div class="reaction_fixture reactionMe_fixture">
    <div class="reactionInner_fixture" role="button" tabindex="0" aria-expanded="false"
      aria-pressed="true" aria-disabled="false" aria-label="eyes, 1 reaction, press to remove your reaction">
      <div><img class="emoji" data-type="emoji" data-name="👀" alt="👀" draggable="false"
        width="16" height="16" src="/assets/emoji.svg"></div>
      <div class="reactionCount_fixture">1</div></div></div></div>"""


SUPER_CHIP = """<div><div class="reaction_fixture reactionMe_fixture" style="border-color:gold;background-color:ivory">
    <div class="reactionInner_fixture" role="button" tabindex="0" aria-expanded="false"
      aria-pressed="true" aria-disabled="false" aria-label="eyes, 1 super reaction, press to remove your super reaction">
      <div class="burstGlow_fixture"></div>
      <div><img class="emoji" data-type="emoji" data-name="👀" alt="👀" draggable="false"
        width="16" height="16" src="/assets/emoji.svg"></div>
      <div class="reactionCount_fixture" style="color:gold">1</div></div></div></div>"""


def unselected(markup):
    return (markup.replace(" reactionMe_fixture", "").replace('aria-pressed="true"', 'aria-pressed="false"')
            .replace("remove your super reaction", "super react").replace("remove your reaction", "react"))


def grouped_markup(mid, source, selected_chip=True):
    # The verified chip shape is synthetic. The observed strip alone proves no state.
    chip = ('<div class="reaction_fixture"><button aria-pressed="true" aria-label="👍, normal reaction">'
            '<img width="16" height="16" alt="👍" src="/assets/emoji.svg"></button></div>') if selected_chip else ''
    return f'''<li class="messageListItem_fixture" id="chat-messages-{CHANNEL}-{mid}">
      <div class="message_fixture wrapper_fixture"
        aria-labelledby="message-username-{source} message-content-{mid} message-timestamp-{mid}"
        aria-describedby="message-reactions-{mid}">
      <span style="visibility:hidden"><span><time id="message-timestamp-{mid}"
        datetime="2026-11-11T12:00:00Z">12:00</time></span></span>
      <div id="message-content-{mid}">Synthetic continuation</div>
      <div id="message-accessories-{mid}"><div id="message-reactions-{mid}" role="group" class="reactions_fixture">
      {chip}<span><div role="button" class="reactionBtn_fixture" aria-expanded="false">
      <svg width="16" height="16" aria-label="Add Reaction"></svg></div></span></div></div>
      <button aria-label="More" aria-controls="actions-{mid}">More</button></div></li>'''


def scene_markup(dm, toolbar=None):
    scope = "@me" if dm else GUILD
    path = f"/channels/{scope}/{CHANNEL}"
    img = f'<img width="16" height="16" src="https://cdn.discordapp.com/avatars/{PEER}/abcd.png">'
    icon = img if dm else '<svg width="12" height="12" aria-label="Text Channel"></svg>'
    styles = ""
    if toolbar:
        assert toolbar in ("mouseover", "hover", "focus-within")
        active = ".message_fixture.revealed" if toolbar == "mouseover" else ".message_fixture:" + toolbar
        styles = f"""<style>.buttons_fixture {{opacity:0;pointer-events:none}}
            {active} .buttons_fixture {{opacity:1;pointer-events:auto}}</style>"""

    def row(mid, author):
        more = f'<button aria-label="More" aria-controls="actions-{mid}">More</button>'
        if toolbar:
            more = """<div class="buttonContainer_fixture"><div class="buttons_fixture" role="group">
                <div class="wrapper_fixture"><span><div tabindex="0" role="button" aria-label="More"
                aria-expanded="false">…</div></span></div></div></div>"""
        body = f"""<h3><a id="message-username-{mid}" href="/users/{author}">Same name</a></h3>
          <span id="message-timestamp-{mid}"><time datetime="2026-11-10T12:00:00Z">12:00</time></span>{more}
          <div class="reaction_test"><button aria-pressed="true" aria-label="👍, normal reaction"><img width=16 height=16 alt="👍"
            src="/assets/emoji.svg"></button></div>"""
        if toolbar:
            body = f'<div class="message_fixture wrapper_fixture" tabindex="-1">{body}</div>'
        return f'<li id="chat-messages-{CHANNEL}-{mid}">{body}</li>'

    return path, f'''{styles}<nav><a href="{path}" aria-current="page">{icon}Test</a></nav>
        <aside aria-label="User area"><a aria-label="Your profile" href="/users/{ACCOUNT}">Current account</a></aside>
        <main><header><button aria-label="Show User Profile">Profile</button></header>
        <ol data-list-id="chat-messages">{row(OWN, ACCOUNT)}{row(OTHER, PEER)}</ol>
        <div role="textbox" contenteditable="true">Compose</div></main>'''


def wire_delete(page, case, message=OWN):
    page.evaluate("""([mode,mid]) => {
      const row=document.querySelector('li[id$="-'+mid+'"]'), more=row.querySelector('[aria-label="More"]');
      const hidden=(role)=>{
        const el=document.createElement('div'); el.hidden=true; el.setAttribute('role',role); document.body.append(el); return el;
      };
      const staleMenu=mode==='old menu'?hidden('menu'):null;
      const staleDialog=mode==='old dialog'?hidden('dialog'):null;
      const staleReceipt=mode==='old receipt'?hidden('status'):null;
      const openMenu=()=>{
        if (mode === 'unlinked') more.removeAttribute('aria-controls');
        else more.setAttribute('aria-controls','actions-'+mid);
        const menu=staleMenu || document.createElement('div'); menu.hidden=false;
        menu.id=mode==='unrelated menu'?'alien':'actions-'+mid;
        menu.setAttribute('role','menu');
        if(mode==='undetected menu'){
          menu.setAttribute('role','listbox');
          menu.className='menu_SecretSelector';
          menu.setAttribute('aria-label','PrivateConversation');
          menu.setAttribute('data-testid','SecretAttribute');
          menu.setAttribute('aria-labelledby','synthetic-menu-heading');
          menu.innerHTML='<h3 id="synthetic-menu-heading">Message Actions</h3><h3 id="synthetic-menu-heading">PrivateMessageBody</h3>';
        }
        if(mode==='unmarked menu'){
          menu.removeAttribute('role');
          menu.removeAttribute('id');
          more.removeAttribute('aria-controls');
        }
        if(mode==='wrong row') menu.setAttribute('aria-details',row.nextElementSibling.id);
        const item=document.createElement('button'); item.setAttribute('role','menuitem'); item.textContent='Delete Message';
        document.body.append(menu); menu.append(item);
        if(mode!=='moderator delete only'){
          const edit=document.createElement('button'); edit.setAttribute('role','menuitem'); edit.textContent='Edit Message'; menu.append(edit);
        }
        if(mode==='shared menu id') document.querySelectorAll('[aria-label="More"]')[1].setAttribute('aria-controls',menu.id);
        if(mode==='conflicting menu') menu.setAttribute('aria-labelledby','another-opener');
        if(mode==='conflicting menu owner'){
          more.removeAttribute('aria-controls'); more.id='my-opener';
          menu.setAttribute('aria-labelledby',more.id);
          document.querySelectorAll('[aria-label="More"]')[1].setAttribute('aria-controls',menu.id);
        }
        if(mode==='user link menu'){
          more.removeAttribute('aria-controls');
          const link=document.createElement('a'); link.href=location.pathname+'/'+mid; link.textContent='link'; menu.append(link);
        }
        item.onclick=()=>{
          menu.remove();
          const dialog=staleDialog || document.createElement('div'); dialog.hidden=false; dialog.setAttribute('role','dialog');
          dialog.setAttribute('aria-details',mode==='wrong dialog'?'another-row':row.id);
          if(mode==='multiple references') dialog.setAttribute('aria-details',row.id+' '+row.id);
          dialog.innerHTML='<h2>Delete Message</h2><span id="message-timestamp-'+(mode==='wrong dialog'?'other':mid)+'">Time</span><button>Delete</button>';
          if(mode==='user link dialog' || mode==='copied timestamp'){
            dialog.removeAttribute('aria-details');
            if(mode==='user link dialog') dialog.insertAdjacentHTML('afterbegin','<a href="'+location.pathname+'/'+mid+'">link</a>');
          }
          if(mode==='undetected dialog'){
            dialog.setAttribute('role','alertdialog');
            dialog.setAttribute('aria-describedby','synthetic-private-preview');
            dialog.insertAdjacentHTML('afterbegin','<p id="synthetic-private-preview">PrivateMessageBody</p>');
          }
          document.body.append(dialog);
          dialog.querySelector('button').onclick=()=>{
            dialog.remove(); row.remove();
            if(mode==='undetected feedback'){
              setTimeout(()=>{
                const toast=document.createElement('section');
                toast.id='secret-status-id';
                toast.className='toast_SecretSelector';
                toast.setAttribute('aria-live','polite');
                toast.setAttribute('aria-details',row.id);
                toast.innerHTML='<span>Message was deleted.</span><a href="https://example.invalid/SecretUrl">Dismiss</a>';
                document.body.append(toast);
                setTimeout(()=>toast.remove(),25);
              },30);
            }
            if(['receipt','old receipt','wrong receipt','user link receipt','duplicate receipt'].includes(mode)){
              const status=staleReceipt || document.createElement('div'); status.hidden=false; status.setAttribute('role','status');
              status.setAttribute('aria-details',mode==='wrong receipt'?'another-row':row.id);
              status.setAttribute('aria-label','Message deleted'); status.innerHTML='<span id="message-timestamp-'+mid+'">Time</span>';
              if(mode==='user link receipt'){
                status.removeAttribute('aria-details');
                status.insertAdjacentHTML('beforeend','<a href="'+location.pathname+'/'+mid+'">link</a>');
              }
              document.body.append(status);
              if(mode==='duplicate receipt') status.after(status.cloneNode(true));
            }
          };
        };
      };
      row.addEventListener('mouseover', event => {
        if (event.target === row) row.firstElementChild.classList.add('revealed');
      });
      more.onclick=openMenu;
    }""",[case, message])


def keyboard_toolbar_checks(page, check):
    page.set_content((ROOT / "tests/keyboard-toolbar.html").read_text(encoding="utf-8"))
    target = page.locator("li").nth(1)
    wrapper = target.get_by_role("article")
    more = target.get_by_role("button", name="More")
    page.mouse.move(1, 1)
    page.evaluate("""() => {
        window.inputLog = [];
        for (const type of ['keydown', 'mouseover', 'focusin', 'click', 'contextmenu']) {
            document.addEventListener(type, event => inputLog.push([type, event.isTrusted]));
        }
    }""")

    def state():
        return more.evaluate("""button => {
            const outer = button.closest('[role=group]');
            const rect = button.getBoundingClientRect();
            const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
            return [getComputedStyle(outer).opacity, getComputedStyle(outer).pointerEvents,
                getComputedStyle(outer.firstElementChild).pointerEvents, DiscordWiperDOM.clickability(button),
                hit?.closest('li')?.id];
        }""")

    group = target.evaluate("""row => {
        const scope = {channel:'100000000000030', list:row.parentElement};
        const host = DiscordWiperDOM.rowInfo(row, scope);
        return [host?.author, host?.authorRow === row.previousElementSibling,
            DiscordWiperDOM.inspectMore({row}).counts.owned];
    }""")
    check("the continuation resolves to its group author and one row-owned More",
          group == ["100000000000036", True, 1])
    peer = page.locator("li").last
    hidden = ["0", "none", "none", "hidden", peer.get_attribute("id")]
    check("inactive continuation toolbar hit-tests to the next row", state() == hidden)
    target.dispatch_event("mouseover")
    wrapper.focus()
    check("synthetic mouseover and wrapper focus leave the continuation toolbar hidden",
          state() == hidden and wrapper.evaluate("el => el === document.activeElement && !el.matches(':hover')") and
          page.evaluate("inputLog.some(([t,v]) => t === 'mouseover' && !v)"))
    wrapper.dispatch_event("keydown", {"key": "Tab", "code": "Tab"})
    check("dispatched Tab reaches the listener and leaves focus on the wrapper",
          wrapper.evaluate("el => el === document.activeElement") and page.evaluate("inputLog.at(-1)") == ["keydown", False])
    page.keyboard.press("Tab")
    check("browser Tab reaches the continuation's More while its toolbar is still invisible",
          more.evaluate("el => el === document.activeElement") and state() == hidden and
          page.evaluate("inputLog.filter(([t]) => t === 'keydown').at(-1)") == ["keydown", True])

    wrapper.hover(position={"x": 4, "y": 4})
    check("browser hover enables the inner controls and leaves the outer group pointer-transparent",
          state() == ["1", "none", "auto", "available", target.get_attribute("id")] and
          page.evaluate("inputLog.some(([t,v]) => t === 'mouseover' && v)"))
    evidence = peer.evaluate("""row => {
        const menu = document.querySelector('[role=menu]');
        const button = row.querySelector('[aria-label=More]');
        const other = row.previousElementSibling;
        const targetButton = other.querySelector('[aria-label=More]');
        const peerMenu = DiscordWiperDOM.menuEvidence(menu, button, {row});
        const otherMenu = DiscordWiperDOM.menuEvidence(menu, targetButton, {row:other});
        return [document.querySelectorAll('[aria-label=More]').length, row.firstElementChild.matches(':hover'),
            DiscordWiperDOM.clickability(button), peerMenu.linked, otherMenu.rowOwnedOpener,
            otherMenu.ownerMatches, otherMenu.linked];
    }""")
    check("only the statically selected peer owns its menu even with both More controls available",
          evidence == [2, False, "available", True, True, False, False])
    page.mouse.move(1, 1)
    check("moving the pointer away hides the focused More again",
          more.evaluate("el => el === document.activeElement") and state() == hidden)

    wrapper.focus()
    wrapper.dispatch_event("keydown", {"key": "F10", "code": "F10", "shiftKey": True})
    check("dispatched Shift+F10 produces no browser contextmenu",
          page.evaluate("!inputLog.some(([type]) => type === 'contextmenu')"))
    wrapper.evaluate("""el => el.addEventListener('contextmenu', event => {
        window.wrapperContext = event.isTrusted && event.target === el;
    }, {once:true})""")
    page.keyboard.press("Shift+F10")
    check("browser Shift+F10 delivers a contextmenu to the wrapper without creating a message menu",
          page.evaluate("window.wrapperContext === true && document.querySelectorAll('[role=menu]').length === 1"
                        " && document.querySelector('[role=menu]').id === 'sample-menu'"))
    check("keyboard and hit-test observations made zero clicks",
          page.evaluate("!inputLog.some(([type]) => type === 'click')"))


def live_checks(browser):
    passed = []
    ctx = browser.new_context(offline=True, service_workers="block", timezone_id="UTC")
    page = ctx.new_page()
    errors = []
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

    def route(r):
        if r.request.is_navigation_request():
            r.fulfill(body="<html lang=en><body></body></html>", content_type="text/html")
        elif r.request.url.startswith("https://cdn.discordapp.com/emojis/"):
            suffix = Path(urlsplit(r.request.url).path).suffix[1:]
            r.fulfill(body=b64decode(CUSTOM_ARTWORK[suffix]), content_type="image/" + suffix)
        elif r.request.url.endswith("/assets/emoji.svg") or r.request.url.startswith("https://cdn.discordapp.com/avatars/"):
            r.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>', content_type="image/svg+xml")
        else:
            errors.append(r.request.url)
            r.abort()
    ctx.route("**/*", route)

    def scene(dm=False, toolbar=None, count_pins=False):
        path, html = scene_markup(dm, toolbar)
        page.goto("https://discord.com" + path)
        page.set_content(html)
        page.evaluate("""() => {
            window.sent = []; window.gestures = []; window.receiver = null;
            document.addEventListener('click', e => gestures.push(e.target.getAttribute('aria-label') || e.target.textContent));
        }""")
        for name in ("filters", "dom", "diagnostics", "trace", "session"):
            if count_pins and name == "session":
                page.evaluate("""() => {
                    const dom=DiscordWiperDOM;
                    window.pins=[];
                    window.claims=0;
                    globalThis.DiscordWiperDOM={...dom,prepareReaction(...args) {
                        const pin=dom.prepareReaction(...args);
                        if (!pin) return null;
                        pins.push([pin.control,args[3].inspectionOnly]);
                        return {...pin, get invalidation(){return pin.invalidation;},
                            claim(){claims++; return pin.claim();}};
                    }};
                }""")
            page.add_script_tag(content=(ROOT / "extension/live" / (name + ".js")).read_text(encoding="utf-8"))
        reconnect()

    def reconnect():
        page.evaluate("""() => {
            const session = createDiscordWiperSession(m=>sent.push(m),()=>{});
            window.disconnect=session.close;
            window.receiver=session.command;
        }""")

    def scan(**changes):
        f = dict(kind="one-to-one" if "/@me/" in page.url else "server-text", displayName="Same name", everything=True, messages=True, reactions=True, zone="UTC")
        # Newly inserted fixture images can stay incomplete for a turn in this
        # Chromium build. Decode them before the adapter reads identity.
        page.evaluate("async () => { await Promise.all([...document.images].map(img => img.decode().catch(() => {}))); }")
        page.evaluate("filter => receiver({cmd:'scan',filter})", {**f, **changes})
        return page.evaluate("sent.at(-1)")

    def scan_day(mid, **changes):
        # A disposable fixture day isolates one eligible target without skipping any reviewed work.
        page.locator("#chat-messages-" + CHANNEL + "-" + mid + " time").evaluate(
            "el => el.dateTime = '2026-11-12T12:00:00Z'")
        return scan(everything=False, fromDate="2026-11-12", toDate="2026-11-12",
                    **{"from":1794441600000, "to":1794527999999}, **changes)

    def start(keys, **changes):
        msg = dict(cmd="start", revision=page.evaluate("sent.at(-1).revision"), typed="DELETE", ack=True, keys=keys)
        page.evaluate("msg => receiver(msg)", {**msg, **changes})

    def reconcile(action, **changes):
        page.evaluate("msg => receiver(msg)", {**action, "cmd":"reconcile", "checked":True, **changes})

    def check(label, condition):
        assert condition, (label, page.evaluate("sent.at(-1)"))
        passed.append(label)
        print("PASS  live adapter regression · " + label)

    reaction = OTHER + "/👍/normal"
    continuation = str(int(OTHER) + 11)

    # Exercise the real message planner and confirmation path. Only the
    # intercepted page supplies a menu, dialog and synthetic deletion receipt.
    def deletion_scene(chips, mode="receipt", recording=True):
        scene(True,"mouseover")
        wire_delete(page,mode)
        page.evaluate("""([id,chips,peer])=>{
            window.ownRow=document.querySelector('li');
            window.more=ownRow.querySelector('[aria-label=More]');
            const wrapper=ownRow.firstElementChild;
            wrapper.setAttribute('aria-describedby','message-reactions-'+id);
            wrapper.querySelector('.reaction_test').outerHTML=
                '<div id="message-accessories-'+id+'"><div id="message-reactions-'+id+
                '" role="group" class="reactions_fixture">'+chips+'</div></div>';
            window.strip=wrapper.querySelector('.reactions_fixture');
            window.addPeer=()=>strip.insertAdjacentHTML('beforeend',peer);
            window.burst=()=>strip.querySelector('img').classList.add('hideEmoji_fixture');
        }""",[OWN,chips,unselected(SUPER_CHIP)])
        page.clock.pause_at(page.evaluate("new Date(Date.now()+1000).toISOString()"))
        review=scan_day(OWN,recordDiagnostics=recording)
        assert review["state"]=="review" and [(t["kind"],t["key"]) for t in review["targets"]]==[("message",OWN)]
        assert review["counts"]["admitted"]==1 and review["counts"]["recognized"]==0
        if recording:
            attempt=page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics")
            own,=[r for r in attempt["rows"] if r.get("skipped")=="message deletion"]
            assert own["author"]=="own" and not own["monitored"] and not attempt["inventory"]

    peer_super=unselected(SUPER_CHIP)
    for label,chips,after_review,before_controls in (
        ("peer Super",peer_super,"burst()",""),
        ("own Super",SUPER_CHIP,"burst()",""),
        ("both owners",peer_super+NORMAL_CHIP,"burst()",""),
        ("peer adds after review","","addPeer();burst()",""),
        ("peer adds just before preparation",NORMAL_CHIP,"","addPeer()"),
        ("peer removes",peer_super+NORMAL_CHIP,"","strip.firstElementChild.remove()"),
    ):
        for recording in (True,False):
            deletion_scene(chips,recording=recording)
            if after_review:
                page.evaluate("()=>{"+after_review+"}")
            assert page.evaluate("sent.at(-1).state==='review' && !sent.at(-1).suspended")
            start([OWN])
            page.clock.run_for(999)
            assert page.evaluate("sent.at(-1).state==='running' && !gestures.length")
            if before_controls:
                page.evaluate("()=>{"+before_controls+"}")
            page.clock.run_for(6000)
            last=page.evaluate("sent.at(-1)")
            assert page.evaluate("gestures")==["More","Delete Message","Delete"]
            assert last["results"]==[{"key":OWN,"outcome":"Confirmed"}]
            if recording:
                assert page.evaluate("!discordWiperDiagnostics.latest().executionDiagnostics.retained.initialAnimation")
            page.clock.resume()
            check(f"message precedence · {label}, recording {recording}",last["state"]=="ended")

    for label,change,mode,clicks in (
        ("row replacement","ownRow.replaceWith(ownRow.cloneNode(true))","receipt",0),
        ("author",f"ownRow.querySelector('h3 a').href='/users/{PEER}'","receipt",0),
        ("operator",f"document.querySelector('aside a').href='/users/{PEER}'","receipt",0),
        ("timestamp","ownRow.querySelector('time').dateTime='2026-11-12T14:00:00Z'","receipt",0),
        ("outside date","ownRow.querySelector('time').dateTime='2026-11-13T00:00:00Z'","receipt",0),
        ("channel","document.querySelector('nav a').href+='/other'","receipt",0),
        ("missing More","more.remove()","receipt",0),
        ("ambiguous More","more.after(more.cloneNode(true))","receipt",0),
        ("hidden More","more.hidden=true","receipt",0),
        ("covered More","ownRow.insertAdjacentHTML('beforeend','<div style=\"position:fixed;inset:0;z-index:5\"></div>')","receipt",0),
        ("menu relationship","","unlinked",1),
        ("dialog relationship","","wrong dialog",2),
    ):
        deletion_scene(peer_super+NORMAL_CHIP,mode)
        start([OWN])
        page.clock.run_for(999)
        page.evaluate("()=>{burst();"+change+"}")
        page.clock.run_for(6000)
        assert page.evaluate("gestures")==["More","Delete Message"][:clicks], label
        last=page.evaluate("sent.at(-1)")
        assert not any(r["outcome"]=="Confirmed" for r in last["results"])
        if clicks==2:
            assert last["results"]==[{"key":OWN,"outcome":"Unknown"}] and last["unresolved"]
        page.clock.resume()
        check("peer artwork cannot bypass message safeguards · "+label,last["state"]=="ended")

    scene()
    page.locator("aside").evaluate("(el,html) => el.outerHTML = html", masked_account_markup())
    strip = page.locator(".container_fixture")
    check("masked stack in a unique settings strip identifies the operator", scan()["targets"][0]["key"] == OWN)
    for label, mutation in (
        ("duplicate masked artwork", "s.querySelector('svg').after(s.querySelector('svg').cloneNode(true))"),
        ("competing settings strips", "s.after(s.cloneNode(true))"),
        ("missing settings", "s.querySelector('button').remove()"),
        ("missing mask", "s.querySelector('svg').removeAttribute('class')"),
        ("missing stack", "s.querySelector('.avatarStack_fixture').removeAttribute('class')"),
        ("competing account link", "s.insertAdjacentHTML('beforeend','<a href=/users/" + PEER + ">Profile</a>')"),
    ):
        strip.evaluate("s => {" + mutation + "}")
        check(label + " blocks masked account identification", scan()["state"] == "ended")
        page.locator("section").evaluate("(el,html) => el.outerHTML = html", masked_account_markup())

    middle_id = str(int(OTHER) + 10)

    def grouped(source=OWN, middle=False, dm=False):
        scene(dm)
        head = page.locator("#chat-messages-" + CHANNEL + "-" + source)
        head.evaluate("""(row,html) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'message_fixture groupStart_fixture';
            wrapper.append(...row.childNodes);
            row.append(wrapper);
            row.insertAdjacentHTML('afterend',html);
        }""", (grouped_markup(middle_id, source) if middle else '') + grouped_markup(continuation, source))

    target = page.locator("#chat-messages-" + CHANNEL + "-" + continuation)
    grouped()
    target.evaluate("row => row.parentNode.append(row)")
    check("an intervening peer with the same display name breaks the declared group",
          not any(t["id"] == continuation for t in scan()["targets"]))
    grouped(middle=True)
    plan = scan()
    check("consecutive wrappers independently bound to the same group head qualify",
          [t["id"] for t in plan["targets"] if t["kind"] == "message"] == [OWN, middle_id, continuation])
    check("continuation date comes from its hidden local timestamp",
          [t["key"] for t in scan(everything=False, fromDate="2026-11-11", toDate="2026-11-11",
                                   **{"from":1794355200000, "to":1794441599999})["targets"]] == [middle_id, continuation])
    grouped(OTHER)
    grouped_reaction = continuation + "/👍/normal"
    check("peer continuation exposes only its selected accessory reaction", scan()["targets"][-1]["key"] == grouped_reaction)
    wrapper = target.locator(":scope > .message_fixture")
    for label, mutation in (
        ("absent author relationship", "w.removeAttribute('aria-labelledby')"),
        ("competing author references", "w.setAttribute('aria-labelledby',w.getAttribute('aria-labelledby')+' message-username-" + OWN + "')"),
        ("missing source row", "document.querySelectorAll('li')[1].remove()"),
        ("reference on quoted content", "w.firstElementChild.setAttribute('aria-labelledby',w.getAttribute('aria-labelledby')); w.removeAttribute('aria-labelledby')"),
        ("duplicate author header", "const h=document.querySelectorAll('h3')[1]; h.after(h.cloneNode(true))"),
        ("later author row", "w.parentNode.after(document.querySelectorAll('li')[1])"),
        ("conflicting local avatar", "w.insertAdjacentHTML('beforeend','<img class=avatar_fake>')"),
        ("timestamp outside its wrapper", "w.parentNode.append(w.querySelector('time'))"),
    ):
        wrapper.evaluate("w => {" + mutation + "}")
        check(label + " excludes the continuation", not any(t["id"] == continuation for t in scan()["targets"]))
        grouped(OTHER)
    for label, mutation in (
        ("new group marker on the target", "row.firstElementChild.classList.add('groupStart_test')"),
        ("intervening new same-author group", "mid.firstElementChild.classList.add('groupStart_test')"),
        ("intervening unidentified sibling", "mid.before(document.createElement('li'))"),
        ("intervening system message", "mid.classList.add('systemMessage_test')"),
        ("intervening separator", "mid.insertAdjacentHTML('beforebegin','<div role=separator></div>')"),
        ("intervening conflicting local author", "mid.firstElementChild.insertAdjacentHTML('afterbegin','<a href=/users/" + PEER + ">Same name</a>')"),
        ("intervening ambiguous header", "mid.firstElementChild.insertAdjacentHTML('afterbegin','<h3>Same name</h3>')"),
        ("intervening missing relationship", "mid.firstElementChild.removeAttribute('aria-labelledby')"),
        ("intervening reference to another author", "const w=mid.firstElementChild; w.setAttribute('aria-labelledby',w.getAttribute('aria-labelledby').replace('" + OWN + "','" + OTHER + "'))"),
        ("competing header on the group head", "mid.previousElementSibling.firstElementChild.insertAdjacentHTML('beforeend','<span id=message-username-extra>Other</span>')"),
        ("conflicting identity on the group head", "mid.previousElementSibling.dataset.authorId='" + PEER + "'"),
        ("unmarked reference origin", "mid.previousElementSibling.firstElementChild.classList.remove('groupStart_fixture')"),
    ):
        grouped(middle=True)
        target.evaluate("row => { const mid = row.previousElementSibling; " + mutation + "}")
        result = scan()
        check(label + " excludes the target from both operations",
              result["state"] == "review" and not any(t["id"] == continuation for t in result["targets"]))

    for source, key in ((OWN, continuation), (OTHER, grouped_reaction)):
        grouped(source, middle=True)
        scan_day(continuation, messages=source == OWN, reactions=source != OWN)
        start([key])
        page.clock.run_for(1010)
        target.evaluate("row => row.previousElementSibling.firstElementChild.classList.add('groupStart_test')")
        page.clock.run_for(500)
        check("group boundary inserted before dispatch stops " + ("deletion" if source == OWN else "reaction removal"),
              page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))

    grouped(OTHER)
    for label, mutation in (
        ("incorrect accessories ID", "w.querySelector('[id^=message-accessories]').id += '0'"),
        ("incorrect strip ID", "w.querySelector('[role=group]').id += '0'"),
        ("unbound strip", "w.removeAttribute('aria-describedby')"),
        ("ambiguous strip", "const g=w.querySelector('[role=group]');g.after(g.cloneNode(true))"),
        ("quoted chip", "const c=w.querySelector('.reaction_fixture');const q=document.createElement('blockquote');c.after(q);q.append(c)"),
    ):
        wrapper.evaluate("w => {" + mutation + "}")
        check(label + " excludes accessory reaction", grouped_reaction not in [t["key"] for t in scan()["targets"]])
        grouped(OTHER)
    def wrapped_chip(markup=WRAPPED_CHIP):
        grouped(OTHER, dm=True)
        wrapper.locator(".reaction_fixture").evaluate("(chip,html) => chip.outerHTML = html", markup)
        wrapper.locator(".reaction_fixture img").evaluate_all("imgs => Promise.all(imgs.map(img => img.decode()))")

    wrapped_chip()
    chip = wrapper.locator(".reactionInner_fixture")

    def reviewed_reactions():
        return [t["key"] for t in scan_day(continuation, messages=False)["targets"]]

    def excluded_reaction(plan, reason, keys=()):
        return (plan["state"] == "review" and [t["key"] for t in plan["targets"]] == list(keys) and
                plan["reactionExclusions"] == {reason: 1} and plan["incompleteReactionRows"] == 1 and
                page.evaluate("gestures.length") == 0)

    wrapped_chip(NORMAL_CHIP)
    # An own row on either side makes both lost and prematurely truncated plans observable.
    later = str(int(continuation) + 1)
    page.locator("li").first.evaluate("""(row,ids) => {
        row.parentElement.insertAdjacentHTML('beforeend',row.outerHTML.replaceAll(ids[0],ids[1]));
    }""", [OWN, later])
    page.locator("li").nth(1).locator(".reaction_test").evaluate("el => el.remove()")
    eyes_normal = continuation + "/👀/normal"
    laugh_super = continuation + "/🤣/super"
    chip.evaluate("(el,html) => el.parentElement.parentElement.insertAdjacentHTML('afterend',html)",
                  SUPER_CHIP.replace("eyes", "rofl").replace("👀", "🤣"))
    plan = scan(recordDiagnostics=True)
    check("Test 12 combined review retains two messages and selected variants of different emojis",
          [t["key"] for t in plan["targets"]] == [OWN, eyes_normal, laugh_super, later] and
          not plan["reactionExclusions"] and not plan["proven"] and not page.evaluate("gestures.length"))
    trace = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics")
    check("eligible trace records both variants without artwork, label or host identity",
          [e["variant"] for e in trace["events"] if e["type"] == "reaction eligible"] == ["normal", "super"] and
          all(value not in str(trace) for value in ("eyes", "👀", "Same name", "https://", OWN, OTHER, continuation)))
    start([OWN, eyes_normal, laugh_super, later])
    check("combined plan with unproven variants blocks execution",
          "exactly one eligible target" in page.evaluate("sent.at(-1).note") and not page.evaluate("gestures.length"))
    # Keep the PR #38 regression with genuinely ambiguous variant evidence.
    chip.last.evaluate("el => el.parentElement.parentElement.remove()")
    chip.evaluate("el => el.ariaLabel = el.ariaLabel.replace('your reaction','your super reaction')")
    plan = scan(recordDiagnostics=True)
    variant_reason = "Reaction variant could not be verified."
    check("Test 11 combined scan retains both own messages around an ambiguous reaction",
          excluded_reaction(plan, variant_reason, [OWN, later]))
    trace = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics")
    rejected = [event for event in trace["events"] if event["type"] == "reaction excluded"]
    check("recorded combined scan gives the fixed reason without private UI values",
          [event["reason"] for event in rejected] == [variant_reason] and
          all(value not in str(trace) for value in ("eyes", "👀", "Same name", "https://", OWN, OTHER, continuation)))
    check("Test 11 message-only review agrees with the combined review",
          scan(reactions=False)["targets"] == plan["targets"])
    # Row and account failures remain fatal even after a local reaction exclusion.
    page.locator("li").last.evaluate("row => row.after(row.cloneNode(true))")
    check("duplicate row after a rejected reaction still stops the scan",
          "Two loaded rows have the same identity" in scan()["note"])
    page.locator("li").last.evaluate("row => row.remove()")
    page.locator("li").last.evaluate("(row,peer) => row.querySelector('h3').insertAdjacentHTML('beforeend',"
                                     "'<img class=avatar_fixture width=16 height=16 src=https://cdn.discordapp.com/avatars/'+peer+'/abcd.png>')", PEER)
    check("conflicting author after a rejected reaction still stops the scan",
          "Conflicting account identities" in scan()["note"])

    count_reason = "Reaction count could not be verified."
    identity_reason = "Reaction emoji identity could not be verified."
    conflict_reason = "Reaction selection signals conflict."
    duplicate_reason = "A reaction has duplicate emoji and variant evidence."
    structure_reason = "Reaction structure or row binding could not be verified."
    for label, mutation, reason in (
        ("mismatched count", "el.querySelector('.reactionCount_fixture').textContent='2'", count_reason),
        ("mismatched plurality", "el.ariaLabel = el.ariaLabel.replace('1 reaction','1 reactions')", count_reason),
        ("hidden count", "el.querySelector('.reactionCount_fixture').hidden = true", count_reason),
        ("missing owner marker", "el.parentElement.classList.remove('reactionMe_fixture')", conflict_reason),
        ("unmatched artwork title", "el.querySelector('img').title='wave'", identity_reason),
        ("conflicting artwork accessible name", "el.querySelector('img').ariaLabel='wave'", identity_reason),
        ("wrong artwork type", "el.querySelector('img').dataset.type='sticker'", identity_reason),
        ("unsupported artwork ID attribute", "el.querySelector('img').dataset.emojiId='123'", identity_reason),
        ("missing strip class", "el.closest('[role=group]').removeAttribute('class')", structure_reason),
        ("unexpected vector artwork", "el.insertAdjacentHTML('beforeend','<svg></svg>')", identity_reason),
        ("unselected super instruction on normal count", "el.ariaPressed='false';"
         "el.parentElement.classList.remove('reactionMe_fixture');"
         "el.ariaLabel=el.ariaLabel.replace('remove your reaction','super react')", variant_reason),
        ("second visible artwork", "el.append(el.querySelector('img').cloneNode(true))", identity_reason),
        ("duplicate count", "el.append(el.querySelector('.reactionCount_fixture').cloneNode(true))", count_reason),
        ("quoted count", "const c=el.querySelector('.reactionCount_fixture');"
         "const q=document.createElement('blockquote');el.append(q);q.append(c)", structure_reason),
        ("quoted artwork", "const i=el.querySelector('img');const q=document.createElement('blockquote');"
         "el.append(q);q.append(i)", structure_reason),
        ("nested button", "el.append(document.createElement('button'))", structure_reason),
        ("unbound Add Reaction artwork", "el.querySelector('img').parentElement.classList.add('reactionBtn_fixture')", structure_reason),
        ("counted custom asset", "el.querySelector('img').src='https://cdn.discordapp.com/emojis/100000000000006.png'", identity_reason),
        ("unknown enabled state", "el.removeAttribute('aria-disabled')", "Reaction selected state could not be verified."),
        ("conflicting Unicode description", "el.ariaLabel = el.ariaLabel.replace('eyes','👍')", identity_reason),
        ("different artwork name", "el.querySelector('img').dataset.name='😎'", identity_reason),
        ("different artwork alt", "el.querySelector('img').alt='😎'", identity_reason),
        ("unselected with removal instruction", "el.parentElement.classList.remove('reactionMe_fixture');"
         "el.ariaPressed='false'", conflict_reason),
        ("selected with conflicting checked state", "el.ariaChecked='false'", conflict_reason),
    ):
        wrapped_chip(NORMAL_CHIP)
        chip.evaluate("el => {" + mutation + "}")
        check("Test 11 " + label, excluded_reaction(scan_day(continuation, messages=False), reason))

    for markup, variant in ((NORMAL_CHIP, "normal"), (SUPER_CHIP, "super")):
        wrapped_chip(markup)
        key = continuation + "/👀/" + variant
        chip.evaluate("""el => {
            el.ariaLabel=el.ariaLabel.replace('1 ', '12 ').replace('reaction,', 'reactions,');
            el.querySelector('.reactionCount_fixture').textContent='12';
            el.querySelector('.burstGlow_fixture')?.remove();
            el.parentElement.removeAttribute('style'); el.querySelector('.reactionCount_fixture').removeAttribute('style');
        }""")
        check("plural " + variant + " needs no color or glow", reviewed_reactions() == [key])
        chip.evaluate("el => el.ariaLabel=el.ariaLabel.replace('12 ', '2 ')")
        check(variant + " plural count must match", excluded_reaction(scan_day(continuation, messages=False), count_reason))
        wrapped_chip(markup)
        chip.evaluate("el => el.ariaLabel=el.ariaLabel.replace(/your (super )?reaction$/, " +
                      ("'your reaction'" if variant == "super" else "'your super reaction'") + ")")
        check(variant + " count and instruction must agree",
              excluded_reaction(scan_day(continuation, messages=False), variant_reason))
        wrapped_chip(markup)
        chip.evaluate("el => el.parentElement.after(el.parentElement.cloneNode(true))")
        check("duplicate counted " + variant + " is ambiguous",
              excluded_reaction(scan_day(continuation, messages=False), duplicate_reason))

    for label_name, title, expected in (("👩🏽‍💻", "", True), ("technologist", "technologist", True),
                                        ("previously unseen name", "", True), ("different name", "conflicting title", False)):
        wrapped_chip(NORMAL_CHIP)
        chip.evaluate("""(el,[name,title]) => {
            const img=el.querySelector('img'); img.alt=img.dataset.name='👩🏽‍💻';
            if (title) img.title=title;
            el.ariaLabel=el.ariaLabel.replace('eyes', name);
        }""", [label_name, title])
        check("generalized Unicode identity " + label_name + " with title " + repr(title),
              reviewed_reactions() == ([continuation + "/👩🏽‍💻/normal"] if expected else []))

    # Owner-observed mixed English layout. Copying a chip represents another
    # rendered control, never another identity inferred from its display name.
    laugh = NORMAL_CHIP.replace("eyes", "rofl").replace("👀", "🤣")
    thumb = NORMAL_CHIP.replace("eyes", "thumbsup").replace("👀", "👍")
    wrapped_chip(unselected(SUPER_CHIP) + laugh + thumb)
    mixed = scan_day(continuation, messages=False)
    check("two own reactions survive an unselected super on the same host",
          [t["emoji"] for t in mixed["targets"]] == ["🤣", "👍"] and not mixed["reactionExclusions"])
    for mine, peer in ((NORMAL_CHIP, SUPER_CHIP), (SUPER_CHIP, NORMAL_CHIP)):
        wrapped_chip(mine + unselected(peer))
        mixed = scan_day(continuation, messages=False)
        check("peer opposite variant is verified and excluded from the plan",
              len(mixed["targets"]) == 1 and not mixed["reactionExclusions"])
    wrapped_chip(NORMAL_CHIP + SUPER_CHIP)
    check("simultaneous ownership of both counted variants is uncertain", excluded_reaction(
        scan_day(continuation, messages=False), "Both reaction variants claim current-account ownership."))
    wrapped_chip(NORMAL_CHIP + unselected(NORMAL_CHIP))
    check("unselected duplicate blocks a selected identity", excluded_reaction(
        scan_day(continuation, messages=False), duplicate_reason))

    # Synthetic compatibility cases beyond the three observed SVG images.
    for glyph in ("👍🏾", "🇧🇷", "✈️", "1️⃣"):
        wrapped_chip(NORMAL_CHIP.replace("eyes", "unseen label").replace("👀", glyph))
        check("preserves complete Unicode sequence " + glyph, reviewed_reactions() == [continuation + "/" + glyph + "/normal"])
    asset = 10**17 + randbelow(10**17)
    def custom_chip(asset_id, suffix):
        return (NORMAL_CHIP.replace('data-name="👀"', f'data-id="{asset_id}"')
                .replace("eyes", "PrivateEmoji").replace("👀", "PrivateEmoji")
                .replace("/assets/emoji.svg", f"https://cdn.discordapp.com/emojis/{asset_id}.{suffix}"))
    for suffix in ("png", "jpeg", "gif", "webp?animated=true&amp;size=32"):
        wrapped_chip(custom_chip(asset, suffix) + custom_chip(asset + 1, "webp"))
        plan = scan_day(continuation, messages=False, recordDiagnostics=True)
        check("same custom name on distinct generated asset IDs " + suffix,
              [t["emoji"] for t in plan["targets"]] == [f"custom/{asset}", f"custom/{asset+1}"])
        diagnostic = page.evaluate("discordWiperDiagnostics.latest()")
        check("custom asset classification redacts names and IDs " + suffix,
              "custom asset" in str(diagnostic) and all(token not in str(diagnostic)
              for token in ("PrivateEmoji", str(asset), str(asset+1), "cdn.discordapp.com")))
    wrapped_chip(custom_chip(asset, "png") + custom_chip(asset, "gif"))
    check("presentation format cannot split one custom identity", excluded_reaction(
        scan_day(continuation, messages=False), duplicate_reason))

    # Both presentations were seen by the owner. The scrollport, transition
    # triggers, latencies, media and all asset IDs below are synthetic.
    simple = ('<div class="reaction_fixture reactionInner_fixture reactionMe_fixture">'
              '<img class="emoji" src="/assets/emoji.svg" alt="👀" width="16" height="16">'
              '<div class="reactionCount_fixture">1</div></div>')
    unavailable = "Reaction controls are temporarily unavailable in the simplified presentation."

    def dynamic_scene(rows=1):
        # Keep the empty neutral container, wrapped Add Reaction button and its
        # separate, noninteractive label in the strip through both presentations.
        wrapped_chip('<div></div>' + simple)
        wrapper.locator(".reactionBtn_fixture").evaluate("""button => {
            const label = document.createElement('span');
            label.className = 'hiddenVisually_fixture';
            label.id = 'fixture-add-label-' + button.closest('li').id;
            label.textContent = 'Add Reaction';
            button.setAttribute('aria-labelledby',label.id);
            button.after(label);
        }""")
        target.evaluate("""(row,[mid,total]) => {
            const list = row.parentElement;
            list.style.cssText = 'overflow-y:auto;height:100px;scroll-behavior:auto';
            for (const el of list.children) el.style.minHeight='150px';
            for (let i=1;i<total;i++) row.insertAdjacentHTML('afterend',
                row.outerHTML.replaceAll(mid,String(BigInt(mid)+BigInt(i))));
            list.scrollTop=0;
            window.moves=0;
            list.scrollTo=(options)=>{ moves++; Element.prototype.scrollTo.call(list, options); };
        }""", [continuation, rows])

    dynamic_scene()
    snapshot = page.evaluate("discordWiperDiagnostics.snapshot().report")
    check("passive snapshot identifies simplified presentation without scrolling or selection",
          snapshot["messages"]["rows"][-1]["reactions"]["reasons"] == [unavailable] and
          snapshot["messages"]["rows"][-1]["reactions"]["simplifiedPresentations"] == 1 and
          page.evaluate("moves===0 && !gestures.length"))
    for label, markup in (
        ("unrecognized text", "<span>Different label</span>"),
        ("focusable label", '<span tabindex="0">Add Reaction</span>'),
        ("selected neutral wrapper", '<div aria-pressed="true"><div></div></div>'),
        ("unreadable chip", '<div class="reaction_fixture"></div>'),
        ("unbound artwork", '<span><img alt="Add Reaction"></span>'),
        ("reaction count", '<span class="reactionCount_fixture">Add Reaction</span>'),
        ("label containing a control", '<span>Add Reaction<button></button></span>'),
    ):
        dynamic_scene()
        wrapper.locator(".reactionBtn_fixture").evaluate("(el,html)=>el.insertAdjacentHTML('afterend',html)",markup)
        reading = page.evaluate("discordWiperDiagnostics.snapshot().report.messages.rows.at(-1).reactions")
        check("ambiguous sibling alongside the Add Reaction button: " + label,
              set(reading["reasons"]) == {unavailable,structure_reason} and page.evaluate("!moves && !gestures.length"))
    # Also check siblings when a neutral wrapper contains a
    # real interactive chip. Recognizing that chip must not exempt the wrapper.
    wrapped_chip('<div></div>' + simple + NORMAL_CHIP + '<span>Add Reaction</span>')
    current = page.evaluate("discordWiperDiagnostics.snapshot().report.messages.rows.at(-1).reactions")
    check("direct neutral and label siblings preserve simplified uncertainty on a mixed strip",
          current["reasons"] == [unavailable] and current["chips"][0]["reason"] == "Reaction uniqueness could not be verified.")
    wrapper.locator('[aria-pressed="true"]').evaluate("""el => {
        el.parentElement.after(Object.assign(document.createElement('span'),{tabIndex:0,textContent:'Add Reaction'}));
    }""")
    current = page.evaluate("discordWiperDiagnostics.snapshot().report.messages.rows.at(-1).reactions")
    check("ambiguous sibling of a verified chip inside the same wrapper still contributes a structure failure",
          set(current["reasons"]) == {unavailable,structure_reason})
    dynamic_scene()
    # A forged button on the combined-class element cannot borrow a sibling's label.
    chip.evaluate("el=>{el.setAttribute('role','button');el.ariaPressed='true';el.ariaLabel='👀, normal reaction'}")
    check("partially interactive combined classes are malformed and never scrolled",
          excluded_reaction(scan_day(continuation,messages=False),structure_reason) and page.evaluate("moves===0"))

    for recording in (False, True):
        dynamic_scene()
        target.evaluate("""(row,[normal,peer,mid,newId]) => {
            const list=row.parentElement;
            const scroll=list.scrollTo;
            list.scrollTo=options=>{
                list.scrollTo=scroll;
                scroll(options);
                setTimeout(()=>{
                    row.querySelector('.reaction_fixture').outerHTML=normal+peer;
                    list.insertAdjacentHTML('beforeend',list.firstElementChild.outerHTML.replaceAll(mid,newId));
                },180);
            };
        }""", [NORMAL_CHIP,unselected(custom_chip(asset,"gif")),OWN,later])
        initial = scan(recordDiagnostics=recording)
        check("diagnostic inspection is busy throughout scrolling, recording " + str(recording),
              page.evaluate("""() => {
                  const before=JSON.stringify(discordWiperDiagnostics.latest());
                  return discordWiperActionInProgress() && discordWiperDiagnostics.snapshot().status==='busy' &&
                      JSON.stringify(discordWiperDiagnostics.latest())===before && moves===1 && gestures.length===0;
              }"""))
        page.clock.run_for(185)
        # Allow the intercepted image response to decode on real browser I/O
        # before advancing the virtual observation clock.
        target.locator(".reaction_fixture img").evaluate_all("imgs=>Promise.all(imgs.map(img=>img.decode()))")
        page.clock.run_for(1000)
        result = page.evaluate("sent.at(-1)")
        assert result["state"] == "review", result
        check("bounded transition with recording " + str(recording) + " admits the logical identity and holds it outside consent",
              initial["state"] == "scanning" and [t["key"] for t in result["targets"]] == [OWN,reaction,eyes_normal] and
              [t["key"] for t in result["targets"] if t["held"]] == [eyes_normal] and
              result["dynamic"] == dict(initialRows=1,visited=1,rows=1,selectedNormal=1,selectedSuper=0) and
              result["loaded"] == 3 and page.evaluate("moves>=1 && moves<=2 && !gestures.length && document.querySelectorAll('li').length===4"))

        check("diagnostic inspection available after scrolling, recording " + str(recording),
              page.evaluate("!discordWiperActionInProgress() && discordWiperDiagnostics.snapshot().status==='complete' && moves<=2"))
    dynamic_scene()
    scan_day(continuation,messages=False)
    page.clock.run_for(800)
    late_review = page.evaluate("sent.at(-1)")
    chip.evaluate("(el,html)=>el.outerHTML=html",SUPER_CHIP)
    page.clock.run_for(1000)
    check("rendering after the observation deadline cannot amend a frozen review",
          late_review["reactionExclusions"] == {unavailable:1} and not late_review["targets"] and
          late_review == page.evaluate("sent.at(-1)") and page.evaluate("!gestures.length"))
    wrapped_chip(simple)
    result = scan_day(continuation,messages=False)
    check("no safe history scrollport keeps the simplified row out of review",
          excluded_reaction(result,unavailable) and result["dynamic"]["visited"] == 0)

    dynamic_scene(10)
    scan()
    page.clock.run_for(6000)
    result = page.evaluate("sent.at(-1)")
    check("failed transitions stop at the row budget and retain distinct temporary exclusions",
          result["state"] == "review" and result["dynamic"] == dict(initialRows=10,visited=8,rows=0,selectedNormal=0,selectedSuper=0)
          and result["reactionExclusions"] == {unavailable:10} and page.evaluate("moves<=8 && !gestures.length"))

    for change, mutation in (
        ("cancel", "disconnect()"),
        ("navigation", "window.dispatchEvent(new PopStateEvent('popstate'))"),
        ("account", "document.querySelector('aside a').href='/users/'+" + repr(PEER)),
        ("permission", "document.querySelector('[contenteditable]').contentEditable='false'"),
        ("author", "document.querySelectorAll('a[id^=message-username-]')[1].href='/users/'+" + repr(ACCOUNT)),
        ("timestamp", "document.querySelector('li:last-child time').dateTime='2020-01-01T00:00:00Z'"),
        ("reverted row ID", "const row=document.querySelector('li:last-child');const id=row.id;row.id+='0';row.id=id"),
        ("replaced row", "const row=document.querySelector('li:last-child');row.replaceWith(row.cloneNode(true))"),
    ):
        dynamic_scene(2)
        scan()
        before = page.evaluate("moves")
        page.evaluate("() => {" + mutation + "}")
        page.clock.run_for(6000)
        check("observation stops on " + change,
              page.evaluate("moves=== " + str(before) + " && !gestures.length && !sent.some(m=>m.state==='review')"))

    dynamic_scene()
    scan()
    page.locator("li").nth(1).locator(".reaction_test button").evaluate("el=>el.replaceWith(el.cloneNode(true))")
    page.clock.run_for(1500)
    check("control replacement during scrolling withholds only the lost binding",
          [t["key"] for t in page.evaluate("sent.at(-1).targets")] == [OWN] and page.evaluate("!gestures.length"))

    # Use independent prepared nodes for each presentation. Each viewport visit
    # replaces the interactive control and simplifies the other loaded host.
    custom_super = custom_chip(asset,"gif").replace("1 reaction,", "1 super reaction,").replace(
        "remove your reaction", "remove your super reaction")
    def cycling_scene():
        dynamic_scene(2)
        page.evaluate("""async ([normal,superChip,peer]) => {
            const list=document.querySelector('ol'), rows=[...list.children].slice(-2);
            const strips=rows.map(row=>row.querySelector('[role=group]'));
            const simple=strips.map(strip=>strip.querySelector('.reaction_fixture'));
            const display=strips.map((strip,i)=>{
                const shell=document.createElement('div');
                shell.innerHTML=(i ? superChip : normal)+peer;
                return [...shell.children];
            });
            const holder=document.createElement('div');
            holder.hidden=true;
            document.body.append(holder);
            holder.append(...display.flat());
            await Promise.all(display.flat().flatMap(node=>[...node.querySelectorAll('img')].map(img=>img.decode())));
            // This content is a media attachment outside the bound strip.
            rows[0].querySelector('[id^=message-content]').append(document.createElement('video'));
            const scroll=list.scrollTo;
            list.scrollTo=options=>{
                scroll(options);
                const center=list.getBoundingClientRect().top+list.clientHeight/2;
                const distances=strips.map(strip=>Math.abs(strip.getBoundingClientRect().top-center));
                const active=distances[0]<distances[1] ? 0 : 1;
                for (let i=0;i<rows.length;i++) {
                    const strip=strips[i];
                    if (i===active && simple[i].isConnected) {
                        // Reuse the decoded nodes. A clone can stay incomplete
                        // until a later turn in this Chromium fixture clock.
                        simple[i].replaceWith(...display[i]);
                    } else if (i!==active && !simple[i].isConnected) {
                        const chips=[...strip.querySelectorAll('.reaction_fixture')].map(el=>el.parentElement);
                        chips[0].replaceWith(simple[i]);
                        holder.append(...chips);
                    }
                }
            };
        }""", [NORMAL_CHIP,custom_super,unselected(thumb)])

    cycling_scene()
    scan(recordDiagnostics=True)
    page.clock.run_for(4200)
    reviewed = page.evaluate("sent.at(-1)")
    assert reviewed["state"] == "review", reviewed
    held_keys = [t["key"] for t in reviewed["targets"] if t["held"]]
    check("two viewport passes deduplicate grouped media reactions and keep both rebound identities held",
          held_keys == [eyes_normal,f"{later}/custom/{asset}/super"] and
          [t["key"] for t in reviewed["targets"] if not t["held"]] == [OWN,reaction] and
          reviewed["dynamic"] == dict(initialRows=2,visited=2,rows=2,selectedNormal=1,selectedSuper=1) and
          page.evaluate("moves===4 && !gestures.length"))
    timeline = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
    check("each automatic revisit records a freshly verified control and the hold without sensitive identity",
          {e["variant"] for e in timeline if e["type"] == "revisit verified"} == {"normal","super"} and
          len([e for e in timeline if e["type"] == "reaction rebound"]) >= 2 and
          all(token not in str(timeline) for token in [str(asset),continuation,OTHER,"PrivateEmoji","👀"]))
    pins = [e for e in timeline if e["type"] == "reaction preparation checked"]
    check("the readiness check retains the same hit-tested chip across timer turns on both original hosts",
          len(pins) == 2 and all(e["ready"] and e["executionHeld"] for e in pins) and
          {(e["row"],e["chip"],e["variant"]) for e in pins} ==
          {(e["row"],e["chip"],e["variant"]) for e in timeline if e["type"] == "revisit verified"})
    start([t["key"] for t in reviewed["targets"]])
    check("complete recognition set cannot inject held reactions into execution",
          page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))

    def events_of(kind):
        return [e for e in events if e["type"]==kind]

    # Model the Test 18 observations without assigning a cause to the live scroll.
    # Fixed controls let the fixture move the real history while their rects stay put.
    for recording in (False,True):
        dynamic_scene(2)
        page.evaluate("""async ([a,b,c,sibling]) => {
            const list=document.querySelector('ol');
            for (const row of list.children) row.style.minHeight='1000px';
            const rows=[...list.children].slice(-2);
            const strips=rows.map(row=>row.querySelector('[role=group]'));
            const scroll=list.scrollTo;
            const displays=[a+b+sibling,c+sibling].map(html=>{
                const box=document.createElement('div');
                box.innerHTML=html;
                return [...box.children];
            });
            await Promise.all(displays.flat().flatMap(box=>[...box.querySelectorAll('img')].map(img=>img.decode())));
            list.scrollTo=options=>{
                scroll(options);
                const i=moves-1;
                strips[i].querySelector('.reaction_fixture').replaceWith(...displays[i]);
                const chips=strips[i].querySelectorAll('[aria-pressed=true]');
                chips.forEach((chip,j)=>{
                    chip.style.cssText='position:fixed;left:340px;width:50px;top:'+(80+i*120+j*50)+'px';
                });
                if (i===1) {
                    list.scrollTop=1358;
                    setTimeout(()=>{
                        list.scrollTop=207;
                        // A benign strip style write is one synthetic way to invalidate
                        // the old early pin. The live report did not identify its cause.
                        strips[0].style.color='inherit';
                        const blocker=document.createElement('div');
                        blocker.style.cssText='position:fixed;left:340px;top:80px;width:50px;height:45px;z-index:12';
                        document.body.append(blocker);
                        const second=blocker.cloneNode();
                        second.style.top='130px';
                        document.body.append(second);
                        setTimeout(()=>blocker.remove(),70);
                        setTimeout(()=>second.remove(),370);
                    },185);
                }
            };
        }""", [NORMAL_CHIP,thumb,NORMAL_CHIP,unselected(custom_super)])
        scan(recordDiagnostics=recording)
        page.clock.run_for(2000)
        review = page.evaluate("sent.at(-1)")
        check("three dynamic controls across two original hosts remain held after delayed recognition scroll · " + str(recording),
              review["state"]=="review" and len([t for t in review["targets"] if t["held"]])==3 and
              review["dynamic"]["rows"]==2 and review["incompleteReactionRows"]==0 and
              page.evaluate("moves===2 && document.querySelector('ol').scrollTop===207 && !gestures.length"))
        if recording:
            events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
            pins = events_of("inspection pin created")
            finals = events_of("reaction preparation checked")
            initial = events_of("revisit verified")[0]
            miss = next(e for e in events_of("stabilization observed") if e["hit"]=="other-element")
            shift = next(e for e in events_of("history scroll changed") if e["previous"][1]==1358 and e["historyScroll"]["scroll"][1]==207)
            check("offset and transient hit change precede the first pin despite identical target rectangles",
                  len(events_of("recognition positioning requested"))==2 and events_of("recognition viewport observed") and
                  initial["hit"]=="available" and initial["rect"]==miss["rect"]==pins[0]["rect"] and
                  initial["chip"]==miss["chip"]==pins[0]["chip"] and
                  [e["hit"] for e in events_of("revisit verified")]==["available","other-element","available"] and
                  events_of("recognition to preparation")[0]["ms"]<=initial["ms"]<shift["ms"]<=miss["ms"]<pins[0]["ms"] and
                  len(finals)==len(pins)==3 and len({p["row"] for p in pins})==2 and
                  all(e["ready"] and e["executionHeld"] and e["pinned"] and e["chip"]==pin["chip"] and
                      e["ms"]>pin["ms"] for e,pin in zip(finals,pins)) and not events_of("dispatch"))

    # A freshly rebound control is held across the panel close. On the next scan
    # no strip scroll is necessary to materialize it. Exercise the exact geometry
    # of this button and the observation after positioning, using real browser hits.
    def held_scene():
        wrapped_chip(NORMAL_CHIP)
        scan_day(continuation,messages=False)
        chip.evaluate("el => readyReplace(el)")
        assert page.evaluate("sent.at(-1).targets[0].held")
        page.evaluate("disconnect()")
        reconnect()

    # Test 22. Use a prior synthetic rebind solely to seed the document holds.
    # The owner's report cannot establish their origin. All six controls are
    # interactive before this scan. Only the focus signal is simulated.
    def navigation_scene(recording=True, setup=""):
        scene(dm=True, count_pins=True)
        rows = []
        reactions = {1: custom_super, 5: NORMAL_CHIP + thumb, 9: NORMAL_CHIP,
                     10: thumb + custom_chip(asset, "png"), 11: thumb + unselected(SUPER_CHIP)}
        for i in range(1, 13):
            mid = str(int(continuation) + i)
            author = PEER if i in (5, 9, 10, 11) else ACCOUNT
            kind = 'systemMessage_fixture' if i in (8, 12) else ''
            rows.append(f"""<li id="chat-messages-{CHANNEL}-{mid}" class="{kind}">
                <div class="message_fixture" aria-describedby="message-reactions-{mid}">
                <h3><a id="message-username-{mid}" href="/users/{author}">Same name</a></h3>
                <time id="message-timestamp-{mid}" datetime="2026-11-11T12:00:00Z">12:00</time>
                <div id="message-accessories-{mid}"><div id="message-reactions-{mid}" role="group"
                class="reactions_fixture">{reactions.get(i, '')}</div></div></div></li>""")
        page.evaluate("""async html => {
            const list=document.querySelector('ol');
            list.style.cssText='overflow:auto;height:450px';
            list.innerHTML=html;
            for (const row of list.children) row.style.height='75px';
            list.scrollTop=234;
            [...list.querySelectorAll('.reactionInner_fixture')].slice(1,4).forEach((c,i)=>{
                c.style.cssText='position:fixed;left:340px;width:50px;top:'+(140+i*60)+'px';
                c.classList.add('toHold');
            });
            window.nav=document.querySelector('nav a');
            window.avatar=nav.querySelector('img');
            avatar.srcset=avatar.getAttribute('src')+' 1x';
            avatar.setAttribute('role','presentation');
            await Promise.all([...document.images].map(img=>img.decode()));
        }""", ''.join(rows))
        page.evaluate("() => {" + setup + "}")
        first = scan()
        assert len(first["targets"]) == 12 and not any(t["held"] for t in first["targets"]), first
        page.evaluate("""async () => {
            for (const c of document.querySelectorAll('.toHold')) await readyReplace(c);
        }""")
        keys = page.evaluate("sent.at(-1).targets.filter(t=>t.held).map(t=>t.key)")
        assert keys == [str(int(continuation)+i)+"/"+emoji+"/normal" for i,emoji in ((5,"👀"),(5,"👍"),(9,"👀"))]
        page.evaluate("""() => {
            disconnect();
            window.focused=false;
            document.hasFocus=()=>focused;
        }""")
        reconnect()
        page.clock.pause_at(page.evaluate("new Date(Date.now()+1000).toISOString()"))
        scan(recordDiagnostics=recording)
        page.clock.run_for(250)
        assert page.evaluate("sent.at(-1).note.includes('regain focus') && !pins.length && !claims && !gestures.length")
        return keys

    def navigation_return(action, delay=0):
        page.evaluate("""() => {
            focused=true;
            window.dispatchEvent(new Event('focus'));
        }""")
        if delay:
            page.clock.run_for(delay)
        page.evaluate("""() => {
            window.originalReport=discordWiperDiagnostics.latest();
            const control=document.querySelector('.toHold'), selfLink=document.querySelector('aside a');
            const composer=document.querySelector('[contenteditable]'), href=nav.getAttribute('href');
            const src=avatar.getAttribute('src'), srcset=avatar.getAttribute('srcset');
        """ + action + "}")
        page.clock.run_for(1800)
        page.clock.resume()
        assert page.evaluate("!claims && !gestures.length && !discordWiperActionInProgress()")
        return page.evaluate("sent.at(-1)")

    same_link = "nav.setAttribute('href',href);"
    same_image = "avatar.setAttribute('src',src);avatar.setAttribute('srcset',srcset);"
    changed_image = "avatar.setAttribute('src',src+'?PrivateChange');"
    for recording in (False, True):
        for changed in (True, False):
            keys = navigation_scene(recording)
            result = navigation_return(changed_image if changed else (same_link + same_image) * 2)
            pins = page.evaluate("""() => pins.map(([el,inspection])=>
                inspection && [...document.querySelectorAll('.toHold')].indexOf(el))""")
            check(f"Test 22 initial holds, changed {changed}, recording {recording}",
                  result["state"] == "review" and result["loaded"] == 12 and
                  result["exclusions"] == {"Special message type": 2} and not result["incompleteReactionRows"] and
                  not any(result["dynamic"].values()) and len(result["targets"]) == 12 and
                  [t["key"] for t in result["targets"] if t["held"]] == keys and
                  sum(t.get("controlState") == "available" for t in result["targets"]) == 3 and
                  pins == ([1,2] if changed else [0,1,2]))
            if recording:
                report = page.evaluate("discordWiperDiagnostics.latest()")
                events = report["executionDiagnostics"]["events"]
                recognized = events_of("reaction eligible")
                wait, = events_of("focus readiness waiting")
                transition, = events_of("document focus changed")
                returned, = events_of("focus readiness returned")
                changes = events_of("inspection mutation")
                starts = events_of("viewport stabilization began")
                stable = events_of("viewport stabilized")
                created = events_of("inspection pin created")
                finals = events_of("reaction preparation checked")
                complete, = events_of("scan complete")
                check("Test 22 reachable before focus, one bounded wait and later exact pins",
                      len(recognized) == 6 and all(e["source"] == "initial" and e["variant"] == "normal" for e in recognized) and
                      sum(e["identity"] == "custom asset" for e in recognized) == 1 and
                      [e["chip"] for e in recognized if e["executionHeld"]] == [e["chip"] for e in finals] and
                      complete["admitted"] == 9 and complete["held"] == 3 and
                      wait["hit"] == "available" and not wait["documentFocus"] and not wait["panelHit"] and
                      wait["ms"] < transition["ms"] <= changes[0]["ms"] < returned["ms"] <= finals[0]["ms"] and
                      finals[0]["row"] == finals[1]["row"] != finals[2]["row"] and
                      [e["ready"] for e in finals] == [not changed,True,True] and
                      all(e["executionHeld"] and e["hit"] == "available" and e["pinned"] == e["ready"] for e in finals) and
                      len(starts) == len(stable) == len(created) == len(pins) and
                      all(a["chip"] == b["chip"] == c["chip"] == f["chip"] and b["samples"] == 4 and
                          b["ms"]-a["ms"] >= 150 and c["ms"] < f["ms"]
                          for a,b,c,f in zip(starts,stable,created,finals[int(changed):])) and
                      not events_of("history scroll changed") and not events_of("dispatch") and
                      all(e["historyScroll"]["scroll"][1] == 234 for e in events if e.get("historyScroll")))
                check("Test 22 fixed categories and local references without private values",
                      not report["executionDiagnostics"]["omitted"] and
                      [e["attributeName"] for e in changes] == (["src"] if changed else ["href","src","srcset"]) and
                      all(e["area"] == "selected navigation" and e["category"] == "attributes" and
                          e["attribute"] == "identity or link" and e["chip"] == wait["chip"] and
                          e["documentFocus"] and e["focusChanges"] == 1 and e["waitingForFocus"] and not e["pinned"] and
                          e["comparison"] == ("changed" if changed else "unchanged") and
                          e["decision"] == ("invalidate" if changed else "continue checking") and
                          e["writes"] == (1 if changed else 2) for e in changes) and
                      changes[-1]["navigation"] == "bound peer image" and changes[-1]["tag"] == "img" and
                      changes[-1]["role"] == "presentation" and
                      (finals[0]["invalidation"] == "account or access evidence" if changed else
                       changes[0]["navigation"] == "bound link" and changes[0]["tag"] == "a" and
                       changes[0]["target"] != changes[1]["target"] == changes[2]["target"]) and
                      all(token not in str(report) for token in ("PrivateChange","PrivateEmoji",str(asset),ACCOUNT,PEER,
                          CHANNEL,"Same name","/channels/@me/"+CHANNEL,"cdn.discordapp.com","oldValue","newValue")))
            scan()
            page.clock.run_for(1000)
            check("Test 22 rescan retains all three exact holds",
                  page.evaluate("sent.at(-1).targets.filter(t=>t.held).map(t=>t.key)") == keys and
                  page.evaluate("!claims && !gestures.length"))

    # Preserve both levels of rejection. A changed but still recognizable
    # source can fail one visit. Repeated protected writes can end the scan.
    for label,setup,action,name,comparison,ended in (
        ("href", "", "nav.href=href+'0'", "href", "changed", True),
        ("srcset", "", "avatar.srcset=src+' 2x'", "srcset", "changed", False),
        ("href reversal", "", "nav.href=href+'0';nav.href=href", "href", "reverted", True),
        ("src reversal", "", changed_image+"avatar.src=src", "src", "reverted", True),
        ("interleaved reversal", "", same_link+"avatar.srcset=src+' 2x';"+same_link+"avatar.srcset=srcset",
         "srcset", "reverted", False),
        ("missing to empty", "avatar.removeAttribute('srcset')", "avatar.srcset=''", "srcset", "changed", False),
        ("empty to missing", "avatar.srcset=''", "avatar.removeAttribute('srcset')", "srcset", "changed", False),
        ("missing restored", "avatar.removeAttribute('srcset')", "avatar.srcset='';avatar.removeAttribute('srcset')",
         "srcset", "reverted", False),
        ("namespace", "", "nav.setAttributeNS('urn:PrivateNamespace','x:href',href);"+same_link, "href", "unknown", True),
        ("unchanged id", "nav.id='PrivateID'", "nav.id=nav.id", "id", "unchanged", False),
        ("ancestor selection reversal", "nav.removeAttribute('aria-current');nav.parentElement.ariaSelected='true'",
         same_link+"nav.parentElement.ariaSelected='false';nav.parentElement.ariaSelected='true'", "href", "unchanged", False),
        ("changed id", "", "avatar.id='PrivateID'", "id", "changed", False),
        ("old value unavailable", """window.MutationObserver=class extends MutationObserver {
            constructor(callback) {
                super(records=>{
                    for (const r of records) {
                        if (r.target===nav && r.attributeName==='href') Object.defineProperty(r,'oldValue',{value:undefined});
                    }
                    callback(records);
                });
            }
        }""", same_link, "href", "unknown", False),
        ("ambiguous image", "nav.append(avatar.cloneNode(true))", "avatar.src=src", "src", "unknown", False),
    ):
        navigation_scene(setup=setup)
        result = navigation_return(action)
        events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
        invalid, = [e for e in events_of("inspection mutation") if e["decision"] == "invalidate"]
        check("Test 22 rejects " + label,
              result["state"] == ("ended" if ended else "review") and
              invalid["attributeName"] == name and invalid["comparison"] == comparison and
              invalid["namespaced"] == (label == "namespace") and
              not events_of("reaction preparation checked")[0]["ready"] and
              page.evaluate("pins.every(([el])=>el!==document.querySelector('.toHold'))") and
              "PrivateNamespace" not in str(events) and "PrivateID" not in str(events))

    for label,action in (
        ("link replacement", "nav.replaceWith(nav.cloneNode(true))"),
        ("detached peer", "avatar.remove();avatar.src=src"),
        ("image replacement", "avatar.replaceWith(avatar.cloneNode(true))"),
        ("selected link", "nav.ariaCurrent='false'"),
        ("selection reversal", "nav.ariaCurrent='false';nav.ariaCurrent='page'"),
        ("account", f"selfLink.href='/users/{PEER}'"),
        ("peer", f"avatar.srcset='';avatar.src=src.replace('{PEER}','{ACCOUNT}')"),
        ("composer", "composer.contentEditable='false'"),
        ("access reversal", "composer.ariaDisabled='true';composer.ariaDisabled='false'"),
        ("author", f"control.closest('li').querySelector('a').href='/users/{ACCOUNT}'"),
        ("sent date", "control.closest('li').querySelector('time').dateTime='2026-12-01T00:00:00Z'"),
        ("selection", "control.ariaPressed='false'"),
        ("identity", "control.querySelector('img').alt='👍'"),
        ("control removed", "control.remove()"),
        ("control replaced", "control.replaceWith(control.cloneNode(true))"),
        ("another conversation", "history.pushState({},'',href+'0')"),
    ):
        navigation_scene()
        result = navigation_return(same_link + action)
        events = page.evaluate("originalReport.executionDiagnostics.events")
        if label == "another conversation":
            assert page.evaluate("!discordWiperDiagnostics.latest()")
        final = events_of("reaction preparation checked")[0]
        check("Test 22 unchanged link cannot mask " + label,
              not final["ready"] and not final["pinned"] and not events_of("dispatch") and
              all(e["chip"] != final["chip"] for e in events_of("inspection pin created")) and
              (result["state"] == "ended" or len([t for t in result["targets"] if t["held"]]) >= 3))

    for delay in (75, 225):
        navigation_scene()
        navigation_return(same_link, delay)
        events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
        change, = events_of("inspection mutation")
        check("Test 22 unchanged write still invalidates after handoff at " + str(delay),
              not change["waitingForFocus"] and change["pinned"] == (delay == 225) and
              change["decision"] == "invalidate" and not events_of("reaction preparation checked")[0]["ready"])

    # Test 21. Seed the two held chips with a focused recognition pass.
    # A new popup then retains focus during the first held inspection.
    # The hit tests are real. Only the document focus signal is simulated.
    for recording in (False, True):
        for mutate in (False, True):
            dynamic_scene()
            target.evaluate("""async (row,html) => {
                const box=document.createElement('div');
                box.innerHTML=html;
                await Promise.all([...box.querySelectorAll('img')].map(img=>img.decode()));
                const list=row.parentElement, scroll=list.scrollTo;
                list.scrollTo=options=>{
                    scroll(options);
                    row.querySelector('.reaction_fixture').replaceWith(...box.children);
                    row.querySelectorAll('[aria-pressed=true]').forEach((el,i)=>{
                        el.style.cssText='position:fixed;left:340px;top:'+(80+i*50)+'px;width:50px';
                    });
                };
            }""", NORMAL_CHIP + thumb)
            scan()
            page.clock.run_for(1400)
            assert page.evaluate("sent.at(-1).dynamic.selectedNormal===2 && moves===1")
            page.evaluate("""() => {
                disconnect();
                window.focused=false;
                document.hasFocus=()=>focused;
                const cover=document.createElement('div');
                cover.id='fixture-cover';
                cover.style.cssText='position:fixed;inset:0;z-index:12';
                document.body.append(cover);
            }""")
            reconnect()
            page.clock.pause_at(page.evaluate("new Date(Date.now()+1000).toISOString()"))
            scan(recordDiagnostics=recording)
            page.clock.run_for(250)
            assert page.evaluate("sent.at(-1).note.includes('regain focus') && moves===1 && !gestures.length")
            page.evaluate("""change=>{
                focused=true;
                window.dispatchEvent(new Event('focus'));
                if (change) document.querySelector('aside a').title='Private attribute value';
            }""", mutate)
            page.clock.run_for(70)
            page.locator("#fixture-cover").evaluate("el=>el.remove()")
            page.clock.run_for(1200)
            page.clock.resume()
            result = page.evaluate("sent.at(-1)")
            check(f"Test 21 delayed focus and hit, account write {mutate}, recording {recording}",
                  result["state"]=="review" and not any(result["dynamic"].values()) and
                  [t["key"] for t in result["targets"] if t["held"]]==[eyes_normal,continuation+"/👍/normal"] and
                  page.evaluate("moves===1 && !gestures.length"))
            if recording:
                events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
                wait, = events_of("focus readiness waiting")
                transition, = events_of("document focus changed")
                returned, = events_of("focus readiness returned")
                starts = events_of("viewport stabilization began")
                stable = events_of("viewport stabilized")
                finals = events_of("reaction preparation checked")
                changes = events_of("inspection mutation")
                check("fresh four-sample windows only after focus and hit, account write " + str(mutate),
                      not events_of("scan")[0]["documentFocus"] and wait["hit"]=="other-element" and
                      wait["ms"]<transition["ms"]<=returned["ms"]<starts[0]["ms"] and
                      len(starts)==len(stable)==len(events_of("inspection pin created"))==2-int(mutate) and
                      all(a["documentFocus"] and a["hit"]=="available" and a["chip"]==b["chip"] and
                          b["samples"]==4 and b["ms"]-a["ms"]>=150 for a,b in zip(starts,stable)) and
                      [e["ready"] for e in finals]==[not mutate,True] and
                      finals[0]["row"]==finals[1]["row"] and finals[0]["chip"]!=finals[1]["chip"] and
                      all(e["executionHeld"] for e in finals) and not events_of("dispatch") and
                      len(changes)==int(mutate) and "Private attribute value" not in str(events))
                if mutate:
                    change, = changes
                    check("focus return cannot excuse an account mutation or restart the failed inspection",
                          change["area"]=="account identity" and change["target"]==events_of("scope verified")[0]["accountControl"]
                          and change["category"]=="attributes" and change["attribute"]=="other" and change["focusChanges"]==1 and change["documentFocus"]
                          and change["waitingForFocus"] and not change["pinned"] and not finals[0]["pinned"]
                          and change["chip"]==finals[0]["chip"]==wait["chip"]
                          and finals[0]["invalidation"]==change["reason"]=="account or access evidence")

    for label,action,area in (
        ("timeout", "", None),
        ("cancel", "disconnect()", None),
        ("account changed", f"selfLink.href='/users/{PEER}'", "account identity"),
        ("account reverted", f"selfLink.href='/users/{PEER}';selfLink.href='/users/{ACCOUNT}'", "account identity"),
        ("navigation reverted", "nav.ariaCurrent='false';nav.ariaCurrent='page'", "selected navigation"),
        ("access lost", "composer.contentEditable='false'", "writable composer"),
        ("access reverted", "composer.contentEditable='false';composer.contentEditable='true'", "writable composer"),
        ("control disappeared", "control.remove()", "other evidence"),
    ):
        held_scene()
        page.evaluate("document.hasFocus=()=>false")
        scan_day(continuation,messages=False,recordDiagnostics=True)
        page.clock.run_for(200)
        page.evaluate("""() => {
            const selfLink=document.querySelector('aside a'), nav=document.querySelector('nav a');
            const composer=document.querySelector('[contenteditable]'), control=document.querySelector('.reactionInner_fixture');
        """ + action + "}")
        page.clock.run_for(2000)
        events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
        check("focus wait ends safely on " + label,
              len(events_of("focus readiness waiting"))==1 and not events_of("inspection pin created") and
              not events_of("viewport stabilization began") and not events_of("dispatch") and
              page.evaluate("!gestures.length && !discordWiperActionInProgress() && sent.at(-1).state!=='review'") and
              (events_of("scan cancelled")[0]["waitingForFocus"] if label=="cancel" else
               events_of("reaction preparation checked")[0]["ready"] is False) and
              (label!="timeout" or (events_of("focus readiness timeout") and
               page.evaluate("sent.at(-1).note.includes('did not regain focus')"))) and
              (not area or (events_of("inspection mutation")[0]["area"]==area and
               not events_of("inspection mutation")[0]["documentFocus"] and not events_of("focus readiness timeout"))))
        if label=="timeout":
            page.evaluate("delete document.hasFocus")
            scan_day(continuation,messages=False)
            page.clock.run_for(800)
            check("a fresh focused scan after timeout retains the rebound execution hold",
                  page.evaluate("sent.at(-1).targets[0].held && !gestures.length"))

    for delay in (75,175):
        held_scene()
        page.clock.pause_at(page.evaluate("new Date(Date.now()+1000).toISOString()"))
        scan_day(continuation,messages=False,recordDiagnostics=True)
        page.clock.run_for(delay)
        page.evaluate("document.hasFocus=()=>false")
        page.clock.run_for(800)
        page.clock.resume()
        events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
        final, = events_of("reaction preparation checked")
        check(f"sampled focus loss at {delay} ms terminates the inspection even without a blur event",
              final["reason"]=="focus lost" and not final["ready"] and final["pinned"]==(delay>150) and
              not events_of("focus readiness waiting") and not events_of("dispatch") and
              page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))

    for label,setup,hit_state,ready in (
        ("outside viewport","el.style.transform='translateY(200vh)'",'outside-viewport',False),
        ("partly outside viewport","el.style.cssText='position:fixed;top:-4px;left:200px;width:36px'",'viewport-clipped',False),
        ("nested scrollport","el.parentElement.style.cssText='overflow:hidden;height:4px'",'scrollport-clipped',False),
        ("unrelated overlay","cover()",'other-element',False),
        ("transient overlay","const blocker=cover();setTimeout(()=>blocker.remove(),250)",'other-element',True),
        ("original history scrollport","const l=el.closest('ol'); l.style.cssText='overflow:auto;height:90px';"
         "for (const r of l.children) r.style.minHeight='155px'",'scrollport-clipped',True),
    ):
        held_scene()
        chip.evaluate("""el=>{
            function cover() {
                const overlay=document.createElement('div');
                overlay.style.cssText='position:fixed;inset:0;z-index:999';
                overlay.id='private-obstruction-id';
                overlay.textContent='Private overlay text';
                document.body.append(overlay);
                return overlay;
            }
        """ + setup + "}")
        scan_day(continuation,messages=False,recordDiagnostics=True)
        page.clock.run_for(900)
        events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
        first = next(e for e in events if e["type"]=="revisit verified")
        end = next(e for e in events if e["type"]=="reaction preparation checked")
        check("held preparation classifies " + label,
              first["hit"]==hit_state and end["ready"]==ready and first["chip"]==end["chip"] and
              end["reason"]==("verified" if ready else "timeout") and end["executionHeld"] and
              first["ancestry"] and first["viewport"] and ("focus" in first) and
              (hit_state!="scrollport-clipped" or first["clip"]) and
              all(value not in str(events) for value in ("private-obstruction-id","Private overlay text",
                  continuation, "👀","https://","Same name")) and
              page.evaluate("sent.at(-1).targets[0].held && !gestures.length"))

    held_scene()
    chip.evaluate("""async el=>{
        const history=el.closest('ol');
        history.style.cssText='height:90px;overflow:auto';
        for (const row of history.children) row.style.minHeight='150px';
        const next=el.cloneNode(true);
        await Promise.all([...next.querySelectorAll('img')].map(img=>img.decode()));
        history.scrollTo=options=>{
            Element.prototype.scrollTo.call(history,options);
            el.replaceWith(next);
        };
    }""")
    scan_day(continuation,messages=False,recordDiagnostics=True)
    page.clock.run_for(900)
    events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
    before = next(e for e in events if e["type"]=="revisit verified")
    moved = next(e for e in events if e["type"]=="reaction positioning checked")
    end = next(e for e in events if e["type"]=="reaction preparation checked")
    check("replacement during automatic history positioning cannot inherit the original pin",
          before["hit"]=="scrollport-clipped" and moved["adjustment"]=="history" and
          before["chip"]==moved["chip"]==end["chip"] and end["hit"]=="presentation-replaced" and
          not end["ready"] and end["reason"]=="presentation replaced" and
          page.evaluate("sent.at(-1).targets[0].held && !gestures.length"))

    for label,mutation in (
        ("presentation replaced","await readyReplace(el)"),
        ("disabled","el.ariaDisabled='true'"),
        ("hidden","el.hidden=true"),
        ("changed ownership","el.ariaPressed='false'"),
        ("changed identity","el.querySelector('img').alt='🐾'"),
        ("changed conversation","history.replaceState(null,'','/channels/@me')"),
        ("cancelled","disconnect()"),
    ):
        held_scene()
        scan_day(continuation,messages=False,recordDiagnostics=True)
        page.evaluate("window.originalReport=discordWiperDiagnostics.latest()")
        chip.evaluate("async el=>{" + mutation + "}")
        page.clock.run_for(900)
        events = page.evaluate("originalReport.executionDiagnostics.events")
        if label == "changed conversation":
            assert page.evaluate("!discordWiperDiagnostics.latest()")
        ends = [e for e in events if e["type"]=="reaction preparation checked"]
        check("preparation stops on " + label,
              any(e["type"]=="revisit verified" for e in events) and
              not any(e["ready"] for e in ends) and not any(e["type"]=="dispatch" for e in events) and
              (label not in ("hidden","disabled") or any(e["hit"]==label for e in ends)) and
              (label!="presentation replaced" or any(e["reason"]==label for e in ends)) and
              (label!="cancelled" or any(e["type"]=="scan cancelled" for e in events)) and
              page.evaluate("!gestures.length"))

    # Keep the hit and control rect constant. Scroll geometry alone must
    # restart the observation window, even when every hit looks actionable.
    held_scene()
    chip.evaluate("""el=>{
        el.style.cssText='position:fixed;left:340px;top:80px;width:50px';
        const list=el.closest('ol');
        list.style.cssText='height:90px;overflow:auto';
        for (const row of list.children) row.style.minHeight='150px';
        for (let i=1;i<=9;i++) setTimeout(()=>{list.scrollTop=i*8;},i*50-20);
    }""")
    scan_day(continuation,messages=False,recordDiagnostics=True)
    page.clock.run_for(900)
    events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
    samples = [e for e in events if e["type"]=="stabilization observed"]
    check("continuous offset changes time out before pinning despite repeated available hits",
          len(samples)>=4 and all(e["hit"]=="available" and e["rect"]==samples[0]["rect"] for e in samples) and
          any(e["geometryChanged"] for e in samples) and
          not any(e["type"]=="inspection pin created" for e in events) and
          any(e["type"]=="reaction preparation checked" and e["reason"]=="timeout" for e in events) and
          page.evaluate("sent.at(-1).targets[0].held && !gestures.length"))

    for delay,mutation,reason in (
        (75, "el.ariaPressed='false';el.ariaPressed='true'", "reaction selection evidence"),
        (75, "const c=document.querySelector('[contenteditable]');c.contentEditable='false';c.contentEditable='true'",
         "account or access evidence"),
        (175, "document.querySelector('[contenteditable]').setAttribute('aria-disabled','false')",
         "account or access evidence"),
        (175, "el.style.opacity='0.99'", "presentation style"),
        (175, "await readyReplace(el)", "control changed"),
        (175, "disconnect()", "cancelled"),
    ):
        held_scene()
        page.clock.pause_at(page.evaluate("new Date(Date.now()+1000).toISOString()"))
        scan_day(continuation,messages=False,recordDiagnostics=True)
        page.clock.run_for(delay)
        chip.evaluate("async el=>{" + mutation + "}")
        page.clock.run_for(900)
        page.clock.resume()
        events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
        check(f"terminal {reason} during {'stabilization' if delay<150 else 'pin verification'}",
              len([e for e in events if e["type"]=="inspection pin created"])==int(delay>150) and
              (reason!="account or access evidence" or any(e["area"]=="writable composer" and
               e["attribute"]=="access" and e["pinned"]==(delay>150) for e in events_of("inspection mutation"))) and
              (any(e["type"]=="scan cancelled" for e in events) if reason=="cancelled" else
               any(e.get("invalidation")==reason for e in events)) and
              not any(e.get("ready") or e["type"]=="dispatch" for e in events) and page.evaluate("!gestures.length"))

    # Exercise the shipped one-use pin in isolation. The fixture models an
    # outcome by editing the exact selected control. It never calls click().
    def remember_reaction(row, emoji, variant):
        row.evaluate("""(row,[emoji,variant]) => {
            const d=DiscordWiperDOM;
            window.reviewScope=d.scope('one-to-one');
            window.reviewedReaction=Object.freeze({...d.rowInfo(row,reviewScope),
                rowId:row.id,kind:'reaction',emoji,variant,countedLabel:true,messageStrip:true});
            window.simulated=0;
            window.prepare=(inspectionOnly=false) => {
                const reading=d.reactions(d.reviewedHost(reviewedReaction,reviewScope));
                const chip=reading.verified.find(chip=>chip.emoji===emoji && chip.variant===variant);
                return d.prepareReaction(reviewedReaction,chip,reviewScope,{inspectionOnly});
            };
        }""", [emoji,variant])

    wrapped_chip(NORMAL_CHIP)
    remember_reaction(target,"👀","normal")
    check("a ready inspection-only pin cannot claim even its exact verified control",
          page.evaluate("""() => {
              const pin=prepare(true);
              const inspectionOnly=pin?.ready() && !pin.claim() && !gestures.length;
              pin?.close();
              return inspectionOnly;
          }"""))

    cycling_scene()
    last_row = page.locator("ol li").last
    remember_reaction(last_row, "custom/"+str(asset), "super")
    scan(messages=False)
    page.clock.run_for(4200)
    check("dynamically discovered custom Super target stays held when an offline pin is claimed",
          page.evaluate("""() => {
              const target=sent.at(-1).targets.find(t=>t.id===reviewedReaction.id && t.emoji===reviewedReaction.emoji);
              window.pin=prepare();
              const second=prepare();
              if (!target?.held || !pin?.claim()) return false;
              simulated++;
              return !pin.claim() && !second.claim() && !prepare() && simulated===1 && !gestures.length;
          }"""))
    last_row.locator("[aria-pressed=true]").evaluate("el=>readyReplace(el)")
    check("an outstanding simulated action cannot confirm or repeat on a substituted custom chip",
          page.evaluate("""() => {
              try { pin.confirmed(); return false; } catch(e) { return !pin.claim() && !prepare() && simulated===1 && !gestures.length; }
          }"""))

    for markup,emoji,variant in ((NORMAL_CHIP,"👀","normal"),(custom_super,"custom/"+str(asset),"super")):
        shared = markup.replace("1 ", "2 ").replace("reaction,", "reactions,").replace(">1<", ">2<")
        wrapped_chip(shared + unselected(thumb))
        scan_day(continuation,messages=False)
        remember_reaction(target,emoji,variant)
        chip.first.evaluate("el=>readyReplace(el)")
        assert page.evaluate("sent.at(-1).targets.length===1 && sent.at(-1).targets[0].held")
        # Keep browser round trips out of the 10 ms margin below. Only
        # run_for advances time between the two confirmation boundaries.
        page.clock.pause_at(page.evaluate("new Date(Date.now()+1000).toISOString()"))
        assert page.evaluate("""() => {
            window.pin=prepare();
            if (!pin?.claim()) return false;
            simulated++;
            const el=pin.control;
            el.ariaPressed='false';
            el.parentElement.classList.remove('reactionMe_fixture');
            el.ariaLabel=el.ariaLabel.replace('2 ', '1 ').replace('reactions,','reaction,')
                .replace('remove your super reaction','super react').replace('remove your reaction','react');
            el.querySelector('.reactionCount_fixture').textContent='1';
            return !pin.claim() && !pin.confirmed();
        }""")
        page.clock.run_for(500)
        page.evaluate("pin.pause()")
        page.clock.run_for(5000)
        page.evaluate("pin.resume()")
        assert not page.evaluate("pin.confirmed()")
        page.clock.run_for(740)
        assert not page.evaluate("pin.confirmed()")
        page.clock.run_for(11)
        check("same rebound shared chip requires sustained ownership loss after resume: " + variant,
              page.evaluate("pin.confirmed() && !pin.claim() && simulated===1 && !gestures.length"))
        page.clock.resume()

    for label,mutation in (
        ("cancel or skip before dispatch","pin.close()"),
        ("obstructed", "const o=document.createElement('div');o.style.cssText='position:fixed;inset:0;z-index:999';document.body.append(o)"),
        ("clipped around an exposed center", "const l=pin.control.closest('ol');"
         "const r=pin.control.getBoundingClientRect();l.style.overflow='hidden';"
         "l.style.height=(r.bottom-l.getBoundingClientRect().top-3)+'px'"),
        ("hidden","pin.control.hidden=true"),
        ("duplicate","const group=pin.control.parentElement;group.after(group.cloneNode(true))"),
        ("ownership changed then restored","pin.control.ariaPressed='false';pin.control.ariaPressed='true'"),
        ("account","reviewScope.self.remove()"),
        ("access","reviewScope.composer.contentEditable='false'"),
        ("conversation","history.replaceState(null,'','/channels/@me')"),
        ("timestamp","reviewedReaction.stamp.dateTime='2020-01-01T00:00:00Z'"),
        ("author","reviewedReaction.header.href='/users/'+String(123456789012345)"),
        ("recycled host","const r=reviewedReaction.row;r.replaceWith(r.cloneNode(true))"),
        ("detached then reattached","const c=pin.control, parent=c.parentElement;c.remove();parent.append(c)"),
    ):
        wrapped_chip(NORMAL_CHIP)
        remember_reaction(target,"👀","normal")
        page.evaluate("window.pin=prepare()")
        assert page.evaluate("pin?.ready()")
        page.evaluate("() => {" + mutation + "}")
        check("offline pre-dispatch recheck rejects " + label,
              page.evaluate("!pin.claim() && !pin.claim() && !simulated && !gestures.length"))

    # Closing during the second pass cancels its timer and preserves the
    # chronology in the same document without a confirmation or any dispatch.
    cycling_scene()
    page.evaluate("""() => {
        const list=document.querySelector('ol'), scroll=list.scrollTo;
        list.scrollTo=options=>{
            scroll(options);
            if (moves===3) queueMicrotask(disconnect);
        };
    }""")
    scan(recordDiagnostics=True)
    page.clock.run_for(6000)
    events = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.events")
    check("closing during the automatic revisit cancels remaining work and retains the recorded scan",
          page.evaluate("moves===3 && !gestures.length && !sent.some(m=>m.state==='review')") and
          any(e["type"] == "scan cancelled" and e["stage"] == "rebinding" for e in events) and
          events[-1]["type"] == "review closed")

    # One exact control and one logical-only target. Exercise actual fixture
    # dispatch on the admitted subset and verify the held row stays untouched.
    wrapped_chip(NORMAL_CHIP)
    page.locator("li").first.locator(".reaction_test").evaluate("el=>el.remove()")
    peer_control = page.locator("li").nth(1).locator(".reaction_test button")
    peer_control.evaluate("el=>el.onclick=()=>el.ariaPressed='false'")
    review = scan(messages=False)
    chip.evaluate("el=>readyReplace(el)")
    review = page.evaluate("sent.at(-1)")
    exact_keys = [t["key"] for t in review["targets"] if not t["held"]]
    assert exact_keys == [reaction] and len(review["targets"]) == 2
    start(exact_keys)
    page.clock.run_for(5000)
    check("synthetic Start confirms only the exact control in the disclosed executable subset",
          page.evaluate("sent.at(-1).outcomes.reactions===1 && gestures.length===1") and
          chip.get_attribute("aria-pressed") == "true")

    for command in ("skip", "stop", "resume"):
        wrapped_chip(NORMAL_CHIP)
        page.locator("li").first.locator(".reaction_test").evaluate("el=>el.remove()")
        peer_control.evaluate("el=>el.onclick=()=>el.ariaPressed='false'")
        scan(messages=False)
        chip.evaluate("el=>readyReplace(el)")
        review = page.evaluate("sent.at(-1)")
        assert [t["key"] for t in review["targets"] if t["held"]] == [eyes_normal]
        start([reaction])
        page.evaluate("receiver({cmd:'pause'})")
        page.clock.run_for(5000)
        assert page.evaluate("!gestures.length && sent.at(-1).state==='paused'")
        page.evaluate("cmd=>receiver({cmd})",command)
        page.clock.run_for(5000)
        result = page.evaluate("sent.at(-1)")
        expected = [] if command == "stop" else [{"key":reaction, "outcome":"Skipped" if command == "skip" else "Confirmed"}]
        check("paused queue " + command + " preserves the held reaction and the exact admitted set",
              result["state"] == "ended" and result["results"] == expected and
              page.evaluate("gestures.length") == int(command == "resume") and chip.get_attribute("aria-pressed") == "true")

    for label, mutation in (
        ("account", "const link=document.querySelector('aside a'); const href=link.href;"
                    "link.href='/users/'+" + repr(PEER) + ";link.href=href"),
        ("access", "const c=document.querySelector('[contenteditable]');c.contentEditable='false';c.contentEditable='true'"),
        ("ownership", "const el=document.querySelector('li:last-child [aria-pressed]');"
                      "el.ariaPressed='false';el.ariaPressed='true'"),
    ):
        wrapped_chip(NORMAL_CHIP)
        scan_day(continuation,messages=False)
        page.evaluate("() => {" + mutation + "}")
        check("a same-turn change and reversal of " + label + " requires fresh review",
              page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))

    wrapped_chip(SUPER_CHIP)
    super_key = continuation+"/👀/super"
    original = scan_day(continuation,messages=False)
    chip.evaluate("(el,html)=>el.parentElement.parentElement.outerHTML=html",simple)
    simplified_review = page.evaluate("sent.at(-1)")
    check("a simplified presentation preserves the reviewed identity and revokes execution consent",
          simplified_review["state"] == "review" and simplified_review["revision"] > original["revision"] and
          [(t["key"],t["held"],t["controlState"]) for t in simplified_review["targets"]] ==
          [(super_key,True,"simplified")])
    chip.evaluate("""async (el,html)=>{
        const box=document.createElement('div');
        box.hidden=true;
        box.innerHTML=html;
        document.body.append(box);
        await Promise.all([...box.querySelectorAll('img')].map(img=>img.decode()));
        el.replaceWith(...box.childNodes);
        box.remove();
    }""", SUPER_CHIP)
    restored = page.evaluate("sent.at(-1)")
    check("a replacement can rebind the original Super Reaction for observation only",
          restored["state"] == "review" and len(restored["targets"]) == 1 and
          restored["targets"][0]["key"] == super_key and restored["targets"][0]["held"] and
          restored["targets"][0]["controlState"] == "available")
    page.evaluate("disconnect()")
    reconnect()
    scan_day(continuation,messages=False)
    page.clock.run_for(700)
    check("closing and rescanning cannot promote a previously rebound identity",
          page.evaluate("sent.at(-1).targets[0].held"))
    start([super_key])
    check("typed confirmation cannot dispatch a single held target", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))

    for label, markup in (
        ("explicitly unselected",unselected(NORMAL_CHIP)),
        ("variant substituted",SUPER_CHIP),
        ("different exact Unicode sequence",thumb),
        ("different custom asset",custom_chip(asset,"gif")),
        ("competing controls",NORMAL_CHIP + NORMAL_CHIP),
        ("hidden control",NORMAL_CHIP.replace('role="button"', 'hidden role="button"')),
        ("uncertain ownership",NORMAL_CHIP.replace('aria-pressed="true"','aria-pressed="mixed"')),
        ("unrecognized sibling",NORMAL_CHIP + '<button>Unknown</button>'),
    ):
        wrapped_chip(NORMAL_CHIP)
        scan_day(continuation,messages=False)
        chip.evaluate("(el,html)=>el.parentElement.parentElement.outerHTML=html",simple)
        chip.evaluate("(el,html)=>el.outerHTML=html",markup)
        check("rebinding rejects " + label, page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))

    wrapped_chip(NORMAL_CHIP)
    scan_day(continuation,messages=False)
    chip.evaluate("""async el=>{
        const cover=document.createElement('div');
        cover.style.cssText='position:fixed;inset:0;z-index:999';
        document.body.append(cover);
        await readyReplace(el);
    }""")
    check("obstructed replacement is recognized but cannot pass the hit test or enter Start",
          page.evaluate("sent.at(-1).state==='review' && sent.at(-1).targets[0].held && "
                        "sent.at(-1).targets[0].controlState==='other-element' && !gestures.length"))

    wrapped_chip(NORMAL_CHIP + unselected(custom_chip(asset,"webp")))
    target.evaluate("""(row,[decoy,gif])=>{
        const content=row.querySelector('[id^=message-content]');
        content.innerHTML='<img alt="PrivatePhoto" src="/assets/emoji.svg"><img alt="PrivateGif">' +
            '<video controls preload="none"><source src="data:video/webm," type="video/webm"></video>';
        content.querySelector('[alt=PrivateGif]').src='data:image/gif;base64,'+gif;
        const accessories=row.querySelector('[id^=message-accessories]');
        accessories.insertAdjacentHTML('afterbegin','<article class="embed_fixture">'+decoy+'</article>');
        row.insertAdjacentHTML('beforeend','<div role="toolbar">'+decoy+'</div>');
    }""",[SUPER_CHIP,CUSTOM_ARTWORK["gif"]])
    check("grouped media host ignores embedded and toolbar decoys while verifying mixed ownership",
          reviewed_reactions() == [eyes_normal])
    report = str(page.evaluate("discordWiperDiagnostics.snapshot().report"))
    check("passive media diagnostics omit artwork, names and sources",
          all(secret not in report for secret in ("PrivatePhoto","PrivateGif","PrivateEmoji",CUSTOM_ARTWORK["gif"],str(asset))))
    wrapped_chip(NORMAL_CHIP + unselected(custom_chip(asset,"png")))
    wrapper.locator(".reaction_fixture").last.evaluate("el=>el.hidden=true")
    check("hidden sibling cannot establish uniqueness for a selected control",
          excluded_reaction(scan_day(continuation,messages=False),structure_reason))
    wrapped_chip(custom_chip(asset,"png").replace('alt="PrivateEmoji"', 'alt=":PrivateEmoji:" data-name="PrivateEmoji"'))
    check("corroborating custom name and colon-wrapped alt are supported",
          reviewed_reactions() == [f"{continuation}/custom/{asset}/normal"])
    chip.locator("img").evaluate("img=>img.dataset.id+='0'")
    check("in-place identity conflict expires review before confirmation", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    for invalid_id in ("", "123", "123456789012345x", str(asset+1)):
        bad = custom_chip(asset,"webp").replace(f'data-id="{asset}"', f'data-id="{invalid_id}"')
        wrapped_chip(NORMAL_CHIP + unselected(bad))
        check("invalid custom ID withholds a potentially duplicate sibling " + repr(invalid_id),
              excluded_reaction(scan_day(continuation,messages=False),identity_reason))
    for malformed in ("0"+str(asset),str(2**64)):
        wrapped_chip(custom_chip(malformed,"webp"))
        check("matching malformed custom IDs are still rejected " + malformed,
              excluded_reaction(scan_day(continuation,messages=False),identity_reason))
    wrapped_chip(custom_chip(asset,"webp").replace(f'data-id="{asset}"',""))
    check("counted custom artwork requires the rendered asset ID", excluded_reaction(scan_day(continuation,messages=False),identity_reason))
    wrapped_chip(custom_chip(asset,"webp"))
    chip.locator("img").evaluate("""(img,id)=>Object.defineProperty(img,'currentSrc',
        {get:()=> 'https://cdn.discordapp.com/emojis/'+id+'.png'})""",str(asset+1))
    check("conflicting displayed asset fails identity", excluded_reaction(scan_day(continuation,messages=False),identity_reason))
    wrapped_chip(SUPER_CHIP.replace('data-name="👀"',f'data-id="{asset}"').replace("👀","PrivateEmoji")
                 .replace("eyes","PrivateEmoji").replace("/assets/emoji.svg",f"https://cdn.discordapp.com/emojis/{asset}.gif"))
    check("animated custom Super Reaction uses its verified asset ID",
          reviewed_reactions() == [f"{continuation}/custom/{asset}/super"])
    scan_day(continuation,messages=False)
    page.evaluate("""() => {
        const cover=document.createElement('div');
        cover.style.cssText='position:fixed;inset:0;background:gray;z-index:9999';
        document.body.append(cover);
    }""")
    start([f"{continuation}/custom/{asset}/super"])
    page.clock.run_for(5100)
    check("obstructed custom control cannot dispatch", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))

    # Synthetic CDN presentations use the same bound control and numeric asset.
    custom_key = f"{continuation}/custom/{asset}/normal"
    for change in ("presentation", "asset", "pause", "navigation", "briefly hidden"):
        wrapped_chip(custom_chip(asset, "png").replace("1 reaction", "2 reactions").replace(">1<", ">2<"))
        chip.evaluate("""el => { el.onclick = () => {
            el.ariaPressed = 'false';
            el.parentElement.classList.remove('reactionMe_fixture');
            el.ariaLabel = 'PrivateEmoji, 1 reaction, press to react';
            el.querySelector('.reactionCount_fixture').textContent = '1';
        }; }""")
        scan_day(continuation, messages=False)
        start([custom_key])
        page.clock.run_for(1650)
        if change == "navigation":
            page.evaluate("window.dispatchEvent(new PopStateEvent('popstate'))")
        elif change == "pause":
            page.evaluate("receiver({cmd:'pause'})")
            page.clock.run_for(5000)
            page.evaluate("receiver({cmd:'resume'})")
            page.clock.run_for(650)
            check("paused time cannot prove unselected stability", page.evaluate("sent.at(-1).state==='running'"))
        elif change == "briefly hidden":
            chip.evaluate("""el => { const img = el.querySelector('img'); img.hidden = true; img.hidden = false; }""")
            page.clock.run_for(650)
            check("artwork interruption between polls resets stability", page.evaluate("sent.at(-1).state==='running'"))
        else:
            chip.locator("img").evaluate("(el, url) => el.src = url",
                                         f"https://cdn.discordapp.com/emojis/{asset + (change == 'asset')}.webp?size=64")
            chip.locator("img").evaluate("img => img.decode()")
        page.clock.run_for(4000)
        result = page.evaluate("sent.at(-1)")
        uncertain = change in ("asset", "navigation")
        check("shared custom outcome with " + change,
              result["results"] == [{"key":custom_key,"outcome":"Unknown" if uncertain else "Confirmed"}] and
              bool(result["unresolved"]) == uncertain and page.evaluate("gestures.length") == 1)

    wrapped_chip(NORMAL_CHIP)
    chip.evaluate("el => el.ariaLabel = el.ariaLabel.replace('your reaction','your super reaction')")
    chip.evaluate("""(el, html) => el.parentElement.parentElement.insertAdjacentHTML('afterend', html)""", WRAPPED_CHIP)
    check("independently identified emoji on the same row stays eligible",
          excluded_reaction(scan_day(continuation, messages=False), variant_reason, [grouped_reaction]))
    wrapper.locator(".reactionInner_fixture").last.evaluate("""el => {
        el.ariaLabel='👀, super reaction'; el.querySelector('img').alt='👀';
    }""")
    check("known emoji with ambiguous variant withholds its possible duplicate",
          excluded_reaction(scan_day(continuation, messages=False), variant_reason))

    for markup, variant in ((NORMAL_CHIP, "normal"), (SUPER_CHIP, "super")):
        key = continuation + "/👀/" + variant
        # Same bound control through an owner-observed shared-chip state change.
        shared = markup.replace("1 ", "2 ").replace("reaction,", "reactions,").replace(">1<", ">2<")
        for transient in (False, True):
            wrapped_chip(shared)
            chip.evaluate("""(el, transient) => {
                el.onclick = () => {
                    el.ariaPressed = 'false';
                    el.parentElement.classList.remove('reactionMe_fixture');
                    el.ariaLabel = el.ariaLabel.replace('2 ', '1 ').replace('reactions,', 'reaction,')
                        .replace('remove your super reaction', 'super react').replace('remove your reaction', 'react');
                    el.querySelector('.reactionCount_fixture').textContent='1';
                    if (transient) setTimeout(() => {
                        const img = el.querySelector('img');
                        img.classList.add('hideEmoji_test');
                        const effect = document.createElement('div');
                        effect.className = 'effectsWrapper_test';
                        effect.innerHTML = '<svg class="effect_test"></svg>';
                        el.append(effect);
                        setTimeout(() => { img.classList.remove('hideEmoji_test'); effect.remove(); }, 400);
                    }, 400);
                };
            }""", transient)
            scan_day(continuation, messages=False, recordDiagnostics=True)
            start([key])
            page.clock.run_for(2000)
            check("shared chip needs sustained unselected evidence " + variant,
                  page.evaluate("sent.at(-1).state==='running' && gestures.length===1"))
            if transient:
                page.clock.run_for(550)
                check("animation restarts stability interval " + variant, page.evaluate("sent.at(-1).state==='running'"))
            page.clock.run_for(1900)
            result = page.evaluate("sent.at(-1)")
            check("shared chip confirms only its own variant " + variant,
                  result["proven"] == ["reaction/" + variant] and result["results"] == [{"key":key,"outcome":"Confirmed"}]
                  and not result["unresolved"] and page.evaluate("gestures.length") == 1)
        wrapped_chip(markup)
        scan_day(continuation, messages=False)
        start([key])
        page.clock.run_for(1010)
        chip.evaluate("""el => {
            el.ariaPressed = 'false';
            el.parentElement.classList.remove('reactionMe_fixture');
            el.ariaLabel = el.ariaLabel.replace('remove your super reaction','super react')
                                      .replace('remove your reaction','react');
        }""")
        page.clock.run_for(700)
        check("selection lost just before dispatch stays untouched " + variant,
              page.evaluate("sent.at(-1).state==='ended' && !gestures.length && !sent.at(-1).unresolved.length"))
        wrapped_chip(markup)
        scan_day(continuation, messages=False)
        start([key])
        page.evaluate("receiver({cmd:'stop'})")
        page.clock.run_for(5000)
        check("cancel counted trial before dispatch " + key, page.evaluate(
            "sent.at(-1).state==='ended' && !gestures.length && !sent.at(-1).unresolved.length"))
        wrapped_chip(markup)
        scan_day(continuation, messages=False)
        start([key])
        page.clock.run_for(1160)
        page.evaluate("receiver({cmd:'stop'})")
        page.clock.run_for(5000)
        check("stop at counted dispatch keeps an unresolved attempt " + variant, page.evaluate(
            "sent.at(-1).results[0].outcome==='Unknown' && !sent.at(-1).proven.length && "
            "sent.at(-1).unresolved.length===1 && gestures.length===1"))
        wrapped_chip(markup)
        scan_day(continuation, messages=False)
        chip.evaluate("el => el.ariaLabel=el.ariaLabel.replaceAll('super ', '')" if variant == "super" else
                      "el => el.ariaLabel=el.ariaLabel.replaceAll('reaction', 'super reaction')")
        start([key])
        check("changed variant at review confirmation stops " + variant,
              page.evaluate("sent.at(-1).state==='ended' && !gestures.length && !sent.at(-1).unresolved.length"))
        wrapped_chip(markup)
        chip.evaluate("""el => {
            const original=el.ariaLabel, count=el.querySelector('.reactionCount_fixture');
            el.ariaLabel=original.replace('1 ', '2 ').replace('reaction,', 'reactions,');
            count.textContent='2';
            el.onclick=()=>{el.ariaLabel=original; count.textContent='1'};
        }""")
        scan_day(continuation, messages=False)
        start([key])
        page.clock.run_for(5100)
        check("count decrement alone cannot confirm " + variant, page.evaluate(
            "sent.at(-1).results[0].outcome==='Unknown' && !sent.at(-1).proven.length && "
            "sent.at(-1).unresolved.length===1 && gestures.length===1"))
        for label, change in (
            ("count", "el.querySelector('.reactionCount_fixture').textContent='2'"),
            ("removal wording", "el.ariaLabel=el.ariaLabel.replace('remove', 'unknown')"),
            ("replacement", "await readyReplace(el)"),
            ("disappearance", "el.parentElement.remove()"),
            ("persistent animation", "el.classList.add('shakeReaction_test')"),
            ("layout switch", "el.ariaLabel='👀, " + variant + " reaction'"),
        ):
            for dispatched in (False, True):
                wrapped_chip(markup)
                scan_day(continuation, messages=False)
                if dispatched:
                    chip.evaluate("el => el.onclick=()=>{el.ariaPressed='false';"
                                  "el.parentElement.classList.remove('reactionMe_fixture');" + change.replace("await ","") + "}")
                start([key])
                if not dispatched:
                    chip.evaluate("async el => {" + change + "}")
                page.clock.run_for(5100)
                result = page.evaluate("sent.at(-1)")
                if dispatched:
                    check(label + " after counted dispatch stays unresolved " + key,
                          result["results"] == [{"key":key,"outcome":"Unknown"}] and not result["proven"] and
                          len(result["unresolved"]) == 1 and page.evaluate("gestures.length") == 1)
                    check("rescan excludes unresolved counted action " + key,
                          not scan_day(continuation, messages=False)["targets"] and page.evaluate("gestures.length") == 1)
                else:
                    check(label + " before counted dispatch stops " + key, result["state"] == "ended" and
                          not result["unresolved"] and not page.evaluate("gestures.length"))

    wrapped_chip()
    check("Test 10 wrapped chip reaches review on its exact host", reviewed_reactions() == [grouped_reaction])
    chip.evaluate("""el => {
        const unrelated = el.cloneNode(true);
        el.parentElement.after(unrelated);
        const nested = el.cloneNode(true);
        nested.removeAttribute('aria-label');
        nested.replaceChildren();
        const container = document.createElement('div');
        container.append(nested);
        el.parentElement.append(container);
    }""")
    check("pressed controls beside or nested inside the chip cannot enter review", reviewed_reactions() == [grouped_reaction])
    for label, mutation in (
        ("unselected despite reactionMe", "el.setAttribute('aria-pressed','false')"),
        ("missing pressed state despite reactionMe", "el.removeAttribute('aria-pressed')"),
        ("disabled", "el.setAttribute('aria-disabled','true')"),
        ("hidden", "el.parentElement.hidden = true"),
        ("incorrect strip binding", "el.closest('[id^=message-reactions]').id += '0'"),
        ("semantic container", "el.parentElement.parentElement.setAttribute('role','toolbar')"),
        ("extra container", "const extra = document.createElement('div'); el.parentElement.after(extra); extra.append(el.parentElement)"),
        ("button inside inner button", "el.append(el.cloneNode(true))"),
        ("chip is another button", "el.parentElement.setAttribute('role','button')"),
        ("competing inner buttons", "el.after(el.cloneNode(true))"),
    ):
        wrapped_chip()
        chip.evaluate("el => {" + mutation + "}")
        check(label + " wrapped chip is omitted", reviewed_reactions() == [])
    wrapped_chip()
    chip.evaluate("el => el.parentElement.after(el.parentElement.cloneNode(true))")
    check("duplicate wrapped chips cannot enter review",
          excluded_reaction(scan_day(continuation, messages=False), duplicate_reason))
    wrapped_chip()
    chip.evaluate("el => el.setAttribute('aria-label','👎, normal reaction')")
    check("conflicting wrapped chip identity cannot enter review",
          excluded_reaction(scan_day(continuation, messages=False), identity_reason))

    wrapped_chip()
    chip.evaluate("""el => {
        el.setAttribute('aria-label','👍, super reaction');
        el.onclick = () => {
            el.setAttribute('aria-pressed','false'); el.parentElement.classList.remove('reactionMe_fixture');
        };
    }""")
    wrapped_super = continuation + "/👍/super"
    check("wrapped super chip retains its explicit variant", reviewed_reactions() == [wrapped_super])
    start([wrapped_super])
    page.clock.run_for(4000)
    check("wrapped super chip confirms only after its own state transition",
          page.evaluate("sent.at(-1).results[0].outcome === 'Confirmed' && gestures.length === 1"))

    for label, change in (
        ("replaced control", "await readyReplace(el)"),
        ("strip detached from its bound accessories", "const strip=el.closest('[role=group]');"
         "strip.parentElement.after(strip)"),
        ("ambiguous variant", "el.ariaLabel='👍'"),
        ("unreadable sibling", "const other=el.parentElement.cloneNode(true); el.parentElement.after(other);"
         "other.firstElementChild.ariaLabel='unknown'"),
        ("duplicate identity", "el.parentElement.after(el.parentElement.cloneNode(true))"),
        ("replaced chip around same control", "const group=el.parentElement.cloneNode(false);"
         "el.parentElement.replaceWith(group); group.append(el)"),
    ):
        for dispatched in (False, True):
            wrapped_chip()
            scan_day(continuation, messages=False)
            if dispatched:
                chip.evaluate("el => el.onclick=()=>{el.ariaPressed='false';"
                              "el.parentElement.classList.remove('reactionMe_fixture');" + change.replace("await ","") + "}")
            start([grouped_reaction])
            if not dispatched:
                chip.evaluate("async el => {" + change + "}")
            page.clock.run_for(5000)
            if dispatched:
                check(label + " after dispatch is unknown", page.evaluate(
                    "sent.at(-1).results[0].outcome==='Unknown' && !sent.at(-1).proven.length && gestures.length===1"))
            else:
                check(label + " before dispatch stops untouched",
                      page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))

    wrapped_chip()
    scan_day(continuation, messages=False)
    chip.evaluate("el => el.onclick=()=>el.ariaPressed='false'")
    start([grouped_reaction])
    page.clock.run_for(5000)
    check("stale reactionMe on the reviewed chip cannot confirm removal", page.evaluate(
        "sent.at(-1).results[0].outcome==='Unknown' && !sent.at(-1).proven.length && gestures.length===1"))

    grouped(OTHER)
    wrapper.locator(".reactionBtn_fixture").evaluate("""b => {
        b.setAttribute('aria-pressed','true'); b.setAttribute('aria-label','👍, normal reaction');
        b.append(b.closest('[role=group]').querySelector('img').cloneNode(true));
    }""")
    check("Add Reaction cannot impersonate a pressed chip", scan()["targets"][-1]["key"] == grouped_reaction)
    scan_day(continuation, messages=False)
    start([grouped_reaction])
    page.clock.run_for(1010)
    page.locator("h3").last.evaluate("h => h.replaceWith(h.cloneNode(true))")
    page.clock.run_for(500)
    check("replacement of the referenced header before dispatch stops without a click",
          page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    grouped(OTHER)
    scan_day(continuation, messages=False)
    start([grouped_reaction])
    page.clock.run_for(1010)
    wrapper.evaluate("(w, ids) => w.setAttribute('aria-labelledby',w.getAttribute('aria-labelledby').replace(ids[0],ids[1]))", [OTHER, OWN])
    page.clock.run_for(500)
    check("retargeting a declared author before dispatch stops without a click",
          page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    for dm in (True, False):
        scene(dm)
        plan = scan()
        check(("DM" if dm else "text") + " own-only targets and standalone reaction",
              [t["key"] for t in plan["targets"]] == [OWN, reaction])
    for dm in (True, False):
        scene(dm)
        page.locator("aside").evaluate("(el,html)=>el.outerHTML=html", account_strip_markup())
        plan = scan()
        check("settings strip verifies only its own avatar in " + plan["kind"],
              [t["key"] for t in plan["targets"]] == [OWN, reaction])
        check("mismatched conversation selection rejects scan",
              scan(kind="server-text" if dm else "one-to-one")["state"] == "ended")
    check("unavailable mode cannot be forced", scan(kind="public-thread")["state"] == "ended")
    panel_avatar = page.locator(".container_test img")
    panel_avatar.evaluate("el=>el.removeAttribute('src')")
    failure = scan()
    check("unidentified own artwork cannot borrow the voice participant or display name",
          "no account ID" in failure["note"] and not any(x in failure["note"] for x in (ACCOUNT, PEER, "Same name")))
    scene()
    page.locator("aside").evaluate("(el,html)=>el.outerHTML=html", account_strip_markup())
    page.locator(".container_test").evaluate("e=>e.append(e.firstElementChild.cloneNode(true))")
    check("duplicate account wrappers block review", "multiple profile controls" in scan()["note"])
    scene()
    page.locator("nav svg").evaluate("""svg=>{
        svg.removeAttribute('aria-label');
        const title=document.createElementNS(svg.namespaceURI,'title'); title.textContent='Text icon'; svg.append(title);
    }""")
    page.locator("li").first.evaluate("""(row,uid)=>{
        const header = row.querySelector('h3');
        const name = header.querySelector('a');
        const author = document.createElement('span');
        author.id = name.id;
        author.innerHTML = '<span class="username_test" role="button">Same name</span><span>Badge</span>';
        name.replaceWith(author);
        const stamp = row.querySelector('time');
        stamp.id = stamp.parentElement.id;
        stamp.parentElement.removeAttribute('id');
        header.append(stamp);
        const img = document.createElement('img');
        img.className = 'avatar_test'; img.width = img.height = 16;
        img.src = 'https://cdn.discordapp.com/avatars/'+uid+'/abcd.png'; header.before(img);
    }""", ACCOUNT)
    check("icon title and decorated author with independent row avatar", scan()["targets"][0]["key"] == OWN)
    page.locator("li img.avatar_test").evaluate("""img=>{
        const quote = document.createElement('blockquote'); img.after(quote); quote.append(img);
    }""")
    check("a quoted avatar cannot identify the displayed author", scan()["exclusions"] == {"Row-local account ID": 1})
    page.locator("li time").first.evaluate("e=>e.remove()")
    check("popup report distinguishes missing original time", scan()["exclusions"] == {"Original sent time": 1})
    scene()
    page.locator("li [aria-pressed]").last.evaluate("e=>e.removeAttribute('aria-pressed')")
    check("unreadable reaction selection is counted and omitted",
          scan()["incompleteReactionRows"] == 1 and [t["key"] for t in scan()["targets"]] == [OWN])
    for wanted in ("same name", "Same name ", " Same name"):
        scene()
        keys = [t["key"] for t in scan(displayName=wanted)["targets"]]
        check("exact Display Name preserves case and whitespace " + repr(wanted),
              keys == [OWN + "/👍/normal", reaction])
    scene()
    page.locator("li h3 a").first.evaluate("e=>e.textContent=' Same name '")
    check("untrimmed name with independent ownership qualifies",
          [t["key"] for t in scan(displayName=" Same name ")["targets"]] == [OWN, reaction])
    check("blank deletion filter is rejected", scan(displayName=" ")["state"] == "ended")
    check("reaction-only scan is independent of author name", len(scan(displayName="", messages=False)["targets"]) == 2)
    scene()
    scan(reactions=False)
    start([OWN])
    page.locator("li h3 a").first.evaluate("e=>e.textContent='Changed'")
    page.clock.run_for(1600)
    check("renamed author stops before dispatch", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))

    scene()
    chip = page.locator("li").last.locator("[aria-pressed]")
    chip.evaluate("""e=>{
        const other=e.cloneNode(true);
        other.setAttribute('aria-label','👍, super reaction'); e.setAttribute('aria-pressed','false'); e.after(other);
        other.onclick=()=>other.setAttribute('aria-pressed','false');
    }""")
    plan = scan()
    super_key = OTHER + "/👍/super"
    check("same emoji with a peer normal and own super targets only the super",
          [(t["key"],t["variant"]) for t in plan["targets"] if t["kind"]=="reaction"] == [(super_key,"super")])
    chip.first.evaluate("e => e.setAttribute('aria-pressed','false')")
    scan_day(OTHER, messages=False)
    start([super_key])
    page.clock.run_for(4000)
    check("only reviewed super chip changed and only its variant is proven",
          chip.first.get_attribute("aria-pressed") == "false" and page.evaluate("sent.at(-1).proven") == ["reaction/super"])
    scene()
    chip.evaluate("e=>e.after(e.cloneNode(true))")
    check("duplicate exact emoji and variant leaves only the own message",
          excluded_reaction(scan(), duplicate_reason, [OWN]))
    for label in ("👍", "👍, normal and super reaction", "👎, super reaction"):
        scene()
        chip.evaluate("(e,label)=>e.setAttribute('aria-label',label)",label)
        reason = identity_reason if label.startswith("👎") else variant_reason
        check("ambiguous reaction label rejected " + label, excluded_reaction(scan(), reason, [OWN]))
    scene()
    scan_day(OTHER, messages=False)
    start([reaction])
    chip.evaluate("e=>e.setAttribute('aria-label','👍, super reaction')")
    page.clock.run_for(1600)
    check("variant change before dispatch stops untouched", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scene()
    chip.evaluate("""e=>e.onclick=()=>{
        e.setAttribute('aria-pressed','false'); e.setAttribute('aria-label','👍, super reaction')
    }""")
    scan_day(OTHER, messages=False)
    start([reaction])
    page.clock.run_for(4000)
    check("variant change after dispatch is unknown", page.evaluate("sent.at(-1).results[0].outcome==='Unknown'"))
    scene()
    chip.evaluate("""e=>{
        e.setAttribute('aria-label',':sample:, normal reaction');
        const img=e.querySelector('img'); img.alt=':sample:'; img.dataset.id='100000000000006'; img.src='https://cdn.discordapp.com/emojis/100000000000006.webp';
        const other=e.cloneNode(true); other.querySelector('img').dataset.id='100000000000007'; other.querySelector('img').src='https://cdn.discordapp.com/emojis/100000000000007.webp'; e.after(other);
    }""")
    page.wait_for_load_state("networkidle")
    check("same custom emoji name retains distinct asset IDs",
          [t["emoji"] for t in scan()["targets"] if t["kind"]=="reaction"] == ["custom/100000000000006","custom/100000000000007"])
    scene()
    page.locator('[aria-label="Your profile"]').evaluate("e=>e.removeAttribute('aria-label')")
    check("unrelated identity in user area cannot identify the operator", scan()["state"] == "ended")
    scene(True)
    page.locator("ol").evaluate(r"""(list, id) => {
        const call = list.firstElementChild.cloneNode(true);
        call.innerHTML = call.innerHTML.replaceAll(call.id.split('-').at(-1),id);
        call.id = call.id.replace(/\d+$/,id);
        call.className = 'systemMessage_fixture';
        call.prepend('Completed call');
        list.prepend(call);
    }""", str(int(OTHER) + 1))
    for messages in (True, False):
        plan = scan(messages=messages, recordDiagnostics=True)
        check(f"completed call is excluded even with own author and selected reaction, messages={messages}",
              plan["exclusions"] == {"Special message type": 1} and
              [t["key"] for t in plan["targets"]] == ([OWN, reaction] if messages else [OWN + "/👍/normal", reaction]) and
              page.evaluate("!gestures.length && discordWiperDiagnostics.latest().messages.rows[0].check.reason === 'Special message type'"))
    for selector, change in [
        ("nav img", f"""async el => {{
            const next = new Image(16,16);
            next.src='https://cdn.discordapp.com/avatars/{GUILD}/abcd.png';
            await next.decode();
            el.replaceWith(next);
        }}"""),
        ("aside a", f"el => el.href='/users/{GUILD}'"),
    ]:
        scene(True)
        page.locator("header").evaluate("h => h.prepend(document.querySelector('nav img').cloneNode())")
        assert scan()["state"] == "review"
        page.locator(selector).evaluate(change)
        page.wait_for_load_state("networkidle")
        page.clock.run_for(100)
        check(f"DM identity change during review ({selector}) blocks without dispatch",
              page.evaluate("sent.at(-1).state === 'ended' && !gestures.length"))
    scene(True)
    same_day = {"everything":False, "fromDate":"2026-11-10", "toDate":"2026-11-10",
                "from":1794268800000, "to":1794355199999}
    for changed in ({"zone":"America/New_York"}, {"from":same_day["from"] + 1}, {"to":same_day["to"] - 1},
                    {"fromDate":""}, {"toDate":"10-Nov-2026"}):
        result = scan(**(same_day | changed))
        check(f"session rejects changed zone or inconsistent date evidence {changed}",
              result["state"] == "ended" and "Local date rules" in result["note"] and not page.evaluate("gestures"))
    plan = scan(everything=True, fromDate="invalid", toDate="", **{"from":None, "to":None})
    check("Everything ignores unused dates while retaining the zone check",
          [t["key"] for t in plan["targets"]] == [OWN, reaction] and
          scan(everything=True, zone="America/New_York")["state"] == "ended" and not page.evaluate("gestures"))
    scene(True)
    page.locator("header").evaluate("e=>e.remove()")
    check("DM route without positive DM toolbar is unavailable", scan()["state"] == "ended")
    scene()
    page.locator("svg[aria-label]").evaluate("e=>e.setAttribute('aria-label','Announcement Channel')")
    check("announcement channel is unavailable", scan()["state"] == "ended")
    scene()
    page.locator("ol").evaluate("e=>e.after(e.cloneNode(true))")
    check("competing history blocks scan", scan()["state"] == "ended")
    scene()
    plan = scan(everything=False, fromDate="2026-11-10", toDate="2026-11-10", **{"from":1794268800000,"to":1794355199999})
    check("same local day includes its loaded targets", len(plan["targets"]) == 2)
    scan()
    start([OWN,reaction])
    check("unproven actions cannot start a batch", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scan()
    start([OWN], trial=True)
    check("forged partial trial cannot omit an eligible target", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    first_revision = scan(reactions=False)["revision"]
    scan(reactions=False)
    start([OWN], revision=first_revision)
    check("stale consent cannot start a new review", page.evaluate("sent.at(-1).state==='review' && !gestures.length"))
    scan(reactions=False)
    start([OWN],typed="delete")
    check("wrong typed confirmation cannot dispatch", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scan(reactions=False)
    start([OWN])
    check("diagnostics reject a running action without producing a report or sending a gesture",
          page.evaluate("discordWiperDiagnostics.snapshot()") == {"status": "busy"} and page.evaluate("!gestures.length"))
    page.evaluate("receiver({cmd:'pause'})")
    check("diagnostics reject a paused action and preserve the queue",
          page.evaluate("discordWiperDiagnostics.snapshot()") == {"status": "busy"} and page.evaluate("sent.at(-1).state === 'paused' && !gestures.length"))
    page.clock.run_for(1400)
    page.evaluate("receiver({cmd:'skip'})")
    check("paused skip settles exactly one target", page.evaluate("sent.at(-1).results[0].outcome==='Skipped' && !gestures.length"))
    scan(reactions=False)
    start([OWN])
    page.evaluate("receiver({cmd:'pause'})")
    page.locator("li").first.evaluate("e=>e.replaceWith(e.cloneNode(true))")
    page.evaluate("receiver({cmd:'resume'})")
    page.clock.run_for(1800)
    check("replaced row stops resumed work", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scan(reactions=False)
    start([OWN])
    page.evaluate("receiver({cmd:'stop'})")
    page.clock.run_for(1500)
    check("stop cancels pending action", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scan(reactions=False)
    start([OWN])
    page.evaluate("history.pushState(null,'','/channels/@me')")
    page.clock.run_for(1500)
    check("navigation expires consent", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scene()
    scan(reactions=False)
    start([OWN])
    page.locator("[contenteditable]").evaluate("e=>e.contentEditable='false'")
    page.clock.run_for(1500)
    check("loss of access stops before dispatch", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scene()
    scan(reactions=False)
    start([OWN])
    page.evaluate("disconnect()")
    page.clock.run_for(1800)
    reconnect()
    check("closing before dispatch cancels without blocking the target",
          not scan()["unresolved"] and page.evaluate("!gestures.length"))
    for action, expected in (("this.setAttribute('aria-pressed','false')","Confirmed"),("this.remove()","Unknown")):
        scene()
        page.locator("[aria-pressed]").last.evaluate("(el,code)=>el.setAttribute('onclick',code)",action)
        scan_day(OTHER, messages=False)
        start([reaction])
        page.clock.run_for(5400)
        check("reaction result " + expected, page.evaluate("sent.at(-1).results[0].outcome") == expected and page.evaluate("gestures.length") == 1)

    scene()
    scan_day(OTHER, messages=False)
    start([reaction])
    page.clock.run_for(5200)
    unknown = page.evaluate("sent.at(-1).unresolved[0]")
    page.locator("li").last.evaluate("row=>row.replaceWith(row.cloneNode(true))")
    review = scan(displayName="", messages=False)
    check("rescan and replacement row preserve Unknown while unrelated rows remain eligible",
          review["unresolved"] == [unknown] and [t["key"] for t in review["targets"]] == [OWN + "/👍/normal"])
    start([reaction])
    page.clock.run_for(1700)
    check("fresh typed consent cannot dispatch a blocked target",
          page.evaluate("gestures.length===1 && sent.at(-1).unresolved.length===1"))
    reconcile(unknown, checked=False)
    check("explicit manual acknowledgment is required", scan()["unresolved"] == [unknown])
    page.locator("[aria-label='Your profile']").evaluate("(e,id)=>e.href='/users/'+id", PEER)
    reconcile(unknown)
    check("wrong account cannot reconcile the unknown action", scan()["unresolved"] == [unknown])
    page.locator("[aria-label='Your profile']").evaluate("(e,id)=>e.href='/users/'+id", ACCOUNT)
    reconcile(unknown)
    check("reconciliation requires a fresh review and causes no Discord click",
          page.evaluate("sent.at(-1).state==='ended' && gestures.length===1 && !sent.at(-1).unresolved.length"))
    check("reconciled target can enter a new review", [t["key"] for t in scan()["targets"]] == [OWN, reaction])
    scan_day(OTHER, messages=False)
    start([reaction])
    page.clock.run_for(5200)
    second = page.evaluate("sent.at(-1).unresolved[0]")
    reconcile(unknown)
    check("reconciliation of an earlier attempt cannot clear a new Unknown",
          second["attempt"] != unknown["attempt"] and scan()["unresolved"] == [second])

    scene()
    scan_day(OTHER, messages=False)
    start([reaction])
    page.clock.run_for(1250)
    page.evaluate("receiver({cmd:'stop'})")
    check("Stop preserves the dispatched reaction as Unknown",
          page.evaluate("gestures.length===1 && sent.at(-1).results[0].outcome==='Unknown'") and
          bool(scan()["unresolved"]))

    for dm in (True, False):
        for reveal, mode in (("focus-within", "receipt"), ("mouseover", "receipt"), ("mouseover", "unlinked"),
                             ("mouseover", "wrong row"), ("mouseover", "wrong dialog"), ("mouseover", "row vanished"),
                             ("mouseover", "moderator delete only"), ("mouseover", "old menu"), ("mouseover", "competing owner"),
                             ("hover", "unsupported")):
            scene(dm, reveal)
            wire_delete(page, mode)
            page.evaluate("""mid=>{window.requests=[];
                for (const type of ['mouseover','contextmenu']) document.addEventListener(type,e=>requests.push(type));
                if (mid) document.querySelectorAll('li')[1].setAttribute('aria-controls','actions-'+mid);
            }""", OWN if mode == "competing owner" else None)
            scan(reactions=False, recordDiagnostics=True)
            start([OWN])
            page.clock.run_for(7000)
            last = page.evaluate("sent.at(-1)")
            assert page.evaluate("requests") == ["mouseover"]
            clicks = page.evaluate("gestures")
            if mode == "receipt":
                outcome = "Confirmed"
                assert clicks == ["More","Delete Message","Delete"]
            elif mode in ("wrong dialog", "row vanished"):
                outcome = "Unknown"
                assert len(last["unresolved"]) == 1
            else:
                outcome = "Failed"
                assert clicks == ([] if reveal == "hover" else ["More"])
            check(f"{'DM' if dm else 'server'} {reveal} / {mode}: automatic action is row-bound",
                  last["results"] == [{"key": OWN, "outcome": outcome}])
            events = page.evaluate("discordWiperDiagnostics.latest()")["executionDiagnostics"]["events"]
            assert events[0]["type"] == "scan" and events[-1]["type"] == "ended"
            assert [e["ms"] for e in events] == sorted(e["ms"] for e in events)
            assert any(e["type"] == "More candidates" and e["counts"]["hidden"] for e in events)
            if mode == "unsupported":
                assert any(e["type"] == "timeout" and e["phase"] == "controls" for e in events)

    for record in (False, True):
        scene(toolbar="mouseover")
        wire_delete(page, "receipt")
        page.evaluate("""window.actions=[]; for (const type of ['focusin','mouseover','click','contextmenu'])
            document.addEventListener(type,e=>actions.push([type,e.target.tagName]))""")
        scan(reactions=False, recordDiagnostics=record)
        start([OWN])
        page.clock.run_for(7000)
        outcome = page.evaluate("sent.at(-1).results")
        if not record:
            baseline = (page.evaluate("actions"), outcome)
            assert page.evaluate("discordWiperDiagnostics.latest() == null")
        else:
            check("recording preserves gestures and decisions", (page.evaluate("actions"), outcome) == baseline)
    scene()
    scan(reactions=False, recordDiagnostics=True)
    start([OWN])
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    page.clock.run_for(7000)
    check("focus loss cancels pending work and retains its reason",
          page.evaluate("!gestures.length && discordWiperDiagnostics.latest().executionDiagnostics.events.at(-1).reason.includes('lost focus')"))
    scene()
    page.evaluate("""() => { window.domGetRects = Element.prototype.getClientRects;
        Element.prototype.getClientRects = () => {throw new Error('PrivateDiagnosticException')}; }""")
    failed_scan = scan(recordDiagnostics=True)
    page.evaluate("() => { Element.prototype.getClientRects = window.domGetRects }")
    check("failed scan retains a sanitized exportable terminal trace",
          failed_scan["state"] == "ended" and page.evaluate("""() => {
              const r = discordWiperDiagnostics.latest().executionDiagnostics;
              return r.events[0].type === 'scan' && r.events.at(-1).type === 'ended'
                && r.events.at(-1).reason === 'An execution check failed.'
                && !JSON.stringify(r).includes('PrivateDiagnosticException');
          }"""))
    bounded = page.evaluate("""() => {
        const trace = createDiscordWiperTrace();
        for(let i=0;i<1000;i++) trace.event('sample',()=>({i}));
        return trace.report;
    }""")
    check("bounded trace preserves beginning, tail and omission count",
          len(bounded["events"]) == bounded["eventLimit"] and bounded["events"][0]["i"] == 0
          and bounded["events"][-1]["i"] == 999 and bounded["omitted"] == 1000-bounded["eventLimit"])
    for case in ("duplicate", "quoted", "overlay", "disabled", "hidden ancestor"):
        scene(toolbar="focus-within")
        more = page.locator("ol > li").first.locator("[aria-label=More]")
        mutation = {
            "duplicate": "el.after(el.cloneNode(true))",
            "quoted": "const q=document.createElement('blockquote'); el.after(q); q.append(el)",
            "overlay": "const cover=document.createElement('div'); cover.style='position:fixed;inset:0;z-index:9'; document.body.append(cover)",
            "disabled": "el.setAttribute('aria-disabled','true')",
            "hidden ancestor": "el.parentNode.setAttribute('aria-hidden','true')",
        }[case]
        more.evaluate("el => {" + mutation + "}")
        scan(reactions=False, recordDiagnostics=True)
        start([OWN])
        page.clock.run_for(17000)
        trace = page.evaluate("discordWiperDiagnostics.latest()").get("lastExecutionFailure")
        check(f"{case} More fails closed", page.evaluate("!gestures.length") and trace["outcome"] == "Failed")
    grouped(middle=True)
    wire_delete(page, "receipt", continuation)
    # Insert the intervening author in the More click task, after the fixture opens
    # the menu and before the executor's next tick can choose Delete Message.
    target.evaluate("""row => row.querySelector('[aria-label="More"]').addEventListener('click', () => {
        row.before(document.querySelector('ol').lastElementChild);
    }, {once:true})""")
    scan_day(continuation, reactions=False)
    start([continuation])
    page.clock.run_for(1200)
    check("grouped message opens its own menu", page.evaluate("gestures.length===1 && !!document.querySelector('[role=menu]')"))
    page.clock.run_for(500)
    check("intervening peer after More blocks the Delete Message choice",
          page.evaluate("sent.at(-1).state==='ended' && gestures.length===1 && !document.querySelector('[role=dialog]')"))
    for case, clicks, outcome in (("unrelated menu",1,"Failed"),("shared menu id",1,"Failed"),
                                  ("moderator delete only",1,"Failed"),("wrong dialog",2,"Unknown"),
                                  ("conflicting menu owner",1,"Failed"),("old menu",1,"Failed"),("conflicting menu",1,"Failed"),("user link menu",1,"Failed"),
                                  ("old dialog",2,"Unknown"),("user link dialog",2,"Unknown"),("copied timestamp",2,"Unknown"),
                                  ("multiple references",2,"Unknown"),("old receipt",3,"Unknown"),("wrong receipt",3,"Unknown"),
                                  ("user link receipt",3,"Unknown"),("duplicate receipt",3,"Unknown"),
                                  ("row vanished",3,"Unknown"),("receipt",3,"Confirmed")):
        scene()
        wire_delete(page, case)
        scan(reactions=False, recordDiagnostics=True)
        start([OWN])
        page.clock.run_for(6500)
        last = page.evaluate("sent.at(-1)")
        check(case, last["state"] == "ended" and page.evaluate("gestures.length") == clicks and
              (last["results"][0]["outcome"] if last["results"] else None) == outcome)
        trace = page.evaluate("discordWiperDiagnostics.latest()").get("lastExecutionFailure")
        if case == "unrelated menu":
            check("retained menu conflict identifies the failing relationship", trace["menu"]["controlsLink"] == "conflict")
        if case == "wrong dialog":
            check("retained confirmation identifies failed row binding", trace["menu"]["editMatches"] == 1 and
                  trace["confirmation"]["rowBound"] is False and trace["outcome"] == "Unknown")
        if case == "row vanished":
            check("retained receipt check explains unconfirmed disappearance", trace["confirmation"]["deleteButtons"] == 1
                  and trace["receipt"] == {"matches": 0, "rowDetached": True, "bound": False})
    for case, phase, selector_role, gestures, outcome in (
        ("unlinked", "menu", "menu", 1, "Failed"),
        ("undetected menu", "menu", "listbox", 1, "Failed"),
        ("unmarked menu", "menu", None, 1, "Failed"),
        ("wrong dialog", "confirmation", "dialog", 2, "Unknown"),
        ("undetected dialog", "confirmation", "alertdialog", 2, "Unknown"),
        ("undetected feedback", "feedback", None, 3, "Unknown"),
    ):
        scene()
        wire_delete(page, case)
        scan(reactions=False, recordDiagnostics=True)
        start([OWN])
        page.clock.run_for(7000)
        page.evaluate("disconnect()")
        report = page.evaluate("discordWiperDiagnostics.latest()")["executionDiagnostics"]
        serialized = str(report)
        samples = [sample for event in report["events"]
                   if event["type"] == "action surfaces" and event["phase"] == phase
                   for sample in event["samples"] if sample["source"] != "removed"]
        if phase == "feedback":
            sample = next(s for s in samples if s["node"]["attributes"].get("aria-live") == "polite")
            link = sample["node"]["relationships"]["aria-details"]["links"][0]
            assert link == {"shape":"chat-messages","matches":0,"targets":[],"reviewedRow":True}
            assert any(n.get("textLabel") == "Message was deleted." for n in sample["nodes"])
        else:
            sample = next(s for s in samples if s["node"]["role"] == selector_role and
                          any(n.get("textLabel") == ("Delete Message" if phase == "menu" else "Delete") for n in s["nodes"]))
            label = "Delete Message" if phase == "menu" else "Delete"
            assert any(n.get("textLabel") == label for n in sample["nodes"])
            if case == "undetected menu":
                link = sample["node"]["relationships"]["aria-labelledby"]["links"][0]
                assert link["matches"] == 2 and len(set(link["targets"])) == 2
                assert sample["node"]["attributes"]["aria-label"] == "redacted"
            if case == "undetected dialog":
                link = sample["node"]["relationships"]["aria-describedby"]["links"][0]
                assert link["matches"] == 1 and link["targets"][0] in [n["ref"] for n in sample["nodes"]]
        assert not any(secret in serialized for secret in (
            OWN, CHANNEL, "PrivateMessageBody", "PrivateConversation", "SecretSelector", "SecretAttribute",
            "SecretUrl", "synthetic-menu-heading", "synthetic-private-preview", "secret-status-id", "https://",
        ))
        check(case + " keeps sanitized surface structure without accepting weaker evidence",
              page.evaluate("window.gestures.length") == gestures and
              page.evaluate("sent.at(-1).results[0].outcome") == outcome)
    scene()
    wire_delete(page, "receipt")
    scan(reactions=False)
    start([OWN])
    page.clock.run_for(1325)
    page.evaluate("disconnect()")
    page.clock.run_for(5500)
    reconnect()
    blocked = scan()["unresolved"][0]
    check("panel close after the Delete Message choice holds the action and cancels the final click",
          blocked["key"] == OWN and page.evaluate("gestures.length===2 && !!document.querySelector('[role=dialog]')"))
    reconcile(blocked)
    check("open confirmation blocks manual reconciliation",
          page.evaluate("sent.at(-1).unresolved.length===1 && gestures.length===2"))
    page.locator("[role=dialog]").evaluate("el=>el.remove()")
    page.evaluate("window.conversationPath=location.pathname; history.pushState(null,'','/channels/@me')")
    reconcile(blocked)
    page.evaluate("history.pushState(null,'',conversationPath)")
    check("returning to the conversation in the same document preserves the block",
          [t["key"] for t in scan()["targets"]] == [reaction] and page.evaluate("sent.at(-1).unresolved.length===1"))
    reconcile(blocked)
    check("closing and reconciling a pending delete restores eligibility only on the next scan",
          [t["key"] for t in scan()["targets"]] == [OWN, reaction] and page.evaluate("gestures.length===2"))
    scene()
    keyboard_toolbar_checks(page, check)
    check("no unexpected requests or script errors", not errors)
    ctx.close()
    return len(passed)
