"""Run the shipped live adapter on intercepted, local markup. No Discord session is used."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ACCOUNT, PEER, GUILD, CHANNEL, OWN, OTHER = [str(100000000000000 + i) for i in range(6)]


def scene_markup(dm):
    scope = "@me" if dm else GUILD
    path = f"/channels/{scope}/{CHANNEL}"
    img = f'<img width="16" height="16" src="https://cdn.discordapp.com/avatars/{PEER}/abcd.png">'
    icon = img if dm else '<svg width="12" height="12" aria-label="Text Channel"></svg>'
    def row(mid, author):
        return f'''<li id="chat-messages-{CHANNEL}-{mid}">
          <h3><a id="message-username-{mid}" href="/users/{author}">Same name</a></h3>
          <span id="message-timestamp-{mid}"><time datetime="2026-11-10T12:00:00Z">12:00</time></span>
          <button aria-label="More" aria-controls="actions-{mid}">More</button>
          <div class="reaction_test"><button aria-pressed="true"><img width=16 height=16 alt="👍"
            src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E"></button></div></li>'''
    return path, f'''<nav><a href="{path}" aria-current="page">{icon}Test</a></nav>
        <aside aria-label="User area"><a aria-label="Your profile" href="/users/{ACCOUNT}">Current account</a></aside>
        <main><header><button aria-label="Show User Profile">Profile</button></header>
        <ol data-list-id="chat-messages">{row(OWN, ACCOUNT)}{row(OTHER, PEER)}</ol>
        <div role="textbox" contenteditable="true">Compose</div></main>'''


def live_checks(browser):
    passed = []
    ctx = browser.new_context(offline=True, service_workers="block", timezone_id="UTC")
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install()

    def route(r):
        if r.request.is_navigation_request():
            r.fulfill(body="<html lang=en><body></body></html>", content_type="text/html")
        elif r.request.url.startswith("https://cdn.discordapp.com/avatars/"):
            r.fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>', content_type="image/svg+xml")
        else:
            errors.append(r.request.url)
            r.abort()
    ctx.route("**/*", route)

    def scene(dm=False):
        path, html = scene_markup(dm)
        page.goto("https://discord.com" + path)
        page.set_content(html)
        page.evaluate("""() => {
            window.sent = []; window.gestures = []; window.receiver = null;
            window.chrome = {runtime:{id:'test',getURL:p=>'chrome-extension://test/'+p,
              onConnect:{addListener:fn=>window.connectHost=fn}}};
            document.addEventListener('click', e => gestures.push(e.target.getAttribute('aria-label') || e.target.textContent));
        }""")
        for name in ("filters", "dom", "session"):
            page.add_script_tag(content=(ROOT / "extension/live" / (name + ".js")).read_text(encoding="utf-8"))
        page.evaluate("""() => connectHost({name:'discord-wiper',sender:{id:'test',url:chrome.runtime.getURL('popup/popup.html')},
            postMessage:m=>sent.push(m),disconnect(){},onDisconnect:{addListener:fn=>window.disconnect=fn},
            onMessage:{addListener:fn=>window.receiver=fn}})""")

    def scan(**changes):
        f = dict(everything=True, messages=True, reactions=True, zone="UTC")
        page.evaluate("filter => receiver({cmd:'scan',filter})", {**f, **changes})
        return page.evaluate("sent.at(-1)")

    def start(keys, **changes):
        msg = dict(cmd="start", revision=page.evaluate("sent.at(-1).revision"), typed="DELETE", trial=True, ack=True, keys=keys)
        page.evaluate("msg => receiver(msg)", {**msg, **changes})

    def check(label, condition):
        assert condition, (label, page.evaluate("sent.at(-1)"))
        passed.append(label)
        print("PASS  live adapter regression · " + label)

    reaction = OTHER + "/👍"
    for dm in (True, False):
        scene(dm)
        plan = scan()
        check(("DM" if dm else "text") + " own-only targets and standalone reaction",
              [t["key"] for t in plan["targets"]] == [OWN, reaction])
    scene()
    page.locator('[aria-label="Your profile"]').evaluate("e=>e.removeAttribute('aria-label')")
    check("unrelated identity in user area cannot identify the operator", scan()["state"] == "ended")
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
    start([OWN],typed="delete")
    check("wrong typed confirmation cannot dispatch", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scan()
    start([OWN])
    page.evaluate("receiver({cmd:'pause'})")
    page.clock.run_for(1400)
    page.evaluate("receiver({cmd:'skip'})")
    check("paused skip settles exactly one target", page.evaluate("sent.at(-1).results[0].outcome==='Skipped' && !gestures.length"))
    scan()
    start([OWN])
    page.evaluate("receiver({cmd:'pause'})")
    page.locator("li").first.evaluate("e=>e.replaceWith(e.cloneNode(true))")
    page.evaluate("receiver({cmd:'resume'})")
    page.clock.run_for(1800)
    check("replaced row stops resumed work", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scan()
    start([OWN])
    page.evaluate("receiver({cmd:'stop'})")
    page.clock.run_for(1500)
    check("stop cancels pending action", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scan()
    start([OWN])
    page.evaluate("history.pushState(null,'','/channels/@me')")
    page.clock.run_for(1500)
    check("navigation expires consent", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scene()
    scan()
    start([OWN])
    page.locator("[contenteditable]").evaluate("e=>e.contentEditable='false'")
    page.clock.run_for(1500)
    check("loss of access stops before dispatch", page.evaluate("sent.at(-1).state==='ended' && !gestures.length"))
    scene()
    scan()
    start([OWN])
    page.evaluate("disconnect()")
    page.clock.run_for(1800)
    check("closing popup cancels dispatch", page.evaluate("!gestures.length"))
    for action, expected in (("this.setAttribute('aria-pressed','false')","Confirmed"),("this.remove()","Unknown")):
        scene()
        page.locator("[aria-pressed]").last.evaluate("(el,code)=>el.setAttribute('onclick',code)",action)
        scan()
        start([reaction])
        page.clock.run_for(5400)
        check("reaction result " + expected, page.evaluate("sent.at(-1).results[0].outcome") == expected and page.evaluate("gestures.length") == 1)

    def wire_delete(case):
        page.evaluate("""([mode,mid]) => {
          const row=document.querySelector('li'), more=row.querySelector('[aria-label="More"]');
          more.onclick=()=>{
            const menu=document.createElement('div'); menu.id=mode==='unrelated menu'?'alien':'actions-'+mid;
            menu.setAttribute('role','menu');
            const item=document.createElement('button'); item.setAttribute('role','menuitem'); item.textContent='Delete Message';
            document.body.append(menu); menu.append(item);
            if(mode!=='moderator delete only'){
              const edit=document.createElement('button'); edit.setAttribute('role','menuitem'); edit.textContent='Edit Message'; menu.append(edit);
            }
            if(mode==='shared menu id') document.querySelectorAll('[aria-label="More"]')[1].setAttribute('aria-controls',menu.id);
            item.onclick=()=>{
              menu.remove();
              const dialog=document.createElement('div'); dialog.setAttribute('role','dialog');
              dialog.innerHTML='<h2>Delete Message</h2><span id="message-timestamp-'+(mode==='wrong dialog'?'other':mid)+'">Time</span><button>Delete</button>';
              document.body.append(dialog);
              dialog.querySelector('button').onclick=()=>{
                dialog.remove(); row.remove();
                if(mode==='receipt'){
                  const status=document.createElement('div'); status.setAttribute('role','status');
                  status.setAttribute('aria-label','Message deleted'); status.innerHTML='<span id="message-timestamp-'+mid+'">Time</span>';
                  document.body.append(status);
                }
              };
            };
          };
        }""",[case, OWN])
    for case, clicks, outcome in (("unrelated menu",1,"Failed"),("shared menu id",1,"Failed"),
                                  ("moderator delete only",1,"Failed"),("wrong dialog",2,"Unknown"),
                                  ("row vanished",3,"Unknown"),("receipt",3,"Confirmed")):
        scene()
        wire_delete(case)
        scan()
        start([OWN])
        page.clock.run_for(6500)
        last = page.evaluate("sent.at(-1)")
        check(case, last["state"] == "ended" and page.evaluate("gestures.length") == clicks and
              (last["results"][0]["outcome"] if last["results"] else None) == outcome)
    check("no unexpected requests or script errors", not errors)
    ctx.close()
    return len(passed)
