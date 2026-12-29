# Offline conversation regression suite

Run the suite from the repository root with Python, the Python Playwright package and Chromium already installed. The runner uses `CHROMIUM` when set, then looks for `chromium` on PATH, then tries Playwright’s installed Chromium. Running the suite requires no downloads, account, credentials, extension permissions or build step.

```sh
python -X utf8 tests/run.py
git ls-files -z '*.js' | xargs -0 -n 1 node --check
python -m json.tool extension/manifest.json > /dev/null
git diff --check origin/main
```

The diagnostics checks verify supported and unsupported layouts, account failures, row exclusions, relationships, report limits, and privacy using synthetic sensitive values. They record Discord-side events, DOM mutations, and requests during collection and verify that each remains at zero. The popup fixtures download the JSON after completed and cancelled scrolling reviews, with recording unchecked in a fresh popup. They also exercise document replacement, busy sessions and retrieval and download-start failures. Chrome tab and scripting transport are stubbed in those fixtures. The installed-toolbar test exercises the native handoff separately.

Reaction preparation tests revisit original hosts, compare control references across timer turns and exercise a single-use binding through a fixture-simulated dispatch. The fixture changes selection on the exact pinned chip, checks shared ownership evidence after pause and resume, and counts Discord-side clicks independently.

The runner exits nonzero on an assertion, unexpected browser request or page error. The browser context is offline with service workers blocked. Playwright fulfills an allowlist of fixture assets from disk and supplies inert HTML for intercepted Discord navigation. No request is forwarded. The production check reads the manifest and its declared popup, then deliberately loads each conversation fixture on three intercepted Discord origins and checks both the document click count and the fixture ledger. The installed manifest has no path to those scripts.

## Live adapter and unpacked toolbar tests

The full suite now runs the shipped DOM adapter and action controller on intercepted local markup. It checks selection and date defaults, own and peer rows with the same name, unsupported types, competing histories, stale rows, changed access, cancellation and ambiguous outcomes. The archived preview under `tests/preview` keeps its simulation and host-isolation regressions. Only the shared calendar logic ships with the extension.

The in-page tests drive the packaged scripts in a separate Chromium execution world with real keyboard and pointer input on the review controls. The fixtures distinguish event-driven toolbar reveal, focus-within and native CSS hover. A CSS-only toolbar stays hidden with the pointer away from the row. The executor then times out with zero clicks. DM and server cases cover the single-target gate, automatic inclusion after a confirmed trial, rejected menu bindings, unknown outcomes, duplicate launch, synthetic confirmation and panel removal.

For the installed check, set `CHROMIUM` to a Chrome for Testing executable that permits unpacked extensions and run `python -X utf8 tests/installed.py` from an interactive desktop. The runner uses the Playwright driver’s bundled Node and WebSocket utilities, verified with Playwright 1.66.0. It opens a headed, disposable browser profile. A single-client loopback test relay turns off Playwright’s focus emulation on the originating CDP session. The toolbar checks require actual focus transfer. It checks that trusted toolbar input moves focus from the fixture to the popup, that Scan closes the popup, and that the fixture regains focus before any in-page input. The installed checks cover both conversation types, date and Everything scans, cancellation, reconciliation and unified diagnostic export after panel closure. All Discord URLs serve intercepted fixture bytes.

## Fixture contract

`fixture.html` provides the four stages, and `guided.js` renders immutable review and progress snapshots. `simulator.js` owns run commands, DOM bindings and simulated gestures. `fixture.js` constructs invented rows, a click ledger and separate in-memory records. Tests can unload DOM nodes while leaving the records intact. Only the fixture handlers and assertions access those records.

The synthetic route lives in the URL fragment. For a one-on-one DM, the selected DM link, header, peer profile, current account and list must agree. For an ordinary server text channel, the selected server link must match the route’s server ID. The selected channel link, header and primary message list must agree on server and channel IDs and positively identify the text-channel kind. The action layer and results area must also carry the same server and channel IDs. This models the [compatibility research](../docs/discord-compatibility-research.md) requirements with invented fields such as `data-kind` and `data-pane`.

Each ordinary row has its own conversation-scoped permalink, user profile and original sent time. Each identified author has an independent ID. Normal mode requires the operator’s ID and the exact row name for deletion, including when the fixture exposes moderation controls. Grouped rows without their own evidence and rows classified as thread starters are ineligible. Reaction chips identify the acting account, emoji, variant and selected state. A repeated key is ambiguous. Availability of these fields in Discord is unknown.

For a hands-on moderator review, choose Server text channel in the local fixture. This loads an invented granted channel with two same-name authors. Set the Display Name and date filters, enable Server / Channel Moderator Mode, then review and select the intended account IDs. Each selection refreshes the reviewed targets and clears the confirmations. The separate permission marker names the effective grant, operator and channel. Row metadata, the direct author profile and the target-specific controls must agree. Moderator evidence conflicts require a fresh review.

For a group DM, the selected link, header and primary list carry an explicit group kind. The group ID scopes those elements, the roster, action layer and results area. The fixture roster marks itself complete and supplies distinct profile IDs for the operator and at least one other group member. A row author must be in that roster. The title is shown in the review, and changes to the title or roster invalidate the binding. The fixture exposes group-owner and call controls without using either as evidence for message or reaction actions.

For an announcement channel, the selected link, header and primary list must agree on `server-announcement`. It uses the same route shape and server, channel, operator and pane binding as ordinary text. Both server fixtures require `data-kind="ordinary"`, `data-provenance="local-source"` and `data-publication="unpublished"` on the exact row for either action. Missing, unfamiliar or conflicting values exclude the row. The controller rechecks eligibility before every simulated step and records changes to source and publication markers on reviewed rows, including changes reverted within one task. The announcement fixture distinguishes the message opener, delete menu item and delete confirmation from publishing or following controls with explicit operation markers. The group, server and announcement markers are invented fixture evidence.

The thread fixture distinguishes `public-thread` from `private-thread`. Full-page fixtures put the child in the route. Side panes keep the parent in the route and bind the active child pane beneath the parent. A separate parent link identifies a text or announcement channel. The child selection, pane, header, history, action layer and results area agree on thread kind and server, parent and child IDs. An operator-bound access element requires granted access and permission and explicit open, unlocked and unarchived states. Private threads require membership. Public threads can also show a known nonmember state with granted access and permission. Layout, eligibility and access markers are invented for the suite.

An ordinary thread row must explicitly identify itself as a reply, carry the server, parent and child IDs and link to the exact message in the child. Review and target revalidation exclude any row whose message ID equals the selected thread ID, regardless of its reply marker. The original sent time, independent author, local provenance and unpublished state apply to both operations. The review and action ledger include the parent and child IDs. Message openers, menus, dialogs, delete controls and receipts carry both IDs. A reaction verifies both IDs on the exact operator-owned chip and its host reply. The fixture represents join, reopen, unlock, archive and whole-thread delete controls as separate operations.

The forum fixture models list and gallery parents, each capable of displaying cards and a single separately bound open-post pane. Both the parent route and a direct post route are modeled. The selected server, independent parent link and forum container, selected post, pane, header, reply list, action layer and results area establish scope. The operator-bound access marker must confirm access, permission, open state, and explicit unlocked and unarchived states. An independent starter permalink supplies the starter message ID, and both that ID and the post ID are excluded even on rows labeled as ordinary replies. The actual reply list and reply markers scope the eligible rows. The reply operation marker and the server, parent, post, operator and message IDs scope every simulated action. Deletion requires an exact case- and whitespace-sensitive Display Name match plus independent own authorship. A reply reaction needs an explicit transition on the same scoped operator-owned chip. These signals and both layout shapes are synthetic assumptions.

The voice-channel fixture models an explicitly expanded text chat associated with the selected voice channel. The pane, direct history, header, action layer and results area agree on server and channel IDs. The expanded control links to the unique pane, and an independently identified operator must have explicit open, granted access and granted permission evidence. Call connection state is independent of the text evidence. The fixture uses invented markers to distinguish ordinary chat rows from call participants, previews, notifications and background history. Message and reaction controls also carry the pane ID and text-message operation scope. A reaction outcome requires the same verified chip to transition from selected to unselected.

The menu and dialog openers in this fixture only present controls. Each opener identifies a fresh surface through `aria-controls`. The surface must appear in the bound action layer and identify the operation, account, conversation and message. A destructive control has a fresh `aria-details` binding to a possible result. A deletion needs both a target-specific positive receipt in the bound results area and absence of the reviewed row. A reaction needs the same host and chip with an explicit transition to unselected. The controller treats an unverified dispatch as unknown and disables Resume and Skip for that item. In normal mode a pre-dispatch failure can resume the same phase or skip one item. Moderator Mode ends the run when it cannot establish the intended control or outcome. A refusal after dispatch stays failed.

## Coverage

- The first eight named cases correspond in order to the controlled-browser findings in the [compatibility research](../docs/discord-compatibility-research.md). They assert the corrected behavior.
- Identity and scope cases include colliding display names with moderator controls, a missing operator ID, ambiguous lists, changes to the sender, date or permalink, nested reply previews, grouped rows and unloaded or recycled targets. Same-count substitutions and late-loaded rows cannot enter the reviewed set.
- Message controls are interrupted at the item delay, hover delay, menu wait, dialog wait and outcome wait. The matrix exercises Pause/Resume, Skip, Stop, close, restart, navigation, account switch and list replacement. The manual clock can deliberately deliver a cancelled callback. The reaction path exercises its delay and outcome wait separately.
- Surface and outcome cases include pre-existing, hidden, duplicated, replaced, disabled and wrong-target controls, delayed receipts, explicit refusal, disappearance, unsupported reaction controls, variant reordering, unknown outcomes and failure on the last target.
- The UI tests exercise the form acknowledgments, typed confirmations and real timers. The deterministic tests check individual targets, dispatched controls, per-item outcomes and backing records. A same-day range spans the spring DST transition in America/New_York, including both local endpoints and the neighboring excluded milliseconds.
- Server-channel cases cover duplicate nicknames, both moderation-permission states, multiple authors, own reactions on retained rows, same-document server or channel navigation and account changes. Thread panes, search and pins contain copies of eligible rows. The cases exercise grouped rows, attachment-only replies, nested previews, thread starters, competing controls and unverified receipts. The server UI test exercises the selected-channel acknowledgment with real timers.
- Group DM cases exercise custom names, duplicate names across multiple members, distinct reaction variants, roster changes and transient changes, account changes, navigation to another group or one-on-one DM, and excluded group controls and secondary panes. The date test covers inclusive endpoints and late history. Interrupted and uncertain actions assert the exact reviewed identities, click ledger and outcomes. The group UI test exercises the selected-group acknowledgment with real timers.
- Announcement cases cover positive and conflicting channel kinds, selected server and pane identity, matching display names across distinct authors, both fixture permission states, published and copied rows in both server kinds, state changes at each deletion step, and changed provenance before reaction removal. The cases assert exact targets, ledgers and outcomes for competing panes, mislabeled publish controls, frozen dates and reactions, navigation, cancellation and uncertainty after dispatch. The form test requires acknowledgment of the selected announcement channel.
- Thread cases exercise each thread kind in both layouts with both parent kinds. They cover duplicate thread and display names, simultaneous histories, excluded starter and publication states, missing and conflicting identities, frozen local dates, late arrivals, replaced or recycled rows and wrong-scope or whole-thread controls. They change access, membership, permission or context during review, delay, hover, menu and dialog waits, and outcome observation. They cover transient changes, delayed surfaces, synchronous handlers, navigation away and back, pause and resume, explicit refusal and uncertain outcomes after dispatch. Both form tests require acknowledgment of the child thread and parent channel.
- Forum cases cover same-title posts and competing cards, previews, headers and reply lists, both moderation-permission settings, duplicate Display Names, mislabeled starters, card reactions and whole-post controls. They exercise list-to-post and post-to-post navigation, transient identity conflicts, access and permission loss, locking and archiving, inclusive dates, frozen targets and recycled rows. They assert exact reviewed targets, ledgers and outcomes, including unverified dispatches. The form test requires acknowledgment of the selected post and parent forum.
- Voice-channel cases exercise connected and disconnected calls, duplicate channel and display names, competing panes and histories, call controls and previews, and loss of access or permission. They cover inclusive dates, frozen targets, own reactions, transient changes that invalidate a review, and uncertain results that stop the queue. Exact ledgers verify zero voice-control actions. The form test requires acknowledgment of the open text chat for the selected voice channel.

