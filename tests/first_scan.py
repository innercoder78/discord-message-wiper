"""First review on intercepted DM markup. Installed tests reuse only the DOM fixture."""
import json

from diagnostics import SECRETS
from live import ACCOUNT, NORMAL_CHIP, SUPER_CHIP, OTHER, OWN, PEER, ROOT, grouped_markup, scene_markup, unselected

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


def moving_history(page, native=False):
    """Synthetic renderer with an outer history scroller and a leading recycle boundary."""
    thumb = NORMAL_CHIP.replace("👀", "👍").replace("eyes,", "thumb,")
    heart = NORMAL_CHIP.replace("👀", "💙").replace("eyes,", "heart,")
    page.evaluate("""async ([own,mid,one,two,three,native]) => {
        list.onscroll = null;
        list.style.cssText = 'margin:0';
        window.port = document.createElement('div');
        port.style.cssText='overflow:auto;overflow-anchor:none;height:480px;width:655px';
        list.before(port);
        port.append(list);
        head.querySelector('.reaction_test').outerHTML =
            '<div id="message-accessories-'+mid+'"><div role="group" class="reactions_fixture" '+
            'id="message-reactions-'+mid+'">'+three+'</div></div>';
        head.firstElementChild.setAttribute('aria-describedby','message-reactions-'+mid);
        row.insertAdjacentHTML('afterend',row.outerHTML.replaceAll('100000000000099','100000000000100'));
        window.nextHost = row.nextElementSibling;
        const template = list.firstElementChild;
        template.style.height='600px';
        for (let i=0;i<6;i++) list.insertAdjacentHTML('beforeend',
            template.outerHTML.replaceAll(own,'10000000000011'+i));
        list.lastElementChild.className='systemMessage_fixture';
        const displays = [two,one].map(html=>{
            const box=document.createElement('div');
            box.innerHTML=html;
            return [...box.children];
        });
        await Promise.all([...document.images,...displays.flat().map(el=>el.querySelector('img'))].map(i=>i.decode()));
        window.promote = () => [row,nextHost].forEach((host,i)=>{
            host.querySelector('.reaction_fixture').replaceWith(...displays[i]);
        });
        port.scrollTop=1903;
        window.requests=[];
        window.recycled=false;
        window.removeParent=el=>el.parentElement.replaceWith(el.parentElement.cloneNode(true));
        window.late=()=>{};
        const boundary = head.getBoundingClientRect().bottom - port.getBoundingClientRect().top + port.scrollTop - 80;
        function positioned() {
            requests.push(port.scrollTop);
            if (requests.length!==1) return;
            const recycle=port.scrollTop<boundary;
            setTimeout(promote,24);
            setTimeout(()=>{port.scrollTop-=10},130);
            setTimeout(()=>{
                port.scrollTop-=12;
                list.insertAdjacentHTML('beforeend',template.outerHTML.replaceAll(own,'100000000000199'));
                row.querySelector('[id^=message-content]').append(document.createElement('span'));
                if (recycle) {
                    recycled=true;
                    removeParent(stamp);
                }
                late();
            },300);
        }
        // Installed scripts use a separate world. Let Chromium deliver
        // the real scroll event there, and use the virtual clock elsewhere.
        if (native) {
            // Drain the initial scroll before listening. Windows display
            // scaling can round the actual offset to fractional CSS pixels.
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            port.addEventListener('scroll',positioned,{once:true});
        } else {
            port.scrollTo=options=>{
                Element.prototype.scrollTo.call(port,options);
                positioned();
            };
        }
    }""", [OWN, OTHER, NORMAL_CHIP, NORMAL_CHIP + thumb, NORMAL_CHIP + thumb + heart, native])


def heading_history(page, offset, height, zoom, mutation, native=False):
    """A peer group head and a continuation. No recycle threshold or input after launch."""
    custom = (NORMAL_CHIP.replace('data-name="👀"', 'data-id="100000000000000001"')
              .replace("eyes", "PrivateEmoji").replace("👀", "PrivateEmoji")
              .replace("/assets/emoji.svg", "https://cdn.discordapp.com/emojis/100000000000000001.png"))
    if not native:
        page.set_viewport_size({"width": 1560, "height": 1060})
    page.evaluate("""async ([id,peer,custom,offset,height,zoom]) => {
        port.style.cssText='overflow:auto;overflow-anchor:none;height:'+height+'px;width:1012px';
        document.body.style.zoom=zoom;
        head.querySelectorAll('[aria-pressed]')[2].parentElement.parentElement.outerHTML=custom;
        window.wrapper=row.firstElementChild;
        wrapper.classList.add('groupStart_fixture');
        for (const w of [wrapper,nextHost.firstElementChild]) {
            w.setAttribute('aria-labelledby',w.getAttribute('aria-labelledby').replace(
                head.querySelector('a').id,'message-username-'+id));
        }
        stamp.parentElement.parentElement.style.visibility='visible';
        wrapper.insertAdjacentHTML('afterbegin',
            '<div class="repliedMessage_fixture"><span>Reply</span></div>'+
            '<img class="avatar_fixture" width="16" height="16" src="https://cdn.discordapp.com/avatars/'+peer+'/abcd.png">'+
            '<h3><a id="message-username-'+id+'" href="/users/'+peer+'">Same name</a></h3>');
        wrapper.querySelector('[id^=message-content]').insertAdjacentHTML('beforeend',
            '<img width="16" height="16" src="/assets/media.svg">');
        window.heading=wrapper.querySelector('h3');
        window.avatar=wrapper.querySelector('.avatar_fixture');
        await Promise.all([...document.images].map(i=>i.decode()));
        const strip=row.querySelector('[role=group]');
        const delta=(strip.getBoundingClientRect().top-port.getBoundingClientRect().top)/zoom+port.scrollTop;
        list.firstElementChild.style.height=(600+1223-delta)+'px';
        for(const item of [...list.children].slice(4)) item.style.height='380px';
        port.scrollTop=port.scrollHeight;
        if(offset!==null) port.scrollTop=offset<0 ? port.scrollTop+offset : offset;
        window.before=port.scrollTop;
        window.swap=()=> {
            const fresh=heading.cloneNode(true);
            fresh.className='header_interactive';
            heading.replaceWith(fresh);
        };
        window.positioned=()=> {
            setTimeout(()=>{promote(); if (window.early) late();},24);
            setTimeout(()=>{
                port.scrollTop=603;
                list.insertAdjacentHTML('beforeend',list.firstElementChild.outerHTML.replaceAll(
                    list.firstElementChild.id.split('-').at(-1),'100000000000199'));
                if (!window.early) late();
            },418);
        };
        port.scrollTo=options=>{
            Element.prototype.scrollTo.call(port,options);
            requests.push(port.scrollTop);
            if(requests.length===1) positioned();
        };
    }""", [CONTINUATION, PEER, custom, offset, height, zoom])
    page.evaluate("() => {window.late=()=>{" + mutation + "}}")
    if native:
        page.evaluate("""async () => {
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            port.addEventListener('scroll',positioned,{once:true});
        }""")


PEER_SUPER = unselected(SUPER_CHIP)
THUMB = NORMAL_CHIP.replace("👀", "👍").replace("eyes,", "thumb,")
FIVE = (PEER_SUPER + NORMAL_CHIP + THUMB +
        NORMAL_CHIP.replace("👀", "🌊").replace("eyes,", "wave,") +
        unselected(NORMAL_CHIP.replace("👀", "🌞").replace("eyes,", "sun,")))

# The final simplified strip promotes directly into an automatic burst.
EARLY = """
    const render=promotePeer;
    window.promote=()=>{
        peers.slice(0,2).forEach(render);
        setTimeout(()=>{
            render(peers[2],2);
            window.art=peers[2].querySelector('[aria-pressed=false] img');
            window.burstStarted=performance.now();
            art.classList.add('hideEmoji_fixture');
            setTimeout(()=>art.classList.remove('hideEmoji_fixture'),4138);
        },387);
    };
"""


def span_history(page, change="heading.remove()", offset=None, height=773, preloaded=False,
                 setup="", native=False, middle_chips=NORMAL_CHIP, first_extra="", last_chips=None):
    """Separate peer group starts. Only the preloaded case begins with a peer continuation."""
    thumb = NORMAL_CHIP.replace("👀", "👍").replace("eyes,", "thumb,")
    custom = (NORMAL_CHIP.replace('data-name="👀"', 'data-id="100000000000000001"')
              .replace("eyes", "PrivateEmoji").replace("👀", "PrivateEmoji")
              .replace("/assets/emoji.svg", "https://cdn.discordapp.com/emojis/100000000000000001.png"))
    if not native:
        page.set_viewport_size({"width": 1560, "height": 1060})
    page.evaluate("""async ([template,base,self,peer,chips,offset,height,preloaded]) => {
        list.onscroll=null;
        const simple=row.querySelector('.reaction_fixture').outerHTML;
        list.replaceChildren();
        list.style.cssText='margin:0;padding:0';
        window.port=document.createElement('div');
        port.style.cssText='overflow:auto;overflow-anchor:none;width:1012px;height:'+height+'px';
        list.before(port);
        port.append(list);
        const id=i=>String(BigInt(base)+BigInt(i));
        function message(i,account,source=i) {
            const box=document.createElement('div');
            box.innerHTML=template.replaceAll(base,id(i));
            const item=box.firstElementChild, w=item.firstElementChild;
            item.style.height='175px';
            const time=w.querySelector('time').parentElement.parentElement;
            const body=document.createElement('div');
            w.prepend(body);
            if (source===i) {
                w.classList.add('groupStart_fixture');
                time.style.visibility='visible';
                time.className='timestamp_fixture timestampInline_fixture';
                body.innerHTML='<img class="avatar_fixture clickable_fixture" aria-hidden="true" width="16" height="16" '+
                    'src="https://cdn.discordapp.com/avatars/'+account+'/abcd.png">'+
                    (account===peer ? '<img class="avatarDecoration_fixture" aria-hidden="true" width="16" height="16" src="/assets/media.svg">' : '')+
                    '<h3 class="header_fixture" aria-labelledby="message-username-'+id(i)+' message-timestamp-'+id(i)+'">'+
                    '<span class="headerText_fixture" id="message-username-'+id(i)+'">'+
                    '<span class="username_fixture clickable_fixture" role="button" tabindex="0" '+
                    'aria-expanded="false">Same name</span></span></h3>';
                body.lastElementChild.append(time);
            } else {
                body.append(time);
                w.setAttribute('aria-labelledby',w.getAttribute('aria-labelledby').replace(id(i),id(source)));
            }
            return item;
        }
        function special(i) {
            const el=message(i,self);
            el.className='systemMessage_fixture';
            return el;
        }
        if (preloaded) list.append(special(-2),message(-1,peer));
        window.row=message(0,peer,preloaded ? -1 : 0);
        window.peers=[row,message(2,peer),message(5,peer)];
        list.append(row,message(1,self),peers[1],message(3,self),message(4,self),peers[2],
            message(6,self),message(7,self,6),message(8,self,6),special(9));
        window.wrapper=row.firstElementChild;
        window.heading=wrapper.querySelector('h3');
        window.stamp=wrapper.querySelector('time');
        window.avatar=wrapper.querySelector('.avatar_fixture');
        window.older=message(-1,peer);
        window.extra=message(-2,self);
        window.regroup=()=>{list.prepend(extra,older);convert()};
        window.convert=()=>{
            const time=stamp.parentElement.parentElement.cloneNode(true);
            time.style.visibility='hidden';
            heading.remove();
            avatar.remove();
            wrapper.querySelector('.avatarDecoration_fixture').remove();
            wrapper.firstElementChild.append(time);
            wrapper.classList.remove('groupStart_fixture');
            wrapper.setAttribute('aria-labelledby',wrapper.getAttribute('aria-labelledby').replace(id(0),id(-1)));
        };
        const displays=chips.map((html,i)=>{
            const box=document.createElement('div');
            box.innerHTML=html;
            peers[i].querySelector('[role=group]').insertAdjacentHTML('afterbegin',simple.repeat([2,3,5][i]));
            return box;
        });
        window.promotePeer=(el,i)=>{
            const strip=el.querySelector('[role=group]');
            strip.querySelectorAll('.reaction_fixture').forEach(c=>c.remove());
            strip.prepend(...displays[i].children);
        };
        window.promote=()=>peers.forEach(promotePeer);
        if (preloaded) promote();
        await Promise.all([...document.images,...displays.flatMap(b=>[...b.querySelectorAll('img')])].map(i=>i.decode()));
        const top=row.querySelector('[role=group]').getBoundingClientRect().top-port.getBoundingClientRect().top;
        list.style.paddingTop=(1296-top)+'px';
        list.style.paddingBottom=(3077-port.scrollHeight)+'px';
        port.scrollTop=offset ?? port.scrollHeight;
        window.before=port.scrollTop;
        window.requests=[];
        window.positioned=()=>{
            requests.push(port.scrollTop);
            if (requests.length!==1) return;
            setTimeout(promote,30);
            setTimeout(()=>{port.scrollTop=603;late()},258);
        };
    }""", [grouped_markup(CONTINUATION, CONTINUATION, False), CONTINUATION, ACCOUNT, PEER,
           [first_extra + NORMAL_CHIP + thumb, middle_chips, last_chips or NORMAL_CHIP + thumb + custom],
           offset, height, preloaded])
    page.evaluate("() => {window.late=()=>{" + change + "};" + setup + "}")
    if native:
        page.evaluate("""async () => {
            await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
            port.addEventListener('scroll',positioned,{once:true});
        }""")
    else:
        page.evaluate("""() => {
            port.scrollTo=options=>{Element.prototype.scrollTo.call(port,options);positioned()};
        }""")