- Moderator cases exercise exact names and date bounds, distinct author counts, single and multiple selections, unresolved authors, operator-specific permission and both typed confirmations. The race cases change mode, permission, author selection or author identity during review, item delay, hover, menu, dialog and outcome observation. The paused reaction cases revoke permission before and after dispatch.

## Recorded validation

### Recovery timing and reaction ownership

**Browser reproduction at `46437eb2a9105a97ecad640ce10ed1fad3c2750f`.** The intercepted DM promotes three strips. Five additional simplified hosts stay unresolved and unrelated held controls lack a usable hit point. This exercises the ordinary recognition and preparation budgets. An unselected Super Reaction beside two selected normal reactions animated at 230 ms and cleared at 355 ms. The original strip was intact and scanning was still in progress at 5,240 ms. The old implementation first sampled at 5,814 ms and excluded the strip. The corrected sampler verifies a fresh pair during recognition, before 530 ms, and all six selected reactions remain held.

The clock cases cover two overlapping strips, a late onset near the first strip’s old deadline, a permanent burst, repeated activity after recovery, and a delayed second reading. Ending and restarting activity after expiration cannot restore the strip. Closure, lost focus, navigation, peer ownership or selection changes, changed operator selection or identity, and an ambiguous variant interrupt the pair. Recorded and unrecorded runs compare complete targets and counts.

**Authorship and selection are independent.** The original `SUPER_CHIP` case represents an operator selection on a peer message. The separate `unselected(SUPER_CHIP)` fixture removes the operator marker, clears the pressed state and changes the action instruction. It runs alone, beside a different selected emoji and beside the same selected emoji in its normal variant. Only the selected normal variant can enter review. Both Super fixtures also run through the headed installed extension with trusted focus return and intercepted artwork changes.

**Message precedence.** The first-scan cases animate a peer reaction on an eligible own message during recognition and preparation. The live adapter cases isolate one eligible message by local day with both operations selected. The fixture exercises the acknowledgment, typed confirmation, paced controls, menu, dialog and row-bound receipt. It records only the three expected message clicks. Tests cover both reaction owners, insertion after review and immediately before preparation, and removal. Negative cases change the message, date, route, author, account, More control, menu binding or dialog binding. A wrong dialog after the delete-menu choice retains the unresolved action. All receipts and operations are local fixture behavior.

**Windows validation.** Python 3.13.17 and Playwright 1.66.0 used sandboxed Chrome for Testing 160.0.8195.19 with disposable offline profiles. Each process set `CHROMIUM` to Playwright’s full executable path. The shared-chip confirmation fixture pauses the test clock around the 740 ms and 751 ms readings so browser calls cannot consume the margin around 750 ms.

- `python -X utf8 tests/run.py` passed 2,137 checks with zero failures and exit code 0. This includes 534 live adapter checks, 478 first-scan checks, 339 established-review animation checks and 96 lifecycle checks. All 108 intercepted production scenarios recorded zero automated clicks.
- `python -X utf8 tests/installed.py` passed 29 headed checks with zero failures and exit code 0. Signed-in Brave remains unverified.

### Provisional Super Reactions

On merged `34791e0` the combined offline probe changed a synthetic secondary WebP at 277 ms and inserted two document classes at 292 ms. The image was unsupported, root verification was prevented and regrouping had zero attempts. The separate five-control strip timed out after 1,000 ms. Six messages and one held reaction remained, with three reactions recognized and two excluded. This reproduces the mechanisms without identifying the actual image or measuring the original animation.

The regression runs one immediate scan with ten original rows, three simplified strips and twelve rows after expansion. It checks regrouping at 804 ms and automatic unselected Super artwork from 951 ms for 4,138 ms. Six messages and six distinct held normal selections survive with zero reaction exclusions, new-row targets, peer targets or dispatches. Recording parity and retained decisions after event eviction are asserted. The headed package case requires trusted toolbar focus return, a loaded secondary sibling, a non-prefix root addition and a long burst before confirmation.

Partial preload, fully preloaded controls, 4,126 ms, short, simultaneous, staggered, interrupted and permanent bursts exercise the independent clocks. Deadline cases require a complete pair before expiry and preserve the ordinary one-second cutoff. Negative cases change the role, asset, origin, scheme, account, accessibility, CSS, selection, owner, variant, control order, strip, row, author, date, focus and navigation. Existing confirmed-strip, established-review, pointer, message precedence and cancellation cases remain in the suites. All resources are synthetic. Chromium cannot establish signed-in Brave compatibility.

### Multiple navigation resources and class serialization

Disposable probes on merged `ced625b` used a changed secondary image at 298 ms, a separate non-prefix class addition at 313 ms and regrouping at 893 ms. The second image alone, the non-prefix addition with an otherwise accepted avatar resize, and the combined sequence each left four of six reactions with zero recovery attempts. The marked decoration, avatar variants, mask, class strings and CSS are synthetic. The timings and different target motivate the cases but do not identify the live artwork or CSS.

The revised fixture checks the original anchor, an explicitly decorative rendition of its avatar and a separate decoration preset. It varies candidate count, delivery order, timing and partial preload. Recording on and off must produce identical targets and counts. Ten original rows supply six eligible messages and six selected reactions even when twelve rows are present. Recovered targets remain held. A separate unselected peer Super Reaction animates for 4,138 ms after review. The original totals and retained evidence survive recovery and event eviction.

Negative cases cover unsupported and hidden sources, unmarked competing avatars, interactive descendants, resource and account switches, missing production history, node changes, responsive sources, repeated writes, independent vetoes and interruption. Root cases distinguish inserted, reordered or normalized additions from removals, duplicate tokens, plain reordering and reversals. Exact attribute selectors change account presentation, grouping, reaction interaction, navigation, composer visibility or obstruction. A source selector also changes grouping without a root write.

The installed multiple-image case uses trusted toolbar focus return to change the second rendered image and insert classes around the original token. It requires six held reactions, no targets from the expanded history and zero fixture actions. These tests cannot establish signed-in Brave behavior.

### First scan continuity

**Control at `858f06aa0a5148aedeabb04a651cd0c1d2dbd093`.** The intercepted ten-row DM uses an open profile sidebar and a selected navigation link with three nested divs, an SVG and a foreignObject containing an HTML image. The parent reported as “other” could have a different live type. The assets, class values, extra sibling and CSS effects are synthetic. The test uses actual browser mutation deliveries and a controlled clock. Six unrelated records precede the image and one follows.

| Isolated change | Unmodified extension | Candidate |
| --- | --- | --- |
| Change the source on a second, hidden image | First image conflict with no retained image decision | Explicit mismatch, still blocked |
| Change only the loaded rendition, then append two root classes separately | Image accepted, root veto, zero successor attempts, four reactions | Independent verification, successful regrouping, six reactions |
| Start a 125 ms Super animation 400 ms after regrouping | Scan ends during rebinding | Original strip verified twice, six holds |

The source, root and heading-loss schedules are 271 / 281 / 754 ms and 264 / 274 / 789 ms. Both run without manual preload. The second also runs with a partial preload. The expanded history contains twelve rows. Ten supply the frozen candidate universe, six own messages qualify, and the two new rows supply no targets. Immediate launch retains six held selections. Partial preload retains three held and three initially admitted selections. The existing preloaded test starts with twelve rows and needs no regrouping. Recording modes agree.

The combined cases place a Super burst during recognition, settlement or rebinding. They cover repeated paint, 4,126 ms of activity, permanent uncertainty, early closure, navigation, unsafe nodes, changes to controls, ownership, variant and selection, and retained evidence after event eviction. A separate post-publication burst is pending at Start and spans a synthetic screenshot-like blur and return. The old revision stays unusable. The new recognition and recovery cases require zero destructive dispatches. The earlier negative cases for a marker on an ordinary reaction remain in place.

The additional headed case uses the installed extension and trusted toolbar focus transfer. Its page supplies the masked avatar, root addition, promotion, expansion and Super animation. It requires six held reactions and zero fixture actions. The test does not simulate native focus or exercise a signed-in client.

**Earlier Windows validation at `46437eb`.** Python 3.13.17, Playwright 1.66.0 and sandboxed Chrome for Testing 160.0.8195.19 ran with disposable offline profiles. Each process used Playwright’s full Chromium executable path.

- `python -X utf8 tests/run.py` passed 2,083 checks, including 448 first-scan checks, 339 established-review animation checks and 96 lifecycle checks. The 108 intercepted production scenarios recorded zero automated clicks.
- The final focused run passed 453 first-scan checks. Five additional cases cover the second immediate schedule, recognition onset with recording on and off, and repeated animation through a pending Start. The shipped code was identical in both runs.
- `python -X utf8 tests/installed.py` passed 28 headed checks. All three runs exited successfully.
- Syntax passed for 17 JavaScript and 10 Python files. JSON, MV3 permissions, local storage and network review, the 16-file package inventory and bytes, the MIT license, five PNG dimensions and checksums, and Git whitespace checks passed. No repository workflows were present.

### Focus handoff regression

**Unchanged baseline.** Before production edits, two intercepted probes against `4895984803698022d13ee078d30dd2a503217d5e` used real Chromium MutationObserver deliveries and the expanded DM fixture. The controlled clock put a changed navigation image source at index 6 of eight records during handoff. Six unrelated attributes preceded it and one followed. A changed HTML class arrived separately. The avatar size query, class strings, noise and DOM fixture are synthetic. Neither live resource nor class meaning was known.

| Source (ms) | Root class (ms) | Recognition rejection (ms) | Baseline delay (ms) | First remaining veto with verified rendition |
| ---: | ---: | ---: | ---: | --- |
| 271 | 283 | 810 | 539 | Root class at 283 ms |
| 252 | 262 | 787 | 535 | Root class at 262 ms |

Both probes promoted the original controls, expanded from 10 rows to 12, removed the nested heading and converted the original row. Both stored the navigation veto, took zero recovery attempts and excluded two of six recognized reactions. These fixtures isolate scope. They omit the first Brave scan's separate preparation failure. The new paired cases still reject at zero attempts on the independent class write, with recording on and off.

**Qualifying image only.** A single verified size or animated format change now leaves the full [regrouping checks](../docs/live-compatibility.md#verified-peer-regrouping) available. All three views preserve the same six eligible messages. The preloaded view has no provisional transition. The earlier author supplies no targets.

| Initial view | Recognized | Reviewed | Held | Admitted reactions | Excluded reactions |
| --- | ---: | ---: | ---: | ---: | ---: |
| Immediate | 6 | 6 | 6 | 0 | 0 |
| Partially scrolled | 6 | 6 | 3 | 3 | 0 |
| Fully preloaded | 6 | 6 | 0 | 6 | 0 |

The first-scan checks compare complete targets and totals across recording modes. The intercepted image can finish during existing viewport samples, fail to load or remain unresolved. Cases cover conflicting peer, asset, origin, URL structure, operator, selection, destination, access, competing links, responsive sources, absent history, replacement, reparenting, detached writes, reversals and continuous writes. Mixed deliveries preserve unrelated vetoes beyond the diagnostic sample. Root changes include hidden controls and a covering layer. The recorder retains an accepted image and a later veto through event eviction. Pending Start, root and history replacement, interruption and spontaneous animation before review remain guarded. No prior test expectation changed.

The additional headed case changes the selected image on the trusted focus event after an actual toolbar launch, checks that positioning has not started, verifies the loaded image and requires the six held reactions after regrouping. It uses no focus override. These fixtures make no live Discord requests and establish no signed-in Brave result.

**Windows validation.** Python 3.13.17, Playwright 1.66.0 and sandboxed Chrome for Testing 160.0.8195.19 used disposable offline profiles. Each command set `CHROMIUM` from Python Playwright's full `chromium.executable_path` for that process.

- `python -X utf8 tests/run.py` completed with 2,054 checks and zero failures, up from 2,006. The 48 new cases bring first-scan coverage from 371 to 419. All 339 review-animation and 96 lifecycle cases passed. The 108 intercepted production scenarios recorded zero automated clicks.
- `python -X utf8 tests/installed.py` completed with 27 headed checks and zero failures, up from 26. The first headed run passed 27 cases but printed the former fixed total. The final run confirmed the corrected summary.
- Two focused development attempts stopped on fixture assumptions. One added a competing image before capture, leaving no unique node to monitor. Separate tests now cover ambiguity at launch and after capture. The other expected a navigation tag outside the recorder allowlist. The assertion now checks the actual competing-navigation predicate. Four supplemental probes outside the totals passed with a nested SVG foreignObject image with and without the root change, a pre-focus source change and an immediately pending source change before publication.
- Syntax passed for 17 JavaScript and 10 Python files. JSON, permissions, local resource and privacy checks, 16-file package allowlist and bytes, five PNG dimensions and checksums, MIT license and Git whitespace checks passed. No repository workflows were present.

### First scope conflict

**Baseline reproduction.** Four probes ran against the unchanged extension at `94f28c837a69cad2869861f6ffa76fe62102987c`. The intercepted expanded-history DM used real Chromium observer deliveries, a controlled clock, the profile sidebar, Everything and both operations. A single synthetic header attribute write was scheduled 10 or 160 ms after first positioning. Promotion was scheduled at 30 ms. History expanded from 10 to 12 rows. Each run kept six eligible messages, reviewed four reactions, excluded two and dispatched nothing.

| Launch | Earlier delivery in ms | Heading removal and rejection in ms | Stage at rejection |
| --- | --- | --- | --- |
| Immediate | 508 or 658 | 768 | Recognition |
| Partially scrolled | 485 or 635 | 735 | Settling |

All four baseline reports showed matching removal and final scope readings, a scope mutation and zero recovery attempts. No preceding classification or originating record explained the rejection. The fixture demonstrates how an earlier conflict can be stored. It cannot identify the actual Brave mutation.

**Regression coverage.** The new 40 checks in `first_scan.py` assert [retained scope evidence](../docs/reaction-diagnostics.md#scope-conflicts-during-regrouping) separately for simultaneous candidates. They verify promotion and confirmation state, the first and subsequent writes, timing, independent checks and the zero-attempt veto. Both launch patterns compare recorded and unrecorded targets and totals, including the absence of the additional observer registration when disabled.

The cases cover direct and nested targets, overlapping ancestors, text, inserted and removed roots, replacement and movement, redundant and reversed writes, unavailable history, changed operator, missing selection and disabled access. They include a conflict after 100 unrelated records, conversion, quarantine, stabilization, preparation, pending publication, established review, Start and retry drains. The first veto survives more than 5,719 evicted events, closure and retry. Cancellation and navigation keep their existing boundaries. Privacy assertions inspect serialized attempts including previous attempts. All new scenarios require zero dispatches. Existing regrouping, preceding-message paint, spontaneous Super Reaction recovery and negative decision assertions remain in force.

**Windows validation.** Python 3.13.17, Playwright 1.66.0 and sandboxed Chrome for Testing 160.0.8195.19 used the full Playwright Chromium executable path in the process environment, disposable profiles and intercepted offline fixtures.

- `python -X utf8 tests/run.py` passed 2,006 checks with zero failures, up from 1,966. First-scan coverage grew from 331 to 371. All 339 review-animation and 96 lifecycle checks passed. The 108 intercepted production scenarios recorded zero automated clicks.
- `python -X utf8 tests/installed.py` passed all 26 headed checks with zero failures. Both full suites completed on their first run. During fixture development one baseline timer fired before scanning and two focused runs stopped on test timing assumptions. The probes now schedule from positioning, distinguish the transition to settling and allow a retry to finish before checking idle state.
- Syntax passed for 17 JavaScript and 10 Python files. Manifest JSON, MV3 permissions, privacy and resource checks, the 16-file package allowlist and byte comparison, five PNG dimensions and checksums, MIT license and Git whitespace checks passed. No repository workflows were present. Offline results do not establish signed-in Brave compatibility.

### Verified regrouping

On unchanged `990166cacea75d5fbcc7c74333347a7345aff2df`, all 237 first-scan checks passed. Both valid 10-to-12 expansions below reproduced the original two exclusions. The same fixtures now verify the following results. Each keeps six eligible messages and dispatches zero actions.

| Initial view | Change during discovery | Recognized | Reviewed | Held | Admitted reactions | Excluded reactions |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Immediate | Recognition | 6 | 6 | 6 | 0 | 0 |
| Intermediate | Settling | 6 | 6 | 3 | 3 | 0 |
| Preloaded | None | 6 | 6 | 0 | 6 | 0 |

**Separate preceding write.** On unchanged PR head `73a336e5d11781d7f1470927befaf5da77ac8e1e`, four offline Chromium probes reproduced the blanket guard with real observer deliveries. In both launch patterns a text color write on the new author row 10 ms after conversion left four reviewed reactions and two exclusions. The same write after successful recovery ended both established reviews. The [recorder ordering](../docs/live-compatibility.md#later-changes-on-the-preceding-message) explains why the earlier preceding-write count matters. That recording cannot establish the actual change was paint.

The corrected cases keep the totals above for the separate color write and a spontaneous decorative fade. The preceding message also has a selected normal reaction, which never enters review. Tests compare recorded and unrecorded targets, scrolls and counters. They cover a pending avatar, restarting the clean pair without more time, continuous writes, overlap with original-strip suspension and retained rejections after eviction. Negative deliveries include a valid paint write mixed with a material change, hidden or obstructing styles, group and identity conflicts, detached mutations and a conflict beyond the diagnostic sample. One probe exposed a temporary duplicate of the preceding timestamp ID outside the group. The guard now also tracks the preceding time, qualifying text and reaction strip IDs through renames and removals. Cancellation, navigation, permission and account changes still stop recovery. Final publication and Start both check pending writes. All new checks require zero destructive dispatches.

**Changed expectations.** The two expansions, the 1,970 offset case and the first scan in the reopen test previously required retirement, four reactions and no preparation for the affected pair. Now the original binding still retires. Only a witnessed insertion and exact nested-heading conversion with an adjacent new peer head, the same instant on a unique new marker and a stable original control inventory can restore the held pair to preparation. The first two expansions check stage, timing, unchanged controls and surviving anchors, no new targets, recording parity and retention after event eviction. Reopening and repeat scans keep the original holds. The historical node comparison is now `originalBindingIntact`, separate from the successor decision.

**Rejection controls.** The original missing, late, invalid, competing and initially loaded groups still fail. New cases reject even a valid nonadjacent continuation, an insertion outside the removal delivery, a reverted write before loss, simultaneous or detached mutations, a conflict beyond the diagnostic sample and a pending reversal before publication. A pending avatar must load in time. The date case keeps the original row's last local millisecond with the preceding message outside the interval. A next-day replacement fails. Tests also cover unselected siblings, changes during preparation, pending Start mutations, stale commands after spontaneous animation and a variant change after a clean rescan. The installed toolbar checks exercise removal alone, qualifying regrouping and preloading separately.

**Validation.** Windows with Python 3.13.17, Playwright 1.66.0 and sandboxed Chrome for Testing 160.0.8195.19. Both commands used the full Playwright Chromium executable path in the process environment, disposable profiles and intercepted offline fixtures.

- `python -X utf8 tests/run.py` passed 1,966 checks with zero failures, up from 1,915. The 51 new first-scan checks bring that group from 280 to 331. All 339 review-animation and 96 lifecycle checks passed. The 108 intercepted production scenarios recorded zero automated clicks.
- `python -X utf8 tests/installed.py` passed 26 headed checks with zero failures. The count is unchanged from the earlier PR head. Three attempts stopped on a native picker timeout, popup session loss and tab focus loss in the removal case. The complete suite then passed in isolation with a fresh profile and unchanged assertions.
- Syntax passed for 17 JavaScript files and 10 Python files. Manifest JSON, MV3 permissions, privacy and resource checks, 16-file allowlist and package bytes, five PNG dimensions and checksums, MIT license and Git whitespace checks passed. No repository workflows were present.

These checks establish offline behavior only. Signed-in Brave and live actions remain unverified.

### Nested heading successor evidence

On `2d3ba9039f905573c549ae20a2b2db7df6f2d636`, the unchanged extension passed 212 first-scan checks including six new reproductions. Real observer deliveries after nearest-edge positioning removed a nested H3, timestamp and avatar and inserted a time-bearing span under the same parent. The original row and wrapper survived without a local username. All six cases expanded from 10 to 12 rows and recognized six selections. A valid newly loaded peer head, an invalid boundary and two competing heads produced the same removal and exclusion in each launch pattern. That result is deliberate safety policy. The controlled reports do not identify which structure, if any, occurred in Brave.

The PR #72 baseline fixtures use Playwright's clock for a late focus-wait timer and the renderer delays. They keep normal geometry sampling, scrolling, observer delivery, discovery deadlines and preparation. Times below are milliseconds from the start of recording. All three views have six eligible messages.

| Initial view | History offset | Position and loss | Stage | Recognized | Reviewed | Held | Admitted reactions | Excluded reactions |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Immediate | 2,467 → 603 | 498 → 768 | Recognition | 6 | 4 | 4 | 0 | 2 |
| Intermediate | 1,679 → 603 | 475 → 735 | Settling | 6 | 4 | 1 | 3 | 2 |
| Preloaded | 12 rows | No positioning | Initial | 6 | 6 | 0 | 6 | 0 |

The [recorder](../docs/reaction-diagnostics.md#nested-peer-heading-loss) distinguishes candidate groups, original scope, path validity, same-name account changes, matched times on replaced nodes, lost and duplicate dates, original row and wrapper changes, changed controls and a reversed selection write. The 31 added checks include interrupted scans, late evidence, bounded insertion samples, eviction of the removal event and recorded versus unrecorded target and scroll parity. New cases dispatch no action. Earlier negative tests, held rescans, native focus, single-target, post-animation and overlapping-deadline assertions remain in place.

**Windows validation.** Python 3.13.17 and Playwright 1.66.0 used the full Playwright Chromium path, sandboxed Chromium and disposable offline fixtures. The initial full run stopped when the package audit matched a module-loading keyword in a comment. After rewording the comment, the unchanged audit and all 1,872 checks in `python -X utf8 tests/run.py` passed, including 237 first-scan, 339 review-animation and 96 lifecycle checks. The headed `python -X utf8 tests/installed.py` passed all 25 checks with native focus assertions. Syntax checks passed for 17 JavaScript and 10 Python files. Manifest JSON, permissions, privacy, the 16-file package allowlist, package byte comparisons, five PNG dimensions and checksums, MIT license bytes and Git whitespace checks passed. No repository workflows were present. Signed-in Brave and live actions remain unverified.

### Overlapping revalidation

On PR #71 head `0a0f090`, an intercepted Chromium fixture using the shipped observer reproduced the [overlapping deadline defect](../docs/live-compatibility.md#revalidation-while-another-strip-is-suspended). Both strips animated through 880 ms. A cleared at 915 ms and verified at 930 and 980 ms. The control case retained all six targets. With an accepted style change at 990 ms and B clearing at 995 ms, the 1,000 ms check dropped A's three targets while retaining a stale diagnostic success.

The 26 additional lifecycle checks use Playwright's clock and actual mutation delivery. They exercise writes at 990, 999 and 1,001 ms, repeated and continuous writes, expired authorization during three sibling renewals, a new verified animation, three settlement orders, material conflicts, navigation, closure and rescan. The corrected 990 ms case completes both pairs at 1,050 ms. Assertions compare exact targets, bindings, monitoring, persistent holds, admission, exclusions, recorded and unrecorded decisions, previous and current pairs after event eviction, stale commands and zero dispatch. Earlier timing and failure cases remain in the suite.

**Windows validation.** Python 3.13.17, Playwright 1.66.0, Chromium 160.0.8195.19 and Node 26.15.0. The 26 focused cases passed, followed by all 96 lifecycle checks with the additional history and parity assertions. The full `python -X utf8 tests/run.py` run passed 1,841 checks. The headed `python -X utf8 tests/installed.py` run passed 25 checks with native focus assertions intact. Both used the full Playwright Chromium executable path, sandboxed Chromium and offline disposable fixtures. All 17 JavaScript and 10 Python files passed syntax checks. Manifest JSON, version, permissions, package privacy audit, all 16 packaged files, license bytes and Git whitespace checks passed. No repository workflows were present. Signed-in Brave and live actions remain untested.

### Post-animation stabilization

The Windows baseline at `f6784156f620a8480cf9812b8c33d588d3fa57dc` passed 1,772 offline checks, including 42 lifecycle checks, and 25 headed installed checks. Two passing lifecycle cases demonstrated the defect. After 960 ms of paint and 100 ms of additional time, the original code had removed the strip. An additional intercepted reproduction with five controls on the affected row and six reviewed reactions overall lost three targets for both 29 and 33 ms gaps, with recording on and off. See the [timing analysis and release notes](../docs/live-compatibility.md#post-animation-stabilization-in-established-reviews).

**Changed expectations.** The clean 960 ms case now requires the original target and a verified 50 ms pair. The adjacent-scan exclusion case adds three style writes 40 ms apart so that no fresh pair fits. It still requires loss of the entire strip and its monitoring, zero recoveries and readmission on a fresh scan. The expected diagnostic reason is now `stabilization deadline` because the row received a separate interval. The panel consent case holds hover until 960 ms and checks the disabled controls again between readings. Discovery and native focus expectations are unchanged.

**Coverage.** The five-control fixture compares the exact target list, individual bindings, monitored identities and prior-scan correlations. It checks production parity with recording off and on and forces event eviction after recovery. Clock tests cover the old boundary from 100 ms before through 1 ms after, a late first reading, delayed second readings through 190 ms, competing rows, interruptions, rescan and closure. The review fixtures repeat material conflicts between readings and exercise real pointer entry and exit, temporary controls, inner ownership, focus changes and consent. Seven additional offline probes covered a marker pulse, one cosmetic reset, a 49 ms short turn followed by 100 or 101 ms, 16 custom emoji cycles per recording setting and exclusion while a sibling was still suspended.

**Windows validation.** Python 3.13.17, Playwright 1.66.0, Chromium 160.0.8195.19 and Node 26.15.0. Both suites used Playwright's full Chromium executable path in the process-local `CHROMIUM` variable, disposable profiles, sandboxed Chromium and intercepted offline fixtures. The first candidate `python -X utf8 tests/run.py` exited 1 in the package audit. The source scanner matched the standalone word `require` in a new comment. Rewording that comment cleared the unchanged audit. The full rerun passed **1,815 offline checks** including **70 lifecycle** and **339 review animation** checks. Focused runs passed 62 and then 70 lifecycle cases as coverage grew, plus 30 selected review checks. Both candidate runs of `python -X utf8 tests/installed.py` passed **25 checks**, including the run after the comment edit. The earlier intermittent native focus and popup closure failures did not recur here.

All 17 JavaScript and 10 Python files passed syntax checks. Manifest JSON, version 2.0.0, permissions, privacy audit, 16-file package, license and source byte comparisons and `git diff --check` passed. No repository workflow files were present. No signed-in Brave session or live action was tested.

### Reaction lifecycle diagnostics

The [coverage matrix](../docs/reaction-diagnostics.md) maps the new fields to the production paths. `tests/lifecycle.py` runs in the main suite. It also runs independently with `CHROMIUM` set to Playwright's Chromium executable. The timing fixture alternates recording on and off across 12 scans each on preloaded intercepted history. Wall time includes the Playwright call, the existing passive snapshot when enabled and the synchronous scan. This small sample does not bound observer cost, real timer jitter or live-site performance.

The retry attribution revision passed **1,772 offline checks**, including **42 lifecycle checks**, on Windows. The first headed run on the final revision exited with code 1 after 13 passes. After the server feedback export, Chromium reported that the popup target was missing at `Target.closeTarget` on line 478 of `tests/installed.py`. A second run exited with code 1 after eight passes at the five-second wait for native focus on line 389, called from line 408. Both failures remain unexplained. Paired runs on the original PR head and final correction then passed **25 installed checks each** with fresh disposable profiles and identical tests. Preloaded scan medians in the offline run were 8.53 ms off and 20.65 ms on. Session fixtures compare actual panel messages with recording enabled and disabled. They cover sibling failures, Super Reaction activity, replacement, detachment, reused controls, whole-strip exclusion and recovery. Isolated comparisons also vary candidate order, ambiguous matches, historical exclusions and recorder loss. The installed suite and native focus requirements are unchanged from the earlier candidate.

On Windows with Python 3.13.17 and Playwright 1.66.0, the unmodified baseline at `5bb8a7e` passed 1,730 offline checks. Its headed suite stopped after 20 passes at the simplified-count assertion on line 596. The preceding export persisted Debug Mode into a Normal Mode case. The fixture now explicitly selects Normal Mode for that case. The same baseline extension then passed 25 installed checks. An initial candidate run stopped after 17 passes at the native blur/focus sequence assertion on line 540. The assertion now includes the observed event sequence on failure. Paired runs of the baseline extension and candidate passed all 25 checks without changing the required events. The initial failure remains unexplained. No native events were synthesized to satisfy it.

A separate focused run measured median synchronous scans at 2.58 ms with recording off and 6.69 ms with recording on. A second experiment timed a peer Super Reaction beside a selected normal control, with 2,100 ms of virtual animation and 180 ms of virtual recovery. Across eight repetitions per setting, baseline median wall time was 28.82 ms off and 28.47 ms on. Candidate medians were 28.44 ms off and 28.56 ms on. Compact JSON for that single attempt grew from 66,393 to 85,523 bytes. The animation measurement excludes initial scan and serialization. Virtual time, browser automation overhead, concurrent tests and host load limit precision. Small differences do not establish zero overhead. Signed-in Brave and live operations remain unverified.

### Peer Super Reaction ownership markers

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,730 checks with zero failures**. The headed installed suite passed 18 checks, then stopped at a native focus-event assertion. Windows validation was not available in this environment. Signed-in Brave remains unverified.

A peer Super Reaction that carries an ownership class or label inside an already-recognized reaction does not invalidate a settled review when it animates automatically on first appearance or on hover. The “did not stabilize” exclusion does not fire for that temporary marker. The previously accepted temporary SVG, animation-class, and control-count shapes remain accepted. A real change to identity or selection still invalidates. A change to the verified group’s own ownership class still invalidates. Your own Super Reaction path remains unchanged. Existing Direct Message scan, review, and confirmation paths remain in place. Recording parity and zero destructive dispatches are required. See [Peer Super Reaction ownership markers](../docs/live-compatibility.md#peer-super-reaction-ownership-markers).

### Temporary reaction animation shapes

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,718 checks with zero failures**. The headed installed suite passed 18 checks, then stopped at a native focus-event assertion. Signed-in Brave remains unverified.

An already-settled review stays valid when a verified reaction’s group temporarily shows an aria-hidden SVG with no use or image, an SVG with a use or image, or an animation class. A temporary difference in the number of controls under the group is also held. The animation timeout does not exclude the strip for those temporary shapes. When the original shape returns, the review stays valid. A real change to identity, ownership, or selection still invalidates. Existing Direct Message scan, review, and confirmation paths remain in place. Recording parity and zero destructive dispatches are required. See [Temporary reaction animation shapes](../docs/live-compatibility.md#temporary-reaction-animation-shapes).

### Review panel text

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,708 checks with zero failures**. The headed installed suite passed 18 checks, including the simplified normal-mode counts and the Debug Mode structured summary on the installed review paths that ran, then stopped at a native focus-event assertion. Signed-in Brave remains unverified.

Normal mode shows only `Messages: N` and `Reactions: N`. Debug Mode shows the structured summary with eligible, held, excluded, rows, exclusions, and status. After the initial scan settles, a non-material revision does not rewrite the visible text. A material change updates the text. Animation suspension blocks Start without rewriting the settled counts. The single-target gate is silent in normal mode and appears as a status reason in Debug Mode. Existing Direct Message scan, review, and confirmation paths remain in place. Recording parity and zero destructive dispatches are required. See [Review panel text](../docs/live-compatibility.md#review-panel-text).

### Debug Mode diagnostic controls

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,698 checks with zero failures**. The headed installed suite passed 18 checks, including the default hidden diagnostic controls, Debug Mode reveal, recording and export while Debug Mode is on, unchecking to hide the controls again, and checkbox persistence, then stopped at a native focus-event assertion. Verified main failed the headed installed suite earlier, at a stale `extensionVersion` assertion of `2.0` against the shipped `2.0.0` manifest. Signed-in Brave remains unverified.

The default popup hides **Record Diagnostics**, the recording help text, **Collect snapshot** and **Export Diagnostic Report** while **Enable Debug Mode** is unchecked. The Enable Debug Mode checkbox remains visible at the bottom of the panel. Checking it shows those diagnostic controls in their existing positions. Unchecking it hides them again and turns recording off. The checked state persists after the panel closes and reopens. While the diagnostic controls are shown, recording and export still work. Existing Direct Message scan, review and confirmation gates remain in place. Recording parity and zero destructive dispatches are required. See [Debug Mode diagnostic controls](../docs/live-compatibility.md#debug-mode-diagnostic-controls).

### Version 2.0.0 conversation types and Debug Mode

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,693 checks with zero failures**. The headed installed suite passed 15 checks, including the new default Direct Messages list, Debug Mode reveal and checkbox persistence, then stopped at a native focus-event assertion. Verified main failed that same installed assertion in this environment. Signed-in Brave remains unverified.

The default popup lists only Direct Messages. Checking **Enable Debug Mode** lists the other recognized conversation types without a “Planned Feature” or “unavailable” label. Unchecking it restores Direct Messages only. The checked state persists after the panel closes and reopens, including a simulated session restart in the intercepted fixture. Selecting Server Text Channels in Debug Mode runs the existing scan and review and does not enable Moderator Mode. Existing Direct Message scan, review and confirmation gates remain in place. `manifest.json` reports version 2.0.0. Recording parity and zero destructive dispatches are required. See [Version 2.0.0 notes](../docs/live-compatibility.md#version-200-conversation-types-and-debug-mode).

### Test 39 presentation animation with live control-count drift

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,683 checks with zero failures**. The headed installed suite passed 13 checks, then stopped at a native focus-event assertion. Verified main failed that same installed assertion in this environment. Signed-in Brave remains unverified.

`review_animation.py` first records that verified main ended review with a control-count conflict when a presentation hover’s live reading temporarily dropped a control. The corrected cases keep the recognized, hit-testable and held counts through the first hover, continued hover and simulated scroll, including when the live reading reports a different control count. Explicitly unsafe schemes, interactive elements, `foreignObject` content, non-whitespace text, and identity, ownership or selection attributes still invalidate. The cases also cover repeated animation, selected and unselected normal and Super Reaction controls, custom and Unicode emoji, focus loss and restoration, first scan then Scan again with continued hover, recording parity and zero dispatches. See [Test 39 interpretation](../docs/live-compatibility.md#test-39-presentation-animation-with-live-control-count-drift).

### Test 38 stable counts through presentation animation

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,659 checks with zero failures**. The headed installed suite passed 13 checks, then stopped at a native focus-event assertion. Verified main failed that same installed assertion in this environment. Signed-in Brave remains unverified.

`review_animation.py` first records that verified main kept the review open, then reduced recognized reactions after a continued presentation hover. The corrected cases keep the recognized, hit-testable and held counts through the first hover, continued hover and simulated scroll. Explicitly unsafe schemes, interactive elements, `foreignObject` content, non-whitespace text, and identity, ownership or selection attributes still invalidate. The cases also cover repeated animation, selected and unselected normal and Super Reaction controls, custom and Unicode emoji, focus loss and restoration, first scan then Scan again with continued hover, recording parity and zero dispatches. See [Test 38 interpretation](../docs/live-compatibility.md#test-38-stable-counts-through-presentation-animation).

### Test 37 unmarked effects wrapper vector references

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,635 checks with zero failures**. The headed installed suite passed 13 checks, then stopped at a native focus-event assertion. Verified main failed that same installed assertion in this environment. Signed-in Brave remains unverified.

`review_animation.py` first keeps the previous rejection of an unsafe or unverified `<use>` or `<image>` outside an attached effects wrapper. It then reproduces the owner sequence with an accepted outer effect, a nested wrapper without `aria-hidden`, a delayed SVG containing a relative `<image>` and a fragment `<use>`, and focused hover on the first scan. Presentation vector references inside that unmarked wrapper are accepted, including after **Scan again**. Explicitly unsafe schemes, interactive elements, `foreignObject` content, non-whitespace text, and identity, ownership or selection attributes still invalidate. The cases also cover repeated animation, selected and unselected normal and Super Reaction controls, custom and Unicode emoji, focus loss and restoration, first scan then Scan again with continued hover, recording parity and zero dispatches. See [Test 37 interpretation](../docs/live-compatibility.md#test-37-unmarked-effects-wrapper-vector-references).

### Test 36 pending presentation vector references

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,607 checks with zero failures**. The headed installed suite passed 13 checks, then stopped at a native focus-event assertion. Verified main failed that same installed assertion in this environment. Signed-in Brave remains unverified.

`review_animation.py` first keeps the previous rejection of an unsafe or unverified `<use>` or `<image>`. It then reproduces the owner sequence with an accepted outer effect, a nested marked wrapper, a delayed SVG containing a vector reference that is empty or not yet set, and focused hover on the first scan. Pending references inside a verified decorative layer are accepted, including after **Scan again**. Explicitly unsafe schemes, interactive elements, `foreignObject` content, non-whitespace text, and identity, ownership or selection attributes still invalidate. The cases also cover repeated animation, selected and unselected normal and Super Reaction controls, custom and Unicode emoji, focus loss and restoration, first scan then Scan again with continued hover, recording parity and zero dispatches. See [Test 36 interpretation](../docs/live-compatibility.md#test-36-pending-presentation-vector-references).

### Test 35 presentation vector references

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,578 checks with zero failures**. The headed installed suite passed 13 checks, then stopped at a native focus-event assertion. Verified main failed that same installed assertion in this environment. Signed-in Brave remains unverified.

`review_animation.py` first keeps the previous rejection of a non-fragment `<use>` or `<image>` outside a verified layer. It then reproduces the owner sequence with an accepted outer effect, a nested marked wrapper, a delayed SVG containing a presentation vector reference classified as external, and focused hover. Local fragments and presentation asset references inside a verified decorative layer are accepted. Scripted references, missing references, interactive elements, `foreignObject` content, non-whitespace text, and identity, ownership or selection attributes still invalidate. The cases also cover repeated animation, selected and unselected normal and Super Reaction controls, custom and Unicode emoji, focus loss and restoration, first scan then Scan again with continued hover, recording parity and zero dispatches. See [Test 35 interpretation](../docs/live-compatibility.md#test-35-presentation-vector-references).

### Test 34 local fragment references

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,555 checks with zero failures**. The headed installed suite passed 13 checks, then stopped at a native focus-event assertion. Verified main failed that same installed assertion in this environment. Signed-in Brave remains unverified.

`review_animation.py` first keeps the previous rejection of `<use>` and `<image>` without a local fragment. It then reproduces the owner sequence with an accepted outer effect, a nested marked wrapper, a delayed SVG containing a local `<use>`, and focused hover. Local `href="#…"`, `xlink:href="#…"` and local `<image>` references inside a verified decorative layer are accepted. External URLs, absolute or relative paths, missing references, interactive elements, `foreignObject` content, non-whitespace text, and identity or ownership attributes still invalidate. The cases also cover repeated animation, selected and unselected normal and Super Reaction controls, custom and Unicode emoji, focus loss and restoration, first scan then Scan again with continued hover, recording parity and zero dispatches. See [Test 34 interpretation](../docs/live-compatibility.md#test-34-local-fragment-references).

### Test 33 structural decorative animation

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,524 checks with zero failures**. The headed installed suite passed 13 checks, then stopped at a native focus-event assertion. Verified main failed that same installed assertion in this environment. Signed-in Brave remains unverified.

`review_animation.py` reproduces the owner nested-SVG sequence with an accepted outer effect, a nested marked wrapper and a delayed complex SVG containing elements outside the old closed set. Arbitrary gradients, masks, nested groups and unknown presentation elements inside a verified decorative layer are accepted. Interactive elements, `foreignObject` content, resource references, non-whitespace text, and identity or ownership attributes still invalidate. The cases also cover repeated animation, selected and unselected normal and Super Reaction controls, custom and Unicode emoji, focus loss and restoration, first scan then Scan again, recording parity and zero dispatches. See [Test 33 interpretation](../docs/live-compatibility.md#test-33-structural-decorative-animation).

### Test 32 decorative SVG presentation

On this Linux environment, Python 3.12.3, Playwright 1.66.1 and Chrome for Testing 161.0.8219.4, `python -X utf8 tests/run.py` passed **1,509 checks with zero failures**. The headed installed suite passed 13 checks, then stopped at a native focus-event assertion. Verified main failed that same installed assertion in this environment. Signed-in Brave remains unverified.

`review_animation.py` reproduces the 47 ms unfocused and 41 ms focused sequences with an accepted outer effect, a nested marked wrapper and a delayed SVG deeper than the diagnostic sample. Presentation and namespace attributes can recover. Rendering, resource, interaction and unknown attributes still invalidate, including an unsafe descendant beyond the sample. The cases also cover repeated nested paints, focus loss and restoration, movement between reactions, existing effect markup, one continuous scan-failure-rescan-hover-focus session, recording parity and zero dispatches.

`first_scan.py` compares heading-loss and preloaded rescans on equivalent stable fixtures. Separate cases leave unidentified SVG, leftover animation or existing nested effect markup on one remaining host and require the reduced recognized count to match the exclusion. See [Test 32 interpretation](../docs/live-compatibility.md#test-32-decorative-svg-presentation).

### Test 31 reaction mutation evidence

`review_animation.py` extends the 40 and 41 ms sequences with a 42 ms paint under a previously admitted hidden effect. It compares compact and formatted graphics, cleanup, replacement and mixed unsafe contents. Cases check parent, changed root and failing descendant references, class reversals, marker loss, same-delivery insertion, bounded sampling and retention after timeline eviction or session closure. A deep focusable descendant must still invalidate beyond the diagnostic sample. Both recording modes require zero dispatches. See [Test 31 interpretation](../docs/live-compatibility.md#test-31-reaction-mutation-evidence).

### Test 30 reaction animation and late discovery

`review_animation.py` stages nested graphics at 40 and 41 ms in 12-row reviews with six messages and six reactions. It compares focused and unfocused sessions, selected normal and unselected Super Reaction hover, visibility after a held replacement, recording parity, local comparison references and stale commands. Rejection cases separate decorative graphics from text, interactive nodes, unrelated classes, ownership changes and moved or replaced controls.

`first_scan.py` clears the marker at 900, 950, 970, 980 and 995 ms and repeats a same-document scan at 972 ms. It checks the real gap between readings on the controlled clock. Readings at 1,000 and 1,005 ms, an overdue timer, cancellation, renewed animation and an eight-host visit with only 20 ms left test the boundaries. Observation and recovery require zero dispatches. See [Test 30 interpretation](../docs/live-compatibility.md#test-30-reaction-animation-and-late-discovery).

### Test 29 reaction animation during review

`review_animation.py` uses Chromium pointer input, the closed panel and a controlled clock. It covers unselected and selected chips, both variants, repeated and overlapping animations, stale commands, completed consent, recording, scope conflicts, cancellation and row isolation. It checks the reviewed subset and action ledger before and after recovery. A separate test verifies a real deselection produces a different diagnostic from an unavailable reading.

The replacement regressions repeat the panel’s accepted control clone, then animate that control, an unselected sibling or a different row. They compare panel consent, revisions, diagnostic totals and scoped holds across repeated strip changes, a simplified interval, rescanning and reopening. A same-turn animation on the outgoing strip fails closed. Changing the detached strip after an accepted replacement has no effect. A class pulse on the new strip still suspends review.

`first_scan.py` places a stationary pointer before positioning and waits for Chromium to deliver pointer entry. The fixture responds by animating the artwork. The existing “after confirmation” case is still scanning when the marker appears. Separate cases check strict held preparation and preservation of holds during an established review. See [Test 29 limits and interpretation](../docs/live-compatibility.md#test-29-reaction-animation-during-review).

### Test 28 first launch observation and review counts

The intercepted DM cases in `first_scan.py` use virtual time. One animating sibling makes three reactions unreadable together. The table shows the original 10-row scope with six independently eligible messages. Each retained reaction stayed held.

| Synthetic change | Selected normal reactions observed | Standalone reactions retained | Incomplete rows |
| --- | ---: | ---: | ---: |
| Artwork settles after 300 or 825 ms | 6 | 6 | 0 |
| Animation persists through timeout | 3 | 3 | 1 |
| Same timeout plus loss of a separate nested heading | 3 | 1 | 2 |

The two settling cases compare recording on and off, including scroll requests. Other cases cover a late single reading, delayed promotion, initial animation without a scrollport, an eight-host limit with a slow focus return, interruption, identity changes and same-document review history. The closed panel fixture compares the initial and rebound revisions. The popup fixture downloads the JSON after closure and checks the displayed counts and reference against that attempt. The browser transport and focus in these checks are simulated. See [Test 28 interpretation and limits](../docs/live-compatibility.md#test-28-first-launch-observation-and-review-counts).

#### Animation between clean readings

On `94aeb11`, an originally simplified two-reaction strip became interactive at 30 ms. A separate mutation at 40 ms marked one image as animating. The scan stopped at 40 ms in all eight runs below, with recording on and off. The recorded failures listed animation as the only reason. After the fix the same ten-row fixture retains six independently eligible messages in every run.

| Animation after the first reading | Stable selections | Held reactions in review | Recognized then excluded |
| --- | ---: | ---: | ---: |
| Clears at 90 ms | 6 | 6 | 0 |
| Clears at 90 ms, returns at 110 ms, clears at 190 ms | 6 | 6 | 0 |
| Persists through the 1,000 ms visit | 4 | 4 | 2 |
| Clears at 980 ms with Test 30 stabilization time | 6 | 6 | 0 |
| Clears at 980 ms and returns at 990 ms | 4 | 4 | 2 |
| Clears at 980 ms, returns at 990 ms and clears at 995 ms | 6 | 6 | 0 |

The virtual clock checks the gap after the final clear. The paired runs compare targets, counts and scroll requests. A separate focus handoff preserves three initially admitted reactions while two provisional selections time out. Cancellation and reopening retain the scoped holds. Conflicting evidence and animation on a confirmed binding still stop the scan. These checks require zero action dispatches.

### Test 27 peer heading loss

On base `68933af1279c0a96f17952b023d4cb8e0e927f78`, the intercepted SPAN fixture reproduced a first-scan stop with `removed monitored ancestor`. The simulated history moved from 2304 to 1295 and then 603. At 258 ms after positioning, two hosts had been visited and all six selected reactions had been recognized and held. Removing the first H3 disconnected the username and time while leaving the row connected. No successor was present.

| Intercepted DM on the first attempt | Own messages | Standalone reactions | Held | Result |
| --- | ---: | ---: | ---: | --- |
| Stable SPAN headings, three simplified peer hosts | 6 | 6 | 6 | Review |
| First nested heading removed, absent or replaced later | 6 | 4 | 4 | Review with one host excluded |
| Synthetic regrouping with earlier rows inserted | 6 | 4 | 4 | Review with one host excluded, no new targets |
| Preloaded continuation and interactive controls | 6 | 6 | 0 | Review without positioning |

The selected chips comprise five Unicode reactions and one custom reaction. The fixture uses synthetic identities and delays. Regrouping is a hypothesis. The focused runner uses simulated focus, virtual time and several viewport heights and offsets. It checks cancellation, scope and selection reversals, independent identity evidence, original row loss, shared groups, rendering timeout, held provenance on reopening and pending mutations at confirmation. The installed runner separately checks real toolbar focus return with the nested heading removal and preloaded layouts. Both use intercepted pages with the profile visible. These checks do not establish signed-in behavior or Brave support.

### Test 26 preliminary heading verification

The intercepted first-scan fixture loads ten rows with a profile sidebar, a reply, media and a peer group. One special message is excluded. Six own messages and three normal reactions (one custom) qualify initially. Two simplified hosts supply another three selected normal reactions after positioning. A later arrival cannot enter the original scope. The second movement and heading swap occur independently of the earlier recycling threshold.

| First attempt | Verified result |
| --- | --- |
| Base `aa192d979c9b4c4dbee7cfdb6232a8c2917cf04a` | Focus returned at 261 ms. Nearest-edge positioning at 450 ms moved history from 1731 to 1222. At 868 ms, with offset 603, removal of the username ancestor ended settling before any pin or review. |
| Same fixture with preliminary verification | One review with six messages, six reactions, three held, nine admitted and zero actions. No automatic retry. Recording on and off produced the same targets. |

The 418 ms timer belongs only to the fixture. Additional cases cover promotion and replacement in one delivery, direct opening at the bottom, preloaded history at the top, middle and near the bottom, different pane sizes and CSS zoom. Negative cases include same-name account changes, reversals, missing and conflicting evidence, duplicate identities, group breaks, lost hosts, repeated replacements, post-discovery swaps and confirmation with a queued mutation. Earlier focus, hold, cancellation, obstruction and timeout tests still run unchanged.

Windows, Python 3.13.17, Playwright 1.66.0 and Chrome for Testing 160.0.8195.19 passed **96 focused checks**, **1,271 full-suite checks** (including the focused checks, 510 adapter checks and 36 diagnostic checks) and **18 headed installed checks** with zero failures. All 108 intercepted production scenarios recorded zero automated clicks. Native focus transfer and the heading transition at 110% browser zoom passed in a disposable offline profile.

The first installed run encountered a Windows sharing error reading a just-created report. The harness now waits for the same download to become readable within the existing eight-second deadline. The successful rerun retained every assertion. These fixtures cannot establish the structure of a live replacement or compatibility with Brave.

### Test 25 history movement

Verified base `cef4c4474e506119d87f4ac4d0632ac1f3fe11b6`. Use the [Windows commands below](#test-24-first-scan-and-retry-evidence). The new cases run in `first_scan.py`, the full runner and the installed toolbar test.

The intercepted DM has an open profile sidebar, six eligible own messages, one special row, three initially interactive normal reactions and two grouped continuations. The outer history scrollport starts at 1903. The fixture promotes both simplified strips 24 ms after positioning, shifts history at 130 and 300 ms, appends an unrelated row and changes presentation. Crossing a synthetic leading boundary also replaces the parent of a monitored timestamp at 300 ms. This models a possible failure mechanism. The live mutation and source of movement remain unknown.

| Simulated focus return at 266 ms | Observed behavior |
| --- | --- |
| Verified base | Centering moved history to 668. Preparation began at 652 ms. The ancestor replacement ended the scan at 750 ms with an available hit and zero dispatches. |
| Nearest edge alone, with transient clipping | History moved to 882 and avoided recycling. Preparation still requested a second scroll at 652 ms. |
| Nearest edge and settling, same transient clipping | One positioning request. History settled at 1002 ms before preparation. Review completed with all three holds and no clicks. |

On Windows, Python 3.13.17, Playwright 1.66.0 and Chrome for Testing 160.0.8195.19 passed **69 focused checks** and **1,244 full-suite checks**, including the focused checks, with zero failures. The 108 intercepted production scenarios recorded zero automated clicks. The new cases exercise both recording modes, original scope, independently moving hosts, interrupted waits, controlled replacements, changed and reverted evidence, trial invalidation, retry history and holds across reopening.

**17 headed installed checks passed** with a disposable offline profile. The new installed case uses real popup focus transfer and the outer element’s native scroll event. The fixture supplies the delayed rendering and offsets. The panel showed six messages, six standalone reactions, ten original rows, three held reactions and a blocked experimental Start on the first attempt. No action was confirmed in this case. These checks do not establish signed-in Discord or Brave compatibility.

### Test 24 first scan and retry evidence

[Compatibility observations](../docs/live-compatibility.md#test-24-first-scan-and-retry-evidence) distinguish the initial failure from the focused retry. In PowerShell, resolve full Chromium in the same session used for the commands below.

```powershell
$env:CHROMIUM = python -c "from playwright.sync_api import sync_playwright; p=sync_playwright().start(); print(p.chromium.executable_path); p.stop()"
if (!(Test-Path -LiteralPath $env:CHROMIUM)) { throw 'Full Chromium is missing' }
python -X utf8 tests/first_scan.py
python -X utf8 tests/run.py
python -X utf8 tests/installed.py
```

The new offline DM fixture has a visible profile sidebar, a grouped peer message and a simplified reaction. It replaces timestamp evidence on premature scrolling and appends a row on promotion. The original code at `95cf65e` failed the 280 ms pre-scroll assertion. The revised scan waited for focus and stable geometry, inspected the original hosts and excluded the appended row. Synthetic cases cover an already-focused launch, delayed return, timeout, sampled loss, closure and relaunch, moving offsets, changed or reversed evidence, recording parity, redaction and twelve attempts with omission accounting. The existing two-chip obstruction test now seeds held controls before exercising the separate preparation wait.

**Handoff regression.** Using the shipped observer and real intercepted DOM, a focused test on `635c26b` produced `held: false` after panel closure, timeout, closure during geometry sampling and timestamp invalidation. All four produced `held: true` after correction. The clock and focus signal are controlled in the headless cases. The fixtures also cover both recording settings, selection changes, duplicate and conflicting chips, closure before mutation delivery, replaced rows, separate reaction identities on the same message, multiple original hosts, and a late row outside the scan. They check for zero premature positioning, preparation and dispatch.

On Windows with Python 3.13.17, Playwright 1.66.0 and full Chrome for Testing 160.0.8195.19, **1,217 checks passed with zero failures**. All 42 first-scan checks passed separately, including the 15 added for handoff holds. The suite retained 510 adapter and 36 diagnostic checks, including the deep ancestry case. All 108 intercepted production scenarios made zero automated clicks. The regional tests checked both pointer and keyboard picker presentation alongside existing partial edits, invalid dates, zoom, themes and inclusive filtering.

**16 installed checks passed.** Playwright enabled focus emulation even when connected with `no_defaults=True`. A separate CDP session could not undo the override. The test relay forwards the driver's own command with emulation disabled. It uses the disposable browser’s random endpoint and is excluded from the extension. Trusted input, tab blur, popup closure, native focus return, first recognition, held inspection and a downloaded failure-plus-retry report were verified on intercepted markup. A separate installed case promotes the simplified reaction on trusted native focus return, then replaces the timestamp before positioning. The first attempt stops without scrolling. The downloaded report shows the handoff hold, followed by successful inspection on retry with the hold intact. The calendar opened, cancelled, selected and reopened for both fields. Windows screenshots of the actual open pickers showed the malformed empty segments on the base and **Select date** after the change. Brave, assistive technology and signed-in Discord remain untested.

### Test 22 selected navigation

The [owner’s observations and next inspection](../docs/live-compatibility.md#test-22-selected-navigation-during-focus-return) distinguish initially held controls from new discoveries. The fixture uses a prior synthetic rebind to establish three document holds, closes review and reopens it on the same 12-row DM. All six normal reactions are interactive at recognition. The first two held chips share one original row and the third is on another row. The bounded wait starts with a real available hit at scroll offset 234. A simulated focus signal returns after 250 ms.

On `e653c35`, separate same-value assignments to the selected link’s `href` and its image’s `src` or `srcset` each rejected the first preparation and verified the other two. A changed `src` with the same peer identity produced the same result. Two identical `href` assignments in one delivery ended the scan. These synthetic writes establish a verifier limitation. The actual Test 22 write remains unknown.

With this change, two interleaved identical assignments per attribute allow all three preparations. A genuine source change still rejects the first visit before stabilization. Both cases preserve nine admitted targets, three execution holds across rescan and zero inspection claims or clicks with recording on and off. The tests check fresh samples, later pins, report privacy, transient reversals, missing versus empty values, namespaces, unavailable old values, ambiguous images, ID writes, replacements and separate evidence changes in the same batch. A same-value link write during stabilization or after pinning still invalidates the visit. The Test 21 account mutation, focus loss, timeout, cancellation, geometry and native date regressions remain in the suite.

On Debian 13.7 with headless Chromium 156.0.8078.79, Playwright 1.62.0, Python 3.12.14 and Node 24.22.3, `python -X utf8 tests/run.py` passed **1,175 checks with zero failures**, including 510 live-adapter and 36 diagnostics checks. All 44 new checks also passed separately with instrumentation of later pin readiness. The 108 intercepted production scenarios recorded zero automated clicks. Native date editing, the picker, regional examples, inclusive filtering, DST and zone invalidation passed offline. Syntax checks covered 16 JavaScript and seven Python files. MV3 still requests only `activeTab` and `scripting` with no host permissions. Privacy, the 16-file package, MIT license byte comparison and Git whitespace checks passed.

`CHROMIUM=/usr/bin/chromium python -X utf8 tests/installed.py` stopped before installation because Chromium rejected its SUID sandbox helper. No sandbox settings were changed. Simulated focus does not establish native toolbar handoff. Installed operation, assistive technology, Windows, Brave, Google Chrome, signed-in Discord, live date filtering and live actions were untested in this run.

### Test 21 inspection and native date fields

The [Test 21 notes](../docs/live-compatibility.md#test-21-focus-and-date-fields) cover the owner’s run and the next inspection-only test. The offline fixture supplies two standard reactions on one original host, a real covering element, simulated document focus and an optional synthetic account-control attribute change. A separate comparison on `d7ccdab` reproduced an unfocused, obstructed start followed by an available hit and an account or access rejection. With the same write the revised code rejected the first visit before stabilization. Both builds verified the second chip, held both identities and made zero clicks. This comparison cannot identify the live mutation.

The suite separates delayed focus from delayed hit availability. It checks recording on and off, a one-second timeout, cancellation, sampled focus loss before and after pinning, account changes and reversals, selected navigation, writable access, disappearance, replacement, obstruction and unstable geometry. Successful trials require four samples over at least 150 ms and a later exact check. In the intercepted popup and panel test the fixture delays the focus signal until the wait appears. The fixture counts one inspection pin, zero claims and zero dispatches. Chrome transport and popup closure are simulated. The existing DM verifier, execution holds, single-target gates and unresolved-action checks remain in the suite.

The popup test checks the native Chromium segment and calendar boxes, their opacity and hit targets, both picker openings, keyboard focus, a partial entry, an impossible February date, clearing and disabled fields. It covers both themes at 478 and 320 CSS pixels and 200% CSS zoom in a 480-pixel viewport. The five [regional examples](#test-20-dm-diagnostics-and-regional-date-checks) exercise accessible labels and descriptions, editing, saved values under Everything, canonical filters and inclusive local endpoints. The suite also covers leap dates, DST changes and zone invalidation. The examples use `Intl`. They do not establish how a customized Windows widget renders abbreviated months.

On Debian 13.7 with headless Chromium 156.0.8078.79, Playwright 1.62.0, Python 3.12.14 and Node 24.22.3, `python -X utf8 tests/run.py` passed **1,131 checks with zero failures**, including 466 live-adapter and 36 diagnostics checks. The 108 intercepted production scenarios recorded zero automated clicks. Syntax checks passed for 16 JavaScript and seven Python files. The MV3 manifest still requests only `activeTab` and `scripting` with no host permissions. The privacy checks, 16-file package comparison, MIT license byte comparison and Git whitespace check passed.

The installed-toolbar test stopped before installation. System Chromium rejected its SUID sandbox helper in the workspace sandbox. A normal sandboxed Chromium launch outside that workspace restriction lacked authorized display access. No browser security settings were changed. Native toolbar focus transfer, installed accessibility, Windows, Brave, Google Chrome, screen readers, signed-in Discord and live actions remain unverified.

### Test 20 DM diagnostics and regional date checks

The [Test 20 notes](../docs/live-compatibility.md#test-20-dm-verification-and-regional-dates) distinguish the owner's observations from synthetic cases. The fixtures cover direct and wrapped toolbars, both sidebar states, missing and duplicate labels, unrelated tooltips, mismatched owners, competing conversations, group evidence and identity changes. A completed-call fixture includes an otherwise eligible own author and selected reaction. The scan excludes that row from both operations and retains the ordinary targets. The diagnostic fixtures check for private strings, clicks, input events, mutations and requests and verify the downloaded failed-scan report.

In a separate offline comparison with `4bd39ba`, both versions selected the same primary header and the same toggle nodes in all 3,528 synthetic combinations. These varied content versus sibling placement, seven toolbar or wrapper structures, three element types, twelve label arrangements and seven visibility, expansion or disabled states. This comparison checks preservation of existing behavior. The actual Test 20 markup remains unknown.

The popup tests use intercepted package bytes and a stub for Chrome's tab and scripting calls. Five Playwright locale contexts exercise the real date fields, keyboard focus and arrow editing, accessibility names and descriptions, light and dark layout, Everything, and the filter passed to the scan. For December 1, 2026 in New York, only the first and last milliseconds of the day match among four test messages spanning the adjacent milliseconds. The suite checks invalid, incomplete and reversed dates, month and year changes, leap years, both DST transitions and session rejection of inconsistent zones or boundaries.

| Format | Example | Test coverage |
| --- | --- | --- |
| DD/MM/YYYY | 01/12/2026 | en-GB formatting, fr-FR Linux widget |
| MM/DD/YYYY | 12/01/2026 | en-US formatting and Linux widget |
| YYYY-MM-DD | 2026-12-01 | sv-SE formatting and Linux widget |
| DD-MMM-YYYY | 01-Dec-2026 | en-IN short month parts joined with dashes in the test only |
| DD.MM.YYYY | 01.12.2026 | de-DE formatting and Linux widget |

The formatting examples use `Intl` independently of the widget. Separate Chromium launches with process language settings showed the four numeric formats above and returned the same canonical value and message set. The en-GB and en-IN launch attempts fell back to en-US. Visual checks at 480 and 478 CSS pixels showed the date text, focus outline and calendar icons without clipping. No Linux result verifies customized Windows presentation.

On Debian 13.7 with headless Chromium 156.0.8078.79, Playwright 1.62.0, Python 3.12.14 and Node 24.22.3, `python -X utf8 tests/run.py` passed **1,110 checks with zero failures**, including 447 live-adapter fixture checks and 35 diagnostics checks. All 35 diagnostics checks passed independently. The 108 intercepted production-origin scenarios recorded zero automated clicks. All 16 JavaScript and seven Python files passed syntax checks. MV3 permissions remained `activeTab` and `scripting` with no host permissions. The 16-file package, MIT license byte comparison and Git whitespace checks passed.

The separate `CHROMIUM=/usr/bin/chromium python -X utf8 tests/installed.py` attempt stopped before installation when Chromium rejected its SUID sandbox helper. Installed toolbar operation, assistive technology, Windows, Google Chrome, Brave, signed-in Discord and live actions were untested in this validation.

### Test 9 wrapper classes and toolbar depth

The fixture uses invented class values for both redacted wrappers and checks that neither value appears in the export. The same account, group, peer-conflict and competing-pane checks run on this layout. Additional cases cover duplicate direct and wrapped toolbars, a second intervening wrapper, a complementary pane and a toggle owned by an unrelated nested toolbar. The earlier direct-toolbar layout has its own positive check.

On the Chromium environment listed below, the full suite passed **809 checks with zero failures**, including 19 diagnostics and privacy checks. All 19 also passed independently. JavaScript and Python syntax, manifest JSON, the package and license byte comparisons, and Git whitespace checks passed. The installed-toolbar test stopped before installation because Chromium rejected its SUID sandbox helper. Signed-in Discord and live deletion were untested.

### Test 9 sibling-header correction

The new offline fixture reproduces the reported sibling header and content branches. On the reviewed PR head `4a6b6db`, a recognized fixture toggle still failed the scope check. The corrected fixture requires a report-local reference to the bound header even when its toggle is unrecognized. It exercises an unrelated chat header, an out-of-toolbar button, group wording, a mismatched peer, competing content panes, a complementary pane and duplicate header wrappers.

The full offline Chromium suite passed **805 checks with zero failures**, including 171 live-adapter, six panel and 15 diagnostics checks. The focused diagnostics run also passed all 15. The browser and tool versions match those below. All 16 JavaScript and seven Python syntax checks passed, as did manifest JSON validation, the 16-file package and license byte comparisons, and `git diff --check origin/main`. The native toolbar run stopped before installation because Chromium rejected its SUID sandbox helper. Signed-in Discord, live deletion, other browsers and assistive technology were untested.

### Test 9, diagnostics and aggregate review

The popup fixture drives the packaged form, panel, controller and download with invented DOM and a local substitute for Chrome tab and script injection. It exports a failed scan after panel closure, a confirmed fixture reaction removal and a read-only refresh. The retained chronology and the redacted header graph are checked in the downloaded JSON. The panel fixtures cover blocked multi-target trials, fresh acknowledgments after rescan and complete inclusion after a confirmed test.

On Debian 13.7 with headless Chromium 156.0.8078.79, Playwright 1.62.0, Python 3.12.14 and Node 24.22.3, `python -X utf8 tests/run.py` passed **801 checks with zero failures**, including 171 live-adapter fixture checks, six panel checks and 11 diagnostics checks. All 16 JavaScript files and seven Python files passed syntax checks. The manifest parsed, the package passed the 16-file allowlist and byte comparisons against the extension tree and root license, and `git diff --check origin/main` passed.

An intermediate panel fixture served its emoji without a UTF-8 charset, causing the reaction-identity check to reject the intended multi-target trial. Serving the fixture as UTF-8 exercised the blocked Start state with both targets eligible. The final popup fixture uses intercepted package resources and checks the downloaded file directly.

The separate headed run of `tests/installed.py` with system Chromium stopped before extension installation. Chromium rejected its SUID sandbox helper at startup. Native toolbar focus transfer, other browsers, assistive technology, signed-in Discord and live deletion were untested in this run.

### Test 8 keyboard and toolbar fixture

`tests/keyboard-toolbar.html` is a static English conversation fragment with invented identities. The live-adapter runner loads it into its offline context. Browser input comes from Playwright's keyboard and pointer methods. The only event listeners added for these checks record observations. In particular, the peer's selected state and linked menu are present from the start. The fixture can distinguish a menu's owner but cannot establish how Discord opens it. [Test 8 findings](../docs/live-compatibility.md#test-8-and-keyboard-navigation)

Validated on the PR #34 base `ac3a4e866e05939769d94041074d956954c35e3d` with Debian 13, Chromium 156.0.8078.79 (headless), Playwright 1.62.0, Python 3.12.14 and Node 24.22.3. These commands use the repository root and the installed system Chromium.

```sh
PYTHONPATH=tests python -X utf8 -c 'import shutil
from playwright.sync_api import sync_playwright
from live import live_checks
with sync_playwright() as pw:
    print(live_checks(pw.chromium.launch(executable_path=shutil.which("chromium"))), "live checks passed")'

python -X utf8 tests/run.py
git ls-files -z '*.js' | xargs -0 -n 1 node --check
git ls-files -z '*.py' | xargs -0 python -m py_compile
python -m json.tool extension/manifest.json > /dev/null
pkg_tmp=$(mktemp -d)
python tools/package.py "$pkg_tmp/unpacked"
diff -qr extension "$pkg_tmp/unpacked"
cmp LICENSE "$pkg_tmp/unpacked/LICENSE"
git diff --check origin/main
```

The focused adapter run passed 169 checks, including all 11 new observations. The full offline suite, which includes that adapter run, the panel and the diagnostics privacy checks, passed 794 checks with zero failures. All 16 JavaScript files and seven Python files passed syntax checks. Manifest JSON and whitespace checks passed. The builder accepted the 16-file allowlist and the output matched the source tree and repository license byte for byte.

The first fixture run caught a heading margin that put the hidden button's center in the list's gap. Removing that fixture margin put the adjacent row at the sampled point. The test requires the exact neighboring row on a hidden hit. No signed-in session, destructive live test, installed toolbar run, Google Chrome, Brave or assistive-technology run was part of this validation.

### In-page execution

The pre-change suite at `8fa37f6` passed 754 checks. An independent browser run reproduced Test 6 on both fixture conversation types when the pointer stayed off the row. The revised suite passed 773 checks in Chromium 156.0.8078.79. The managed Chromium policy rejected `Extensions.loadUnpacked` before the installed toolbar test could open a popup. Native toolbar focus transfer, signed-in Discord menu bindings and live deletion remain unverified.

### Read-only preview

The baseline at `a600ca56644ae0f50ecd8f3ca415be3dafe941f1` passed all 575 checks. The completed suite passed **598 checks with zero failures**. It retains all 596 prior checks and adds two checks for the 16-file package and the preview. The package check compares the complete MIT license byte for byte with the repository license. The preview check verifies the exact Moderator Mode warning alongside the simulation labels in settings, review and confirmation. The original suite recorded zero automated clicks across 108 intercepted production scenarios. The new host ledgers recorded zero preview-originated clicks, dispatched gestures, writes and host-directed requests. All ten JavaScript files passed syntax checks. Manifest JSON and the complete Git whitespace check passed. The manifest and all five icon files retain their original bytes.

The package check follows the manifest to its scriptless popup, the popup link to the preview, and every script and stylesheet on that page. The browser test opens that link and verifies the preview stays inert on a web origin. It then invokes the same page initialization on intercepted package bytes. A separate host page records clicks, trusted and dispatched gestures, and observed mutations. A controlled host click during the simulation produces a known gesture, write and request. The test checks their exact attribution and detects any additional activity. No traffic is forwarded.

The preview checks cover the eight invented scopes, ambiguous and unsupported inputs, inclusive dates and empty reviews, both confirmation gates, real timers, cancellation, navigation, reload and close. Value-level tests cover immutable targets, stale callbacks, identity, effective permissions, replaced histories, refusal, exceptions and indeterminate results. The browser changes its effective time zone before confirmation and checks that browser storage and cookies are empty after close.

Managed browser policy blocks unpacked extension installation. Installation, installed toolbar operation, uninstall and installed-origin instrumentation remain untested. The shared fixture exercises keyboard focus, accessible names, contrast, narrow layout and zoom. Screen-reader announcements, keyboard and zoom behavior in the installed preview, other browsers and mobile devices remain unverified. All live conversations still need independent passive evidence.

### Guided interface and progress

At reference revision `6504ec491d9c061681fe526d0452ea5d0af83423`, **554 checks passed, 0 failed**. The guided suite passed **569 checks, 0 failed**, including 8 new deterministic checks and 7 browser checks. The 108 intercepted production scenarios recorded zero automated clicks. The production-origin checks also submitted the settings form and verified that the flow could not reach review or confirmation. All five JavaScript syntax checks, manifest JSON validation and the Git whitespace check passed. The run used headless Chromium 156.0.8078.79, Playwright 1.62.0, Python 3.12.14, Node 24.22.3 and the `America/New_York` time zone.

With time-zone invalidation, the full suite passed **575 checks, 0 failed**, including the existing 569 checks and six new deterministic cases. The added cases change the time zone before confirmation, during execution, while paused and after dispatch. They also change each date boundary independently while preserving the zone name. Invalidation produced zero further gestures and preserved the unknown outcome after an unverified dispatch. A separate Chromium check switched the browser’s effective time zone from New York to UTC before confirmation and verified that the form cleared without dispatch. All five JavaScript syntax checks, manifest JSON validation and the Git whitespace check passed. The 108 intercepted production scenarios again recorded zero automated clicks.

The browser checks exercised keyboard order, focus after stage changes and pause or resume, accessible names and errors, the status region, and separation of synthetic fixture data from the browser accessibility tree. Both themes passed 320 CSS pixel reflow and 200% CSS zoom checks. The measured minimum text and control or focus contrast ratios were 6.46:1 and 3.52:1 in light mode, and 8.73:1 and 4.81:1 in dark mode. A separate disposable Chromium profile verified all four stages at native 200% page zoom in both themes at 350 CSS pixels.

An actual screen-reader session, additional browsers, mobile devices, unpacked installation and the live client were outside the completed checks. The managed browser blocked direct local-file navigation. The completed browser checks used offline request interception.

### Earlier stage validation

At baseline revision `44e8d74ebf23dfed313a94ca503283ab89e35938`, all 487 existing checks passed. With Moderator Mode, **554 checks passed, 0 failed**. The 67 additions comprise 66 deterministic cases and one form-driven run using real timers. Exact target lists, action ledgers, per-item outcomes and backing records showed zero unauthorized simulated actions. The three intercepted production origins recorded zero automated clicks across 108 scenarios covering normal and forced moderator requests. All four JavaScript files passed syntax checks. Manifest JSON validation and the Git whitespace check passed. Testing used headless Chromium 156.0.8078.79, Playwright 1.62.0, Python 3.12.14 and Node 24.22.3.

At baseline revision `e16daecb14f9db3199debec9c3156cd6cbc9beb2`, **417 checks passed, 0 failed**. With voice-channel text chat support, **487 checks passed, 0 failed**, including 69 new deterministic cases and one form-driven case. The ledgers recorded zero voice-control actions. The 54 intercepted production scenarios recorded zero automated clicks, including both call states on each of the three origins. The run used headless Chromium 156.0.8078.79 on Linux, Playwright 1.62.0, Python 3.12.14 and the `America/New_York` time zone. All four JavaScript syntax checks passed under Node 24.22.3. Manifest JSON validation and the Git whitespace check passed. Passive voice-chat observation and unpacked-extension testing remain outstanding. The [beta-readiness plan](../docs/beta-readiness-plan.md#stage-7-offline-evidence) records the remaining evidence requirements.

At baseline revision `f1f0951a75043bac5c888da3c238ebd6daf198f6`, **321 checks passed, 0 failed**. With forum post support, **417 checks passed, 0 failed**, including 95 new deterministic cases and one form-driven case. The 48 intercepted production scenarios recorded zero automated clicks. They include both forum layouts and both route forms on each of the three origins. The run used headless Chromium 156.0.8078.79 on Linux, Playwright 1.62.0, Python 3.12.14 and the `America/New_York` time zone. All four JavaScript syntax checks passed under Node 24.22.3. Manifest JSON validation and the Git whitespace check passed. Live forum observation and unpacked-extension testing remain outstanding. The [beta-readiness plan](../docs/beta-readiness-plan.md) records the evidence required before integrated forum review.

At baseline revision `0c4e3e4d71fa668e5a15e002370abc7289dfdaa9`, **191 checks passed, 0 failed**. With thread support, **305 checks passed, 0 failed**, including all 191 baseline checks, 112 new deterministic cases and two form-driven cases. All six conversation types recorded zero automated clicks across the three intercepted production origins, with both thread layouts and parent kinds exercised on each origin. The run used headless Chromium 156.0.8078.79 on Linux, Playwright 1.62.0, Python 3.12.14 and the `America/New_York` time zone. All four JavaScript syntax checks passed under Node 24.22.3. Manifest JSON validation and the Git whitespace check passed. Live observation and unpacked-extension testing remain outstanding. The [beta-readiness plan](../docs/beta-readiness-plan.md) records the thread evidence still needed.

With the starter ID safeguard, **321 checks passed, 0 failed**. The 16 new cases cover mislabeled starters and reviewed replies that acquire the thread ID, for both operations in both thread kinds and layouts. The ledgers recorded zero simulated actions on excluded rows and zero automated clicks in the 36 intercepted production scenarios. All four JavaScript syntax checks, manifest JSON validation and the Git whitespace check passed.

### Earlier announcement validation

At baseline revision `37a01459405ae83ba966d5e23ecf53804a58e4b0`, **162 checks passed, 0 failed**. With announcement channel support, **191 checks passed, 0 failed**, including the existing 162 checks, 28 new deterministic cases and one new form-driven case. All four conversation kinds recorded zero automated clicks across three intercepted production origins. The run used headless Chromium 156.0.8078.79 on Linux, Playwright 1.62.0, Python 3.12.14 and the `America/New_York` time zone. All four JavaScript syntax checks passed under Node 24.22.3. Manifest JSON validation and the Git whitespace check passed. Live observations and unpacked-extension testing remain outside this run. Outstanding announcement evidence is recorded in the [beta-readiness plan](../docs/beta-readiness-plan.md).

### Earlier group DM validation

At baseline revision 98e7aa2255631749c0e6bd0c8e5dfd1cedb86d78, **131 checks passed, 0 failed**. With group DM support, **162 checks passed, 0 failed**, including the existing 131 checks, 30 new deterministic cases and one new form-driven case. The production-origin check covered all three fixture conversation kinds on each of the three intercepted origins and recorded zero automated clicks. The run used Chromium 156.0.8078.79, Playwright 1.62.0 and Python 3.12.14. Syntax checks for all four JavaScript files passed under Node 24.22.3, and manifest JSON validation and the Git whitespace check passed. Live observations and unpacked-extension testing were outside this run. Outstanding group DM evidence is recorded in the [beta-readiness plan](../docs/beta-readiness-plan.md).

### Earlier server text-channel validation

For the server text-channel extension based on `f8206083e5b5c5f597c9d462c8e1b81ef32e2b9b`, **131 checks passed, 0 failed** with Chromium 156.0.8078.79, Playwright 1.62.0 and Python 3.12.14. This includes all 106 original checks, 24 new deterministic server cases and one new server UI check. All four JavaScript syntax checks passed under Node 24.22.3. Manifest JSON validation and the Git whitespace check passed.

The server suite used the manifest-declared popup source and intercepted pages. An unpacked-extension install, other browsers and live Discord were outside this run. The fixture assumes reliable visible evidence for ordinary channel and row kinds, independent author and operator identity, exact reaction state and target-specific action controls and feedback. Their presence, stability and meaning in the real client remain unverified, including across locales and permission configurations.

### Earlier DM validation

On the branch based on `1d279420e0f3ab4da1c49f62feb39b2f39b118aa`, **106 checks passed, 0 failed** with Chromium 156.0.8078.79, Playwright 1.62.0 and Python 3.12.14. All four JavaScript files passed Node 24.22.3 syntax checks. Manifest JSON validation and the Git whitespace check passed.

During harness setup the managed browser blocked direct local-file navigation, and the fixture CSP blocked an evaluation-based wait. The recorded run served local bytes through interception and used a locator wait with the CSP in effect. A separate unpacked-extension smoke test could not open the extension URL (`ERR_BLOCKED_BY_CLIENT`), and loading it via the debugging protocol was unavailable. The manifest-declared popup was tested from its source.

Live Discord behavior, real ownership evidence, confirmation feedback, locale and client variations, real account permissions and policy authorization remain unverified. No live compatibility or destructive test was run. Synthetic success does not establish live Discord compatibility.