def first_scan_checks(browser):
    passed = 0
    with browser.new_context(offline=True, service_workers="block", timezone_id="UTC") as ctx:
        path, html = scene_markup(True)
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

        def start(record=True, focused=False, second_host=False, moving=False, presentation=None, span=None,
                  stationary=False, date=None):
            page.goto("https://discord.com" + path)
            simplified_dm(page)
            if span is not None:
                span_history(page, **span)
            if stationary:
                # Put the pointer over empty space before scanning. Chromium
                # retargets it as the first strip reaches the nearest edge.
                x, y = page.evaluate("""()=>{
                    window.entries=0;
                    row.addEventListener('pointerover', e=>{
                        const chip=e.target.closest('[aria-pressed]');
                        if (!chip) return;
                        entries++;
                        const img=chip.querySelector('img');
                        img.classList.add('hideEmoji_fixture');
                        setTimeout(()=>img.classList.remove('hideEmoji_fixture'),180);
                    });
                    const r=port.getBoundingClientRect();
                    return [r.left+6,r.top+7];
                }""")
                page.mouse.move(x, y)
                assert page.evaluate("!entries && !requests.length")
            if moving:
                moving_history(page)
                if presentation:
                    heading_history(page, *presentation)
            if second_host:
                page.evaluate("""id => row.insertAdjacentHTML('afterend',
                    row.outerHTML.replaceAll(id,'100000000000100'))""", CONTINUATION)
            for name in ("filters", "dom", "diagnostics", "trace", "session"):
                page.add_script_tag(content=(ROOT / "extension/live" / (name + ".js")).read_text(encoding="utf-8"))
            page.clock.pause_at(page.evaluate("new Date(Date.now()+1000).toISOString()"))
            page.evaluate("""([recordDiagnostics,focused,date])=>{
                window.focused=focused;
                document.hasFocus=()=>window.focused;
                window.sent=[];
                window.connect=()=>createDiscordWiperSession(m=>sent.push(m),()=>{});
                window.session=connect();
                window.scan=()=>session.command({cmd:'scan',filter:{kind:'one-to-one',messages:true,
                    reactions:true,everything:!date,displayName:'Same name',zone:'UTC',recordDiagnostics,
                    ...(date && {fromDate:date,toDate:date,from:ReviewFilters.boundary(date,false),
                        to:ReviewFilters.boundary(date,true)})}});
                scan();
            }""", [record, focused, date])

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

        def moving_start(record=True, setup=""):
            start(record=record, moving=True)
            page.clock.run_for(266)
            assert page.evaluate("!requests.length && port.scrollTop===1903")
            if setup:
                page.evaluate("() => {" + setup + "}")
            focus()

        def timeline():
            report = page.evaluate("discordWiperDiagnostics.latest()")
            assert not any(token in str(report) for token in SECRETS + (
                "Same name", "https://", "<div", "100000000000000001", "PrivateEmoji", CONTINUATION, "100000000000100", "💙", "👍"))
            if report:
                current = report["executionDiagnostics"]
                assert not current["omitted"] and not any(e["type"]=="dispatch" for e in current["events"])
                return current["events"]

        def check_holds():
            review = page.evaluate("sent.at(-1)")
            assert review["state"]=="review" and len(review["targets"])==12, review
            assert {t["key"] for t in review["targets"] if t["held"]} == {
                CONTINUATION+"/👀/normal", CONTINUATION+"/👍/normal", "100000000000100/👀/normal"}
            assert sum(t["kind"]=="message" for t in review["targets"])==6
            assert sum(t["id"]==OTHER and not t["held"] for t in review["targets"])==3
            return review

        def launch_span(record=True, focused=False, date=None, **options):
            start(record=record, focused=focused, span=options, date=date)
            if not focused:
                page.clock.run_for(245)
                assert page.evaluate("!requests.length && port.scrollTop===before")
                focus()
            page.clock.run_for(4200)
            assert page.evaluate("sent.filter(m=>m.state==='review').length<=1 && !actions.length")
            events = timeline()
            if record:
                assert sum(e["type"]=="scan" for e in events)==1
                assert not page.evaluate("discordWiperDiagnostics.latest().previousAttempts.length")
            else:
                assert not events
            return events

        def span_review(count, loaded=10, held=True):
            review = page.evaluate("sent.at(-1)")
            assert review["state"]=="review" and review["loaded"]==loaded, review
            assert not page.evaluate("sent.some(m=>m.state==='ended'||m.state==='running')")
            assert page.evaluate("document.querySelector('header button').ariaLabel==='Hide User Profile'")
            messages = [t for t in review["targets"] if t["kind"]=="message"]
            assert {t["id"] for t in messages}=={str(int(CONTINUATION)+i) for i in (1,3,4,6,7,8)}
            assert len(messages)==6 and all(not t["held"] for t in messages)
            chips = [t for t in review["targets"] if t["kind"]=="reaction"]
            assert len(chips)==count and all(t["held"]==held and t["variant"]=="normal" for t in chips)
            assert sum(t["emoji"].startswith("custom/") for t in chips)==1
            assert sorted(int(t["id"])-int(CONTINUATION) for t in chips)==[0]*(count-4)+[2,5,5,5]
            return review

        def check_totals():
            review = page.evaluate("sent.at(-1)")
            counts = review["counts"]
            targets = review["targets"]
            assert counts["revision"] == review["revision"] and counts["documentScan"] == review["documentScan"]
            assert counts["eligible"] == len(targets)
            assert counts["messages"] == sum(t["kind"]=="message" for t in targets) == 6
            assert counts["reactions"] == len(targets)-6 == counts["recognized"]-counts["excludedReactions"]
            assert counts["held"] == sum(t["held"] for t in targets)
            assert counts["admittedReactions"] == counts["reactions"]-counts["held"] == counts["admitted"]-6
            assert counts["hitTestable"] == sum(t.get("controlState")=="available" for t in targets)
            for field in ("dynamic","loaded","excluded","incompleteReactionRows","reactionExclusions"):
                assert counts[field] == review[field]
            if review["recording"]:
                attempt = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics")
                assert attempt["review"] == counts and attempt["documentScan"] == counts["documentScan"]
                complete, = [e for e in attempt["events"] if e["type"]=="scan complete"]
                assert {k:complete[k] for k in counts} == counts
            return counts

        # Five further simplified rows never promote. Unrelated held targets
        # use their normal 500 ms preparation visits without a usable hit.
        slow = """
            for(let i=0;i<5;i++){
                const source=peers[1], id=source.id.split('-').at(-1);
                list.insertAdjacentHTML('beforeend',source.outerHTML.replaceAll(id,String(BigInt(id)+20n+BigInt(i))));
            }
            const style=document.createElement('style');
            style.textContent='[aria-pressed=true]{pointer-events:none}';
            document.head.append(style);
        """
        def long_scan(record=True):
            start(record=record,focused=True,span=dict(change="",setup=slow,
                  first_extra=PEER_SUPER,middle_chips=PEER_SUPER+THUMB))
            page.clock.run_for(230)
            page.evaluate("""()=>{
                window.paint=(i,duration)=>{
                    const img=peers[i].querySelector('[aria-pressed=false] img');
                    img.classList.add('hideEmoji_fixture');
                    if(duration) setTimeout(()=>img.classList.remove('hideEmoji_fixture'),duration);
                };
                paint(0,125);
            }""")

        def initial_activity():
            attempt=page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics")
            assert not attempt["lifecycle"]["dispatched"] and not attempt["completeness"]["collectionFailures"]
            return [r["initialAnimation"] for r in attempt["rows"] if "initialAnimation" in r]

        for scenario in ("brief","late sibling","permanent sibling","repeated"):
            for record in (True,False):
                long_scan(record)
                if scenario=="permanent sibling":
                    page.clock.run_for(50)
                    page.evaluate("paint(1,0)")
                page.clock.run_for(300)
                assert page.evaluate("sent.at(-1).state==='scanning'")
                if record:
                    activity=initial_activity()[0]
                    pair=activity["latest"]
                    assert pair["pending"]["owner"]=="peer" and pair["clean"]["ms"]>=355
                    assert pair["verified"]["ms"]-pair["clean"]["ms"]>=50
                    assert pair["verified"]["currentStage"]=="recognition"
                    if scenario=="permanent sibling":
                        assert initial_activity()[1]["latest"]["pending"]["ms"]<pair["verified"]["ms"]
                if scenario=="repeated":
                    page.evaluate("paint(0,125)")
                page.clock.run_for(4600)
                if scenario=="late sibling":
                    page.evaluate("paint(1,300)")
                page.clock.run_for(110)
                assert page.evaluate("sent.at(-1).state==='scanning'")
                if scenario=="permanent sibling":
                    page.clock.run_for(350)
                    assert page.evaluate("sent.at(-1).state==='scanning'")
                    # Clearing and restarting after timeout cannot recreate a target.
                    page.evaluate("""()=>{
                        peers[1].querySelector('[aria-pressed=false] img').classList.remove('hideEmoji_fixture');
                        setTimeout(()=>paint(1,75),25);
                    }""")
                page.clock.run_for(4200)
                counts=check_totals()
                excluded=int(scenario=="permanent sibling")
                assert counts["held"]==6-excluded and counts["excludedReactions"]==excluded, counts
                targets=page.evaluate("sent.at(-1).targets")
                assert not any(t.get("variant")=="super" for t in targets)
                if record:
                    entries=initial_activity()
                    assert entries[0]["recoveries"]==1+int(scenario=="repeated")
                    if "sibling" in scenario:
                        second=entries[1]
                        assert second["onsets"]==1 and second["recoveries"]==1-excluded
                        if excluded:
                            assert second["latest"]["excluded"]["elapsedMs"]>=5000
                        else:
                            assert second["latest"]["verified"]["ms"]>5230
                    baseline=targets,counts
                else:
                    assert (targets,counts)==baseline
                done(f"peer Super recovery during long discovery · {scenario}, recording {record}")

        # A delayed callback cannot turn a stale first reading into a pair.
        # Later activity must not reopen this strip during preparation.
        long_scan()
        page.clock.run_for(160)
        assert "clean" in initial_activity()[0]["latest"]
        page.clock.fast_forward(180)
        assert initial_activity()[0]["latest"]["excluded"]["reason"]=="stabilization deadline"
        page.evaluate("paint(0,125)")
        page.clock.run_for(8000)
        expired,=initial_activity()
        assert expired["onsets"]==1 and not expired["recoveries"]
        assert check_totals()["held"]==4
        assert page.evaluate("!sent.at(-1).targets.some(t=>row.id.endsWith(t.id))")
        done("late second sample and fresh paint cannot re-admit a timed-out strip")

        for label,change in (
            ("close","session.close()"),
            ("focus lost","window.dispatchEvent(new Event('blur'))"),
            ("navigation","window.dispatchEvent(new Event('popstate'))"),
            ("peer selection","other.ariaPressed='true'"),
            ("peer ownership","other.parentElement.classList.add('reactionMe_fixture')"),
            ("operator selection","mine.ariaPressed='false'"),
            ("ambiguous variant","other.ariaLabel='eyes, 1 reaction, press to react'"),
            ("operator identity","mine.querySelector('img').alt='👍'"),
        ):
            long_scan()
            page.clock.run_for(160)
            assert "clean" in initial_activity()[0]["latest"]
            page.evaluate("""()=>{
                const other=row.querySelector('[aria-pressed=false]'),mine=row.querySelector('[aria-pressed=true]');
            """ + change + "}")
            page.clock.run_for(7000)
            assert page.evaluate("!sent.some(m=>m.state==='review'||m.state==='running')"), label
            assert "invalidated" in initial_activity()[0]["latest"]
            done("peer recovery interrupted after first sample · "+label)

        # On a peer-authored row, an unselected Super can share a glyph
        # with a separately selected normal chip. Only the normal is ours.
        for normal,emoji in ((THUMB,"👍"),(NORMAL_CHIP,"👀"),("","")):
            for at,stage in ((230,"recognition"),(520,"rebinding")):
                start(focused=True,span=dict(change="",middle_chips=PEER_SUPER+normal))
                page.clock.run_for(at)
                page.evaluate("""()=>{
                    const art=peers[1].querySelector('[aria-pressed=false] img');
                    window.burst=()=>{
                        art.classList.add('hideEmoji_fixture');
                        setTimeout(()=>art.classList.remove('hideEmoji_fixture'),125);
                    };
                    burst();
                }""")
                page.clock.run_for(3800)
                counts=check_totals()
                targets=page.evaluate("sent.at(-1).targets")
                assert counts["held"]==5+bool(normal) and not counts["admittedReactions"]
                assert [t["key"] for t in targets if t["id"]==str(int(CONTINUATION)+2)]==(
                    [str(int(CONTINUATION)+2)+"/"+emoji+"/normal"] if normal else [])
                assert all(t.get("variant")!="super" for t in targets)
                activity=initial_activity()
                if normal:
                    assert activity[0]["latest"]["pending"]["stage"]==stage
                    assert activity[0]["latest"]["verified"]["owner"]=="peer"
                else:
                    assert not activity
                for _ in range(2):
                    page.evaluate("burst()")
                    assert page.evaluate("sent.at(-1).suspended")==bool(normal)
                    page.clock.run_for(300)
                    assert page.evaluate("!sent.at(-1).suspended && sent.at(-1).targets")==targets
                attempt=page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics")
                assert attempt["animation"]["recoveries"]==2*bool(normal)
                peer,=[c for c in attempt["inventory"] if c.get("established",{}).get("variant")=="super"]
                assert peer["established"]["ownership"]=="peer" and not peer["recognized"] and not peer["admitted"]
                assert any(r["row"]==peer["row"] and r["author"]=="peer" for r in attempt["rows"])
                done(f"unselected peer Super beside {emoji or 'no target'} · {stage} and review")

        for at in (230,520):
            start(focused=True,span=dict(change="",setup="""
                window.ownRow=list.children[1];
                ownRow.querySelector('[role=group]').insertAdjacentHTML('afterbegin',""" +
                json.dumps(PEER_SUPER+NORMAL_CHIP) + """);
                return Promise.all([...ownRow.querySelectorAll('img')].map(img=>img.decode()));
            """))
            page.clock.run_for(at)
            assert page.evaluate("sent.at(-1).state==='scanning'")
            page.evaluate("""()=>{
                const art=ownRow.querySelector('[aria-pressed=false] img');
                art.classList.add('hideEmoji_fixture');
                setTimeout(()=>art.classList.remove('hideEmoji_fixture'),125);
            }""")
            page.clock.run_for(3800)
            review=span_review(6)
            assert [t["kind"] for t in review["targets"] if t["id"]==str(int(CONTINUATION)+1)]==["message"]
            assert not initial_activity()
            assert page.evaluate("""discordWiperDiagnostics.latest().executionDiagnostics.rows.filter(
                r=>r.author==='own' && r.skipped==='message deletion' && !r.monitored).length===6""")
            done(f"operator message takes precedence over peer animation at {at} ms")

        # The mutation arrives 270 or 260 ms after real nearest-edge positioning.
        # The partial view already has the last three interactive selections.
        def expanded_start(partial, change, record, before, middle_chips=NORMAL_CHIP, last_chips=None):
            setup = """
                if (PARTIAL) {
                    promotePeer(peers[2],2);
                    window.promote=()=>peers.slice(0,2).forEach(promotePeer);
                }
                window.positioned=()=>{
                    requests.push(port.scrollTop);
                    if (requests.length!==1) return;
                    setTimeout(promote,30);
                    setTimeout(()=>{port.scrollTop=603;late()},PARTIAL ? 260 : 270);
                };
            """.replace("PARTIAL", str(partial).lower())
            start(record=record, span=dict(change=change, offset=1679 if partial else 2467,
                                          height=610, setup=setup+before, middle_chips=middle_chips,
                                          last_chips=last_chips))

        def expanded(partial, change, record=True, before=""):
            expanded_start(partial,change,record,before)
            page.clock.run_for(295)
            assert page.evaluate("!requests.length && port.scrollTop===before")
            focus()
            # Deliver the last waiting-for-focus timer late, then let the
            # adapter take its four stable geometry readings normally.
            page.clock.fast_forward(30 if partial else 53)
            page.clock.run_for(4200)
            return timeline()

        def successor():
            attempt = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics")
            assert not attempt["lifecycle"]["dispatched"]
            assert not any(attempt["completeness"][key] for key in (
                "collectionFailures","serializationFailures","structuralTruncations"))
            entry, = attempt["retained"]["headingLosses"]
            assert "private-tag" not in str(entry)
            return entry

        for partial in (False, True):
            for case, change in (
                ("continuation", "regroup()"),
                ("invalid boundary", "regroup();older.setAttribute('role','separator');older.firstElementChild.classList.remove('groupStart_fixture')"),
                ("ambiguous", "regroup();older.before(older.cloneNode(true));extra.remove()"),
            ):
                events = expanded(partial,change)
                counts = check_totals()
                recovered = case=="continuation"
                assert (counts["loaded"], counts["recognized"], counts["reactions"],
                        counts["held"], counts["admittedReactions"], counts["excludedReactions"]) == (
                    10, 6, 6 if recovered else 4, (1 if partial else 4)+2*recovered,
                    3 if partial else 0, 0 if recovered else 2), (counts,successor().get("recovery"))
                assert page.evaluate("""list.children.length===12 && wrapper.parentElement===row &&
                    !heading.isConnected && !stamp.isConnected && !avatar.isConnected &&
                    !sent.at(-1).targets.some(t=>[older,extra].some(el=>el.id.endsWith(t.id)))""")
                restored = page.evaluate("sent.at(-1).targets.filter(t=>row.id.endsWith(t.id))")
                assert len(restored)==2*recovered and all(t["held"] for t in restored)
                request = next(e for e in events if e["type"]=="recognition positioning requested")
                event = "peer reactions quarantined" if recovered else "peer reactions excluded"
                loss, = [e for e in events if e["type"]==event]
                assert request["historyScroll"]["scroll"][1] == (1679 if partial else 2467)
                assert request["ms"]==(475 if partial else 498), request["ms"]
                assert loss["ms"]-request["ms"] == (260 if partial else 270)
                assert loss["historyScroll"]["scroll"][1]==603 and loss["replacementPresent"]
                assert loss["stage"]==("settling" if partial else "recognition")
                assert loss["nestedTime"] and loss["retired"] and not loss["headerCandidate"]
                assert loss["removedTag"]=="h3" and loss["rowConnected"] and not loss["monitored"]
                assert any(e["type"]=="reaction preparation checked" and e["row"]==loss["row"] for e in events)==recovered
                entry = successor()
                result = entry["recovery"]
                assert result["decision"]==("accepted" if recovered else "rejected")
                assert result["monitored"]==result["held"]==recovered
                if recovered:
                    assert result["qualified"] and result["quarantined"] and result["attempts"]>=2
                    assert result["ready"] and "failure" not in result and counts["messages"]==6
                else:
                    assert result["failure"] and not restored
                assert entry["row"]==loss["row"] and entry["stage"]==loss["stage"]
                assert entry["ms"]==loss["ms"] and entry["failure"]==loss["failure"]
                assert [n["tag"] for n in entry["removed"]]==["h3","img","img"]
                assert entry["removed"][0]["ref"]==entry["heading"]
                assert entry["removed"][1]["ref"]==entry["avatar"]
                added, = entry["added"]
                assert added["tag"]=="span" and added["time"] and not added["username"]
                assert [a["ref"] for a in added["ancestors"][:3]]==[entry[k] for k in ("parent","wrapper","row")]
                assert ("recognition" in entry) != partial
                assert entry["ms"] < entry["settling"]["ms"] < entry["settled"]["ms"] < entry["final"]["ms"]
                for point in ("removal", loss["stage"], "settled", "final"):
                    sample = entry[point]
                    group, time = sample["group"], sample["timestamp"]
                    assert sample["scope"]==sample["originalWrapper"]==sample["rowUnique"]=="matched"
                    assert not group["originalAvatarConnected"] and not group["localHeaders"]
                    assert time["source"]=="row marker" and time["original"]=="conflicting"
                    assert time["value"]=="matched" and time["dateEligible"] and not time["originalConnected"]
                    assert sample["reactions"]["bindings"]==sample["reactions"]["strip"]=="matched"
                    assert sample["reactions"]["originalControls"]==2 and not sample["originalBindingIntact"]
                    assert {"avatar","timestamp","headingContinuity"} <= set(sample["blockers"])
                    assert group["candidateGroups"]==(2 if case=="ambiguous" else 1)
                    assert group["nearbyInitiallyLoaded"] is False
                    if case=="continuation":
                        assert group["continuation"] and group["initiallyLoaded"] is False
                        assert group["author"]==group["avatarAccount"]==group["boundary"]=="matched"
                        assert group["avatarNode"]==group["originalHeader"]=="conflicting"
                        assert group["membership"]=="matched"
                    else:
                        assert group["boundary"]=="conflicting" and group["continuation"] is None
                        if case=="ambiguous":
                            assert group["resolution"]=="conflicting" and group["author"]=="unavailable"
                if case=="continuation":
                    before = page.evaluate("[sent.at(-1).targets,requests]")
                    page.evaluate("()=>{for(let i=0;i<240;i++)session.command({cmd:'start',revision:-1})}")
                    assert page.evaluate("""()=>{const a=discordWiperDiagnostics.latest().executionDiagnostics;
                        return a.omitted>0 && !a.events.some(e=>e.type==='peer reactions quarantined')}""")
                    assert successor()==entry
                    assert not expanded(partial,change,False)
                    assert not page.evaluate("discordWiperDiagnostics.latest()")
                    assert before==page.evaluate("[sent.at(-1).targets,requests]")
                    assert check_totals()==counts
                done(f"expanded history · {case} · {loss['stage']}")

        # Real observer deliveries before loss, in the conversion and after
        # handoff. Keep the existing expansion, scrolling and focus clocks.
        setup_scope = """
            window.bar=document.querySelector('header');
            window.panel=document.querySelector('aside[aria-label]');
            window.link=document.querySelector('nav a');
            window.box=document.querySelector('[contenteditable]');
            window.leaf=document.createElement('private-tag');
            box.append(leaf);
            bar.className='private-class';
            window.scopeWatches=0;
            const observe=MutationObserver.prototype.observe;
            MutationObserver.prototype.observe=function(node,options){
                if (node===bar && options.attributeOldValue) scopeWatches++;
                return observe.call(this,node,options);
            };
        """

        def timed_scope(change, delay=160):
            return setup_scope + """
                const position=positioned;
                window.positioned=()=>{
                    position();
                    if(requests.length===1) setTimeout(()=>{""" + change + "}," + str(delay) + ")};"

        def scope_report():
            data = page.evaluate("JSON.stringify(discordWiperDiagnostics.latest())")
            assert not any(word in data for word in SECRETS + (
                "a_cafe","avatar-decoration-presets","size=64","private-value private-tag",
                "Same name", "https://", "<div", CONTINUATION, "100000000000000001", "private-tag",
                "private-class", "data-private", "private-value", "💙", "👍"))
            report = json.loads(data)
            for attempt in [*report["previousAttempts"],report["executionDiagnostics"]]:
                assert not attempt["lifecycle"]["dispatched"] and not attempt["lifecycle"]["actionDispatched"]
                assert not attempt["completeness"]["collectionFailures"]
                assert not attempt["completeness"]["serializationFailures"]
            return report

        def scope_entry():
            retained = scope_report()["executionDiagnostics"]["retained"]
            loss, = retained["headingLosses"]
            conflict, = [e for e in retained["scopeConflicts"] if e["row"]==loss["row"]]
            return conflict

        def focus_case(first=271, gap=12, end=810, root=False, record=True, change="", partial=False, setup="",
                       late="regroup()", decode=True, waiting=None, middle_chips=NORMAL_CHIP, isolated=False,
                       last_chips=None):
            init = setup_scope + """
                window.photo=link.querySelector('img');
                document.documentElement.className='private-class';
                window.paint=()=>{photo.src+='?size=64'};
                window.noise=document.createElement('span');
                document.body.append(noise);
            """
            expanded_start(partial,late,record,init+setup+"""
                ;return Promise.all([...link.querySelectorAll('img')].map(i=>i.decode()))
            """,middle_chips,last_chips)
            page.clock.run_for(first-1)
            focus()
            page.clock.run_for(1)
            page.evaluate("paint()" if isolated else """()=>{
                for(let i=0;i<6;i++) noise.setAttribute('data-noise'+i,'');
                paint();
                noise.setAttribute('data-noise','');
            }""")
            if decode:
                page.evaluate("photo.decode().catch(()=>{})")
            page.clock.run_for(gap)
            if root:
                page.evaluate("document.documentElement.className='private-value'")
            if change:
                page.evaluate(change)
            if decode and page.evaluate("!!window.secondary"):
                page.evaluate("secondary.decode().catch(()=>{})")
            assert page.evaluate("!requests.length && port.scrollTop===before")
            # Deliver the next timer late, preserving all four normal readings.
            page.clock.fast_forward(end-(260 if partial else 270)-150-first-gap)
            if waiting:
                waiting()
            page.clock.run_for(4200)
            return timeline()

        def handoff_report():
            return scope_report()["executionDiagnostics"]["retained"]["handoff"]

        # The observed parent was categorized as "other". foreignObject is
        # one synthetic possibility. Source, class and sibling values are invented.
        masked = """
            const mask=document.createElement('div');
            mask.innerHTML='<div><div><svg width="32" height="32">'+
                '<foreignObject width="32" height="32"></foreignObject></svg></div></div>';
            link.prepend(mask);
            mask.querySelector('foreignObject').append(photo);
        """
        additive = "document.documentElement.classList.add('private-value','private-tag')"
        animate = """
            window.animateChip=(host,ms)=>{
                const img=host.querySelector('[aria-pressed] img');
                img.classList.add('hideEmoji_fixture');
                if(ms) setTimeout(()=>img.classList.remove('hideEmoji_fixture'),ms);
            };
        """
        focus_case(setup=masked+"""
            const other=photo.cloneNode();
            other.hidden=true;
            photo.after(other);
            paint=()=>other.src+='?size=64';
        """, change=additive)
        span_review(4)
        assert scope_entry()["first"]["mutation"]["target"]["tag"]=="img"
        mismatch = handoff_report()["image"]
        assert mismatch["first"]["monitored"] and not mismatch["first"]["matched"]
        assert mismatch["rejected"]["reason"]=="unmonitored navigation image"
        assert mismatch["first"]["inventory"] and mismatch["first"]["history"] and not mismatch["first"]["visible"]
        done("different navigation image under the selected link")

        # Invented resource and markers. Neither SVG ancestry nor a second
        # candidate establishes that the observed write was decorative.
        secondary = masked + """
            window.secondary=photo.cloneNode();
            secondary.alt='';
            secondary.ariaHidden='true';
            secondary.style.pointerEvents='none';
            secondary.src='https://cdn.discordapp.com/avatar-decoration-presets/a_cafe.png?size=32';
            photo.after(secondary);
            window.resizeArt=()=>secondary.src=secondary.src.replace('size=32','size=64');
            paint=resizeArt;
            document.documentElement.className='private-class base';
        """
        prepend = "document.documentElement.className='private-value private-tag private-class base'"
        # Synthetic size-only resize. Neither the real resource nor its
        # accessibility markers are known. The sibling is explicitly presentational.
        presentation = secondary + """
            secondary.removeAttribute('aria-hidden');
            secondary.role='presentation';
            secondary.src='https://media.discordapp.net/avatar-decoration-presets/a_cafe.webp?size=32';
        """
        for record in (True,False):
            focus_case(277,15,804,setup=presentation+EARLY,change=prepend,record=record,last_chips=FIVE)
            assert page.evaluate("sent.at(-1).state==='scanning' && !sent.some(m=>m.state==='review')")
            page.clock.run_for(3500)
            counts=check_totals()
            targets=page.evaluate("sent.at(-1).targets")
            assert (counts["loaded"],counts["recognized"],counts["reactions"],counts["excludedReactions"],
                    counts["held"])==(10,6,6,0,6), counts
            assert page.evaluate("list.children.length===12 && !sent.at(-1).targets.some(t=>[older,extra].some(el=>el.id.endsWith(t.id)) || t.variant==='super')")
            assert len({t["key"] for t in targets})==12
            if record:
                retained=scope_report()["executionDiagnostics"]["retained"]
                image=retained["handoff"]["image"]
                root=retained["handoff"]["root"]
                src=image["first"]
                assert image["classification"]=="presentation only" and image["continuity"]
                assert not src["decorative"] and src["markers"]["presentational"] and not src["markers"]["hidden"]
                assert src["sameOrigin"] and src["sameAsset"] and src["sibling"] and not src["identitySource"]
                assert root["verified"] and root["attempted"] and not root["prefix"] and root["added"]==2
                activity,=retained["provisionalArtwork"]
                assert (src["ms"],root["ms"],successor()["ms"],activity["observedMs"])==(277,292,804,951)
                assert not activity["baseline"] and not activity["priorSample"] and activity["controls"]==5
                assert activity["visitMs"]==1000 and activity["cleanMs"]>=951+4138
                assert activity["verifiedMs"]-activity["cleanMs"]>=50
                assert activity["checked"]==activity["reviewed"]==3 and not activity["admitted"]
                page.evaluate("()=>{for(let i=0;i<3300;i++)session.command({cmd:'start',revision:-1})}")
                evicted=scope_report()["executionDiagnostics"]
                assert evicted["omitted"] and all(evicted["retained"][key]==retained[key]
                    for key in ("provisionalArtwork","handoff","headingLosses"))
                baseline=counts,targets
            else:
                assert (counts,targets)==baseline
            done(f"first scan with secondary artwork and unconfirmed peer Super, recording {record}")

        static = presentation + "secondary.src='https://discord.com/assets/abcdefabcdefabcd.webp?size=32';"
        for label,setup,change in (
            ("root first",static+"paint=()=>{"+prepend+"}","resizeArt()"),
            ("same delivery",static+"paint=()=>{resizeArt();"+prepend+"}",""),
        ):
            focus_case(setup=setup,change=change,isolated=True,partial=True)
            assert check_totals()["reactions"]==6 and handoff_report()["root"]["verified"]
            assert "abcdefabcdefabcd" not in str(scope_report())
            done("subordinate static artwork · "+label)

        for label,setup,reason in (
            ("unknown path","secondary.src='https://discord.com/assets/media.svg?size=32'","unverified asset family or parameters"),
            ("no role","secondary.removeAttribute('role')","missing presentation evidence"),
            ("named","secondary.title='private-value'","missing presentation evidence"),
            ("different parent","link.append(secondary)","missing presentation evidence"),
            ("external","secondary.src='https://example.invalid/abcdef.webp?size=32'","untrusted resource origin"),
            ("scheme","secondary.src='data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22/%3E#size=32'","unsafe or unknown scheme"),
            ("changed asset","paint=()=>secondary.src=secondary.src.replace('cafe','feed')","different resource"),
            ("account path",f"paint=()=>secondary.src=photo.src.replace('{PEER}','{ACCOUNT}')","different peer"),
        ):
            focus_case(setup=presentation+setup,change=prepend)
            info=handoff_report()
            assert info["image"]["rejected"]["reason"]==reason, (label,info)
            if label=="account path":
                assert info["image"]["classification"]=="material" and page.evaluate("sent.at(-1).state==='ended'")
            else:
                assert not info["root"]["attempted"]
            if page.evaluate("sent.at(-1).state==='review'"):
                span_review(4)
            else:
                assert page.evaluate("sent.at(-1).state==='ended'")
            done("secondary rejects "+label)

        focus_case(setup=presentation+"""
            const css=document.createElement('style');
            css.textContent='html[class="private-value private-tag private-class base"] nav {opacity:.6}';
            document.head.append(css);
        """,change=prepend)
        span_review(4)
        assert handoff_report()["root"]["attempted"] and not handoff_report()["root"]["verified"]
        done("independent class failure after presentation resize")

        def early_activity():
            return scope_report()["executionDiagnostics"]["retained"]["provisionalArtwork"]

        def prepaint():
            start(focused=True,span=dict(preloaded=True,offset=1650,
                  middle_chips=FIVE,setup="""
                window.strip=peers[1].querySelector('[role=group]');
                window.c=strip.querySelector('[aria-pressed=false]');
                window.mine=strip.querySelector('[aria-pressed=true]');
                window.art=c.querySelector('img');
                window.paint=()=>art.classList.add('hideEmoji_fixture');
                window.clean=()=>art.classList.remove('hideEmoji_fixture');
                paint();
            """))

        for duration,expected in ((125,3),(4126,3),(4900,3),(4990,0),(0,0)):
            prepaint()
            if duration:
                # Clear before the sample at the same clock tick.
                page.evaluate("ms=>setTimeout(clean,ms)",duration)
            page.clock.run_for(8000)
            counts=check_totals()
            entry,=early_activity()
            assert counts["loaded"]==12 and counts["reactions"]==5+expected and counts["held"]==expected, (counts,entry)
            assert entry["outcome"]==("verified" if expected else "excluded"), entry
            assert entry["reviewed"]==expected and not entry["admitted"]
            assert page.evaluate("!sent.at(-1).targets.some(t=>t.variant==='super'||t.emoji==='🌞')")
            if not expected:
                page.evaluate("clean();paint();clean()")
                page.clock.run_for(300)
                assert check_totals()==counts
            done(f"preloaded unconfirmed Super · {duration} ms")

        for stagger in (0,250):
            start(focused=True,span=dict(change="",first_extra=PEER_SUPER,middle_chips=PEER_SUPER+THUMB,
                setup="""
                    window.promote=()=>{
                        promotePeer(row,0);
                        promotePeer(peers[2],2);
                        const burst=host=>{
                            const img=host.querySelector('[aria-pressed=false] img');
                            img.classList.add('hideEmoji_fixture');
                            setTimeout(()=>img.classList.remove('hideEmoji_fixture'),4138);
                        };
                        burst(row);
                        const second=()=>{promotePeer(peers[1],1);burst(peers[1])};
                        if(STAGGER) setTimeout(second,STAGGER);
                        else second();
                    };
                """.replace("STAGGER",str(stagger))))
            page.clock.run_for(1850)
            assert page.evaluate("sent.at(-1).state==='scanning'")
            assert any(e["type"]=="interactive reactions observed" for e in timeline())
            page.clock.run_for(5600)
            assert check_totals()["held"]==6
            a,b=early_activity()
            assert a["otherVisits"] and b["observedMs"]-a["observedMs"]==stagger, (a,b)
            assert all(e["verifiedMs"]-e["cleanMs"]>=50 and e["budgetMs"]==5000 for e in (a,b))
            done(f"parallel provisional recovery · stagger {stagger}")

        start(focused=True,span=dict(change="",middle_chips=FIVE))
        page.clock.run_for(40)
        page.evaluate("""()=>{
            window.art=peers[1].querySelector('[aria-pressed=false] img');
            art.classList.add('hideEmoji_fixture');
        }""")
        page.clock.run_for(4000)
        page.evaluate("art.classList.remove('hideEmoji_fixture')")
        page.clock.run_for(55)
        page.evaluate("art.classList.add('hideEmoji_fixture')")
        page.clock.run_for(300)
        page.evaluate("art.classList.remove('hideEmoji_fixture')")
        page.clock.run_for(3500)
        entry,=early_activity()
        assert entry["priorSample"] and entry["verifiedMs"]>=4445 and check_totals()["held"]==8
        done("burst between readings and interrupted clean pair")

        for label,change in (
            ("selection","mine.ariaPressed='false'"),
            ("owner reversal","mine.parentElement.classList.remove('reactionMe_fixture');mine.parentElement.classList.add('reactionMe_fixture')"),
            ("variant","c.ariaLabel=c.ariaLabel.replaceAll('super ','')"),
            ("identity","art.alt='🌊'"),
            ("order","strip.append(c.parentElement.parentElement)"),
            ("strip","strip.replaceWith(strip.cloneNode(true))"),
            ("row","peers[1].replaceWith(peers[1].cloneNode(true))"),
            ("author","peers[1].querySelector('h3').remove()"),
            ("date","peers[1].querySelector('time').dateTime='2026-11-12T14:00:00Z'"),
            ("navigation","window.dispatchEvent(new Event('popstate'))"),
            ("focus","window.dispatchEvent(new Event('blur'))"),
            ("close","session.close()"),
        ):
            prepaint()
            page.clock.run_for(1850)
            page.evaluate("()=>{"+change+";clean()}")
            page.clock.run_for(5200)
            assert not page.evaluate("sent.some(m=>m.state==='review'||m.state==='running')"), label
            assert early_activity()[0]["outcome"]=="invalidated"
            done("provisional recovery interrupted · "+label)

        for label, first, gap, setup, change, partial, isolated in (
            ("separate",298,15,"",prepend,False,False),
            ("reverse",265,30,"paint=()=>{"+prepend+"}", "resizeArt()",True,True),
            ("combined",240,10,"paint=()=>{resizeArt();"+prepend+"}", "",False,True),
            ("anchor",270,10,"paint=()=>photo.src+='?size=64'",prepend,False,False),
            ("rendition",270,10,"secondary.src=photo.src+'?size=32'",prepend,False,False),
            ("three",270,10,"link.append(secondary.cloneNode())",prepend,True,False),
        ):
            for record in (True,False):
                # The 300 ms timer runs between the two writes in the first schedule.
                focus_case(first,gap,943 if first==298 else 830,setup=secondary+setup,change=change,
                           partial=partial,record=record,isolated=isolated,middle_chips=PEER_SUPER+THUMB)
                counts=check_totals()
                assert (counts["loaded"],counts["recognized"],counts["reactions"],counts["excludedReactions"],
                        counts["held"])==(10,6,6,0,3 if partial else 6), (label,counts)
                targets=page.evaluate("sent.at(-1).targets")
                assert page.evaluate("""list.children.length===12 && !sent.at(-1).targets.some(t=>
                    [older,extra].some(el=>el.id.endsWith(t.id)) || t.variant==='super')""")
                assert len([t for t in targets if t["id"]==CONTINUATION and t["held"]])==2
                if record:
                    info=handoff_report()
                    src=info["image"]["first"]
                    assert info["watch"]["candidates"]==(3 if label=="three" else 2)
                    assert src["history"] and src["inventory"] and src["sameAsset"] and src["visible"]
                    assert src["svg"] and src["foreignObject"] and src["inLink"] and not src["interactive"]
                    assert (src["target"]==info["watch"]["selected"])==src["matched"]==(label=="anchor")
                    assert src["role"]=={"anchor":"anchor","rendition":"rendition"}.get(label,"decoration")
                    assert info["image"]["accepted"]["checks"]["peer"] and info["root"]["verified"]
                    assert not info["root"]["prefix"] and info["root"]["preserved"]
                    result=successor()
                    assert result["recovery"]["held"] and result["recovery"]["attempts"]>=2
                    if label=="separate":
                        assert (src["ms"],src["index"],src["records"],info["root"]["ms"],result["ms"])==(298,6,8,313,893)
                    baseline=counts,targets
                else:
                    assert (counts,targets)==baseline
                if label=="separate":
                    page.evaluate("""()=>{const art=peers[1].querySelector('[aria-pressed=false] img');
                        art.classList.add('hideEmoji_fixture');
                        setTimeout(()=>art.classList.remove('hideEmoji_fixture'),4138)}""")
                    assert page.evaluate("sent.at(-1).suspended")
                    page.clock.run_for(4450)
                    assert page.evaluate("!sent.at(-1).suspended && sent.at(-1).state==='review'")
                    assert page.evaluate("sent.at(-1).targets")==targets
                    if record:
                        page.evaluate("()=>{for(let i=0;i<3300;i++)session.command({cmd:'start',revision:-1})}")
                        attempt=scope_report()["executionDiagnostics"]
                        assert attempt["omitted"] and handoff_report()==info and successor()==result
                        assert attempt["animation"]["recoveries"]==1 and attempt["animation"]["renewals"]>=3
                done(f"navigation resources and additive root · {label}, recording {record}")

        focus_case(setup=secondary)
        span_review(6)
        assert "root" not in handoff_report() and handoff_report()["image"]["decision"]=="accepted"
        done("secondary presentation without root change")

        focus_case(setup=secondary+"paint=()=>{}",change=prepend)
        span_review(6)
        assert "image" not in handoff_report() and handoff_report()["root"]["verified"]
        done("non-prefix addition with an unchanged navigation inventory")

        focus_case(setup=secondary+"""
            const style=document.createElement('style');
            style.textContent='html:has(nav img[src$="size=64"]) h3 {opacity:.5}';
            document.head.append(style);
        """)
        span_review(4)
        assert handoff_report()["image"]["rejected"]["reason"]=="interaction state changed"
        done("secondary source selector changes grouping presentation")

        for label, setup, change in (
            ("unmarked","secondary.removeAttribute('aria-hidden')",""),
            ("interactive","secondary.tabIndex=0",""),
            ("other asset","secondary.src=photo.src.replace('abcd','beef')+'?size=32'",""),
            ("different preset","paint=()=>secondary.src=secondary.src.replace('cafe','feed')",""),
            ("unsupported","secondary.src='/assets/media.svg?size=32'",""),
            ("too many","for(let i=0;i<8;i++)link.append(secondary.cloneNode())",""),
            ("missing history","""MutationObserver.prototype.observe=function(node,options){
                if(node!==secondary || !options.attributeOldValue) return observe.call(this,node,options);
            }""",""),
            ("responsive","paint=()=>{resizeArt();secondary.sizes='16px';secondary.removeAttribute('sizes')}",""),
            ("two sources","paint=()=>{resizeArt();photo.src+='?size=64'}",""),
            ("reverted","paint=()=>{const src=secondary.src;resizeArt();secondary.src=src}",""),
            ("account reversal",f"""paint=()=>{{const src=secondary.src;
                secondary.src=photo.src.replace('{PEER}','{ACCOUNT}');secondary.src=src}}""",""),
            ("removed","","secondary.remove()"),
            ("replaced","","secondary.replaceWith(secondary.cloneNode())"),
            ("reparented","","link.append(secondary)"),
            ("inserted","","photo.after(photo.cloneNode())"),
            ("late write","","photo.src+='?size=64'"),
            ("earlier veto","bar.className='initial';paint=()=>{bar.className='changed';resizeArt()}",""),
            ("concurrent veto","paint=()=>{resizeArt();"+prepend+";box.ariaDisabled='false'}",""),
            ("destination reversal","","()=>{const url=link.href;link.href+='/other';link.href=url}"),
            ("operator reversal","",f"""()=>{{const a=panel.firstElementChild,url=a.href;
                a.href='/users/{PEER}';a.href=url}}"""),
        ):
            focus_case(setup=secondary+setup,change=change or ("" if label=="concurrent veto" else prepend))
            info=handoff_report()
            if label=="missing history":
                assert not info["image"]["first"]["history"]
                assert info["image"]["rejected"]["reason"]=="missing source history"
            if label=="account reversal":
                assert info["image"]["first"]["reversal"]
            if page.evaluate("sent.at(-1).state==='review'"):
                span_review(4)
                assert successor()["recovery"]["attempts"]==0, label
            else:
                assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')")
            done("independent navigation veto · "+label)

        for label, before, after, accept in (
            ("append","a b","a b c d",True),
            ("prepend","a b","c d a b",True),
            ("insert","a b","a c d b",True),
            ("reorder","a b","b d a c",True),
            ("normalize"," a\t b  ","c a b d",True),
            ("duplicate","a b","a b c c",False),
            ("existing duplicate","a a b","a b c",False),
            ("remove","a b","a c d",False),
            ("reorder alone","a b","b a",False),
            ("nonbreaking space","a b","a\u00a0b c",False),
        ):
            focus_case(setup=secondary+"document.documentElement.className="+json.dumps(before),
                       change="document.documentElement.className="+json.dumps(after))
            root=handoff_report()["root"]
            assert root["attempted"]==root["verified"]==accept, (label,root)
            if accept:
                assert root["added"]==2 and not root["removed"] and root["preserved"]
                assert root["reordered"]==(label=="reorder") and root["whitespace"]==(label=="normalize")
            span_review(6 if accept else 4)
            done("class serialization · "+label)

        for label, rule in (
            ("account","aside[aria-label] {opacity:.5}"),
            ("group","h3 {transform:translateX(1px)}"),
            ("reaction","[role=group] {pointer-events:none}"),
            ("composer","[contenteditable] {visibility:hidden}"),
            ("overlay","body::after {content:'';position:fixed;inset:0;z-index:999}"),
            ("destination","nav a {pointer-events:none}"),
        ):
            css='html[class="private-value private-tag private-class base"] '+rule
            focus_case(setup=secondary+"const style=document.createElement('style');style.textContent="+
                       json.dumps(css)+";document.head.append(style)",change=prepend)
            root=handoff_report()["root"]
            assert root["attempted"] and root["decision"]=="rejected", (label,root)
            if page.evaluate("sent.at(-1).state==='review'"):
                span_review(4)
            else:
                assert page.evaluate("sent.at(-1).state==='ended'")
            done("exact class selector · "+label)

        focus_case(setup=secondary+"""
            MutationObserver.prototype.observe=function(node,options){
                if(node===document && options.attributeFilter?.includes('class')) return;
                return observe.call(this,node,options);
            }
        """,change=prepend)
        span_review(4)
        root=handoff_report()["root"]
        assert not root["baseline"] and not root["attempted"] and root["reason"]=="missing class history"
        done("diagnostic history cannot substitute for missing production class history")

        for label, interrupt in (
            ("close","session.close()"),
            ("navigation","window.dispatchEvent(new Event('popstate'))"),
            ("focus loss","focused=false;window.dispatchEvent(new Event('blur'))"),
        ):
            start(span=dict(setup=setup_scope+"window.photo=link.querySelector('img');"+secondary+
                            "return Promise.all([photo.decode(),secondary.decode()])"))
            focus()
            page.evaluate("resizeArt()")
            page.evaluate(prepend)
            page.evaluate(interrupt)
            page.clock.run_for(2000)
            assert page.evaluate("!requests.length && !sent.some(m=>m.state==='review'||m.state==='running')")
            assert handoff_report()["root"]["decision"]=="rejected"
            done("interrupted combined handoff · "+label)

        for first, end, partial in ((271,754,False),(264,789,False),(264,789,True)):
            for record in (True,False):
                focus_case(first,10,end,change=additive,setup=masked,partial=partial,record=record)
                counts = check_totals()
                assert (counts["loaded"],counts["reactions"],counts["held"])==(10,6,3 if partial else 6), counts
                assert page.evaluate("list.children.length===12 && !sent.at(-1).targets.some(t=>[older,extra].some(el=>el.id.endsWith(t.id)))")
                if record:
                    info=handoff_report()
                    src=info["image"]["first"]
                    assert (src["ms"],src["index"],src["records"])==(first,6,8)
                    assert src["matched"] and src["sameAsset"] and info["image"]["decision"]=="accepted"
                    root=info["root"]
                    assert root["ms"]==first+10 and root["added"]==2 and not root["removed"]
                    assert root["decision"]=="accepted" and root["verified"]
                    assert successor()["ms"]==end and successor()["recovery"]["held"]
                    baseline=counts
                else:
                    assert counts==baseline
                done(f"masked avatar and independently verified root · {first}, partial {partial}, recording {record}")

        def burst(delay, duration=125, record=True, extra=""):
            focus_case(setup=masked+animate, change=additive, middle_chips=SUPER_CHIP, record=record,
                       late=f"regroup();setTimeout(()=>{{animateChip(peers[1],{duration});{extra}}},{delay})")

        for delay in (0,50,400,650):
            for record in (True,False):
                burst(delay,record=record)
                assert check_totals()["held"]==6
                assert page.evaluate("sent.at(-1).targets.filter(t=>t.held && t.variant==='super').length===1")
                if record:
                    retained=scope_report()["executionDiagnostics"]["retained"]
                    activity=retained["initialAnimation"]
                    assert activity["first"]["owner"]=="own"
                    assert activity["outcome"]=="verified"
                    assert activity["first"]["stage"]=={0:"recognition",50:"settling"}.get(delay,"rebinding"), activity
                    assert activity["verified"]["ms"]-activity["first"]["ms"]>=175
                    targets=page.evaluate("sent.at(-1).targets")
                    page.evaluate("()=>{for(let i=0;i<3300;i++)session.command({cmd:'start',revision:-1})}")
                    report=scope_report()["executionDiagnostics"]
                    assert report["omitted"] and all(report["retained"][key]==retained[key]
                        for key in ("initialAnimation","handoff"))
                else:
                    assert page.evaluate("sent.at(-1).targets")==targets
                done(f"transient initial Super animation at {delay}, recording {record}")

        # A second burst on the same strip after review. Drain its onset
        # synchronously at Start. The blur and focus events are synthetic.
        burst(400,extra="setTimeout(()=>animateChip(peers[1],150),170)")
        assert check_totals()["held"]==6
        page.evaluate("""()=>{
            const review=sent.at(-1);
            window.stale={cmd:'start',revision:review.revision,typed:'DELETE',ack:true,
                keys:review.targets.filter(t=>!t.held).map(t=>t.key)};
            animateChip(peers[1],4126);
            session.command(stale);
            focused=false;
            window.dispatchEvent(new Event('blur'));
        }""")
        assert page.evaluate("sent.at(-1).suspended")
        page.clock.run_for(3450)
        focus()
        page.clock.run_for(950)
        page.evaluate("session.command(stale)")
        assert page.evaluate("sent.at(-1).state==='review' && !sent.at(-1).suspended && !sent.some(m=>m.state==='running')")
        attempt=scope_report()["executionDiagnostics"]
        assert attempt["retained"]["initialAnimation"]["outcome"]=="verified"
        assert attempt["animation"]["renewals"]>=3 and attempt["animation"]["recoveries"]==1
        done("repeated initial artwork, pending Start and independent review recovery")

        for label, mutation in (
            ("selection reversal","c.ariaPressed='false';c.ariaPressed='true'"),
            ("owner reversal","g.classList.remove('reactionMe_fixture');g.classList.add('reactionMe_fixture')"),
            ("normal variant","c.ariaLabel=c.ariaLabel.replaceAll('super ','')"),
            ("identity","c.querySelector('img').alt='👍'"),
            ("extra control","g.append(document.createElement('button'))"),
            ("unsafe layer","g.append(document.createElement('iframe'))"),
            ("control replacement","c.replaceWith(c.cloneNode(true))"),
            ("strip replacement","s.replaceWith(s.cloneNode(true))"),
            ("navigation","window.dispatchEvent(new Event('popstate'))"),
            ("closure","session.close()"),
        ):
            burst(400,extra="""setTimeout(()=>{
                const c=peers[1].querySelector('[aria-pressed]'),g=c.parentElement,s=c.closest('[role=group]');
            """ + mutation + "},30)")
            assert page.evaluate("!sent.some(m=>m.state==='review'||m.state==='running')"), label
            if label!="closure":
                assert page.evaluate("sent.at(-1).state==='ended'")
            assert scope_report()["executionDiagnostics"]["retained"]["initialAnimation"]["outcome"]=="invalidated"
            done("early animation refuses "+label)

        for duration in (4126,0):
            burst(400,duration)
            assert page.evaluate("sent.at(-1).state==='scanning'")
            page.clock.run_for(2400)
            counts=check_totals()
            assert counts["held"]==(6 if duration else 5) and counts["messages"]==6
            activity=scope_report()["executionDiagnostics"]["retained"]["initialAnimation"]
            assert activity["outcome"]==("verified" if duration else "excluded")
            assert counts["excludedReactions"]==int(not duration)
            done(f"bounded initial animation · {duration}")

        for label, css in (
            ("obstructed","body::after{content:'';position:fixed;inset:0;z-index:10}"),
            ("disabled","[contenteditable]{pointer-events:none}"),
            ("hidden","[contenteditable]{display:none}"),
            ("reaction","[role=group]{pointer-events:none}"),
            ("selection","nav a{visibility:hidden}"),
        ):
            focus_case(setup=masked+"""const style=document.createElement('style');
                style.textContent="html.private-value "+""" + json.dumps(css) + """;
                document.head.append(style)""",change=additive)
            root=handoff_report()["root"]
            assert root["attempted"] and root["decision"]=="rejected" and not root["verified"], root
            if page.evaluate("sent.at(-1).state==='review'"):
                span_review(4)
            else:
                assert page.evaluate("sent.at(-1).state==='ended'")
            done("additive root fails closed · "+label)

        focus_case(setup=masked,change=additive+";setTimeout(()=>document.documentElement.className='private-class',25)")
        span_review(4)
        assert handoff_report()["root"]["reason"]=="repeated root class"
        done("root reversal across deliveries")

        # The two schedules, attribute names and delivery positions are
        # observations. The resource, class values and noise are invented.
        for first, gap, end in ((271,12,810),(252,10,787)):
            focus_case(first,gap,end,root=True)
            span_review(4)
            entry = scope_entry()
            image, root = (handoff_report()[key] for key in ("image","root"))
            src = image["first"]
            assert (src["ms"],src["index"],src["records"])==(first,6,8)
            assert src["stage"]=="handoff" and src["source"]=="observer"
            assert src["history"] and src["samePeer"] and src["sameAsset"] and image["decision"]=="accepted"
            assert root["ms"]==first+gap and root["documentRoot"] and root["history"]
            assert root["added"]==root["removed"]==1 and root["unknown"]
            assert root["decision"]=="rejected" and root["reason"]=="unknown class effects"
            assert root["checks"]["scope"]==root["checks"]["writable"]=="matched"
            assert entry["first"]["mutation"]["target"]["tag"]=="html"
            assert entry["first"]["ms"]==first+gap and entry["first"]["mutation"]["branch"]=="attribute ancestor"
            assert entry["outcome"]==dict(stage="recognition",ms=end,delayMs=end-first-gap,
                attempts=0,stored=True,decision="rejected",reason="scope mutation")
            counts = check_totals()
            assert counts["recognized"]==6 and counts["excludedReactions"]==2
            assert not focus_case(first,gap,end,root=True,record=False)
            assert check_totals()==counts
            done(f"first remaining root veto · {first} ms, parity")

        for partial in (False,True):
            events = focus_case(partial=partial)
            counts = check_totals()
            assert (counts["loaded"],counts["recognized"],counts["reactions"],counts["held"],
                    counts["admittedReactions"],counts["excludedReactions"])==(10,6,6,3 if partial else 6,3 if partial else 0,0)
            assert sum(e["type"]=="recognition positioning requested" for e in events)==1
            assert page.evaluate("list.children.length===12 && !sent.at(-1).targets.some(t=>[older,extra].some(el=>el.id.endsWith(t.id)))")
            result = successor()["recovery"]
            assert result["quarantined"] and result["attempts"]>=2 and result["held"] and result["monitored"]
            assert result["decision"]==handoff_report()["image"]["decision"]=="accepted"
            targets = page.evaluate("sent.at(-1).targets")
            assert not focus_case(partial=partial,record=False)
            assert check_totals()==counts and page.evaluate("sent.at(-1).targets")==targets
            done(f"same avatar rendition · partial {partial}, parity")

        for label, setup, expected in (
            ("asset", "paint=()=>photo.src=photo.src.replace('abcd','beef')", "different resource"),
            ("origin", "paint=()=>photo.src=photo.src.replace('cdn.discordapp.com','media.discordapp.net')", "different resource"),
            ("fragment", "paint=()=>photo.src+='#private-value'", "unsupported resource"),
            ("port", "paint=()=>photo.setAttribute('src',photo.src.replace('.com/','.com:443/'))", "unsupported resource"),
            ("query", "paint=()=>photo.src+='?size=32&size=64'", "unsupported resource"),
            ("normalized", "paint=()=>photo.setAttribute('src',photo.src.replace('/avatars/','/other/../avatars/'))", "unsupported resource"),
            ("missing history", """MutationObserver.prototype.observe=function(node,options){
                if(node===photo && options.attributeOldValue) return;
                return observe.call(this,node,options)}""", "missing source history"),
            ("competing image", "paint=()=>{photo.src+='?size=64';link.append(photo.cloneNode())}", "ambiguous navigation image"),
            ("picture", "const p=document.createElement('picture');link.prepend(p);p.append(photo)", "responsive image"),
            ("srcset", "paint=()=>{photo.src+='?size=64';photo.srcset=photo.src}", "responsive image"),
            ("srcset reversal", "paint=()=>{photo.src+='?size=64';photo.srcset=photo.src;photo.removeAttribute('srcset')}", "responsive image"),
            ("reparent", "paint=()=>{photo.src+='?size=64';const s=document.createElement('span');link.append(s);s.append(photo)}",
             "ambiguous navigation image"),
            ("synchronous restoration", "paint=()=>{const old=photo.src;photo.src+='?size=64';photo.src=old}", "repeated source"),
            ("peer", f"paint=()=>photo.src=photo.src.replace('{PEER}','{ACCOUNT}')", "different peer"),
            ("default", "paint=()=>photo.src='https://cdn.discordapp.com/embed/avatars/1.png'", "unsupported resource"),
            ("account", f"paint=()=>{{photo.src+='?size=64';panel.firstElementChild.href='/users/{PEER}'}}", "operator unavailable or changed"),
            ("selection", "paint=()=>{photo.src+='?size=64';link.removeAttribute('aria-current')}", "navigation changed"),
            ("destination", "paint=()=>{photo.src+='?size=64';link.href+='/other'}", "navigation changed"),
            ("permission", "paint=()=>{photo.src+='?size=64';box.ariaDisabled='true'}", "access changed"),
            ("readonly", "paint=()=>{photo.src+='?size=64';box.setAttribute('aria-readonly','true')}", "access changed"),
        ):
            focus_case(setup=setup)
            image = handoff_report()["image"]
            assert image["decision"]=="rejected" and image["rejected"]["reason"]==expected, (label,image)
            if label=="synchronous restoration":
                assert image["first"]["reversal"] and image["first"]["repeated"]
            if page.evaluate("sent.at(-1).state==='review'"):
                span_review(4)
                assert scope_entry()["outcome"]["attempts"]==0
            else:
                assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')")
            done("handoff rejects "+label)

        for label, setup, change, tag in (
            ("root mixed", "paint=()=>{photo.src+='?size=64';document.documentElement.className='private-value'}", "", "html"),
            ("root reversal", "", """()=>{document.documentElement.className='private-value';
                 document.documentElement.className='private-class'}""", "html"),
            ("late restoration", "", "photo.src=photo.src.split('?')[0]", "img"),
            ("late replacement", "", "readyReplace(link.querySelector('img'))", "a"),
            ("detached change", "", "()=>{link.removeChild(photo);photo.alt='private-value';link.prepend(photo)}", "a"),
            ("prior veto", "const old=paint;paint=()=>{bar.className='private-value';old()}", "", "header"),
            ("beyond sample", """const old=paint;paint=()=>{old();for(let i=0;i<120;i++)noise.className='';
                bar.className='private-value'}""", "", "header"),
            ("after acceptance", "", "setTimeout(()=>bar.className='private-value',390)", "header"),
        ):
            focus_case(setup=setup,change=change)
            span_review(4)
            item = scope_entry()
            assert item["first"]["mutation"]["target"]["tag"]==tag and item["outcome"]["attempts"]==0, (label,item)
            info = handoff_report()
            if label=="root reversal":
                assert info["root"]["reversal"] and info["root"]["writes"]==2
            elif label=="late restoration":
                assert info["image"]["repeated"]["reversal"]
            elif label=="after acceptance":
                assert info["image"]["accepted"]["ms"]<item["first"]["ms"]
                page.evaluate("()=>{for(let i=0;i<3300;i++)session.command({cmd:'start',revision:-1})}")
                assert scope_report()["executionDiagnostics"]["omitted"] and info==handoff_report() and item==scope_entry()
            done("handoff preserves independent veto · "+label)

        for mode in ("ready","broken","unresolved"):
            routes = []
            pattern = "**/abcd.png?size=64"
            page.route(pattern,lambda route: routes.append(route))

            def resolve():
                assert len(routes)==1 and page.evaluate("!photo.complete && !requests.length")
                page.clock.run_for(100)
                if mode=="ready":
                    routes[0].fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>',
                                      content_type="image/svg+xml")
                    page.evaluate("photo.decode()")
                elif mode=="broken":
                    routes[0].abort()
                    page.evaluate("photo.decode().catch(()=>{})")

            focus_case(decode=False,waiting=resolve)
            if mode=="unresolved":
                routes[0].abort()
            page.unroute(pattern)
            image = handoff_report()["image"]
            assert image["pending"]["reason"]=="awaiting image"
            if mode=="ready":
                span_review(6)
                assert image["decision"]=="accepted" and image["accepted"]["checks"]["ready"]
            else:
                span_review(4)
                assert image["rejected"]["reason"]==("image unresolved at handoff" if mode=="unresolved" else "broken or mismatched image")
                assert successor()["recovery"]["attempts"]==0
            done("bounded handoff image · "+mode)

        # No pointer activity. A separate spontaneous artwork change during
        # preparation must still invalidate the unopened review.
        focus_case(late="""regroup();setTimeout(()=>{
            peers[1].querySelector('[aria-pressed] img').classList.add('hideEmoji_fixture')
        },400)""")
        assert handoff_report()["image"]["decision"]=="accepted"
        assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')")
        assert scope_report()["executionDiagnostics"]["retained"]["invalidation"]["stage"]=="rebinding"
        done("verified handoff cannot bypass spontaneous preparation animation")

        focus_case(setup="link.append(photo.cloneNode())")
        span_review(4)
        assert not handoff_report()["watch"]["available"] and handoff_report()["watch"]["selection"]=="multiple candidates"
        assert handoff_report()["image"]["rejected"]["reason"]=="no unique monitored image"
        done("no unique peer image at launch")

        for label, change in (
            ("hidden composer","[contenteditable]{display:none}"),
            ("obstruction","body::after{content:'';position:fixed;inset:0;z-index:10}"),
        ):
            focus_case(root=True,setup="""const style=document.createElement('style');
                style.textContent="html.private-value "+""" + json.dumps(change) + """;
                document.head.append(style)""")
            assert handoff_report()["root"]["decision"]=="rejected"
            if label=="hidden composer":
                assert page.evaluate("sent.at(-1).state==='ended'")
                assert handoff_report()["root"]["checks"]["writable"]=="absent"
            else:
                span_review(4)
                assert scope_entry()["outcome"]["attempts"]==0
            done("root cannot authorize "+label)

        for label, change in (
            ("history","port.replaceWith(port.cloneNode(true))"),
            ("root","document.documentElement.replaceWith(document.documentElement.cloneNode(true))"),
            ("navigation","window.dispatchEvent(new Event('popstate'))"),
            ("close","session.close()"),
        ):
            start(span=dict(setup=setup_scope))
            page.evaluate("link.querySelector('img').src+='?size=64'")
            page.evaluate(change)
            page.clock.run_for(2000)
            assert page.evaluate("!sent.some(m=>m.state==='review') && !requests.length")
            assert handoff_report()["image"]["decision"]!="pending"
            done("interrupted avatar handoff · "+label)

        focus_case(change="""()=>{const copy=link.cloneNode(true);
            link.after(copy);copy.remove()}""")
        span_review(4)
        assert scope_entry()["first"]["mutation"]["branch"]=="navigation context"
        done("transient competing navigation destination")

        # Use the normal preloaded path. No provisional heading or handoff
        # exception may be needed for already interactive controls.
        start(span=dict(preloaded=True,offset=1650))
        focus()
        page.clock.run_for(4200)
        span_review(6,12,False)
        counts = check_totals()
        assert counts["recognized"]==counts["admittedReactions"]==6 and not counts["held"]
        assert page.evaluate("!requests.length")
        done("preloaded inventory stays admitted")

        focus_case()
        page.evaluate("""()=>{const current=sent.at(-1);
            photo.src=photo.src.split('?')[0];
            session.command({cmd:'start',revision:current.revision,ack:true,typed:'DELETE',
                keys:current.targets.filter(t=>!t.held).map(t=>t.key)})}""")
        assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='running')")
        assert scope_entry()["first"]["source"]=="start drain"
        assert handoff_report()["image"]["decision"]=="accepted"
        done("pending navigation mutation after acceptance before Start")

        focus_case(setup="""photo.src=photo.src.replace('abcd.png','a_abcd.webp');
            paint=()=>photo.src=photo.src.replace('.webp','.gif')""")
        span_review(6)
        image = handoff_report()["image"]
        assert image["first"]["animated"] and image["first"]["priorFormat"]=="webp"
        assert image["first"]["currentFormat"]=="gif" and image["decision"]=="accepted"
        done("same animated avatar asset across formats")

        focus_case(setup="""paint=()=>{
            photo.src+='?size=64';
            let i=0;
            const stream=setInterval(()=>{
                photo.src=photo.src.split('?')[0]+'?size='+(i++%2?64:32);
                if(i===30)clearInterval(stream)
            },14)
        }""")
        span_review(4)
        assert handoff_report()["image"]["rejected"]["reason"]=="repeated source"
        assert scope_entry()["outcome"]["ms"]==810
        done("repeated avatar changes do not extend discovery")

        for partial in (False,True):
            for delay in (10,160):
                setup = timed_scope("""bar.className='private-value';
                    setTimeout(()=>panel.setAttribute('data-private','private-value'),25)""",delay)
                expanded(partial,"regroup()",True,setup)
                counts = check_totals()
                assert counts["reactions"]==4 and counts["excludedReactions"]==2
                entry = scope_entry()
                first, later, end = entry["first"], entry["later"], entry["outcome"]
                assert first["ms"]==(475 if partial else 498)+delay
                assert first["stage"]=="recognition" and first["source"]=="observer"
                assert first["inventory"]==first["confirmed"]==(delay==160)
                assert first["headingConnected"] and not first["priorConflict"]
                assert not first["quarantined"] and not first["successor"]
                assert first["checks"]["bindings"]==("untested" if delay==10 else "matched")
                assert first["mutation"]["change"]=="changed" and first["mutation"]["category"]=="presentation"
                assert first["mutation"]["anchor"]["role"]=="header"
                assert later["ms"]==first["ms"]+25 and later["priorConflict"]
                assert later["mutation"]["anchor"]["role"]=="panel" and later["mutation"]["branch"]=="stored"
                assert end==dict(ms=735 if partial else 768,stage="settling" if partial else "recognition",
                    delayMs=(260 if partial else 270)-delay,decision="rejected",reason="scope mutation",
                    stored=True,attempts=0)
                checks = entry["atRejection"]
                assert checks["ms"]==end["ms"]
                assert all(checks[k]=="matched" for k in ("account","accountNode","panel","navigation",
                    "conversation","route","peer","history","main","composer","header","writable","row",
                    "wrapper","author","timestamp","strip","bindings","scope"))
                assert all(s["visibility"]==s["enabled"]=="matched" for s in checks["state"])
                retained = scope_report()["executionDiagnostics"]["retained"]
                entries = retained["scopeConflicts"]
                assert len(entries)==len({e["row"] for e in entries})==(2 if partial else 3)
                assert all(e["first"]["ms"]==first["ms"] for e in entries)
                assert all(e["outcome"]["decision"]=="watch ended" for e in entries[1:])
                assert successor()["recovery"]["attempts"]==0 and "preceding" not in successor()
                targets = page.evaluate("sent.at(-1).targets")
                assert page.evaluate("scopeWatches===1")
                assert not expanded(partial,"regroup()",False,setup)
                assert page.evaluate("scopeWatches===0")
                assert page.evaluate("discordWiperDiagnostics.latest()===undefined && sent.at(-1).targets") == targets
                assert counts==check_totals()
                done(f"scope before loss · partial {partial}, delay {delay}, parity")

        for label, change, role, relation, kind, expected in (
            ("account panel", "panel.className='private-class'", "panel","direct","attributes","added"),
            ("account control", "panel.firstElementChild.className='private-class'", "panel","descendant","attributes","added"),
            ("navigation", "link.setAttribute('aria-current','page')", "navigation","direct","attributes","redundant"),
            ("navigation image", "link.querySelector('img').className='private-class'", "navigation","descendant","attributes","added"),
            ("composer", "box.setAttribute('aria-disabled','false')", "composer","direct","attributes","added"),
            ("unknown child", "leaf.setAttribute('data-private','private-value');leaf.removeAttribute('data-private')",
             "composer","descendant","attributes","unavailable"),
            ("header", "bar.removeAttribute('class')", "header","direct","attributes","removed"),
            ("header text", "bar.querySelector('button').firstChild.data='private-value'", "header","descendant","characterData",None),
            ("child inserted", "bar.append(document.createElement('private-tag'))","header","direct","childList",None),
            ("child removed", "leaf.remove()","composer","direct","childList",None),
            ("navigation parent", "link.parentElement.classList.add('private-class')","navigation","ancestor","attributes","added"),
            ("shared ancestor", "document.body.classList.add('private-class')","navigation","ancestor","attributes","added"),
            ("main", "box.parentElement.classList.add('private-class')","composer","ancestor","attributes","added"),
            ("scrollport", "port.classList.add('private-class')","history","ancestor","attributes","added"),
            ("reversal", "bar.className='private-value';bar.className='private-class'","header","direct","attributes","changed"),
            ("after sample", "for(let i=0;i<100;i++)document.body.append(document.createComment(''));bar.className='private-value'",
             "header","direct","attributes","changed"),
        ):
            expanded(False,"regroup()",True,timed_scope(change))
            span_review(4)
            item = scope_entry()
            first = item["first"]
            mutation = first["mutation"]
            anchor = mutation["anchor"]
            assert anchor["role"]==role and anchor["relation"]==relation and anchor["connected"]
            assert mutation["branch"]==("attribute ancestor" if relation=="ancestor" else "region")
            assert mutation["type"]==kind and mutation["target"]["connected"]
            assert 0 < len(mutation["parents"]) <= 6
            assert mutation.get("change")==expected, (label,mutation)
            assert item["outcome"]["reason"]=="scope mutation" and item["outcome"]["attempts"]==0
            if label=="shared ancestor":
                assert {a["role"] for a in mutation["anchors"] if a["relation"]=="ancestor"} >= {
                    "navigation","composer","account","history"}
            if label=="header text":
                assert mutation["target"]["type"]=="text" and "attribute" not in mutation
            if label in ("child inserted","child removed"):
                key = "added" if label=="child inserted" else "removed"
                assert mutation[key]==1 and mutation[key+"Roots"][0]["tag"]=="other"
            if label=="unknown child":
                assert mutation["attribute"]==mutation["target"]["tag"]=="other"
                assert mutation["repeated"] and mutation["history"]=="unavailable" and mutation["reversal"] is None
            if label=="reversal":
                assert mutation["reversal"] and mutation["restored"] and mutation["repeated"] and mutation["writes"]==2
            if label=="after sample":
                assert mutation["index"]==100 and scope_report()["executionDiagnostics"]["completeness"]["structuralTruncations"]
            done("scope predicate · "+label)

        for partial in (False,True):
            for delay in (0,10,100):
                write = "bar.className='private-value'"
                change = "regroup();" + (f"setTimeout(()=>{{{write}}},{delay})" if delay else write)
                expanded(partial,change,True,setup_scope)
                assert check_totals()["reactions"]==4
                item = scope_entry()
                first, end = item["first"],item["outcome"]
                assert first["ms"]==(735 if partial else 768)+delay
                assert first["stage"]==("settling" if partial or delay==100 else "recognition")
                assert not first["headingConnected"] and first["quarantined"] and first["successor"]
                assert first["confirmed"] and first["inventory"] and not first["recovered"]
                assert end["decision"]=="rejected" and end["reason"]=="scope mutation"
                assert end["attempts"]>=1 and not end["stored"] and end["delayMs"]==0
                assert successor()["recovery"]["attempts"]==end["attempts"]
                done(f"scope conversion or quarantine · partial {partial}, delay {delay}")

        for label, change, branch in (
            ("replacement","link.replaceWith(link.cloneNode(true))","control removed"),
            ("move","link.parentElement.append(link)","control removed"),
            ("repeated access","box.contentEditable='false';box.contentEditable='true'","repeated scope attribute"),
            ("disabled","box.setAttribute('aria-disabled','true')","region"),
            ("account changed","panel.firstElementChild.href='/users/100000000000099'","region"),
            ("selection absent","link.removeAttribute('aria-current')","region"),
        ):
            expanded(False,"regroup()",True,timed_scope(change))
            assert page.evaluate("sent.at(-1).state==='ended'")
            retained = scope_report()["executionDiagnostics"]["retained"]
            assert "headingLosses" not in retained
            item = retained["scopeConflicts"][0]
            first = item["first"]
            mutation = first["mutation"]
            assert mutation["branch"]==branch and item["outcome"]["decision"]=="invalidated"
            if label in ("replacement","move"):
                anchor = mutation["anchor"]
                assert anchor["removed"] and anchor["moved"]==(label=="move")
                assert anchor["connected"]==(label=="move") and anchor["replaced"]==(label=="replacement")
                assert first["checks"]["navigation"]==("matched" if label=="move" else "conflicting")
                assert first["checks"]["peer"]=="matched"
            elif label=="account changed":
                assert first["checks"]["account"]=="conflicting" and first["checks"]["accountNode"]=="matched"
                assert mutation["category"]=="navigation" and mutation["change"]=="changed"
            elif label=="selection absent":
                assert first["checks"]["navigation"]=="absent" and first["checks"]["peer"]=="unavailable"
                assert mutation["category"]=="selection" and mutation["change"]=="removed"
            elif label=="disabled":
                assert first["checks"]["writable"]=="conflicting" and first["checks"]["scope"]=="unavailable"
                assert first["checks"]["account"]=="matched"
                assert any(s["role"]=="composer" and s["enabled"]==s["disabled"]=="conflicting" for s in first["checks"]["state"])
            else:
                assert mutation["restored"] and mutation["category"]=="access" and mutation["index"]==1
            done("scope stop before loss · "+label)

        for stage, change, source in (
            ("rebinding","setTimeout(()=>bar.className='private-value',350)","observer"),
            ("finalization","""const hit=document.elementFromPoint.bind(document);
                document.elementFromPoint=(x,y)=>{
                    if (!discordWiperActionInProgress() && !window.changed) {
                        window.changed=true;
                        bar.className='private-value';
                    }
                    return hit(x,y);
                }""","publication drain"),
            ("review","setTimeout(()=>bar.className='private-value',3200)","observer"),
            ("review","","start drain"),
            ("review","","retry drain"),
        ):
            expanded(False,"regroup();"+change,True,setup_scope)
            if not change:
                span_review(6)
                assert "scopeConflicts" not in scope_report()["executionDiagnostics"]["retained"]
                page.evaluate("""()=>{bar.className='private-value';bar.className='private-class';""" +
                    ("scan()" if source=="retry drain" else "session.command({cmd:'start',revision:sent.at(-1).revision})") + "}")
            if source=="retry drain":
                page.clock.run_for(4200)
            report = scope_report()
            if source=="retry drain":
                attempt, = report["previousAttempts"]
            else:
                assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='running')")
                attempt = report["executionDiagnostics"]
            retained = attempt["retained"]
            loss, = retained["headingLosses"]
            item, = [e for e in retained["scopeConflicts"] if e["row"]==loss["row"]]
            first, end = item["first"], item["outcome"]
            assert first["source"]==source and first["stage"]==end["stage"]==stage, (first,end)
            assert first["recovered"] and not first["quarantined"] and first["checks"]["bindings"]=="matched"
            assert end["decision"]=="invalidated" and not end["stored"]
            assert end["reason"]==("pending publication mutation" if stage=="finalization" else "scope mutation")
            assert loss["recovery"]["decision"]=="accepted" and loss["recovery"]["invalidated"]["reason"]==end["reason"]
            if not change:
                assert first["mutation"]["restored"]
            done(f"scope after recovery · {stage} · {source}")

        expanded(False,"regroup()",True,timed_scope("bar.className='private-value'"))
        retained = scope_entry()
        page.evaluate("""()=>{
            for(let i=0;i<3300;i++)session.command({cmd:'start',revision:-1});
            session.close();
        }""")
        assert scope_report()["executionDiagnostics"]["omitted"]>5719
        assert scope_entry()==retained
        page.evaluate("session=connect();scan()")
        page.clock.run_for(4200)
        previous, = scope_report()["previousAttempts"]
        assert previous["retained"]["scopeConflicts"][0]==retained
        assert previous["retained"]["close"]["reason"]=="review closed"
        done("first scope veto through eviction, close and retry")

        for cancel in (True,False):
            start(span=dict(setup=setup_scope))
            page.evaluate("bar.className='private-value'")
            page.evaluate("session.close()" if cancel else "window.dispatchEvent(new PopStateEvent('popstate'))")
            retained = scope_report()["executionDiagnostics"]["retained"]
            item = retained["scopeConflicts"][0]
            assert item["first"]["stage"]=="handoff" and item["first"]["headingConnected"]
            assert item["outcome"]["decision"]==("cancelled" if cancel else "invalidated")
            assert item["outcome"]["reason"]==("scan cancelled" if cancel else "navigation or visibility change")
            if not cancel:
                page.evaluate("history.pushState({},'',location.pathname+'/100000000000999')")
                assert page.evaluate("discordWiperDiagnostics.latest()===undefined")
            done(f"scope during handoff · cancellation {cancel}")

        # Separate preceding writes arrive after headingRecorder's removal snapshot.
        # Give the new group a real unselected Super Reaction and a selected
        # normal chip. Neither belongs to the initial inventory.
        glow = unselected(SUPER_CHIP).replace('class="burstGlow_fixture"',
                                               'class="burstGlow_fixture" aria-hidden="true"')
        normal = NORMAL_CHIP.replace("👀","👍").replace("eyes,","thumb,")
        before = """
            window.contentLeaf=older.querySelector('[id^=message-content-]');
            const style=document.createElement('style');
            style.textContent='.burstGlow_fixture {pointer-events:none}';
            document.head.append(style);
            older.querySelector('[role=group]').insertAdjacentHTML('afterbegin',`""" + glow + normal + """`);
            window.glowLeaf=older.querySelector('.burstGlow_fixture');
        """
        color = "contentLeaf.style.color='rgb(20, 40, 60)'"
        fade = "glowLeaf.style.opacity='0.4'"
        def painted(partial, mutation, record=True, setup=before):
            return expanded(partial,"regroup();setTimeout(()=>{"+mutation+"},10)",record,setup)

        def paint_counts(partial):
            counts = check_totals()
            assert (counts["loaded"],counts["recognized"],counts["reactions"],counts["messages"],
                    counts["held"],counts["admittedReactions"],counts["excludedReactions"]) == (
                10,6,6,6,3 if partial else 6,3 if partial else 0,0), counts
            assert page.evaluate("""list.children.length===12 && row.previousElementSibling===older &&
                !sent.at(-1).targets.some(t=>[older,extra].some(el=>el.id.endsWith(t.id))) &&
                sent.at(-1).targets.filter(t=>row.id.endsWith(t.id)&&t.held).length===2""")
            return counts

        for partial in (False,True):
            for mutation,area in ((color,"content"),(fade,"reaction")):
                painted(partial,mutation)
                entry = successor()
                assert entry["recovery"]["decision"]=="accepted", entry.get("preceding")
                counts = paint_counts(partial)
                decision = entry["preceding"]["first"]
                assert entry["writes"]["preceding"]==1 and entry["ms"]+10==decision["ms"]
                assert decision["stage"]==("settling" if partial else "recognition")
                assert decision["area"]==area and decision["attribute"]=="presentation"
                assert decision["type"]=="attributes" and decision["kind"]=="style"
                assert decision["tag"]=="div" and 1<=len(decision["ancestors"])<=5
                assert decision["decision"]=="paint only" and decision["stabilization"]=="restarted"
                assert decision["scope"]==decision["inventory"]==decision["successor"]=="matched"
                assert decision["affected"]=="no" and decision["connected"] and decision["headConnected"]
                assert entry["recovery"]["monitored"] and entry["recovery"]["held"]
                initial = page.evaluate("[sent.at(-1).targets,requests]")
                # A timer animates the unrelated glow with no pointer input.
                page.evaluate("""setTimeout(()=>glowLeaf.style.opacity='0.6',10);
                    setTimeout(()=>glowLeaf.style.opacity='0.8',35)""")
                page.clock.run_for(80)
                assert paint_counts(partial)==counts
                summary = successor()["preceding"]
                assert summary["deliveries"]==3 and "firstRejected" not in summary
                assert summary["firstReview"]["stage"]=="review"
                assert summary["firstReview"]["stabilization"]=="preserved"
                assert summary["firstReview"]["reason"]=="reaction glow"
                assert not painted(partial,mutation,False)
                assert paint_counts(partial)==counts and initial==page.evaluate("[sent.at(-1).targets,requests]")
                page.evaluate("glowLeaf.style.opacity='0.6'")
                assert paint_counts(partial)==counts and not page.evaluate("discordWiperDiagnostics.latest()")
                done(f"preceding {area} paint through discovery and review · partial {partial}")

        # Exercise prior accepted evidence, then retain the first refusal
        # separately from both the success and rolling review events.
        painted(False,color)
        paint_counts(False)
        page.evaluate("""()=>{
            for(let i=0;i<240;i++)session.command({cmd:'start',revision:-1});
            const avatar=older.querySelector('.avatar_fixture'), src=avatar.src;
            avatar.src='/assets/media.svg';avatar.src=src;
            session.command({cmd:'start',ack:true,typed:'DELETE',revision:sent.at(-1).revision,
                keys:sent.at(-1).targets.filter(t=>!t.held).map(t=>t.key)});
        }""")
        assert page.evaluate("""()=>{const a=discordWiperDiagnostics.latest().executionDiagnostics;
            return a.omitted>0 && !a.events.some(e=>e.type==='peer reactions quarantined') &&
                sent.at(-1).state==='ended' && !sent.some(m=>m.state==='running')}""")
        entry = successor()
        rejected = entry["preceding"]["firstRejected"]
        assert entry["preceding"]["first"]["decision"]=="paint only"
        assert rejected["area"]=="avatar" and rejected["attribute"]=="identity" and rejected["repeated"]
        assert rejected["reverted"]=="observed" and rejected["decision"]=="rejected"
        assert entry["recovery"]["invalidated"] and not entry["recovery"]["monitored"]
        done("preceding reversal pending at Start survives eviction")

        painted(True,fade)
        paint_counts(True)
        page.evaluate("""()=>{window.art=row.querySelector('[aria-pressed] img');
            art.classList.add('hideEmoji_fixture');glowLeaf.style.opacity='0.7'}""")
        assert page.evaluate("sent.at(-1).suspended")
        page.evaluate("glowLeaf.style.opacity='0.8'")
        assert page.evaluate("sent.at(-1).suspended")
        page.evaluate("art.classList.remove('hideEmoji_fixture')")
        page.clock.run_for(250)
        assert page.evaluate("""sent.at(-1).state==='review' && !sent.at(-1).suspended &&
            sent.at(-1).counts.held===3 && sent.at(-1).counts.admittedReactions===3""")
        assert successor()["recovery"]["monitored"]
        done("spontaneous predecessor glow coexists with monitored artwork verification")

        # Repeated deliveries can restart the clean pair but cannot extend it.
        expanded(False,"""regroup();
            let n=0;
            const timer=setInterval(()=>{
                glowLeaf.style.opacity=++n%2?'0.3':'0.8';
                if(n===30)clearInterval(timer);
            },25)""",True,before)
        span_review(4)
        entry = successor()
        assert entry["recovery"]["failure"]=="stabilization expired"
        assert entry["preceding"]["deliveries"]>2 and not entry["recovery"]["monitored"]
        done("continuous unrelated glow cannot extend stabilization")

        for label,mutation,area in (
            ("author account","older.firstElementChild.dataset.authorId='other'","wrapper"),
            ("avatar source","older.querySelector('.avatar_fixture').src=extra.querySelector('img').src","avatar"),
            ("avatar replacement","const a=older.querySelector('.avatar_fixture');a.replaceWith(a.cloneNode())","avatar"),
            ("username reference","older.querySelector('h3').setAttribute('aria-labelledby','missing')","heading"),
            ("username identity","older.querySelector('[id^=message-username-]').id+='0'","username"),
            ("competing heading","const h=older.querySelector('h3');h.after(h.cloneNode(true))","other"),
            ("group class","older.firstElementChild.classList.remove('groupStart_fixture')","wrapper"),
            ("boundary","older.setAttribute('role','separator')","row"),
            ("wrapper replacement","const w=older.firstElementChild;w.replaceWith(w.cloneNode(true))","row"),
            ("timestamp","older.querySelector('time').dateTime='2025-02-03T00:00:00Z'","timestamp"),
            ("hidden header","older.querySelector('h3').hidden=true","heading"),
            ("disabled author","older.querySelector('.username_fixture').ariaDisabled='true'","username"),
            ("obstruction","contentLeaf.style.cssText='position:fixed;inset:0;z-index:1000'","content"),
            ("opacity on content","contentLeaf.style.opacity='0.4'","content"),
            ("unsupported glow style","glowLeaf.style.pointerEvents='auto'","reaction"),
            ("unknown attribute","contentLeaf.setAttribute('private-attribute','private-value')","content"),
            ("ambiguous insertion","contentLeaf.append(document.createElement('private-tag'))","content"),
            ("selection","older.querySelector('[aria-pressed]').ariaPressed='true'","reaction"),
            ("control art","older.querySelector('[aria-pressed] img').style.opacity='0.4'","reaction"),
            ("reactive class","glowLeaf.classList.add('hideEmoji_fixture')","reaction"),
            ("CSS reset","contentLeaf.style.display='none';contentLeaf.removeAttribute('style')","content"),
            ("style reversal","contentLeaf.setAttribute('style','display:none');contentLeaf.removeAttribute('style')","content"),
            ("intermediate conflict","glowLeaf.style.visibility='hidden';glowLeaf.style.cssText='opacity:0.4'","reaction"),
            ("detached subtree","const p=glowLeaf.parentElement;glowLeaf.remove();glowLeaf.id=row.id;p.append(glowLeaf)","reaction"),
            ("detached reversal","const p=glowLeaf.parentElement;glowLeaf.remove();glowLeaf.hidden=true;glowLeaf.hidden=false;p.append(glowLeaf)","reaction"),
            ("mixed delivery",color+";older.querySelector('h3').hidden=true","heading"),
            ("original ownership",fade+";row.querySelector('.reaction_fixture').classList.remove('reactionMe_fixture')","reaction"),
            ("original identity",color+";row.querySelector('[aria-pressed] img').alt='other'","content"),
            ("original selection",fade+";row.querySelector('[aria-pressed]').ariaPressed='false'","reaction"),
            ("original movement",color+";row.querySelector('[role=group]').append(row.querySelector('.reaction_fixture'))","content"),
            ("membership",color+";row.before(document.createElement('hr'))","content"),
            ("scope collision",fade+";const copy=row.cloneNode(true);list.append(copy);copy.remove()","reaction"),
            ("timestamp collision",color+";const n=document.createElement('div');document.body.append(n);"
             "n.id=older.querySelector('time').id;n.removeAttribute('id')","content"),
            ("content collision",color+";const n=contentLeaf.cloneNode();document.body.append(n);n.remove()","content"),
            ("strip collision",fade+";const n=older.querySelector('[id^=message-reactions-]').cloneNode();"
             "document.body.append(n);n.remove()","reaction"),
        ):
            painted(False,mutation)
            if label=="detached subtree":
                assert page.evaluate("""sent.at(-1).state==='ended' && sent.at(-1).note.includes('identity') &&
                    !sent.some(m=>m.state==='review')""")
            else:
                span_review(4)
            entry = successor()
            rejected = entry["preceding"]["firstRejected"]
            assert rejected["area"]==area and rejected["decision"]=="rejected", (label,rejected)
            assert entry["recovery"]["failure"]==rejected["reason"] and not entry["recovery"]["monitored"]
            assert "private-attribute" not in str(entry) and "private-value" not in str(entry)
            if label=="style reversal":
                assert rejected["repeated"] and rejected["reverted"]=="observed"
            done("preceding evidence rejects " + label)

        painted(False,"for(let i=0;i<75;i++)extra.title=String(i);glowLeaf.style.display='none'")
        span_review(4)
        attempt = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics")
        entry, = attempt["retained"]["headingLosses"]
        assert attempt["completeness"]["structuralTruncations"]
        assert entry["preceding"]["firstRejected"]["area"]=="reaction"
        assert not painted(False,"glowLeaf.style.display='none'",False)
        span_review(4)
        done("preceding conflict beyond the recording sample and unrecorded rejection")

        painted(False,fade,setup=before+"glowLeaf.removeAttribute('aria-hidden');")
        span_review(4)
        assert successor()["recovery"]["failure"]=="unverified paint target"
        done("unmarked glow cannot establish a paint exception")

        expanded(False,"regroup();"+color,True,before)
        span_review(4)
        assert successor()["preceding"]["firstRejected"]["reason"]=="concurrent evidence write"
        done("no paint exception before a verified predecessor baseline")

        for label,action in (
            ("navigation","window.dispatchEvent(new Event('popstate'))"),
            ("account",f"document.querySelector('aside a').href='/users/{PEER}'"),
            ("permission","document.querySelector('[contenteditable]').contentEditable='false'"),
            ("cancel","session.close()"),
        ):
            painted(False,color+";setTimeout(()=>{"+action+"},10)")
            assert not page.evaluate("sent.some(m=>m.state==='review'||m.state==='running')")
            entry = successor()
            assert entry["preceding"]["first"]["decision"]=="paint only"
            assert entry["recovery"]["decision"]=="rejected" and entry["final"]["stage"]=="interrupted"
            done("accepted paint does not outlive " + label)

        launch_span(setup=before,change="""regroup();
            const hit=document.elementFromPoint.bind(document);
            document.elementFromPoint=(x,y)=>{
                if (!discordWiperActionInProgress() && !window.changed) {
                    window.changed=true;
                    glowLeaf.style.display='none';
                }
                return hit(x,y);
            }""")
        assert page.evaluate("changed && sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')")
        pending = successor()["preceding"]["firstRejected"]
        assert pending["stage"]=="finalization" and pending["reason"]=="pending publication mutation"
        done("preceding mutation pending before publication fails closed")
        for changed in (False,True):
            launch_span(date="2026-11-11",setup="""
                stamp.dateTime='2026-11-11T23:59:59.999Z';
                older.querySelector('time').dateTime='2026-11-10T22:00:00Z';
            """, change="regroup()" + (";wrapper.querySelector('time').dateTime='2026-11-12T00:00:00Z'" if changed else ""))
            span_review(4 if changed else 6)
            assert successor()["final"]["timestamp"]["dateEligible"]!=changed
            done(f"original inclusive date through regrouping · next day {changed}")

        launch_span(change="regroup()", setup="""
            const promoteAll=promote;
            window.promote=()=>{
                promoteAll();
                const c=row.querySelectorAll('[aria-pressed]')[1];
                c.ariaPressed='false';c.parentElement.classList.remove('reactionMe_fixture');
                c.ariaLabel=c.ariaLabel.replace('remove your reaction','react');
            };
        """)
        # Material writes during promotion cannot establish an original inventory.
        assert successor()["recovery"]["decision"]=="rejected"
        assert not page.evaluate("sent.at(-1).targets.some(t=>row.id.endsWith(t.id))")
        done("inconsistent promotion cannot add an unselected sibling")

        launch_span(change="regroup()",setup="""
            const prepend=Element.prototype.prepend;
            row.querySelector('[role=group]').prepend=function(...items){
                const c=items[1].querySelector('[aria-pressed]');
                c.ariaPressed='false';c.parentElement.classList.remove('reactionMe_fixture');
                c.ariaLabel=c.ariaLabel.replace('remove your reaction','react');
                prepend.apply(this,items);
            };
        """)
        span_review(5)
        assert successor()["recovery"]["decision"]=="accepted"
        assert check_totals()["recognized"]==5
        assert not page.evaluate("sent.at(-1).targets.some(t=>row.id.endsWith(t.id)&&t.emoji==='👍')")
        done("complete original inventory includes an unselected sibling without promoting it")

        # Keep a real image request pending behind the offline interceptor.
        for outcome in ("loaded", "pending", "broken", "loading paint"):
            delayed = []
            url = f"https://cdn.discordapp.com/avatars/{PEER}/bbbb.png"
            page.route(url, lambda route: delayed.append(route))
            change = "regroup()"
            if outcome=="loading paint":
                change += ";setTimeout(()=>{"+color+"},10)"
            start(span=dict(change=change, setup=(before if outcome=="loading paint" else "")+f"""
                const previous=older.querySelector('.avatar_fixture');
                window.picture=document.createElement('img');
                picture.className=previous.className;
                picture.width=picture.height=16;
                picture.src='{url}';
                previous.replaceWith(picture);
            """))
            page.clock.run_for(245)
            focus()
            page.clock.run_for(625)
            assert delayed and page.evaluate("picture.isConnected && !picture.complete && !heading.isConnected")
            loads = outcome in ("loaded","loading paint")
            if loads:
                delayed[0].fulfill(body='<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>',
                                   content_type="image/svg+xml")
                page.evaluate("picture.decode()")
            elif outcome=="broken":
                delayed[0].abort()
                page.evaluate("picture.decode().catch(()=>{})")
            page.clock.run_for(4000)
            if outcome=="pending":
                delayed[0].abort()
            page.unroute(url)
            entry = successor()
            result = entry["recovery"]
            assert (result["decision"]=="accepted")==loads, (result,entry["removal"]["group"])
            span_review(6 if loads else 4)
            if outcome=="loading paint":
                first = entry["preceding"]["first"]
                assert first["decision"]=="paint only" and first["successor"]=="avatar pending"
            assert result["waiting"] and result["attempts"]>=2, result
            if loads:
                assert result["decision"]=="accepted" and result["monitored"] and result["held"]
            else:
                assert result["failure"]==("stabilization expired" if outcome=="pending" else "preceding peer evidence")
            done("successor avatar · " + outcome)

        for label, mutation in (
            ("duplicate username", "h.append(h.firstElementChild.cloneNode(true))"),
            ("competing avatar", "h.before(extra.querySelector('img').cloneNode())"),
            ("separator on head", "older.setAttribute('role','separator')"),
            ("ambiguous time", "time.after(document.createElement('time'))"),
            ("malformed time", "time.dateTime='2026-11-11'"),
            ("edited marker", "time.parentElement.className='edited_fixture'"),
            ("changed time", "time.dateTime='2026-11-12T00:00:00Z'"),
            ("reverted time", "const old=time.dateTime;time.dateTime='bad';time.dateTime=old"),
            ("reverted author", "const a=h.querySelector('[role=button]');a.textContent='other';a.textContent='Same name'"),
            ("repeated grouping", "wrapper.classList.add('groupStart_fixture');wrapper.classList.remove('groupStart_fixture')"),
            ("control order", "strip.prepend(c[1].parentElement.parentElement)"),
            ("control placement", "strip.append(c[0].parentElement)"),
            ("missing control", "c[1].remove()"),
            ("reverted ownership", "const g=c[0].parentElement;g.classList.remove('reactionMe_fixture');g.classList.add('reactionMe_fixture')"),
            ("reverted label", "const s=c[0].ariaLabel;c[0].ariaLabel=s.replace('1 reaction','2 reactions');c[0].ariaLabel=s"),
            ("reverted disabled", "c[0].ariaDisabled='true';c[0].ariaDisabled='false'"),
            ("temporary artwork", "const i=c[0].querySelector('img');i.classList.add('hideEmoji_fixture');i.classList.remove('hideEmoji_fixture')"),
            ("detached control", "const p=c[0].parentElement;c[0].remove();c[0].ariaPressed='false';c[0].ariaPressed='true';p.append(c[0])"),
            ("temporary duplicate", "const copy=row.cloneNode(true);list.append(copy);copy.remove()"),
            ("id collision", "const n=document.createElement('div');document.body.append(n);n.id=row.id;n.id=''"),
            ("reverted successor id", "const s=older.id;older.id+='1';older.id=s"),
            ("after diagnostic limit", "for(let i=0;i<75;i++)extra.title=String(i);c[0].classList.add('other');c[0].classList.remove('other')"),
        ):
            change = """regroup();
                const strip=row.querySelector('[role=group]'), c=strip.querySelectorAll('[aria-pressed]'),
                    h=older.querySelector('h3'), time=wrapper.querySelector('time');
            """ + mutation
            expanded(False,change)
            if label in ("competing avatar","reverted time","reverted disabled","detached control"):
                assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')"), label
                expected = "Conflicting account" if label=="competing avatar" else "Author or date evidence"
                assert expected in page.evaluate("sent.at(-1).note")
            else:
                span_review(4)
            attempt = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics")
            entry, = attempt["retained"]["headingLosses"]
            assert entry["recovery"]["decision"]=="rejected" and entry["recovery"]["failure"], label
            if label=="after diagnostic limit":
                assert attempt["completeness"]["structuralTruncations"] and entry["recovery"]["conflict"]
                assert not expanded(False,change,False)
                span_review(4)
            done("regrouping rejects same delivery · " + label)

        for label, change in (
            ("prior control conflict", """const promoteAll=promote; window.promote=()=>{
                promoteAll();setTimeout(()=>{const c=row.querySelector('[aria-pressed]');
                c.classList.add('other');c.classList.remove('other')},100)}"""),
            ("missing insertion record", """const promoteAll=promote; window.promote=()=>{
                promoteAll();setTimeout(()=>list.prepend(older),150)};
                window.late=()=>{list.prepend(extra);convert()}"""),
        ):
            launch_span(change="regroup()",setup=change)
            span_review(4)
            result = successor()["recovery"]
            assert result["decision"]=="rejected"
            assert result["failure"]==("missing transition record" if label=="missing insertion record"
                                       else "prior evidence mutation"), result
            done("regrouping requires continuous evidence · " + label)

        # Queue real writes during the final hit test, after the last ordinary
        # observer callback but before the first review can reach the panel.
        launch_span(change="""regroup();
            const hit=document.elementFromPoint.bind(document);
            document.elementFromPoint=(x,y)=>{
                if (!discordWiperActionInProgress() && !window.changed) {
                    window.changed=true;
                    const t=wrapper.querySelector('time'), saved=t.dateTime;
                    t.dateTime='2024-01-01T00:00:00Z';t.dateTime=saved;
                }
                return hit(x,y);
            }""")
        assert page.evaluate("changed && sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')")
        assert successor()["recovery"]["invalidated"]["reason"]=="pending publication mutation"
        done("pending timestamp reversal immediately before review publication")

        launch_span(change="""regroup();
            const middle=row.cloneNode(true);
            middle.innerHTML=middle.innerHTML.replaceAll(row.id.split('-').at(-1),'100000000000090');
            middle.id=middle.id.replace(row.id.split('-').at(-1),'100000000000090');
            row.before(middle)""")
        span_review(4)
        entry = successor()
        assert entry["final"]["group"]["continuation"] and entry["final"]["group"]["intervening"]==1
        assert entry["recovery"]["failure"]=="continuation ancestry"
        done("valid continuation through an intervening group member stays excluded")

        for label, mutation in (
            ("avatar", "older.querySelector('.avatar_fixture').remove()"),
            ("timestamp", "wrapper.querySelector('time').remove()"),
            ("author text", "older.querySelector('.username_fixture').textContent='other'"),
            ("boundary", "row.before(document.createElement('hr'))"),
            ("selection reversal", "const c=row.querySelector('[aria-pressed]');c.ariaPressed='false';c.ariaPressed='true'"),
            ("replacement strip", "const s=row.querySelector('[role=group]');s.replaceWith(s.cloneNode(true))"),
            ("access", "document.querySelector('[contenteditable]').contentEditable='false'"),
        ):
            expanded(False,"regroup()")
            span_review(6)
            page.evaluate("""()=>{
                const review=sent.at(-1);
                const command={cmd:'start',ack:true,typed:'DELETE',revision:review.revision,
                    keys:review.targets.filter(t=>!t.held).map(t=>t.key)};
            """ + mutation + """;session.command(command);
                session.command(command);session.command({cmd:'resume'});
            }""")
            assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='running')")
            result = successor()["recovery"]
            assert result["decision"]=="accepted" and result["invalidated"] and not result["monitored"]
            done("regrouped evidence drained before Start · " + label)

        expanded(True,"regroup()")
        page.evaluate("""()=>{
            const review=sent.at(-1);
            window.stale={cmd:'start',ack:true,typed:'DELETE',revision:review.revision,
                keys:review.targets.filter(t=>!t.held).map(t=>t.key)};
            window.art=row.querySelector('[aria-pressed] img');
            art.classList.add('hideEmoji_fixture');
        }""")
        assert page.evaluate("sent.at(-1).suspended")
        page.evaluate("session.command(stale);art.classList.remove('hideEmoji_fixture')")
        page.clock.run_for(250)
        page.evaluate("session.command(stale)")
        counts = page.evaluate("sent.at(-1).counts")
        attempt = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics")
        latest = [e for e in attempt["events"] if e["type"]=="review updated"][-1]
        assert {k:latest[k] for k in counts}==counts==attempt["review"]
        assert counts["held"]==3 and counts["admittedReactions"]==3 and not counts["suspended"]
        assert successor()["recovery"]["monitored"]
        assert page.evaluate("sent.at(-1).state==='review' && !sent.some(m=>m.state==='running')")
        done("spontaneous animation and stale consent after regrouping")

        launch_span(change="regroup();setTimeout(()=>older.querySelector('h3').remove(),500)")
        assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')")
        assert successor()["recovery"]["invalidated"]
        done("lost successor during preparation cannot reach review")

        for label, change, field, expected in (
            ("missing head", "older.remove()", "group.resolution", "absent"),
            ("missing reference", "wrapper.removeAttribute('aria-labelledby')", "group.usernameReference", "absent"),
            ("same name, other account", "older.querySelector('.avatar_fixture').src=extra.querySelector('img').src",
             "group.author", "conflicting"),
            ("no avatar", "older.querySelector('.avatar_fixture').remove()", "group.avatarNode", "absent"),
            ("boundary", "row.before(document.createElement('hr'))", "group.boundary", "conflicting"),
            ("changed date", "time.dateTime='2024-01-01T00:00:00Z'", "timestamp.value", "conflicting"),
            ("duplicate date", "time.after(time.cloneNode(true))", "timestamp.unique", "conflicting"),
            ("lost date", "time.remove()", "timestamp.source", "absent"),
            ("ownership", "c.parentElement.classList.remove('reactionMe_fixture')", "ownership", "conflicting"),
            ("selection", "c.ariaPressed='false'", "selection", "conflicting"),
            ("identity", """const img=c.querySelector('img');img.alt=img.dataset.name='💙';
                c.ariaLabel=c.ariaLabel.replace('eyes','heart')""", "identity", "conflicting"),
            ("variant", "c.ariaLabel=c.ariaLabel.replaceAll('reaction','super reaction')", "variant", "conflicting"),
            ("binding", "c.replaceWith(c.cloneNode(true))", "connected", False),
            ("added control", "c.parentElement.after(c.parentElement.cloneNode(true))", "reactions.controls", 3),
            ("selection reversal", "c.ariaPressed='false';c.ariaPressed='true'", "selection", "matched"),
            ("wrapper replacement", "wrapper.replaceWith(wrapper.cloneNode(true))", "originalWrapper", "conflicting"),
            ("duplicate row", "row.after(row.cloneNode(true))", "rowUnique", "conflicting"),
            ("message identity", "row.id+='0'", "originalRow", "conflicting"),
            ("unloaded row", "row.remove()", "rowConnected", False),
            ("navigation", "window.dispatchEvent(new Event('popstate'))", "stage", "interrupted"),
            ("account", f"document.querySelector('aside a').href='/users/{PEER}'", "scope", "unavailable"),
            ("cancel", "session.close()", "stage", "interrupted"),
        ):
            change = """regroup();setTimeout(()=>{
                const c=row.querySelector('[aria-pressed]'), time=wrapper.querySelector('time');
            """ + change + "},10)"
            expanded(False,change)
            entry = successor()
            final = entry["final"]
            assert entry["removal"]["reactions"]["bindings"]=="matched" and not final["originalBindingIntact"]
            assert entry["recovery"]["decision"]=="rejected" and entry["recovery"]["failure"], label
            if field in ("ownership","selection","identity","variant","connected"):
                result = final["reactions"]["comparisons"][0][field]
                assert entry["writes"]["strip"]
            else:
                result = final
                for key in field.split("."):
                    result = result[key]
            assert result==expected, (label,result)
            if label=="selection reversal":
                assert entry["writes"]["repeated"]["kind"]=="aria-pressed"
            interrupted = label in ("duplicate row","message identity","unloaded row","navigation","account","cancel")
            assert (final["stage"]=="interrupted")==interrupted, label
            if interrupted:
                assert not page.evaluate("sent.some(m=>m.state==='review')")
            else:
                span_review(4)
            done("retired peer evidence · " + label)

        expanded(False,"""heading.remove();setTimeout(()=>{regroup();
            wrapper.firstElementChild.append(document.createElement('private-tag'))},85)""")
        entry = successor()
        assert entry["removal"]["timestamp"]["source"]=="absent"
        assert entry["final"]["group"]["continuation"]
        assert entry["added"][-1]["tag"]=="other" and not entry["added"][-1]["atRemoval"]
        span_review(4)
        done("late continuation cannot replace the first removal finding")

        launch_span(setup="list.prepend(older)", change="""
            const time=stamp.parentElement.parentElement.cloneNode(true);
            wrapper.firstElementChild.replaceChildren(time);
            wrapper.classList.remove('groupStart_fixture');
            wrapper.setAttribute('aria-labelledby',wrapper.getAttribute('aria-labelledby').replace(
                row.id.split('-').at(-1),older.id.split('-').at(-1)));
        """)
        span_review(4,11)
        group = successor()["final"]["group"]
        assert group["initiallyLoaded"] and group["continuation"]
        done("originally loaded preceding group remains outside the retired binding")

        expanded(False,"""regroup();
            for(let i=0;i<20;i++)wrapper.firstElementChild.append(document.createElement('private-tag'))""")
        attempt = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics")
        entry, = attempt["retained"]["headingLosses"]
        assert len(entry["added"])==4 and "private-tag" not in str(entry)
        assert attempt["completeness"]["structuralTruncations"] and entry["final"]["group"]["continuation"]
        span_review(4)
        done("bounded additions retain final outcome")

        # Start already animating, or scan again in the same loaded document.
        for delay, retry in ((972, True), (900, False), (950, False), (970, False),
                             (980, False), (995, False), (1000, False), (1005, False)):
            start(focused=True, span=dict(preloaded=True, offset=1650, setup="""
                window.art=peers[2].querySelector('.reaction_fixture img');
            """ + ("" if retry else "art.classList.add('hideEmoji_fixture')")))
            if retry:
                assert check_totals()["reactions"] == 6
                page.evaluate("art.classList.add('hideEmoji_fixture');scan()")
            page.clock.run_for(delay)
            page.evaluate("art.classList.remove('hideEmoji_fixture')")
            page.clock.run_for(2000)
            counts = check_totals()
            stable = delay < 1000
            assert counts["documentScan"] == 1 + retry and counts["loaded"] == 12
            assert counts["admittedReactions"] == 3 and counts["held"] == (3 if stable else 0), counts
            assert counts["reactions"] == (6 if stable else 3)
            events = timeline()
            if stable:
                observed, = [e for e in events if e["type"] == "interactive reactions observed"]
                first = next(e for e in events if e["type"] == "reaction eligible" and e["executionHeld"])
                assert 50 <= observed["ms"] - first["ms"] <= 60
            else:
                assert not any(e["type"] == "interactive reactions observed" for e in events)
            assert not any(e["type"] == "recognition positioning requested" for e in events)
            sample = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.rows.find(r=>r.stability)")
            stability = sample["stability"]
            if stable:
                assert stability["last"]["matched"] and stability["last"]["separationMs"] >= 50
                if delay >= 950:
                    assert stability["last"]["late"] and stability["last"]["reserveEligible"]
            else:
                assert sample["stabilizationFailure"] and not stability["matched"]
            done(f"clean at {delay} ms · rescan {retry}")

        # Eight animated hosts. After one full timeout the second has
        # only 20 ms of spare time left before the six later reservations.
        start(focused=True, span=dict(preloaded=True, offset=1650, setup="""
            for (let i=0;i<5;i++) {
                const source=peers[1];
                const id=source.id.split('-').at(-1);
                list.insertAdjacentHTML('beforeend',source.outerHTML.replaceAll(id,String(BigInt(id)+20n+BigInt(i))));
                peers.push(list.lastElementChild);
            }
            window.positioned=()=>requests.push(port.scrollTop);
            window.arts=peers.map(p=>p.querySelector('.reaction_fixture img'));
            arts.forEach(el=>el.classList.add('hideEmoji_fixture'));
        """))
        page.clock.run_for(1980)
        page.evaluate("arts.slice(1).forEach(el=>el.classList.remove('hideEmoji_fixture'))")
        page.clock.run_for(6500)
        counts = check_totals()
        assert counts["dynamic"]["visited"] == 8 and counts["dynamic"]["rows"] == 6
        assert counts["held"] == 8 and counts["excludedReactions"] == 1, counts
        timeouts = [e for e in timeline() if e["type"] == "viewport visit timed out"]
        assert len(timeouts) == 2 and timeouts[1]["ms"] == 2000 and not timeouts[1]["reasons"]
        done("no stabilization allowance at the next host's reservation")

        for action in ("session.close()", "art.classList.add('hideEmoji_fixture')",
                       "(()=>{const group=art.closest('.reaction_fixture');return readyReplace(group.parentElement)})()"):
            start(focused=True, span=dict(preloaded=True, offset=1650, setup="""
                window.art=peers[2].querySelector('.reaction_fixture img');
                art.classList.add('hideEmoji_fixture')"""))
            page.clock.run_for(995)
            page.evaluate("art.classList.remove('hideEmoji_fixture')")
            page.clock.run_for(20)
            page.evaluate(action)
            page.clock.run_for(10)
            page.evaluate("art.classList.remove('hideEmoji_fixture')")
            page.clock.run_for(1500)
            if action == "session.close()":
                assert page.evaluate("sent.every(m=>m.state==='scanning')")
            else:
                assert check_totals()["excludedReactions"] == 3
            assert not any(e["type"] == "inspection pin created" for e in timeline())
            done("interrupted late verification · " + action)

        # The first promotion arrives at 30 ms. Step past its observer
        # delivery, then animate before another reading could qualify.
        def provisional(record):
            start(record=record, focused=True, span=dict(change=""))
            page.clock.run_for(40)
            page.evaluate("""() => {
                window.chip=row.querySelector('[aria-pressed]');
                window.art=chip.querySelector('img');
            }""")
            if record:
                events = timeline()
                eligible = [e for e in events if e["type"]=="reaction eligible"]
                assert len(eligible)==6 and all(e["executionHeld"] for e in eligible)
                assert not any(e["type"]=="interactive reactions observed" for e in events)
            page.evaluate("art.classList.add('hideEmoji_fixture')")

        for transitions,recovered in (((90,),True), ((90,110,190),True), ((),False), ((980,),True),
                                      ((980,990),False), ((980,990,995),True)):
            outcomes = []
            for record in (False,True):
                provisional(record)
                elapsed = 40
                for at in transitions:
                    page.clock.run_for(at-elapsed)
                    page.evaluate("art.classList.toggle('hideEmoji_fixture')")
                    elapsed = at
                page.clock.run_for(4200-elapsed)
                retained = 6 if recovered else 4
                review = span_review(retained)
                counts = check_totals()
                assert counts["recognized"]==6 and counts["excludedReactions"]==6-retained
                assert counts["held"]==retained and counts["admitted"]==6
                assert counts["incompleteReactionRows"]==int(not recovered)
                assert counts["dynamic"]==dict(initialRows=3,visited=3,rows=3 if recovered else 2,
                                                selectedNormal=retained,selectedSuper=0)
                outcomes.append((counts,review["targets"],page.evaluate("requests")))
                events = timeline()
                if record:
                    first = next(e for e in events if e["type"]=="reaction eligible")
                    observed = [e for e in events if e["type"]=="interactive reactions observed" and e["row"]==first["row"]]
                    if recovered:
                        assert len(observed)==1 and observed[0]["ms"]-first["ms"]>=transitions[-1]-30+50
                    else:
                        timeout, = [e for e in events if e["type"]=="viewport visit timed out"]
                        assert timeout["row"]==first["row"] and timeout["budgetMs"]==1000
                        assert not observed and not any(e["type"]=="inspection pin created" and
                            e["row"]==first["row"] for e in events)
                        assert any("animating" in key for key in counts["reactionExclusions"])
                else:
                    assert events is None
                done(f"animation after one clean reading · transitions {transitions}, recording {record}")
            assert outcomes[0]==outcomes[1]

        # Three exact controls were interactive before the focus handoff.
        # The two on the promoted row must time out without touching them.
        for record in (False,True):
            start(record=record,moving=True)
            page.evaluate("port.scrollTop=840;promote()")
            page.clock.run_for(10)
            page.evaluate("row.querySelector('.reaction_fixture img').classList.add('hideEmoji_fixture')")
            focus()
            page.clock.run_for(3000)
            counts = check_totals()
            assert counts["recognized"]==6 and counts["excludedReactions"]==2
            assert counts["held"]==1 and counts["admittedReactions"]==3 and counts["admitted"]==9
            assert counts["incompleteReactionRows"]==1 and counts["dynamic"]["selectedNormal"]==1
            targets = page.evaluate("sent.at(-1).targets.filter(t=>t.kind==='reaction')")
            assert [(t["id"],t["held"]) for t in targets]==[(OTHER,False)]*3+[("100000000000100",True)]
            timeline()
            done(f"persistent handoff animation preserves initial bindings · recording {record}")

        for record in (False,True):
            provisional(record)
            page.evaluate("session.close()")
            page.clock.run_for(1100)
            assert page.evaluate("!sent.some(m=>m.state==='review'||m.state==='ended')")
            if record:
                cancelled, = [e for e in timeline() if e["type"]=="scan cancelled"]
                assert cancelled["stage"]=="recognition" and cancelled["held"]==6
            page.evaluate("art.classList.remove('hideEmoji_fixture');session=connect();scan()")
            page.clock.run_for(4000)
            span_review(6)
            counts = check_totals()
            assert counts["documentScan"]==2 and counts["held"]==6 and not any(counts["dynamic"].values())
            timeline()
            done(f"provisional holds survive cancellation and reopening · recording {record}")

        for label,change in (
            ("selection","chip.ariaPressed='false'"),
            ("selection reversal","chip.ariaPressed='false';chip.ariaPressed='true'"),
            ("ownership","chip.parentElement.classList.remove('reactionMe_fixture')"),
            ("label","chip.ariaLabel='eyes, 1 reaction, press to react'"),
            ("art identity","art.alt='👍'"),
            ("art replacement","const img=art.cloneNode();img.alt='👍';art.replaceWith(img)"),
            ("sibling","row.querySelectorAll('[aria-pressed]')[1].ariaPressed='false'"),
            ("duplicate","chip.parentElement.after(chip.parentElement.cloneNode(true))"),
            ("author",f"avatar.src=avatar.src.replace('{PEER}','{ACCOUNT}')"),
            ("row replacement","row.replaceWith(row.cloneNode(true))"),
            ("permission","document.querySelector('[contenteditable]').contentEditable='false'"),
            ("account",f"document.querySelector('aside a').href='/users/{PEER}'"),
            ("navigation","window.dispatchEvent(new Event('popstate'))"),
        ):
            provisional(True)
            assert page.evaluate("sent.at(-1).state==='scanning'")
            page.evaluate("() => {"+change+"}")
            assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')"), label
            assert any(e["type"]=="review invalidated" for e in timeline())
            done("provisional animation cannot hide " + label)

        for offset in (None,1970):
            start(focused=True,span=dict(change="",offset=offset),stationary=True)
            page.clock.run_for(40)
            page.wait_for_function("entries>0",timeout=2500)
            assert page.evaluate("requests[0]===1295 && !!row.querySelector('.hideEmoji_fixture')")
            page.clock.run_for(4000)
            span_review(6)
            assert any("Reaction artwork is temporarily animating." in e.get("reasons",[]) for e in timeline())
            done(f"stationary pointer during nearest-edge positioning · {offset}")
            page.mouse.move(1,1)

        start(focused=True,span=dict(change=""))
        page.clock.run_for(115)
        assert page.evaluate("sent.at(-1).state==='scanning'")
        assert sum(e["type"]=="interactive reactions observed" for e in timeline())==1
        page.evaluate("row.querySelector('.reaction_fixture img').classList.add('hideEmoji_fixture')")
        assert page.evaluate("sent.at(-1).state==='ended'")
        assert any(e["type"]=="reaction verification failed" for e in timeline())
        done("animation after confirmation still invalidates the binding")

        moving_start()
        page.clock.run_for(800)
        assert any(e["type"]=="revisit verified" for e in timeline())
        page.evaluate("row.querySelector('.reaction_fixture img').classList.add('hideEmoji_fixture')")
        assert page.evaluate("sent.at(-1).state==='ended'")
        assert any(e["type"]=="review invalidated" and e["stage"]=="rebinding" for e in timeline())
        done("artwork animation during held preparation stays terminal")

        moving_start()
        page.clock.run_for(2200)
        before = check_holds()
        page.evaluate("window.art=row.querySelector('.reaction_fixture img');art.classList.add('hideEmoji_fixture')")
        assert check_holds()["suspended"]
        page.evaluate("art.classList.remove('hideEmoji_fixture')")
        page.clock.run_for(150)
        after = check_holds()
        assert not after["suspended"] and after["revision"] == before["revision"]+2
        assert before["targets"] == after["targets"]
        done("artwork recovery preserves all held and admitted targets")

        # One unreadable sibling blocks all three identities on the last strip.
        # Animate from first paint, before the observer sees any complete reading.
        def animation(duration):
            return """const paint=promote;
                window.promote=()=>{
                    paint();
                    const img=peers[2].querySelector('.reaction_fixture img');
                    img.classList.add('hideEmoji_fixture');
                    setTimeout(()=>img.classList.remove('hideEmoji_fixture'),""" + str(duration) + """);
                }"""

        for delay,offset in ((300,None),(825,1970)):
            outcomes = []
            for record in (False,True):
                events = launch_span(record,change="",setup=animation(delay),offset=offset)
                span_review(6)
                counts = check_totals()
                assert counts["dynamic"]["selectedNormal"]==6 and not counts["incompleteReactionRows"]
                assert counts["held"]==6 and counts["admitted"]==6 and not counts["excludedReactions"]
                outcomes.append((counts,page.evaluate("requests")))
                if record:
                    assert not any(e["type"]=="viewport visit timed out" for e in events)
                    observed = [e for e in events if e["type"]=="interactive reactions observed"]
                    positioned = next(e for e in events if e["type"]=="recognition positioning requested")
                    assert len(observed)==3 and observed[-1]["ms"]-positioned["ms"]>=30+delay+50
                done(f"stable artwork after {delay} ms · recording {record}")
            assert outcomes[0]==outcomes[1]

        for lost in (False,True):
            events = launch_span(change="heading.remove()" if lost else "",setup=animation(5000))
            counts = check_totals()
            assert counts["dynamic"]["selectedNormal"]==3 and counts["dynamic"]["rows"]==2
            assert counts["incompleteReactionRows"]==1+lost and counts["excludedReactions"]==2*lost
            assert counts["reactions"]==counts["held"]==3-2*lost and counts["admitted"]==6
            timeout, = [e for e in events if e["type"]=="viewport visit timed out"]
            assert timeout["budgetMs"]==1000 and timeout["reasons"]==["Reaction artwork is temporarily animating."]
            assert not any(e["type"]=="inspection pin created" and e["row"]==timeout["row"] for e in events)
            page.clock.run_for(2000)
            assert check_totals()==counts
            done(f"persistent animation excludes the strip only · simultaneous heading loss {lost}")

        # The old 100 ms poll missed the second reading on this last host.
        launch_span(change="",setup=animation(1140))
        assert check_totals()["held"] == 6
        done("late clean pair on the last host stays held")

        # Delay the next timer beyond the allowance. The same late first
        # reading on its own must still never enter preparation.
        start(focused=True, span=dict(change="",setup=animation(1140)))
        page.clock.run_for(1180)
        page.clock.fast_forward(140)
        page.clock.run_for(2600)
        counts = check_totals()
        assert counts["recognized"]==6 and counts["held"]==3 and counts["excludedReactions"]==3
        assert counts["reactions"] == 3 and not counts["admittedReactions"]
        assert any("stabilize" in reason for reason in counts["reactionExclusions"])
        failure = page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.retained.firstStabilization")
        assert failure["reason"] == "late second sample" and failure["scheduledRan"]
        assert failure["last"]["remainingMs"] <= 0 and not failure["last"]["reserveEligible"]
        done("one complete sample just before timeout stays outside review")

        events = launch_span(change="",setup="const paint=promote;window.promote=()=>setTimeout(paint,505)")
        span_review(6)
        assert check_totals()["held"]==6
        assert sum(e["type"]=="recognition positioning requested" for e in events)==1
        done("delayed simplified strip uses spare time with no second positioning request")

        start(focused=True,span=dict(preloaded=True,offset=515,setup="""
            port.style.height='4000px';
            window.art=peers[2].querySelector('.reaction_fixture img');
            art.classList.add('shakeReaction_fixture')"""))
        page.clock.run_for(650)
        assert page.evaluate("sent.at(-1).state==='scanning' && !requests.length")
        page.evaluate("art.classList.remove('shakeReaction_fixture')")
        page.clock.run_for(1800)
        counts = check_totals()
        assert counts["dynamic"]==dict(initialRows=0,visited=1,rows=1,selectedNormal=3,selectedSuper=0)
        assert counts["loaded"]==12 and counts["held"]==counts["admittedReactions"]==3
        assert page.evaluate("!requests.length")
        done("initial animation settles without a scrollport and only recovered reactions are held")

        start(span=dict(change="",setup="""const paint=promote;
            window.promote=()=>{
                paint();
                for(const el of peers.slice(1)) el.querySelector('.reaction_fixture img').classList.add('hideEmoji_fixture');
            };
            for(let i=10;i<16;i++) {
                const clone=peers[2].outerHTML.replaceAll(peers[2].id.split('-').at(-1),String(100000000000100+i));
                list.insertAdjacentHTML('beforeend',clone);
            }
            port.scrollTop=port.scrollHeight"""))
        page.clock.run_for(850)
        focus()
        page.clock.run_for(6000)
        counts = check_totals()
        assert counts["loaded"]==16 and counts["held"]==2 and counts["incompleteReactionRows"]==8
        events = timeline()
        assert any(e["type"]=="viewport budget reached" for e in events)
        assert next(e["ms"] for e in events if e["type"]=="history settled") < 5000
        done("a slow handoff and mixed timeouts reserve settlement within the recognition budget")

        for change in ("session.close()", "focused=false", "window.dispatchEvent(new Event('popstate'))",
                       f"document.querySelector('aside a').href='/users/{PEER}'",
                       "document.querySelector('[contenteditable]').contentEditable='false'",
                       "peers[2].replaceWith(peers[2].cloneNode(true))","peers[2].after(peers[2].cloneNode(true))"):
            events = launch_span(change="setTimeout(()=>{"+change+"},550)",setup=animation(950))
            assert page.evaluate("!sent.some(m=>m.state==='review')")
            assert any(e["type"] in ("scan cancelled","review invalidated") for e in events)
            assert not any(e["type"]=="inspection pin created" for e in events)
            done("extended observation stops on interruption or conflicting context")

        for change,offset,height,record in (
            ("heading.remove()",None,773,True),
            ("heading.remove()",None,773,False),
            ("heading.remove();setTimeout(()=>avatar.after(heading.cloneNode(true)),90)",0,620,True),
            ("regroup()",1970,575,True),
            ("heading.remove();setTimeout(regroup,80)",420,665,True),
            ("heading.replaceWith(heading.cloneNode(true))",None,720,True),
            ("heading.remove();list.prepend(extra)",120,545,True),
        ):
            events = launch_span(record,change=change,offset=offset,height=height)
            recovered = change=="regroup()"
            review = span_review(6 if recovered else 4)
            assert review["incompleteReactionRows"]==int(not recovered) and review["dynamic"]["initialRows"]==3
            assert any("Peer heading" in reason for reason in review["reactionExclusions"])!=recovered
            if record:
                eligible = [e for e in events if e["type"]=="reaction eligible"]
                assert len(eligible)==6 and len({e["row"] for e in eligible})==3
                assert all(e["executionHeld"] and e["source"]=="viewport" for e in eligible)
                assert sum(e["identity"]=="custom asset" for e in eligible)==1
                event = "peer reactions quarantined" if recovered else "peer reactions excluded"
                loss, = [e for e in events if e["type"]==event]
                assert loss["retired"] and not loss["monitored"] and not loss["headingConnected"]
                assert loss["rowConnected"] and not loss["headerConnected"] and loss["removedTag"]=="h3"
                assert loss["relationship"]=="ancestor" and loss["anchorKind"]=="header"
                assert any(e["type"]=="reaction preparation checked" and e["row"]==loss["row"] for e in events)==recovered
                if height==773:
                    request = next(e for e in events if e["type"]=="recognition positioning requested")
                    assert page.evaluate("before===2304 && requests[0]===1295")
                    assert loss["historyScroll"]["scroll"][1]==603 and loss["ms"]-request["ms"]==258
                    assert loss["stage"]=="recognition" and not loss["headerCandidate"]
                    assert sum(e["type"]=="interactive reactions observed" and e["ms"]<loss["ms"] for e in events)==2
            done(f"nested peer heading decision · {offset}, {height}, recording {record}")

        events = launch_span(preloaded=True,offset=515)
        review = span_review(6,12,False)
        assert check_totals()["admittedReactions"]==6
        assert review["excluded"]==2 and not review["dynamic"]["initialRows"]
        assert page.evaluate("!heading && !requests.length")
        assert not page.evaluate("discordWiperDiagnostics.latest().executionDiagnostics.retained.headingLosses")
        assert all(e["source"]=="initial" for e in events if e["type"]=="reaction eligible")
        assert not any(e["type"]=="recognition positioning requested" for e in events)
        done("preloaded peer continuation uses its original author group without positioning")

        launch_span(change="list.prepend(extra)")
        span_review(6)
        page.evaluate("""() => {
            heading.remove();
            session.command({cmd:'start',ack:true,typed:'DELETE',revision:sent.at(-1).revision,
                keys:sent.at(-1).targets.filter(t=>!t.held).map(t=>t.key)});
        }""")
        assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='running')")
        assert any(e["type"]=="review invalidated" and e["stage"]=="review" for e in timeline())
        done("stable SPAN group keeps six holds and drains pending heading removal before Start")

        launch_span(change="regroup()")
        span_review(6)
        first = check_totals()
        assert first["excludedReactions"]==0 and first["documentScan"]==1
        page.evaluate("extra.remove(); session.close();session=connect();scan()")
        page.clock.run_for(4000)
        span_review(6,11)
        second = check_totals()
        assert second["documentScan"]==2 and second["recognized"]==6
        page.evaluate("scan()")
        page.clock.run_for(4000)
        span_review(6,11)
        third = check_totals()
        page.evaluate("session.close()")
        report = page.evaluate("discordWiperDiagnostics.latest()")
        assert third["documentScan"]==3 and third==report["executionDiagnostics"]["review"]
        assert [a["review"] for a in report["previousAttempts"]]==[first,second]
        done("recovered peer selections stay held on explicit reopen with valid grouping")

        launch_span(change="regroup()")
        span_review(6)
        page.evaluate("extra.remove();session.close();session=connect();scan()")
        page.clock.run_for(4000)
        span_review(6,11)
        page.evaluate("""()=>{
            session.close();
            const c=row.querySelector('[aria-pressed]');
            c.ariaLabel=c.ariaLabel.replaceAll('reaction','super reaction');
            session=connect();scan();
        }""")
        page.clock.run_for(4000)
        counts = check_totals()
        assert counts["reactions"]==counts["held"]==6 and not counts["admittedReactions"]
        assert page.evaluate("sent.at(-1).targets.some(t=>row.id.endsWith(t.id)&&t.variant==='super'&&t.held)")
        done("reclassification after a clean rescan cannot release the recovered selection")

        events = launch_span(focused=True, setup="""const render=promote;
            window.promote=()=>{heading.remove();setTimeout(render,30)}""", change="")
        span_review(4)
        assert sum(e["type"]=="reaction eligible" for e in events)==4
        assert successor()["final"]["reactions"]["bindings"]=="untested"
        page.evaluate("avatar.after(heading);scan()")
        page.clock.run_for(4000)
        span_review(6)
        done("focused loss before promotion skips the current visit and keeps a pending hold on rescan")

        events = launch_span(change="setTimeout(()=>heading.remove(),110)")
        span_review(4)
        assert any(e["type"]=="peer reactions excluded" and e["stage"]=="settling" for e in events)
        done("late loss during settling excludes only the original peer host")

        launch_span(change="regroup();older.remove()")
        span_review(4)
        done("invalid regrouping cannot contribute targets or admit earlier history")

        launch_span(change="heading.remove()",
                    setup="avatar.remove()")
        review = span_review(4)
        assert review["excluded"]==2 and "Row-local account ID" in review["exclusions"]
        done("a decorative image cannot identify the initial author")

        for label,setup in (
            ("extra heading control","heading.append(heading.querySelector('[role=button]').cloneNode(true))"),
            ("wrong time reference","heading.setAttribute('aria-labelledby',peers[1].querySelector('h3').getAttribute('aria-labelledby'))"),
            ("unrelated button","heading.querySelector('[role=button]').className='other_fixture'"),
        ):
            events = launch_span(setup=setup)
            assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')")
            assert any(e["type"]=="reviewed anchor removed" for e in events)
            done("no heading exception for " + label)

        for label,change in (
            ("same name, other account",f"avatar.src=avatar.src.replace('{PEER}','{ACCOUNT}')"),
            ("conflicting avatar",f"const a=avatar.cloneNode();a.src=a.src.replace('{PEER}','{ACCOUNT}');avatar.after(a)"),
            ("decorative image alone","avatar.remove()"),
            ("reverted identity","const s=avatar.src;avatar.src='/assets/media.svg';avatar.src=s"),
            ("reverted timestamp","const t=stamp.dateTime;stamp.dateTime='2024-01-01T00:00:00Z';stamp.dateTime=t"),
            ("timestamp replacement","const t=stamp.cloneNode(true);t.dateTime='2024-01-01T00:00:00Z';stamp.replaceWith(t)"),
            ("duplicate original","row.after(row.cloneNode(true));heading.remove()"),
            ("missing identity","row.removeAttribute('id');heading.remove()"),
            ("row replacement","row.replaceWith(row.cloneNode(true))"),
            ("contradictory grouping","wrapper.setAttribute('aria-labelledby',peers[1].firstElementChild.getAttribute('aria-labelledby'))"),
            ("missing group start","wrapper.classList.remove('groupStart_fixture')"),
            ("conflicting group references","regroup();wrapper.setAttribute('aria-labelledby','missing')"),
            ("reverted selection on lost host","const c=row.querySelector('[aria-pressed]');c.ariaPressed='false';c.ariaPressed='true';heading.remove()"),
            ("replaced excluded row","heading.remove();setTimeout(()=>row.replaceWith(row.cloneNode(true)),80)"),
            ("duplicate after exclusion","heading.remove();setTimeout(()=>row.after(row.cloneNode(true)),80)"),
            ("reverted access","const c=document.querySelector('[contenteditable]');c.contentEditable='false';c.contentEditable='true';heading.remove()"),
            ("reverted selection","const c=peers[1].querySelector('[aria-pressed]');c.ariaPressed='false';c.ariaPressed='true';heading.remove()"),
            ("lost control","peers[1].querySelector('[aria-pressed]').replaceWith(document.createElement('button'));heading.remove()"),
            ("navigation","window.dispatchEvent(new Event('popstate'))"),
            ("focus loss","focused=false;window.dispatchEvent(new Event('blur'))"),
            ("continuous movement","setInterval(()=>port.scrollTop+=5,40);heading.remove()"),
            ("during preparation","setTimeout(()=>heading.remove(),425)"),
        ):
            events = launch_span(change=change)
            assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')"), label
            if label=="continuous movement":
                assert any("did not settle" in e.get("reason","") for e in events)
            done("nested peer heading stops on " + label)

        launch_span(setup="""const member=peers[1], w=member.firstElementChild;
            const time=member.querySelector('time').parentElement.parentElement;
            w.firstElementChild.replaceChildren(time);
            w.classList.remove('groupStart_fixture');
            w.setAttribute('aria-labelledby',w.getAttribute('aria-labelledby').replace(
                member.id.split('-').at(-1),row.id.split('-').at(-1)));
            row.after(member)""")
        assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')")
        done("a shared peer heading cannot be isolated from its continuation")

        launch_span(change="session.close()")
        assert page.evaluate("!sent.some(m=>m.state==='review')")
        done("nested heading cancellation")

        def launch_heading(mutation="swap()", offset=1731, height=773, zoom=1, record=True):
            start(record=record, moving=True, presentation=(offset,height,zoom,mutation))
            page.clock.run_for(261)
            assert page.evaluate("!requests.length && port.scrollTop===before")
            focus()
            page.clock.run_for(3600)

        for offset,height,zoom,record in (
            (1731,773,1,True), (1731,773,1,False), (None,650,1,True),
            (0,620,1,True), (-40,710,0.9,True), (1980,565,1.1,True),
        ):
            launch_heading(offset=offset,height=height,zoom=zoom,record=record)
            review = check_holds()
            assert review["loaded"]==10 and review["excluded"]==1 and review["dynamic"]["selectedNormal"]==3
            assert sum((t.get("emoji") or "").startswith("custom/") for t in review["targets"])==1
            assert page.evaluate("""!heading.isConnected && avatar.isConnected && stamp.isConnected &&
                list.children.length===11 && sent.filter(m=>m.state==='review').length===1 &&
                !sent.some(m=>m.state==='ended')""")
            events = timeline()
            if record:
                assert sum(e["type"]=="scan" for e in events)==1
                checked, = [e for e in events if e["type"]=="preliminary heading checked"]
                assert checked["structureMatched"] and checked["avatarMatched"] and checked["timestampMatched"]
                assert checked["authorMatched"] and checked["groupingMatched"] and not checked["headingConnected"]
                assert checked["verified"] and checked["rowConnected"] and not checked["headerConnected"]
                assert checked["stage"]=="settling" and checked["relationship"]=="ancestor"
                first = next(e for e in events if e["type"]=="recognition positioning requested")
                assert checked["ms"]-first["ms"]==418
                if offset==1731:
                    assert first["historyScroll"]["scroll"][1]==1731
                    assert page.evaluate("requests[0]===1222 && port.clientHeight===773")
                    assert checked["historyScroll"]["scroll"][1]==603
                assert not any(e["type"]=="inspection pin created" and e["ms"]<=checked["ms"] for e in events)
                assert all(e["executionHeld"] for e in events if e["type"]=="reaction preparation checked")
            else:
                assert not events
            done(f"first review after heading swap · offset {offset}, height {height}, zoom {zoom}, recording {record}")

        start(moving=True, presentation=(1731,773,1,"swap()"))
        page.evaluate("window.early=true")
        page.clock.run_for(261)
        focus()
        page.clock.run_for(3600)
        check_holds()
        assert any(e["type"]=="preliminary heading checked" and e["verified"] and
                   e["stage"]=="recognition" and e["removedTag"]=="h3" for e in timeline())
        done("one delivery promotes both strips and changes the heading")

        for label,mutation in (
            ("same name, other account",f"swap();wrapper.querySelector('h3 a').href='/users/{ACCOUNT}'"),
            ("changed account link",f"const h=heading.cloneNode(true);h.firstChild.href='/users/{ACCOUNT}';heading.replaceWith(h)"),
            ("reverted author",f"const a=heading.firstChild;a.href='/users/{ACCOUNT}';a.href='/users/{PEER}';swap()"),
            ("reverted timestamp","const t=stamp.dateTime;stamp.dateTime='2025-01-01T00:00:00Z';stamp.dateTime=t;swap()"),
            ("access reversal","const c=document.querySelector('[contenteditable]');c.contentEditable='false';c.contentEditable='true';swap()"),
            ("replaced avatar","avatar.replaceWith(avatar.cloneNode());swap()"),
            ("missing heading","heading.remove()"),
            ("missing profile link","const h=heading.cloneNode(true);h.firstChild.removeAttribute('href');heading.replaceWith(h)"),
            ("conflicting author",f"const h=heading.cloneNode(true);h.dataset.authorId='{ACCOUNT}';heading.replaceWith(h)"),
            ("ambiguous heading","const h=heading.cloneNode(true);h.append(h.firstChild.cloneNode(true));heading.replaceWith(h)"),
            ("duplicate row","row.after(row.cloneNode(true));swap()"),
            ("replacement row","row.replaceWith(row.cloneNode(true))"),
            ("unloaded host","nextHost.remove();swap()"),
            ("broken group","nextHost.firstElementChild.removeAttribute('aria-labelledby');swap()"),
            ("second swap","swap();const h=wrapper.querySelector('h3');h.replaceWith(h.cloneNode(true))"),
            ("selection reversal","const c=row.querySelector('[aria-pressed]');c.ariaPressed='false';c.ariaPressed='true';swap()"),
            ("competing avatar","avatar.after(avatar.cloneNode());swap()"),
        ):
            launch_heading(mutation)
            assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')"), label
            assert not any(e["type"]=="inspection pin created" for e in timeline())
            done("preliminary heading rejects " + label)

        launch_heading()
        check_holds()
        page.evaluate("""() => {
            const h=wrapper.querySelector('h3');
            h.replaceWith(h.cloneNode(true));
            session.command({cmd:'start',ack:true,typed:'DELETE',revision:sent.at(-1).revision,
                keys:sent.at(-1).targets.filter(t=>!t.held).map(t=>t.key)});
        }""")
        assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='running')")
        assert any(e["type"]=="review invalidated" and e["stage"]=="review" for e in timeline())
        page.evaluate("list.lastElementChild.remove(); session.close();session=connect();scan()")
        page.clock.run_for(3000)
        check_holds()
        done("final heading locked before confirmation and holds survive reopening")

        launch_heading()
        check_holds()
        page.evaluate("avatar.replaceWith(avatar.cloneNode())")
        assert page.evaluate("sent.at(-1).state==='ended'")
        done("final independent avatar is locked")

        launch_heading("setTimeout(swap,400)")
        assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')")
        assert any(e["type"]=="review invalidated" and e["stage"]=="rebinding" for e in timeline())
        done("no heading change during held inspection")
        page.set_viewport_size({"width":1280,"height":720})

        for record in (False, True):
            moving_start(record)
            page.clock.run_for(2000)
            review = check_holds()
            assert review["loaded"]==10 and review["excluded"]==1 and review["dynamic"]["selectedNormal"]==3
            assert page.evaluate("requests.length===1 && !recycled && list.children.length===11 && stamp.isConnected")
            events = timeline()
            if record:
                kinds = [e["type"] for e in events]
                assert kinds.count("scan")==1 and kinds.count("recognition positioning requested")==1
                assert kinds.index("recognition viewport stable") < kinds.index("recognition positioning requested")
                assert kinds.count("interactive reactions observed")==2 and kinds.count("history scroll changed")==3
                shift, = [e for e in events if e["type"]=="history scroll changed" and e["stage"]=="settling"]
                stable, = [e for e in events if e["type"]=="history settled"]
                assert stable["samples"]>=6 and stable["ms"]-shift["ms"]>=250
                assert kinds.index("history settled") < kinds.index("recognition to preparation") < kinds.index("revisit verified")
                prepared = [e for e in events if e["type"]=="reaction preparation checked"]
                assert len(prepared)==3 and all(e["ready"] and e["executionHeld"] for e in prepared)
            else:
                assert events is None
            done(f"nearest edge avoids recycling through delayed history movement, recording {record}")

        # A temporarily clipped control would trigger a second positioning
        # request if preparation ran as soon as the second host was observed.
        moving_start(setup="setTimeout(()=>port.scrollTop+=70,350)")
        page.clock.run_for(454)
        assert page.evaluate("requests.length===1 && port.scrollTop>requests[0]")
        page.evaluate("port.scrollTop=requests[0]")
        page.clock.run_for(2000)
        check_holds()
        assert page.evaluate("requests.length===1")
        assert not any(e["type"]=="reaction positioning requested" for e in timeline())
        done("no corrective scroll while the outer history is moving")

        moving_start(setup="port.scrollTop=840; promote()")
        page.clock.run_for(2000)
        check_holds()
        assert page.evaluate("!requests.length")
        assert not any(e["type"]=="recognition positioning requested" for e in timeline())
        done("already interactive visible hosts require no positioning")

        for label,mutation,comparison in (
            ("timestamp ancestor","removeParent(stamp)", "removed monitored ancestor"),
            ("header ancestor","removeParent(author)", "removed monitored ancestor"),
            ("row replacement","row.replaceWith(row.cloneNode(true))","different row node"),
            ("row reversal","const id=row.id;row.id+='0';row.id=id","relevant ID attribute mutation"),
            ("author",f"author.href='/users/{ACCOUNT}'","author identity mismatch"),
            ("time","stamp.dateTime='2024-01-01T00:00:00Z'","timestamp value mismatch"),
            ("group","head.firstElementChild.classList.remove('groupStart_fixture')","group ancestry change"),
            ("account",f"document.querySelector('aside a').href='/users/{PEER}'","account or ownership mismatch"),
            ("access","document.querySelector('[contenteditable]').contentEditable='false'","access mismatch"),
            ("permission reversal","const c=document.querySelector('[contenteditable]');c.contentEditable='false';c.contentEditable='true'",
             "repeated scope attribute"),
            ("ownership","chip.ariaPressed='false'","reaction identity or ownership mismatch"),
            ("selection reversal","chip.ariaPressed='false';chip.ariaPressed='true'","repeated identity or selection attribute"),
            ("missing","chip.parentElement.remove()","reaction identity or ownership mismatch"),
            ("duplicate","chip.parentElement.after(chip.parentElement.cloneNode(true))","reaction identity or ownership mismatch"),
            ("hidden","chip.hidden=true","reaction identity or ownership mismatch"),
        ):
            moving_start(setup="late=()=>{const chip=row.querySelector('[aria-pressed]');"+mutation+"}")
            page.clock.run_for(2000)
            assert page.evaluate("sent.at(-1).state==='ended' && !sent.some(m=>m.state==='review')"), label
            events = timeline()
            failure, = [e for e in events if e["type"]=="review invalidated"]
            assert failure["stage"]=="settling" and failure["comparison"]==comparison, (label,failure)
            assert not any(e["type"]=="inspection pin created" for e in events)
            if label.endswith("ancestor"):
                removed, = [e for e in events if e["type"]=="reviewed anchor removed"]
                assert removed["anchorKind"]==label.split()[0] and removed["relationship"]=="ancestor"
                assert removed["anchor"]!=removed["removedRoot"] and removed["row"]==failure["row"]
            if label=="timestamp ancestor":
                # Remove only the newly loaded fixture row before a manual retry.
                page.evaluate("list.lastElementChild.remove();scan()")
                page.clock.run_for(1900)
                check_holds()
                prior, = page.evaluate("discordWiperDiagnostics.latest().previousAttempts")
                assert prior["failed"] and prior["events"]==events
                page.evaluate("session.close();session=connect();scan()")
                page.clock.run_for(1900)
                check_holds()
            done("settling rejects " + label)

        for label,change,comparison in (
            ("close","session.close()",None),
            ("navigation","window.dispatchEvent(new PopStateEvent('popstate'))","navigation or visibility change"),
            ("focus loss","focused=false","focus lost"),
            ("moving history","setInterval(()=>port.scrollTop+=2,45)","viewport timeout"),
            ("moving second host","setInterval(()=>nextHost.style.transform='translateY('+(port.scrollTop+performance.now())+'px)',45)",
             "viewport timeout"),
        ):
            moving_start()
            page.clock.run_for(434)
            assert any(e["type"]=="history settling began" for e in timeline())
            page.evaluate(change)
            page.clock.run_for(2000)
            events = timeline()
            if comparison:
                failure, = [e for e in events if e["type"]=="review invalidated"]
                assert failure["stage"]=="settling" and failure["comparison"]==comparison, failure
            else:
                assert events[-2]["type"]=="scan cancelled" and events[-1]["type"]=="review closed"
            assert not any(e["type"]=="recognition to preparation" for e in events)
            assert page.evaluate("requests.length===1 && !sent.some(m=>m.state==='review')")
            done("settling stops on " + label)

        for kind in ("timestamp","reaction control","obstruction"):
            moving_start()
            page.clock.run_for(800)
            assert any(e["type"]=="revisit verified" and e["hit"]=="available" for e in timeline())
            if kind=="obstruction":
                page.evaluate("""() => {
                    const blocker=document.createElement('div');
                    blocker.style.cssText='position:fixed;inset:0;z-index:12';
                    document.body.append(blocker);
                }""")
            else:
                page.evaluate("removeParent(stamp)" if kind=="timestamp" else
                              "readyReplace(row.querySelector('[aria-pressed]').parentElement)")
            page.clock.run_for(2200)
            events = timeline()
            first = next(e for e in events if e["type"]=="reaction preparation checked")
            assert not first["ready"] and first["executionHeld"]
            if kind!="obstruction":
                change = next(e for e in events if e["type"]=="inspection mutation")
                assert change["anchorKind"]==kind and change["relationship"]=="ancestor"
                assert change["reason"]=="anchor changed" and change["decision"]=="invalidate"
            if kind=="timestamp":
                failure, = [e for e in events if e["type"]=="review invalidated"]
                assert failure["stage"]=="rebinding" and failure["comparison"]=="removed monitored ancestor"
                assert failure["reason"]=="A reviewed row or reaction was replaced. Scan again."
                assert first["hit"]=="available" and page.evaluate("sent.at(-1).state==='ended'")
            else:
                check_holds()
                assert first["reason"]==("timeout" if kind=="obstruction" else "presentation replaced")
            done("held trial rejects " + kind)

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
                page.evaluate("""async chip => {
                    const box=document.createElement('div');
                    box.hidden=true;
                    box.innerHTML=chip;
                    document.body.append(box);
                    await Promise.all([...box.querySelectorAll('img')].map(img=>img.decode()));
                    row.querySelector('.reaction_fixture').replaceWith(...box.childNodes);
                    box.remove();
                }""", SUPER_CHIP if super_chip else NORMAL_CHIP)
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
            page.evaluate("""async ([html,mode]) => {
                const box=document.createElement('div');
                box.hidden=true;
                box.innerHTML=html;
                document.body.append(box);
                await Promise.all([...box.querySelectorAll('img')].map(img=>img.decode()));
                row.querySelector('.reaction_fixture').replaceWith(...box.childNodes);
                box.remove();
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
        page.evaluate("""async ([first,second,own]) => {
            async function decoded(html) {
                const box=document.createElement('div');
                box.hidden=true;
                box.innerHTML=html;
                document.body.append(box);
                await Promise.all([...box.querySelectorAll('img')].map(img=>img.decode()));
                const nodes=[...box.childNodes];
                box.remove();
                return nodes;
            }
            list.lastElementChild.querySelector('.reaction_fixture').replaceWith(...await decoded(second));
            row.querySelector('.reaction_fixture').replaceWith(...await decoded(first+second));
            const late=await decoded(list.firstElementChild.outerHTML.replaceAll(own,'100000000000098'));
            list.append(...late);
        }""", [NORMAL_CHIP,other_super,OWN])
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
        assert first["summary"]["scan"] == "failed" and first["retained"]["interruption"]
        assert report["summary"]["review"] == "closed" and report["summary"]["scan"] == "complete"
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

        events = launch_span(change="heading.remove()")
        first = span_review(4)
        assert first["counts"]["recognized"]==6 and first["counts"]["excludedReactions"]==2 and first["counts"]["held"]==4
        page.evaluate("scan()")
        page.clock.run_for(4200)
        second = span_review(4)
        assert second["documentScan"]==2 and second["counts"]["recognized"]==4 and second["counts"]["held"]==4
        assert page.evaluate("!heading.isConnected")
        done("equivalent heading-loss rescan keeps the remaining independently verified reactions")

        events = launch_span(preloaded=True, offset=515)
        first = span_review(6,12,False)
        assert first["counts"]["recognized"]==6
        page.evaluate("scan()")
        page.clock.run_for(200)
        second = span_review(6,12,False)
        assert second["documentScan"]==2 and second["counts"]["recognized"]==6
        report = page.evaluate("discordWiperDiagnostics.latest()")
        monitoring = [e for e in report["executionDiagnostics"]["events"] if e["type"]=="reaction monitoring"]
        assert monitoring[-1]["documentScan"]==2 and monitoring[-1]["recognized"]==6
        assert monitoring[-1]["reactions"]==6
        done("preloaded stable rescan keeps six recognized reactions")

        launch_span(change="heading.remove()")
        span_review(4)
        page.evaluate("""()=>{
            const control=peers[1].querySelector('[aria-pressed]');
            control.append(document.createElementNS('http://www.w3.org/2000/svg','svg'));
            scan();
        }""")
        page.clock.run_for(4200)
        review = page.evaluate("sent.at(-1)")
        counts = review["counts"]
        assert review["state"]=="review" and counts["recognized"]==3 and counts["reactions"]==3
        assert counts["held"]==3 and counts["incompleteReactionRows"]==1
        assert "Reaction emoji identity could not be verified." in counts["reactionExclusions"]
        chips = [t for t in review["targets"] if t["kind"]=="reaction"]
        assert len(chips)==3 and all(t["held"] for t in chips)
        report = page.evaluate("discordWiperDiagnostics.latest()")
        excluded = [e for e in report["executionDiagnostics"]["events"] if e["type"]=="reaction excluded"]
        assert excluded and excluded[-1]["reason"].startswith("Reaction emoji identity")
        assert "decorativeSvg" in excluded[-1]
        done("rescan excludes a host whose control gained unidentified SVG artwork")

        launch_span(change="")
        span_review(6)
        page.evaluate("""()=>{
            peers[1].querySelector('img.emoji').classList.add('hideEmoji_fixture');
            scan();
        }""")
        page.clock.run_for(4200)
        counts = page.evaluate("sent.at(-1).counts")
        assert counts["recognized"]==5 and counts["reactions"]==5
        assert "Reaction artwork is temporarily animating." in counts["reactionExclusions"]
        done("rescan with leftover animation excludes only the unsettled host")

        events = launch_span(preloaded=True, offset=515)
        first = span_review(6,12,False)
        identities = [(t["id"], t["emoji"], t["variant"]) for t in first["targets"] if t["kind"]=="reaction"]
        page.evaluate("""()=>{
            const control=peers[2].querySelector('[aria-pressed]');
            const art=control.querySelector('img');
            const layer=document.createElement('div');
            layer.className='effectsWrapper_fixture';
            layer.setAttribute('aria-hidden','true');
            const nested=document.createElement('div');
            nested.className='effect_fixture';
            nested.setAttribute('aria-hidden','true');
            nested.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><g><path d="M0 0"/></g></svg>';
            layer.append(nested);
            art.parentElement.append(layer);
            scan();
        }""")
        page.clock.run_for(1200)
        review = page.evaluate("sent.at(-1)")
        counts = review["counts"]
        remaining = [(t["id"], t["emoji"], t["variant"]) for t in review["targets"] if t["kind"]=="reaction"]
        assert review["state"]=="review" and counts["recognized"]==3 and counts["reactions"]==3
        assert counts["incompleteReactionRows"]==1
        assert "Reaction artwork is temporarily animating." in counts["reactionExclusions"]
        assert remaining == identities[:3]
        report = page.evaluate("discordWiperDiagnostics.latest()")
        excluded = [e for e in report["executionDiagnostics"]["events"] if e["type"]=="reaction excluded"]
        assert excluded[-1]["reason"].startswith("Reaction artwork is temporarily animating")
        assert excluded[-1]["existingEffect"] and excluded[-1]["animating"] and excluded[-1]["decorativeSvg"]
        monitoring = [e for e in report["executionDiagnostics"]["events"] if e["type"]=="reaction monitoring"]
        assert monitoring[-1]["recognized"]==3 and monitoring[-1]["reactions"]==3
        done("rescan with existing nested effect markup excludes only the unsettled host")
    return passed


if __name__ == "__main__":
    import os
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ["CHROMIUM"], chromium_sandbox=True)
        print(first_scan_checks(browser), "first scan checks, 0 failures")
        browser.close()
