# Experimental live compatibility

The adapters target the English desktop Discord Web layout. The previous implementation at `5ba60d7` identified loaded message elements, local dates and reaction controls. It also inferred ownership from names and adjacent rows, accepted generic dialogs and could count an unloaded row as success. The new adapter keeps loaded-row scanning and uses the existing inclusive local-date rules. It requires independent evidence for each action.

| Surface | Evidence required in the open tab | Live status |
| --- | --- | --- |
| One-on-one DM | DM route, selected conversation link with one peer identity, profile toggle in the chat header, identifiable operator, writable composer, unique primary history and channel-qualified message IDs | Test 15 observed automatic inspection of simplified rows and recognition of custom reactions. Automatic deletion remains unverified |
| Ordinary server text | Guild and channel route, selected link for that exact guild and channel, positively labelled text-channel icon, operator, writable composer and unique primary history with matching channel-qualified rows | Owner observed Test 8 stop at a hidden More. End-to-end actions unverified |
| Group DM, announcement, thread, forum or voice chat | No adapter | Unavailable |
| Extra histories, unknown types and conflicting identity | Scan stops when it cannot bind a single supported scope | Unavailable |

## What changed after the original DM implementation

In the original DM flow, the toolbar popup collected the filters, sent them to the tab, and closed. The content script displayed an in-page review of all matching loaded messages, collected the confirmation, and kept the queue and progress controls in the conversation. The delete loop scrolled each row into view and dispatched a synthetic `mouseover`. Its permissive More and dialog selectors and its assumption that a missing row proved deletion are unsafe to reuse. [Original popup](https://github.com/innercoder78/discord-message-wiper/blob/5ba60d7/popup/popup.js) · [Original executor](https://github.com/innercoder78/discord-message-wiper/blob/5ba60d7/content/content.js)

At `8fa37f6`, the content script still ran the queue, but the toolbar popup owned review, confirmation and progress. Closing it disconnected the port, cancelled the timer, and recorded any outstanding dispatch as unknown. Test 6 exposed a second issue. Focusing a message wrapper leaves a CSS hover-only toolbar hidden. In the offline DM and server text fixtures, focus reached the wrapper in both cases, the executor timed out, and it made zero clicks. The installed test on that revision explicitly hovered the reviewed message to make the case pass. [Popup-bound executor](https://github.com/innercoder78/discord-message-wiper/blob/8fa37f6/extension/live/session.js) · [Installed test](https://github.com/innercoder78/discord-message-wiper/blob/8fa37f6/tests/installed.py)

The popup now launches review in the exact top-level document and closes. The confirmation controls and queue run in the extension’s isolated world. The controls live in a closed shadow root. Session commands are local function calls. A second launch preserves the existing session. Removing or modifying the panel host closes it, cancels timers and retains outstanding actions for reconciliation.

## Evidence behind the account and row checks

A tester reported that an ordinary server text channel stopped at account verification in both date modes on `b04a65e`. Both scans use the same account check before applying dates. The old adapter looked only for three English labels inside a labelled panel. Discord shows the current avatar beside User Settings in the lower-left desktop account strip. Published Discord CSS also identifies an avatar wrapper in that strip and the Show/Hide User Profile controls in the DM toolbar. These public observations informed the selectors. They do not establish which controls the reporting tester's build rendered. [Discord desktop controls](https://support.discord.com/hc/en-us/articles/33030151293079-Discord-Voice-Video-Streaming-Guide) · [Account strip selectors](https://gist.github.com/sharkaccino/c2a945ee92173113017af2ad94f11d09) · [DM toolbar selectors](https://gist.github.com/sharkaccino/c2a945ee92173113017af2ad94f11d09/8342066db6da9fa31cdcb6d7e4f408f7c2c91dbd)

A private diagnostic snapshot of an ordinary server text channel found one panels section, one direct account strip with User Settings, and one account-bearing avatar inside an avatar stack and SVG mask. The explicit profile and avatar-wrapper selectors had zero matches. The older collector stopped partway up the mask's ancestry. The adapter checks containment in the live DOM before using the masked avatar. It requires one visible panel, a unique settings strip, one matching avatar, a recognized account-bearing image URL and agreement with other visible account evidence in the strip. It also supports the earlier explicit-profile and avatar-wrapper layouts.

All 80 loaded rows matched the row selector. Of 24 sampled rows, 14 passed the original structural checks and 10 lacked individual headers. One sampled continuation's message wrapper explicitly referenced an earlier author header and its own timestamp. Some continuation timestamps were visually hidden. The revised scan follows each qualifying wrapper's own references. It requires an unbroken sequence back to the marked group start in the loaded history. Every intervening sibling must be an identifiable continuation that explicitly references the same author header and its own timestamp. An intervening author, new group marker, divider or unverified row breaks the sequence. The other sampled continuations still require individual verification at runtime.

The sample included a message-specific reaction group inside its matching accessories element. The message wrapper referenced the group through `aria-describedby`. The accessory exception requires this binding and matching, unique IDs. Add Reaction controls are excluded. The sample did not establish a selected chip's identity, variant or state. It captured no deletion menus, confirmation dialogs or deletion receipts. Live reaction removal and message deletion both remain unverified.

The selected popup type must agree with the route and the visible conversation checks. For a server text channel the adapter can read an accessible label or a title belonging to the visible channel icon. SVG title metadata has no independent layout rectangle. A channel name, URL, or the user's choice alone cannot establish its type.

## What qualifies a target

A row needs its own message ID, row-specific original timestamp with a UTC offset and a verified author header. Account-bearing profile links and recognized account avatar paths in Discord’s rendered UI can provide IDs. The operator ID must come from the verified current-profile control in the account strip. A continuation must identify one earlier author header and its own timestamp through the message wrapper’s accessibility labels. Before each action the adapter walks the group again, resolves the references and checks the reviewed row, wrapper, header, author identity and sent time. Missing, duplicate or changed evidence blocks the action. Deletion also requires an exact, case- and whitespace-sensitive match to the Display Name entered in the popup. A reaction needs an identified host, a unique emoji and variant, and an enabled, explicitly pressed control. The English counted layout uses the artwork for identity and checks both the count phrase and instruction for variant and state. See [Test 13](#test-13-and-shared-reactions). A missing variant excludes the reaction and any possible duplicate on its row. Review continues with independently verified targets. Selecting message deletion absorbs reactions on that message.

### What the version 1.1 ZIP establishes

The owner-supplied DM release contains the popup, content script and overlay CSS. The comparison uses the supplied findings about archived `content/content.js`, especially lines 336–401. The archive SHA-256 is `a1d3cb9fd2439321db0fe167bb0398e8906b8031dd35edcd0e79731f26d76a9c`. The ZIP is outside the repository.

| Step | Version 1.1 DM executor | Revised in-page executor |
| --- | --- | --- |
| Queue and identity | Re-scanned loaded matches, used the displayed author and waited 1–2 seconds before each target | Reviews all eligible loaded matches with inclusive local dates. Verifies account, scope, row, group ownership and time again before acting. A confirmed single-target trial unlocks its operation in that review session |
| Reveal | Centered the row, dispatched a bubbling `mouseover` on the row and slept 350 ms | Centers the reviewed row. If More is absent or hidden, hit-tests the row and dispatches the same event once. Allows at least 350 ms for an event-driven toolbar, then can focus a verified focusable row or wrapper once |
| More | First labelled button matching `more` or `actions` anywhere in the row | Requires one exact supported More label in row-owned action structure, visible, enabled and reachable by hit test. A hit on the extension panel can move the panel to another corner. The target must pass a new hit test |
| Menu | Polled every 300 ms for up to 2.5 seconds. Accepted a visible menu containing Delete Message or a matching menu label | Uses the More button only. Requires one fresh linked menu, consistent ownership, a unique Edit Message choice and a unique Delete Message choice |
| Confirmation | Waited up to 4 seconds for a dialog containing Delete Message, then chose its first Delete button | Requires a fresh dialog that declares the exact reviewed row, a unique Delete Message heading and one reachable Delete button |
| Completion | Polled up to 15 seconds for the row to disappear and could retry a timeout after 700 ms | Polls at 150 ms intervals with a 3.5-second phase deadline. Requires a new, uniquely target-bound receipt as well as row removal. Uncertain dispatches stop the queue and retain an unresolved-action record |

### Where live execution can stop

A passive server scan found 18 own messages among 80 inspected rows. Its four sampled hidden More controls belonged to a group beneath a `buttonContainer_*` on a focusable message wrapper. Test 5 could stop when the selector found zero or competing row-owned controls. Test 6 showed that focus alone could leave the toolbar hidden. A synthetic mouseover can reach an application event handler, but cannot set native CSS `:hover`. The fixture suite covers both behaviors.

The ZIP places a 390 px overlay 18 px from the top-right corner. The current panel starts up to 350 px wide, 10 px from the bottom-right corner. Both use the highest CSS stacking level. Version 1.1 clicked controls directly, so covering a control would not prevent that scripted click. Current execution checks what is actually at the center point.

On `35aab55`, Test 7 used the center of the wrapper or row for a synthetic context menu. A fixed extension panel or another element at that point could block it. We reproduced extension-panel obstruction in fixtures. The report from Test 7 did not identify its actual obstructing element. The executor now records the hit element and ancestry, including a positive match on the actual extension host. It can move its own panel and recheck visibility. Other overlays still block clicks.

Neither the archive nor the passive sample establishes that current Discord supplies a unique menu `aria-controls` or `aria-labelledby` relationship, a confirmation `aria-details` for the reviewed row, or a fresh deletion alert or status referencing that row. The archive never tested those relationships. Positive fixtures model the existing safety contract. The unlinked-menu, unrelated-dialog and absent-receipt fixtures exercise the corresponding stop conditions. There is no signed-in observation establishing those bindings for either layout.

Discord may expose none of these bindings in a given build. A scan can find no eligible rows even when you can see messages. A menu can open and be left for manual dismissal. A real deletion may finish with **Unknown** if the client provides no target-specific receipt. Default avatars, compact layouts, server-specific profiles, changed labels and optimistic client updates need controlled live testing. Positive progress reports describe the observed client UI.

An outstanding action becomes Unknown if the in-page review closes before the result is verified, including when the Delete Message choice has opened a confirmation. The tab document remembers the affected message across review sessions and in-page navigation. Manual reconciliation requires the original conversation and account, a clear Discord action surface and explicit acknowledgment. This evidence lives in memory for the tab document. Reloading Discord or closing its tab ends that session.

## Test 8 and keyboard navigation

**Decision.** Keep the hidden-control stop. Human keyboard navigation is documented, but the investigation found no supported way for the current extension to place an arbitrary reviewed message into the required visible, interactive state automatically. Tested base `ac3a4e866e05939769d94041074d956954c35e3d` includes PR #34.

### What happened in the server text channel

The owner tested a signed-in Discord Web client in a Chromium-based browser with Brave branding. Its exact version is unknown. The scan found 60 loaded rows and 10 eligible own messages. One reviewed continuation passed group and target revalidation and scrolled into view. The document retained focus and the extension panel did not cover the target. Seven labelled action buttons included exactly one row-owned More. Repeated inspections found one hidden More and zero available. A synthetic row mouseover and successful focus on the wrapper left those counts unchanged. The run ended with “The reviewed message’s More control is hidden and cannot be safely activated.” It made zero action clicks, reached no menu or dialog, and recorded zero deletions.

The owner's subsequent read-only inspection placed the contents, accessories and action container under a focusable message wrapper (`role="article"`, `tabindex="-1"`). The outer group was labelled Message Actions. Its inner wrapper contained a span and a More control implemented as a div with `role="button"`, an accessible label and `tabindex="0"`. Separate visually hidden spans supplied additional labels. The observed rules gave the outer group opacity 0 and disabled pointer events. A selected wrapper, or native wrapper hover in mouse mode, raised the outer opacity to 1 and enabled pointer events **on the inner wrapper**. The outer group kept `pointer-events: none` in both states. These rules explain how More can exist, have a rectangle and receive focus while a hit at its center reaches another element. The class suffixes describe one build.

When the owner physically opened More, the wrapper and opener showed selected classes. More had `aria-expanded="true"` and an `aria-controls` value. The menu displayed Edit Message and Delete Message. This establishes the state *after* opening. Whether keyboard focus selects the row before opening, which node the reference resolves to, how many nodes or openers match, and what binds a confirmation and receipt to the row remain unknown. The manual inspection ended without deleting anything.

### What the keyboard paths establish

| Path | Evidence and limit |
| --- | --- |
| Human message navigation | Discord documents Tab to enter keyboard mode, F6 to move between sections, arrows between messages, and Tab into a message's contents. Its guide lists Enter or Space for activating a focused control and Ctrl/Command with Up/Down for browsing history. The read-only candidate is to focus the reviewed message, find its visibly focused More, and activate that control. Neither guide guarantees the control order, a selected class, or a uniquely linked menu for this client. The direct deletion shortcut skips the proposed observation and was never dispatched. [Keyboard Navigation FAQ](https://support.discord.com/hc/en-us/articles/1500000056121-Keyboard-Navigation-FAQ) · [Navigation guide](https://support.discord.com/hc/en-us/articles/31232432266647-Discord-Commands-Shortcuts-and-Navigation-Guide) |
| Content-script focus and key events | The manifest grants activeTab and scripting. The isolated script can focus an existing element and deliver a DOM event to listeners. A browser may generate a trusted focus event in response to `focus()`. Script dispatch produces an untrusted keyboard event. Neither a trusted panel confirmation nor a focus event supplies a subsequent browser keystroke. Tab order describes focusability, and a div with a button role needs application support for keyboard activation. There is no documented content-script input facility here that drives Discord's message navigation. [Chrome scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting) · [Event trust](https://developer.mozilla.org/en-US/docs/Web/API/Event/isTrusted) · [Button role](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/button_role) |
| Keyboard context menu | A browser context-menu request on the focused element can produce a trusted DOM event. Discord would still have to handle it and render an independently bound application menu. Test 7's synthetic right-click path guarded the hit point, took a pre-dispatch surface baseline and required the menu itself to identify the target row. Those checks are worth retaining as evidence requirements. Test 7 stopped at an obstructed point of unknown cause. A different way to request a context menu supplies no ownership evidence. [Earlier executor](https://github.com/innercoder78/discord-message-wiper/blob/35aab55765d6d27ea1594bce9e5b839ff6fb02d8/extension/live/session.js) · [Browser contextmenu event](https://developer.mozilla.org/en-US/docs/Web/API/Element/contextmenu_event) |

The version 1.1 comparison above is the repository's recorded archive review. This investigation did not inspect the ZIP. Its mouseover, generic menu lookup and disappearance-based completion supply no keyboard or target-binding evidence.

### Offline observations

An English, headless Debian 13 Chromium 156.0.8078.79 fixture used Playwright 1.62.0 and Python 3.12.14. It contains an invented group head, a continuation and a same-name peer, two More controls, and a static example of the peer's selected state and open menu. It has no handler that reveals the toolbar, changes selection or opens a menu. Only the test driver supplied browser input. All 11 new observations passed within the 169-check adapter run. The full offline suite passed 794 checks with zero failures. Installed toolbar, signed-in Discord, Google Chrome, Brave and assistive-technology tests were outside this run. [Fixture and validation commands](../tests/README.md#test-8-keyboard-and-toolbar-fixture)

| Observation | Result |
| --- | --- |
| Pointer away | The adapter resolved the continuation's author and one row-owned More. Its center hit the peer underneath. Synthetic mouseover and wrapper focus left More hidden. |
| Tab from the wrapper | Script-dispatched Tab reached a listener with `isTrusted === false` and focus stayed put. Browser-generated Tab reached the continuation's More with a trusted keydown. Outer opacity was still 0, both wrappers still rejected pointer hits, and the same peer remained under its center. |
| Browser pointer over the continuation | Outer opacity became 1, outer pointer events stayed disabled, inner pointer events became auto, and the More center passed the shipped hit test. Moving away hid the still-focused control. |
| Shift+F10 and menu ownership | Dispatched keydown produced no browser contextmenu. Browser input delivered a trusted contextmenu event to the focused wrapper. The static peer menu remained the only application menu. The shipped relationship check accepted the invented peer-to-menu link and rejected the continuation as owner. These observations made zero clicks. |

### Remaining evidence and decision

The current executor rejects a pre-existing menu. After a verified opener it needs one fresh visible menu linked through the opener’s `aria-controls` or the menu’s `aria-labelledby`, with unique referenced IDs, consistent owners and exactly one eligible choice each for Edit Message and Delete Message. A fresh confirmation must declare the reviewed row through `aria-details` and offer one reachable Delete button under the expected heading. Completion requires a new deletion alert or status referencing that same row, the original row detached and no remaining row with its ID. Focus, menu text, expansion and disappearance each leave some of those requirements unresolved. Any candidate must preserve the frozen date review, account and conversation binding, same-name author checks, group continuity, single-target gate, typed DELETE, cancellation on focus or context loss, and the replay block for unresolved actions. A diagnostic trace can describe the surfaces and reference counts without authorizing a click.

The next technical observation is a **human, non-destructive keyboard walkthrough** on an invented own continuation beside a same-name peer. Record browser/build and layout, actual focus at each step, whether More becomes visible and reachable before activation, and whether the focused control belongs to the reviewed row. If it opens a menu, compare the pre-open baseline with the visible menu root, count all matches for its ID and all owners of that ID, check any reverse or conflicting references, then dismiss the menu. Stop if focus or ownership is ambiguous. A person performing this walkthrough can establish what Discord renders. The product still needs to work automatically after review. Google Chrome, other layouts and locales, the live confirmation, and the receipt each need separate evidence.

Discord forbids automating normal user accounts outside its OAuth2/bot API and says this can result in account termination. Its terms restrict unauthorized software designed to modify the service and scraping without written consent. The linked terms page lists a December 15, 2026 effective date for its next version. The September 2025 terms also contain these restrictions. Owner consent covers the owner's test only. Before considering another executor, the project needs Discord authorization covering the proposed automation, an evidenced automatic mechanism available under the existing permissions, and independently verified target-specific confirmation and outcome handling. Without those, retain the publication hold. A different workflow or architecture would require an explicit owner decision. [Self-bot policy](https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots) · [September 2025 terms](https://discord.com/terms/terms-of-service-september-2025) · [Terms of Service](https://discord.com/terms)

## Test 9 and one-on-one DM recognition

The owner reported a scan stopping after 2 ms in a one-on-one DM. The diagnostic found the account, one selected navigation link with a distinct peer, one matching history, one writable composer and a visible section labelled Channel header. It matched zero profile controls. Five rows were candidates and three ordinary rows had verified authors, including one matching the operator. There were zero action clicks or attempted deletions.

The reported markup places `main.chatContent_*` directly inside `div.content_*`. Its parent `div.chat_*` also contains a separate wrapper for the labelled section and toolbar.

```text
div.chat_*
  div[class="<redacted>"]
    section[aria-label="Channel header"]
      div[class="<redacted>"]
        div.toolbar_*
  div.content_*
    main.chatContent_*
      message history
```

At `4a6b6db`, header discovery started inside `main.parentElement`, the content branch. That search could never reach the sibling section. At `794d7f6`, the sibling search required the outer wrapper to have no class and the toolbar to be a direct child of the section. The graph records class attributes on both wrappers, with their values redacted. The offline reproduction with invented class values failed even with a known Show User Profile toggle. The actual profile-toggle label remains unknown.

The supplied findings for version 1.1 (lines 49–95) describe a route, selected navigation and header check that excluded explicit group-DM wording. Its review emphasized settings, counts, duration and the irreversible action.

For this sibling layout, the adapter anchors discovery to the active history's main, its direct content parent and that parent's chat container. It requires one visible main and one direct content pane in that chat. The labelled section must be a direct child of the wrapper immediately before the content pane. Wrapper class values play no part in discovery. The adapter accepts a toolbar directly inside the bound section or beneath one intervening div. Across both paths, exactly one eligible visible toolbar must own the toggle. Competing toolbars block verification. Diagnostics distinguish failure to bind a unique header from a bound header with missing or ambiguous toggle evidence.

Positive one-on-one verification still requires a distinct sidebar peer and one recognized Show/Hide User Profile control. The control can use an explicit label, visible button text, or a unique visible descendant referenced by the button. Text-derived names require a toolbar and a corroborating expanded state. Conflicting header identity or group-DM evidence blocks the scan. The fixture verifies header location and these decisions. Recognition of the actual Test 9 toggle remains unverified.

## Test 10 and selected reactions

On `c46ec0a`, the owner reported that DM recognition, message ownership and counting, and unified diagnostics worked. The scan missed a visible own reaction. The message-bound reaction strip contained an intermediate div, then a `reaction_*` chip with a `reactionMe_*` class. Its direct `reactionInner_*` button exposed `aria-pressed="true"` and `aria-disabled="false"`. It contained same-origin artwork under `/assets/` and a reaction count. The direct-child check excluded the chip before the adapter read its identity.

The adapter accepts that extra container when the strip belongs to the exact row and the chip has one direct inner button. Version 1.1 used `aria-pressed` and `reactionMe` as selection signals. The Test 10 scan required explicit pressed state, visible artwork identifying the emoji, and a matching label identifying the normal or super variant. The accessible label and image alt in Test 10 were redacted. Its offline fixtures used synthetic values for both.

In the unified report, each sampled reaction control carries a report-local node reference. Excluded controls can show a structural or row-binding mismatch or missing selected state. Matched controls can report an identity, variant or selected-state failure, or an explicitly unselected or disabled chip. The existing ambiguity flag identifies a selected emoji and variant that also occur on another chip. These reasons use fixed text.

Automatic deletion and live reaction removal remain unverified. The platform-authorization and release holds still apply.

## Test 11 and combined review

On `930efcd7`, the owner verified the account, conversation, message ownership and reaction control structure. A combined scan stopped at emoji identity. The same scan with reaction removal disabled found the expected two own messages. The offline reproduction on that commit also stopped at emoji identity before it could return a review.

Read-only inspection found a selected `reactionMe_*` chip whose direct `reactionInner_*` button was focusable, enabled, collapsed and pressed. Its English label named the eyes emoji, counted one reaction and offered to remove the operator’s reaction. The button contained one visible `img.emoji` with matching 👀 alt and data-name, emoji data-type, and same-origin SVG artwork under `/assets/`. Its visible reaction count was 1. Test 11 established the selected emoji. At that point there was no known Super Reaction sample to compare with the count and removal wording.

The Test 11 adapter recognized this observed English name and artwork pair in the message-bound accessory strip. The count must match the visible numeral and English singular or plural, and selection signals must agree. Other name aliases and localized labels still need evidence. Explicit normal and super labels in earlier supported layouts retain their own verification path.

A combined review reports fixed rejection reasons and the number of affected rows. A known emoji with an unknown variant withholds possible duplicates of that emoji on the row. An unidentified control or unresolved reaction-group structure can withhold all standalone reactions on its row. Verified messages on either side still qualify. Duplicate message IDs, conflicting account identities and scope failures still stop the scan.

Review, start, dispatch and outcome checks use the same reaction evidence. Execution binds the original control, chip, strip and accessories to the reviewed host. Confirmation requires the same enabled control to retain a consistent unselected state for the observation interval. A stale selection marker, replaced control or loss of variant evidence after dispatch yields **Unknown**.

**Offline validation.** The Chromium suite passed 856 checks with zero failures. The Test 11 fixture returned the two expected own message IDs, zero standalone reactions and one missing-variant row. All 21 diagnostics and privacy checks also passed independently. JavaScript and Python syntax, manifest JSON, the 16-file package allowlist, packaged bytes, license and Git whitespace checks passed. The separate installed-toolbar smoke test stopped before installation because the available Chromium's SUID sandbox helper was misconfigured. Signed-in action outcomes remain unverified. Platform-authorization and release holds still apply.

## Test 12 selected normal and Super Reactions

On `4591b984`, the owner confirmed that a combined scan retained both eligible messages. The scan excluded two own reactions solely because it could not establish their variants. The owner then inspected a known normal reaction and a known Super Reaction for the same emoji in the same English desktop Discord Web environment.

| Known selected chip | Accessible label on its inner button |
| --- | --- |
| Normal | `eyes, 1 reaction, press to remove your reaction` |
| Super | `eyes, 1 super reaction, press to remove your super reaction` |

Both chips had the `reaction_*` and `reactionMe_*` classes. Their direct `reactionInner_*` buttons were pressed, enabled, collapsed and focusable with `tabindex="0"`. Each contained one visible non-draggable `img.emoji` with emoji data-type, matching 👀 alt and data-name, and same-origin SVG artwork under `/assets/`. Each visible `reactionCount_*` read 1. The Super Reaction also had a `burstGlow_*` child and inline chip and count colors. The adapter determines the variant from agreement between the count phrase and the removal instruction. It requires the visible count to match the numeral and checks singular or plural grammar.

At Test 12, name corroboration and the missing post-removal observation limited the counted-label adapter. Test 13 and the subsequent manual observations below supersede those limits.

**Offline validation.** The full Chromium suite passed 915 checks with zero failures. All 274 live-adapter fixture checks and all 22 diagnostics/privacy checks also passed independently. That suite included a synthetic dual-ownership case later contradicted by the client and corrected after Test 13. Changing one label to contradictory wording preserved both messages and excluded the uncertain reaction. Fixtures also covered duplicate identities, singular and plural counts, nested controls and artwork, cancellation, and changes before and after dispatch. A count decrement alone left the attempt unresolved for each variant. JavaScript and Python syntax, manifest validation, package and privacy audits, the 16-file byte comparison, license and Git whitespace checks passed. The separate installed-toolbar smoke test stopped before installation because system Chromium rejected its SUID sandbox helper. All action tests used offline fixtures.

## Test 13 and shared reactions

Test 13 diagnostics recognized the account, the one-on-one DM, three own messages, two selected normal reactions and one selected Super Reaction. The report contained zero reaction verification errors. The owner separately removed a shared normal reaction and a shared Super Reaction by hand. In each case the peer’s reaction remained visible and the chip became unselected. The observations did not establish DOM object continuity or demonstrate extension execution.

| English counted layout | Normal instruction | Super instruction | Required ownership evidence |
| --- | --- | --- | --- |
| Selected | `press to remove your reaction` | `press to remove your super reaction` | `reactionMe_*` present and `aria-pressed="true"` |
| Unselected | `press to react` | `press to super react` | Ownership marker absent and `aria-pressed="false"` |

All four labels begin with a description, a comma, and a positive count of reactions or super reactions. The count must match the visible numeral, agree in number with its noun and agree in variant with the instruction. The direct inner button must be focusable, enabled and collapsed inside the original chip and message-bound group.

**Artwork identity.** The owner inspected 👀, 🤣 and 👍 as visible, non-draggable emoji images with matching Unicode alt and data-name and same-origin SVG sources under `/assets/`. The adapter validates the complete sequence with the browser’s Unicode emoji property. Skin tones, flags, keycaps, variation selectors and joined sequences retain their original characters. The description can be unfamiliar. A glyph used as the description must agree with the artwork, and any supplied artwork title or accessible label must agree with the image or control description.

**Custom and animated artwork.** For a single corroborated image, the numeric ID in the Discord CDN custom emoji path identifies the asset across PNG, JPEG, GIF and WebP presentations and size changes. The synthetic custom chips use an alt matching the description, optionally wrapped in colons. Their declared and displayed sources must identify the same asset. Equal names can describe different assets. Fixtures exercise generated IDs, repeated names and a presentation change during confirmation. Discord documents these CDN formats. Live custom and animated reaction-chip attributes, server-specific artwork and object continuity still need inspection. Extra artwork, conflicting attributes, localized instructions and unsupported source shapes withhold verification. [Discord image formatting reference](https://docs.discord.com/developers/reference#image-formatting)

**Mixed ownership.** On one message the owner saw an unselected 👀 Super Reaction beside selected 🤣 and 👍 normals. Each had its own wrapper, chip, inner control, artwork and count. All verified chips participate in duplicate checks. Only selected chips qualify for review. Different accounts may select opposite variants of one emoji or share the same variant. The client warns against one account selecting both variants on a message. Conflicting ownership withholds both affected targets.

**Shared-chip confirmation.** The executor rechecks the selected target immediately before its single click. It requires the same host, strip, chip and enabled control, the same emoji and variant, and 750 ms of consistent unselected evidence within the bounded outcome wait. Observed shake, effects and hidden-emoji states suspend verification. Row mutations during observation and pausing restart the stability interval. A count drop alone, disappearance, replacement, timeout or cancellation after dispatch leaves the outcome **Unknown** and holds the host for reconciliation. Sole-reaction disappearance has no positive receipt.

**Offline validation.** On Debian 13.7 with Chromium 156.0.8078.79, Playwright 1.62.0, Python 3.12.14 and Node 24.22.3, the full suite passed 971 checks with zero failures, including 327 adapter and 25 diagnostic checks. The fixtures use intercepted local assets, including generated two-frame GIF and WebP images. All 16 JavaScript and seven Python files passed syntax checks. The MV3 manifest, 16-file package allowlist, packaged bytes, MIT license, diagnostic redaction and Git whitespace checks passed. The separate installed-toolbar check stopped before installation because Chromium rejected its SUID sandbox helper. Signed-in execution and installed accessibility remain unverified.

**Test 13 follow-up plan.** Test 14 supplied additional recognition evidence. The current recognition protocol appears below. The earlier plan began with read-only review of arbitrary standard emoji, mixed ownership, and custom static and animated images in a disposable English desktop DM. Inspect the ordinary artwork, descriptive attributes, asset path shape and controls through presentation changes. Record only sanitized structure. Subject to platform authorization, run two separate single-target trials, one shared normal and one shared Super Reaction. For each, verify the original control survives, the peer’s reaction remains, exactly one click occurs and only that variant confirms. Both execution capabilities remain independently unproven. The platform-authorization and release holds continue. [Discord self-bot policy](https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots) · [Applicable Discord terms](https://discord.com/terms/terms-of-service-september-2025)

## Test 14 and dynamic reaction rendering

The owner tested ordinary text, images, GIFs, videos, standard and custom emoji, and Super Reactions. Both passive snapshots verified ten ordinary messages and six own messages. Each snapshot described the rendered UI at the time it was collected.

| Snapshot | Rows with reaction structure failures | Rows with emoji identity failures | Other findings |
| --- | ---: | ---: | --- |
| Before manual scrolling | 7 | 1 | Simplified reaction elements were present. |
| After manual scrolling | 1 | 3 | Five selected standard reactions fully verified. Three more were withheld because of uncertain siblings. Three custom identities were uncertain. |

The counts describe independent observations. Neither snapshot measured execution or a final combined review. The owner found a custom image whose numeric `data-id` matched its Discord CDN artwork path. Its `alt` supplied the name, and it had no `data-name`. The adapter now requires a canonical unsigned 64-bit custom asset ID to agree exactly with the numeric IDs in both the declared and displayed Discord CDN sources. It checks any supplied name, the descriptive label, the count and the selected-state evidence. Different IDs can share a name. Static and animated presentations of the same ID share an identity. A malformed or contradictory custom ID still prevents a selected sibling from proving uniqueness. A fully verified, distinct custom ID can resolve that exclusion.

The owner saw a direct child with both `reaction_*` and `reactionInner_*` under a message-bound `reactions_*` strip. It had artwork and a count, sometimes also `reactionMe_*`, and lacked an interactive role, pressed state and action label. After scrolling, some rows showed the neutral wrapper, outer chip and focusable inner button with the English counted action label. Both shapes coexisted. Super Reaction colors varied. Variant and ownership continue to require accessible instructions and the matching state signals. The trigger, timing, replacement behavior and influence of viewport position are still open questions.

The simplified strip can also contain an empty neutral container, the Add Reaction button and a separate noninteractive “Add Reaction” text label. The fixtures include these siblings around the chip and keep them during a synthetic transition. The adapter checks each branch of the strip, including siblings inside a wrapper that contains a recognized button. Unfamiliar text, artwork, selection signals or an additional unrecognized control still produce a structure failure. A well-formed simplified chip continues to withhold sibling uniqueness until interactive evidence is available.

### What a normal scan can observe

The scan snapshots the loaded rows and checks the existing account, conversation, access, author, date and host bindings. It considers scrolling only for in-range reaction rows with the recognized simplified structure. It requires a scrollable ancestor of the verified history inside its main pane. It can position up to eight initially loaded rows, wait up to 500 ms per row, and sample at 100 ms intervals within a five-second observation budget. The viewport stays at the last inspected position. Close review cancels the remaining work. Tab, route, access or account changes and replacement of a participating row stop the scan. A scan without an identifiable scrollport reports the initial simplified presentation. Discord may load more history in response to scrolling. Those new rows cannot enter the current review.

The review gives the initial simplified row count, number visited, number with fully verified interactive reactions, and the selected normal and Super counts observed on those rows. A row can return to simplified form before review. Reaction exclusion reasons describe the final inspection, including temporary unavailability, ambiguous identity and malformed structure. Historical observations grant no execution capability. The recording option captures the initial passive snapshot and the same scan's aggregate results. Standalone inspection becomes available after the scrolling scan finishes or closes. The collector and the popup share the session guard for scanning, running and paused states.

For an execution target the review still needs an initially verified reaction on its exact surviving control. The scan checks the row, author, timestamp, strip, chip, variant, selected state, sibling uniqueness and control again after scrolling. Detaching and reinserting the original control also withholds it. Replacement or loss of verified reaction evidence during review expires consent. Dispatch still requires fresh checks including a hit test, typed confirmation, acknowledgment and the applicable single-target capability gate. A shared removal still needs sustained unselected evidence on the original control. The unresolved-action hold applies after an uncertain dispatch.

### Architecture requiring owner approval

The existing binding model supports read-only observations across viewport changes. Acting on an observation after Discord has replaced its control would require a different authorization model. A possible design would freeze the account, route, access context, host and group provenance, original time, emoji asset ID or Unicode sequence, and variant in the review. Before a single dispatch it would have to revisit the original host, reverify every sibling and ownership signal, bind one current control and handle mutations between binding and dispatch. It would still need a positive outcome on that same control. A recycled row, duplicate, ownership change or unobservable transition could otherwise direct a click at a different target. Rebinding needs explicit owner approval, a specified invalidation contract and independent verification. The implementation withholds all reactions on initially simplified rows for that scan.

**Offline validation.** The full suite passed 1,016 checks with zero failures on Chromium 156.0.8078.79 and Playwright 1.62.0, including 372 live-adapter fixture checks and 25 diagnostics checks. The 108 intercepted production scenarios recorded zero automated clicks. Timed transitions, row recycling, media attachments and late history were synthetic. Recording on and off produced the same dynamic scan decisions. JavaScript syntax (16 files), Python syntax (7 files), manifest permissions and entry points, the 16-file allowlisted package and byte comparison, MIT license, privacy checks and Git whitespace checks passed. The separate headed installed-toolbar suite stopped before installation because system Chromium rejected its SUID sandbox helper. Signed-in interaction and live destructive testing were outside this run.

**Next controlled live recognition test.** In a disposable English desktop DM with already-loaded mixed text and media, grouped messages, arbitrary custom static and animated emoji, and normal and Super Reactions from both participants, open one normal review with both operations selected. Let the scan finish without scrolling, hovering or clicking a reaction. Record the initial loaded count, simplified and visited rows, observed selected counts, final eligible counts, exclusion categories and whether review expired. A zero observation count is a valid result. Close the review without starting it. Share sanitized totals only. Platform authorization and release remain on hold.

## Test 15 and logical reaction binding

The owner supplied two separate observations from Discord Web.

| Measure | Passive diagnostic snapshot | Combined review |
| --- | --- | --- |
| Host messages | 10 ordinary, including 6 own | 10 loaded, including 6 own and zero unusable rows |
| Selected reactions | 7 standard and 3 custom, including a custom Super Reaction | 6 normal and zero Super Reactions observed during automatic scrolling |
| Presentation evidence | 4 simplified reactions across 2 rows. Zero emoji identity or structure failures | 3 initially simplified rows, all 3 automatically inspected and all 3 exposing verified interactive controls |
| Execution | Passive inspection | Zero standalone reactions admitted to Start |

These observations establish live recognition of custom emoji and automatic viewport inspection. The passive counts and the combined review describe different observations. Automatic removal and the new rebinding path still require independent validation.

### Review and invalidation contract

A scan captures the account and conversation binding, primary history, selected navigation and writable composer, local date rules and initial host elements. A logical reaction carries the original row and message ID, author identity and name, group head and intervening rows, wrapper, original timestamp node and time, exact Unicode sequence or custom asset ID, and normal or Super variant. A counted interactive control must agree on the selection instruction, pressed state, ownership class, variant, count and artwork. Its strip must have the unique message-specific ID, be referenced by the reviewed wrapper and belong to the matching accessories. A simplified chip supplies no new ownership proof. Display names of emoji, styling, order and position supply no identity.

| Observed change | Review or execution consequence |
| --- | --- |
| Verified interactive chip becomes a complete simplified strip on its original host | Retain the last verified identity, drop the current control and hold the reaction from Start. |
| The interactive presentation returns or its group, control or strip is replaced | Recheck host, scope, group continuity, timestamp, ownership, variant, whole-strip structure and uniqueness. Record one matching control and its hit-test result. The execution hold stays in effect. |
| Duplicate or malformed evidence, a different emoji or variant, an unselected match or a conflicting group | Invalidate the review. A new scan and consent are required. Legacy controls without a verified counted message strip retain exact-control protections. |
| Changed host ID, replaced host or provenance, invalid date rules, account, navigation or writable access | Stop the scan or invalidate the review. A row with a similar appearance or matching ID cannot substitute for the original element. |
| Obstruction or viewport clipping | Report the hit-test result. A current interactive control can still be unreachable. Dispatch always requires a fresh successful hit test. |
| New history or a reaction on a message scheduled for deletion | Exclude it from the standalone reaction set. Recognition membership freezes before the preparation pass. |
| Control changes after confirmation or while an action is outstanding | The queue retains its exact bindings. A pre-dispatch failure stops the action. Uncertain dispatch stops the queue and holds the row for manual reconciliation. Shared removal still requires sustained unselected evidence on the original control. |

The first pass can scroll the bound history to eight originally loaded hosts, with up to 500 ms per host and five seconds total. A second pass has the same limits and revisits original hosts with held targets. It reads the current strip again after scrolling. Timeout leaves unverified controls unavailable. Neither pass clicks a Discord control. Optional diagnostics report recognition, presentation changes, verified revisits, timeouts, cancellation and failures using local references and fixed labels.

The panel discloses the logical count, the number of controls passing hit testing at the last check, the held count and the complete executable subset. A presentation change that alters a binding refreshes the revision and clears consent. Start checks the revision, exact keys, typed confirmation, acknowledgment and existing per-capability trial gate. The controller excludes known dynamic identities even after a rescan or panel reopen in the same document. All holds and reports are document-local.

### Recovering a scan timeline

A standalone snapshot can produce the existing diagnostic JSON with `executionDiagnostics: null`. Only a scan opened with **Record Diagnostics** enabled creates a timeline. Opening the popup again starts with recording unchecked. Reloading, closing or changing the tab document loses the in-memory recording. The Test 15 file cannot distinguish which of these circumstances applied or establish an execution sequence.

PR #42 used a separate recovery button to copy the tab document’s retained report into the popup before download. Test 16 prompted the direct export workflow below.

### Validation on synthetic conversations

The full offline suite passed **1,038 checks with zero failures** on Chromium 156.0.8078.79 and Playwright 1.62.0. This includes 392 live-adapter fixture checks, seven panel checks and 26 diagnostics checks. Across 108 intercepted production-origin scenarios the fixture observed zero automated clicks. The two-row cycling fixture used a grouped media host, a standard Normal reaction, a custom Super Reaction and peer-only selections. Each held identity appeared once. A separate synthetic Start confirmed the exact admitted reaction while the held reaction stayed selected. Popup download tests recovered a recorded timeline after panel closure with recording switched off.

All 16 JavaScript and seven Python files passed syntax checks. The MV3 manifest, its entry points, the permission allowlist, the privacy assertions and Git whitespace passed. The 16-file unpacked package matched the extension tree and the root MIT license byte for byte. The headed installed-toolbar test stopped before extension installation because system Chromium rejected its SUID sandbox helper. Native toolbar handoff and signed-in Discord behavior remain unverified on this revision.

Real viewport timing, partially rendered strips and undecoded artwork can leave a target unverified or invalidate a review. A dry revisit may find the original interactive control still present. Only a presentation-change event followed by verification of a different control supplies evidence of actual replacement. A successful dry revisit supplies no evidence of removal.

## Test 16 and diagnostic export

The owner tested merged PR #42 in the existing controlled DM. The combined review showed 10 loaded rows, six own messages, six standalone reactions and zero unusable message rows. One initially simplified row was automatically inspected and fully verified. It showed two selected normal reactions. Three reaction controls passed hit testing and two reactions were held for recognition. Start included six messages and four reactions. The experimental single-target gate blocked Start.

The owner reported no apparent response from **Recover recorded scan**. The supplied passive snapshot supported recognition counts and contained `executionDiagnostics: null`. Counts alone cannot establish which control was replaced, the full sequence of revisits, or successful removal.

### Recording lifecycle

The former popup kept a report in its own memory, hid Export on reopening and cleared its copy whenever recording was toggled. The same-document baseline fixture retained a recorded timeline after closing the panel. An explicit snapshot with no recorded scan reproduced the null field. The cause in the owner’s installed session remains unknown.

The current popup captures the checkbox and filters at the Open review click, before querying the active tab. Injection and launch target the document ID returned by the top-frame probe. The tab checks the conversation URL before constructing the review. A recorded session creates its timeline and initial passive inspection before checking scope or starting automatic viewport visits. The panel displays recording status through scanning and review. Closing the panel cancels pending work and leaves the report in the document’s extension isolated world. Reopening the popup creates fresh controls with recording unchecked. Replacing the Discord document loses the old report.

**Export Diagnostic Report** retrieves the latest retained report at click time. **Collect snapshot** explicitly reads current structure and preserves an existing timeline in the same JSON. A passive-only export is labelled in the toolbar. An empty document, busy scan or execution, retrieval failure and download-start failure each have feedback. The popup can report that it requested the download. Chrome controls completion and the final file location.

### Reaction preparation in offline fixtures

The bounded revisit returns to an original loaded host. After recognition closes, the set of logical targets is fixed. A candidate pin binds the unique selected control, its group, strip and accessories to the original host, author, grouped provenance, timestamp, account and conversation. The next timer turn checks the same pin again, including its hit point. A later presentation change can invalidate that pin. The scan closes the pin without dispatch. Diagnostics pair the local row and control references with the readiness result. Budget exhaustion can leave a visit incomplete.

Offline tests can claim a pin once, model a selection change on that exact fixture control, and ask the same outcome checker used for eligible reaction actions to verify it. Shared reactions require at least 750 ms of uninterrupted unselected evidence. A pause or relevant mutation resets that interval. A disappearing control leaves the outcome uncertain. Newly discovered and rebound identities stay held in the live controller.

### Validation environment and limits

Baseline `18f4496` passed all 1,038 offline checks. The updated suite passed **1,064 checks with zero failures**, including 412 live-adapter fixture checks and 32 diagnostic checks. The 108 intercepted production-origin scenarios recorded zero automated clicks. The suite ran on Debian 13, headless Chromium 156.0.8078.79, Playwright 1.62.0, Python 3.12.14 and Node 24.22.3. All 16 JavaScript files and seven Python files passed syntax checks. The MV3 entry points and permissions, privacy audit, 16 allowlisted package file byte comparisons, MIT license and Git whitespace checks passed.

The headed installed-toolbar regression stopped before installation when system Chromium rejected its SUID sandbox helper. The popup tests exercised real JSON downloads using a stub for Chrome tab and scripting transport. Native installed-toolbar focus, document handoff and download behavior still need verification. All Discord origins used by the suite served intercepted fixtures.

### Test 17 procedure

1. In the existing disposable English desktop DM, keep the already-loaded conversation, including peer-only selections and shared standard or custom reactions. Note expected counts locally. Enable **Record Diagnostics**, select the same operations, open review and verify the panel’s recording indicator.
2. Leave the viewport alone through automatic inspection. Record the loaded, eligible, hit-tested and held counts and the executable subset. Leave Start untouched.
3. Close the review and reopen the toolbar in the same Discord document. Leave recording unchecked and click **Export Diagnostic Report** directly. Check the toolbar feedback and open the local JSON. Look for a timeline with scan completion and panel closure. Compare row and chip references across recognition, replacement, revisit and preparation. Record timeouts or missing events as observed. Check for zero dispatch events.
4. If available, repeat with recording enabled and close during scrolling. Export from the reopened toolbar and check for cancellation and closure. If either export yields a passive-only file, record the exact feedback, whether the recording indicator appeared, and whether the tab or extension reloaded.
5. Share only the build revision, browser version, sanitized aggregate counts and status categories. Keep screenshots and JSON private. Platform authorization, release and destructive live validation remain on hold.

## Test 17 recorded scan and reaction preparation

The owner successfully exported a recorded combined scan from the reopened toolbar in the same document. Recording, retention after closing the review, and direct export worked in the tested browser. The earlier passive-only exports followed a different workflow.

| Recorded observation | Result |
| --- | --- |
| Loaded message rows | 10 |
| Own messages and standalone reactions | 6 of each |
| Initially interactive selected reactions | 2 standard and 1 custom, all normal |
| Initially simplified rows | 2, both revisited |
| Additional selected reactions found during inspection | 3 standard normal, all reverified |
| Preparation of those 3 controls | All reported `hit: obstructed` and `ready: false` |
| Eligible, admitted and held | 12 eligible, 9 admitted (6 messages and 3 reactions), 3 reactions held |
| Scan exclusions, incomplete reaction rows at completion, omitted events | 0 of each |
| Completion and execution | Scan completed at 673 ms. Owner closed review before Start. |

### What caused the obstruction?

The old check sampled the center of the control. A miss returned the same result for an off-screen point, scrollport clipping, the review panel and unrelated covering elements. The Test 17 recording therefore leaves the cause of each of its three misses open.

An offline Chromium fixture on base `6574fee` put a verified control under the real review panel. The center hit the panel host, the revisit reported `obstructed`, and preparation returned false. The old preparation path positioned the strip and stopped on the first failed pin. The separate execution path already had a mechanism to move the panel.

During preparation, each held reaction now gets its own visit on its original host. The scan can position a simplified strip to inspect it. Once the exact selected control is verified, the trial pin tracks that node across adjustments. A panel hit invokes the existing corner repositioning. A geometrically clipped or off-screen control can prompt one adjustment within the bound message history. A miss on another element allows time for the rendered UI to settle. The scan leaves unrelated overlays in place.

A visit samples at 100 ms intervals with a 500 ms limit per target, up to eight original hosts and five seconds per pass. It checks the host, conversation and account, selected state, emoji and variant, unique strip binding, and current hit again before reporting readiness. A replacement ends the trial on the original pin. Preparation closes every trial without dispatch. A later revisit or the review panel’s current hit count can reflect a different presentation. Reactions first discovered during scrolling and reactions rebound to a new control stay held, including after successful preparation.

### Reading the preparation timeline

Match the report-local row, chip and variant across `revisit verified`, any positioning events and `reaction preparation checked`. The `hit` field distinguishes `extension-panel`, `outside-viewport` (center outside), `viewport-clipped` (center inside), `scrollport-clipped`, `other-element`, `no-hit`, `disabled`, `hidden`, `presentation-replaced`, and `available`. A simplified presentation can time out before a control exists. The final `reason` distinguishes verification, timeout, replacement and failed revalidation.

Use the target ancestry, hit ancestry, sampled point, rectangles, clipped ancestor, history scroll offsets, focus and relative timestamps to compare the same target before and after an adjustment. A hit on an element outside the control can also reflect hit-test styling. Attribution to the extension requires the hit to be its own panel host. If a scrollport cannot expose the control or no panel corner clears its center, a failed preparation and continued hold are the expected results.

### Offline validation for Test 18

The complete suite passed **1,082 checks with zero failures**, including 428 live-adapter fixture checks, nine panel checks and 32 diagnostics checks. The panel fixture passed with recording on and off. The two-host fixture reverified standard normal and custom Super controls at different scroll positions. A replacement during a scroll failed on the original pin. Held targets received zero destructive dispatches, and the 108 intercepted production-origin scenarios recorded zero automated clicks.

The suite ran on Debian 13.7 with headless Chromium 156.0.8078.79, Playwright 1.62.0, Python 3.12.14 and Node 24.22.3. All 16 JavaScript files and seven Python files passed syntax checks. The MV3 manifest and permissions, diagnostic privacy checks, byte comparisons for all 16 packaged files and the MIT license, and Git whitespace checks passed. The headed installed-toolbar attempt stopped before installation because Chromium rejected its SUID sandbox helper. Native toolbar behavior for this revision and preparation on signed-in Discord remain unverified.

### Controlled live Test 18

1. Use the same controlled desktop Discord Web conversation and loaded rows where available. Note the revision, Chrome version, expected counts and any differences in the loaded set. Enable **Record Diagnostics**, choose the combined scan and open review.
2. Leave the page and pointer alone during preparation. Check that **Close review** stays accessible, note the final counts and leave **Start** untouched. Close review, reopen the toolbar in the same document and choose **Export Diagnostic Report**.
3. For each automatically discovered reaction, compare the original row and chip references across positioning and final verification. For a panel hit, look for the panel-host ancestry, the reposition check and a later hit on the same control. Count other covers, clipping, off-screen points, unavailability, replacements, timeouts, successful preparations and omitted events separately. A run with no panel hit supplies no live evidence about panel relocation.
4. Verify every dynamic or rebound reaction stayed held and the timeline contains zero dispatches. If the loaded set permits, repeat with recording off and compare the counts and panel behavior. A separate recorded run can check **Close review** during preparation and export the cancellation event.
5. Share only the build and browser versions, aggregate counts and fixed result categories. Keep raw reports, screenshots and conversation details private. Live preparation on this revision, platform authorization and release remain open.

## Test 18 viewport observations

The owner ran merged PR #44 in the same controlled one-on-one Discord Web conversation. The scan completed at 951 ms with 34 diagnostic events and zero omissions. The owner reported 10 loaded messages, six verified own messages and six standalone reactions. Both initially simplified rows were inspected. They yielded three additional standard normal reactions. In total, 12 logical targets were eligible, nine were admitted and three remained held. The scan recorded zero exclusions and zero incomplete reaction rows at completion.

| Dynamic reaction | First hit | Later observation | Inspection outcome |
| --- | --- | --- | --- |
| A | 406 ms, available, descendant hit | 528 ms, other element. Bound history offset moved from 1,358 to 207 px while the reported reaction rectangle stayed the same. | Verification invalidated |
| B, same host as A | 551 ms, other element | 781 ms, available on the original control | Prepared and held |
| C, another host | 796 ms, available | 921 ms, available on the original control | Prepared and held |

The report recorded no preparation positioning requests and no panel obstruction during these trials. It does not establish what moved the scrollport, what caused the miss or what invalidated the pin. The final review sampled three passing controls separately. Their correspondence to individual preparation outcomes is unknown. The two successful live inspections produced zero destructive dispatches. Live reaction removal remains unverified.

### Stabilization before pinning

Recognition can request an instant scroll within the bound history. The call can return before subsequent browser layout, anchoring or reaction rendering has finished. PR #44 established the inspection pin at the first complete interactive reading, so a later strip mutation could close it even if the same control subsequently became available.

Preparation now samples the original host, scrollport and candidate across browser turns at a nominal 50 ms cadence. Four fresh available hits spanning at least 150 ms must agree on viewport, history offset and dimensions, and host and control rectangles within half a CSS pixel of the first sample. This window spans the 122 ms between Test 18's first two readings. It cannot predict later scrolls. A failed hit, sufficient movement or a strip style write restarts the window. Each sample rechecks scope, account, access, date, author, original host and complete, unique, selected reaction evidence. A panel hit or clipped target can still prompt the existing bounded positioning adjustment.

A complete interactive candidate that disappears or changes control ends its visit. Stable candidates acquire an inspection-only pin, followed by a fresh geometry, exact-control and hit check on a later turn. A mutation that invalidates a pin ends the trial. Simplified strips may render during their visit, and other reviewed targets on the same row get independent checks. Each pass retains its eight-host limit and five-second deadline, with at most 500 ms per visit. Preparation cannot claim a control or admit a held identity to execution.

### Offline reproduction

The fixture rendered two selected standard normal controls on one originally simplified host and a third on another. After recognition positioned the real scrollport, fixture timers changed its offset from 1,358 to 207 px, temporarily covered two controls and wrote a style on the first strip. Fixed-position controls kept their rectangles constant. The style write supplies a reproducible mutation in this fixture. Its presence in the live run is unknown.

Replaying the fixture on `8034165` reproduced the individual Test 18 outcomes. A was available, then hit an unrelated element and its pin failed verification. B first hit an unrelated element and later prepared on the same control. C stayed available and prepared. The revised adapter waited through A's observed offset change and miss, then prepared all three on the original hosts. All three stayed held. A separate fixture kept every hit available while the scroll offset kept moving. It timed out without creating a pin.

The complete offline suite passed **1,091 checks with zero failures**, including 437 live-adapter fixture checks. The suite covered recording on and off, panel repositioning, ownership and access reversals, control replacement, cancellation before and after pin creation, and the existing execution safeguards. The 108 intercepted production-origin scenarios recorded zero automated clicks.

Validation used Debian 13.7, headless Chromium 156.0.8078.79, Playwright 1.62.0, Python 3.12.14 and Node 24.22.3. All 16 JavaScript and seven Python files passed syntax checks. The MV3 manifest declared only `activeTab` and `scripting`, with empty host permissions. Diagnostic privacy checks, byte comparisons for all 16 packaged files and the MIT license, and Git whitespace checks passed. The native installed-toolbar attempt stopped before installation when Chromium rejected its SUID sandbox helper. Native toolbar behavior on this build and signed-in Test 19 remain unverified.

### Controlled live Test 19

1. In the controlled one-on-one DM, record the build and browser versions and the expected loaded counts. Enable **Record Diagnostics**, run the combined scan and let the extension position the history. Leave the mouse and scroll position alone.
2. Check the final eligible, admitted and held counts. Leave **Start** untouched. Close review, reopen the toolbar in the same document and export the report for private inspection.
3. Follow the recognition positioning requests, subsequent observed scroll offsets and transition to preparation. For each row and chip reference, compare the stabilization samples, hit results, pin creation and final readiness. Count successful pins, transient misses, invalidations, timeouts, remaining holds and omitted events. A geometry sample can miss changes between turns.
4. Verify that every dynamic or rebound reaction stayed held and destructive dispatches were zero. Count the final review hits separately. If practical, repeat with recording off to compare aggregate holds, and close a separate recorded scan during preparation to verify cancellation.
5. Share only versions, aggregate counts and fixed outcome categories. Keep raw reports, screenshots and conversation details private. Platform authorization and release remain on hold.

## Test 20 DM verification and regional dates

The owner ran the merged PR #45 build on Discord Web in Brave on Windows after Nitro expired. Account verification passed. The scan found one selected DM link, one history, one writable composer and two matched header regions. The header and sidebar carried matching peer avatar evidence. The report identified one primary header, sampled seven controls there and five in its nested toolbar, and matched **zero profile toggles**. The scan stopped before reaction preparation. The timeline contained three events, zero omissions and zero destructive dispatches.

The owner confirmed that the profile sidebar was open and the tooltip read **Hide user profile**. The wording already matches the case-insensitive check. The report does not establish which element supplied it, whether it named the button at scan time, or whether the button passed placement and visibility checks. There is no evidence linking the failure to Nitro expiry or to a past call.

### What the verifier needs

The selected navigation link must identify a peer distinct from the current account. The scope check rejects conflicting header identity, group DM markers and competing conversation evidence. It requires one bound primary header and exactly one matching visible button or button role. For a sibling header the button must belong to the single direct or one-wrapper toolbar and to that header. A toolbar nested inside another cannot take its place.

A direct `aria-label` can identify **Show User Profile** or **Hide User Profile** when there is no `aria-labelledby`. A text-derived label requires a toolbar and matching `aria-expanded` state. A referenced label must resolve to a single visible element within the button and agree with any direct label. A title, description, nearby tooltip, avatar, icon or sidebar alone cannot establish this binding. Test 20 supplies insufficient evidence for a new accepted layout. The same checks still decide scope.

For a DM, `conversation.dmProfile` now reports placement, required toolbar references for sibling headers, match multiplicity and the first rejection for each sampled candidate. It samples up to 12 elements, prioritizing controls, and counts omissions. Compare the node and toolbar references with `primaryHeader`, `headerEvidence` and `matchedDmProfileControls` within that snapshot. The node graph supplies tag, role, ancestry and expanded state. Visibility and disabled state are separate observations. The source field records the matcher's naming path, which can differ from a browser's computed accessible name.

Label, text, title and description categories identify show, hide, other, empty or absent values. Agreement compares available categories when at least one is a profile label. The report distinguishes missing, duplicate, internal and external targets for `aria-labelledby` and `aria-describedby`, including whether a unique target is a visible tooltip. An absent relationship at scan time cannot explain what may appear later on hover. These observations never authorize a match or trigger interaction.

### Calls and reactions

One of ten sampled rows was a completed call. It was correctly excluded as **Special message type**. A historical system record supplies neither a message nor a reaction target and does not by itself disqualify the conversation.

The passive snapshot included one selected, enabled standard normal reaction and one selected, enabled custom normal reaction. It also showed 18 simplified presentations across seven rows. Simplified styling cannot establish ownership. Total eligibility, preparation, removal and Super Reaction behavior remain unknown for this run. The Test 19 recognition and stabilization logic and all dynamic and rebound execution holds remain in place.

### Regional date fields

The owner saw `dd-----yyyy` before selecting a date and `01-Dec-2026` afterward. Months and years were available in the picker. Selection worked in this observation. PR #46 added calendar guidance and explained the dashes. Chrome still renders the native fields. The popup reads `YYYY-MM-DD` values, and the session rechecks the time zone and both inclusive local boundaries. **Everything currently loaded** ignores the saved dates. Supported scope remains the local Chrome MV3 extension on Discord Web.

## Test 21 focus and date fields

### Owner observations on merged PR #46

On Windows in Brave after Nitro expired, the account and DM checks passed. The primary sibling header had one required toolbar and one matching visible `div` with the button role. Its direct label was **Hide User Profile**, disabled state was false and neither labelling nor description links were present. The matcher recorded no rejection for this control. The report counted 13 candidates and one omission. The owner could not close the sidebar in this interface. The successful match leaves Test 20 unexplained. The DM acceptance rules are unchanged.

The scan found six eligible own messages and six standalone reactions among 12 loaded rows. Two special message records were excluded. All six standalone reactions were normal, five standard and one custom. Four were recognized initially. One simplified host yielded the other two during observation. No reaction row remained incomplete. The restricted plan admitted ten targets and held both discoveries. Three controls passed the final review hit test. The single-target restriction stayed active. The scan ended at 559 ms and the review closed at 16,792 ms with 43 events, zero omissions and zero destructive dispatches.

The passive snapshot also recognized a selected, enabled custom Super Reaction on an own message and an unselected standard Super Reaction on a peer message. The own message was already in the deletion plan, so its reaction did not qualify separately. This establishes recognition of those rendered variants after expiry. It leaves removal, full Super Reaction preparation, animation and external-server emoji compatibility unverified.

| Elapsed time | Observed event |
| --- | --- |
| 39–151 ms | Recognition moved the bound scroll offset from 864 to 202. Two standard reactions on the same original host qualified at 53 ms. |
| 153–157 ms | Preparation began. The first chip was behind another element with document focus false. The extension panel did not cover it. |
| 309 ms | Focus was true and the exact chip was reachable. An account or access mutation invalidated verification before pinning. |
| 320–491 ms | The second chip was reachable with focus true. Four samples established a stable viewport. |
| 493–550 ms | The second inspection pin passed its later check. Both targets stayed held. The offset remained 202 throughout preparation. |

The popup waits for the launch result before closing. The in-page panel starts the scan before returning that result. This permits recognition and, on the old build, stabilization to start while the popup still has focus. The observed focus transition could be related to the mutation. Its cause, element, attribute and any actual change of identity remain unknown.

### Inspection after handoff

Recognition can still start immediately. Before stabilization, the first held target can wait up to one second for document focus within the existing five-second pass. Close cancels the wait. A timeout ends the scan with a visible reason and preserves the holds. The extension never requests focus for this handoff. A blur during scanning still ends the scan.

During the wait the session continues checking the scope, original rows and exact binding. A changed or reverted account, access or selection signal can still invalidate verification. A successful focus transition never resets an invalidation. Each target gets a separate visit of up to 500 ms. Only fresh scope, account, access, author, date, original host, selected control, viewport and successful hit evidence can start the four-sample interval spanning at least 150 ms. A later check verifies the inspection-only pin. There is no retry of an invalid binding, claim or dispatch. Another chip on the same host has its own visit. Dynamic and rebound identities stay held even after a successful check.

With recording enabled, compare the initial scan focus, observed focus changes, wait, return, cancellation or timeout, and each preparation result. An inspection mutation records a local target reference, the affected area, mutation type, broad attribute category where applicable, focus state and transition count, wait and pin state, and the verification reason. The order describes observer delivery. It cannot establish the precise time of a DOM write relative to a focus event or why it occurred. The trace includes no keystrokes, composer contents or raw mutation values.

### Native date presentation

The owner still saw `dd-----yyyy` on empty fields with abbreviated Windows month names despite the earlier guidance. The owner previously saw `01-Dec-2026` for December 1. The Test 21 popup showed **Select date** on an empty, unfocused field. In supporting Chromium builds it fades only the native empty segments. The cue ignores pointer input. The labelled date input and picker remain native. Focus anywhere inside the widget restores the segments. Partial and invalid edits stay visible even when the canonical value is empty. The browser supplies the selected format. Engines without the segment selector show a separate cue below the native field. Native placeholders can still appear while editing or in that fallback.

The popup still reads canonical `YYYY-MM-DD` values. Inclusive local boundaries, DST and zone checks, and **Everything currently loaded** are unchanged. See the [offline validation and limits](../tests/README.md#test-21-inspection-and-native-date-fields).

### Next controlled test (inspection only)

1. In a fresh controlled DM document with disposable content, record the browser, OS, language and expected counts privately. Leave the sidebar as available. Enable **Record Diagnostics**, both operations and **Everything currently loaded**. Open review from the toolbar. Let the handoff proceed without hovering, clicking Discord controls or manually switching focus. **Never confirm or press Start.**
2. Close review when the scan finishes or stops. Export in the same tab before recording again or reloading. Check the unique DM match, focus and mutation sequence, both original chip references, hits, samples, pin outcomes, holds, special exclusions and zero dispatches. Distinguish the final hit count from readiness. Keep failures and omissions in the results.
3. Separately check empty, focused, incomplete, invalid, selected and cleared dates on the customized Windows setup in both themes. Try keyboard editing, calendar access and Everything. Compare a December 1, 2026 review against known local-day endpoints and adjacent dates. Share only aggregate results and fixed categories. Keep reports, identifiers, conversation content and screenshots private. Platform authorization and release remain on hold.

## Test 22 selected navigation during focus return

### Confirmed on merged PR #47

The owner used Brave on Windows with Discord Web after Nitro expiry. Account and one-on-one DM verification passed with one matching profile control. Of 12 loaded rows, two special records were excluded. Six own messages and six standalone normal reactions qualified. Five standalone reactions were standard and one was custom. All six were recognized initially, with zero simplified eligible hosts, new discoveries or incomplete reaction rows. **Three standard reactions were already held at recognition.** Their earlier history is unknown. Nine targets entered the restricted plan. Three reaction controls passed final hit testing, while two of the three held preparations passed.

The passive snapshot also recognized a selected, enabled custom Super Reaction on an own message and an unselected standard Super Reaction on a peer message. The own message was in the deletion plan, so the selected reaction did not qualify separately. No removal was attempted. The passive snapshot and the timeline assign references independently. The chip and row numbers below belong only to the timeline.

| Elapsed time | Observation |
| --- | --- |
| 20–24 ms | Scan began without document focus, verified scope and recognized all six reactions. Preparation began at history offset 234. |
| 27 ms | Chip 6 on row 5 was reachable while waiting for focus. There was no panel obstruction or inspection pin. |
| 273 ms | The first observed transition showed focus true. The observer reported an attribute in selected navigation, grouped as “identity or link”, during the wait and before pinning. |
| 299–300 ms | The focus wait succeeded. The first visit failed for account or access evidence before stabilization, with the hit still available. |
| 306–532 ms | Chip 7 on row 5 passed four stable samples at 474 ms, pin creation at 476 ms and later verification. |
| 538–758 ms | Chip 10 on row 9 passed four stable samples at 700 ms, pin creation at 701 ms and later verification. |
| 767–37,886 ms | The scan finished at 767 ms. Review closed at 37,886 ms. All three holds remained. The timeline contained 46 events, zero omissions and zero destructive dispatches. |

The recorded offset stayed at 234 throughout preparation. The evidence shows a successful focus handoff and an early verification rejection. There was no observed focus timeout, geometry failure or failed hit on the first control.

### What remains unknown

The original category combined `href`, `src`, `srcset` and `id`. It did not record which attribute was written or whether its value changed. A redundant write is one possible explanation. A genuine change produced the same rejection in the [offline comparison](../tests/README.md#test-22-selected-navigation). Observer delivery time cannot identify the write time or establish a causal relationship with focus. The live cause remains unresolved.

### Inspection rule and diagnostics

During the first held control’s bounded focus wait in a DM, the session requests attribute history on the selected link subtree. The document observer remains active. Only the original selected link’s `href` and the original unique visible peer image’s `src` or `srcset` can qualify. A bound control is required. For each element and attribute, every old value in the delivery must match the final present value exactly. The next record’s old value reveals any intermediate write. Absence differs from an empty string. Changes and reversals invalidate verification. Namespaced, ambiguous, detached or incomplete evidence cannot qualify. ID writes and replacements retain their restrictions.

An unchanged assignment allows inspection to continue checking evidence. It cannot clear a prior failure or hide a separate invalidating write. Scope, account, peer, access, original host, author, date, identity and selection checks still run. Four fresh stable samples over at least 150 ms and a later inspection-only pin check remain necessary. The exception ends before stabilization. Pin and execution rules are unchanged. Dynamic and rebound identities stay held across rescans and panel reopening in the same document.

With recording enabled, compare the allowlisted name, tag and role, navigation relationship, local target reference, comparison, write count where available, focus, wait, pin and decision. A comparison may be unknown outside this narrow observation window. Follow the same timeline chip to its final preparation result or cancellation. The verifier runs independently of recording. Raw attribute values stay local to observer processing and are never saved, hashed or exported.

### Native date presentation

The owner confirmed **Select date** on an empty unfocused field, `dd-----yyyy` while editing the empty native control, and correct native regional formatting after selection. That observation established only the resting cue and selected format. Test 23 confirmed that simply opening the picker exposed the malformed template in both fields. Live date-range filtering and broader Windows regional compatibility still need separate validation.

### Next controlled inspection

1. In a controlled disposable one-on-one DM, privately note the expected counts. Use the same document if testing previously held controls. Enable **Record Diagnostics**, both operations and **Everything currently loaded**. Open review from the toolbar and let focus return without interacting with the page. **Never confirm or press Start.**
2. Close review after the scan finishes or stops. Export from the same tab before another recording or reload. Distinguish initial holds from discoveries. If no held control or qualifying mutation appears, record that the case was unobserved. Do not force a DOM change.
3. Match each mutation to its timeline chip. Check the exact category, comparison and decision, then the hit, four samples, later pin result and execution hold. Record failures, omissions and any timeouts. Confirm zero dispatches. Reopen review in the same document to check hold retention without starting execution.
4. Share only aggregate counts and fixed categories. Keep reports, screenshots, identifiers and conversation details private. Test date endpoints separately in review only. Platform authorization and release remain on hold.

## Test 24 first scan and retry evidence

**Test 23.** On the first toolbar launch in a controlled one-on-one DM, the scan began without document focus. Recognition requested positioning at 34 ms. The history offset moved from 2488 to 1121 and then 603. Focus returned at 281 ms. The scan stopped at 317 ms on a row, author or timestamp comparison. A separate attempt reported a replaced row or reaction through the mutation observer. The old reports cannot identify the exact failed comparison or establish a shared cause.

The focused retry started with different viewport and reaction evidence. It inspected 12 rows, excluded two special messages and recognized six own messages and six standalone normal reactions. No simplified host needed discovery. Three previously held reactions passed inspection and stayed held. Nine targets were admitted. Neither run settled an action.

**Positioning.** Previously, only held-control preparation waited for focus. The first recognition scroll could precede popup closure. The panel now returns control to the popup while keeping the original verified scope, frozen filters and original hosts under observation. When recognition needs the history viewport and the document starts unfocused, the scan allows one second for focus and up to 750 ms for four geometry readings spanning at least 150 ms. A shift restarts sampling within that deadline. Scope, scrollport, surfaces and original host evidence must still match. Already-focused scans keep the direct recognition path.

Recognition and preparation retain their existing host and time budgets. New rows cannot join the scan. The extension never retries automatically or treats a replacement as proof of identity. The existing held-control inspection still checks the original chip, geometry, hit and later pin. A successful inspection leaves its execution hold intact.

**Interrupted handoff.** In the first implementation at `635c26b`, the mutation observer rechecked the host during the focus wait but skipped reaction discovery. A simplified strip could become interactive before the first positioning request. Closing review, timing out or invalidating the scan then left no record of the promotion. A new scan could admit the reaction as an initially interactive control. This regression was reproduced with intercepted browser fixtures.

During the focus wait and geometry sampling, the observer now applies the same passive recognition checks to changed original hosts. A verified selection receives an execution hold keyed by operator, conversation, message, emoji and variant. The timeline records `source: handoff`. This observation performs no positioning, pinning or dispatch. Preparation still waits for focus and stable geometry.

If closure precedes observer delivery or conflicting evidence prevents identification, a pending hold follows the original simplified host in that account and conversation. Simplified artwork supplies no ownership or selection proof. Once a complete counted strip verifies selected controls, exact identity holds carry forward in the document. This can conservatively hold a selection first verified on retry. Initially interactive controls on other messages keep their existing checks. The [offline and installed results](../tests/README.md#test-24-first-scan-and-retry-evidence) do not establish signed-in behavior.

**Empty dates.** The old focus selector exposed the native empty template on pointer focus. In Windows Chrome for Testing the original popup showed `dd-----yyyy` with either picker open. The revised popup showed **Select date** in each open picker test. Keyboard editing exposes the native segments. Partial or invalid input remains distinguishable through native validity, even without a canonical value. The calendar indicator, localized selection, local date comparisons and Everything settings remain native or unchanged. Brave still needs a visual check.

**Next inspection.** In a refreshed controlled DM, leave the profile sidebar visible. Enable recording, both operations and Everything, supply the exact Display Name and open review once. Let the scan settle without interacting. Compare loaded, eligible and held counts. If it stops, use **Scan again** in that same panel once. Close and export in the same conversation. Check attempt numbers, focus, offsets, comparison category and holds. Separately open, cancel, select and clear both date fields. Never confirm or start an action. Share only sanitized counts and categories. Live compatibility and release remain unverified.

## Test 35 presentation vector references

**Release notes.** An established review can keep waiting when a verified decorative effect later inserts Super Reaction or custom emoji artwork that paints through a `<use>` or `<image>` presentation reference. The reference may be a local fragment or a presentation asset such as a path or URL. Start stays blocked, confirmation clears, and recovery still needs two fresh complete readings. Interactive controls, `foreignObject` content, non-whitespace text, scripted references, and identity, ownership, selection or navigation attributes inside that layer continue to invalidate review. Discovery, heading isolation, preparation and execution rules are unchanged.

**What the reports establish.** After the Test 34 build, a Brave review completed with 6 messages and 6 recognized reactions, with a peer heading exclusion on one row. Hover then detected animation while the document stayed focused. The outer decorative layer and later animation class changes were accepted. Reaction verification suspended. About 72 ms later a nested child insertion invalidated the review with “Reaction evidence changed during artwork verification. Scan again.” The retained comparison recorded a rejected child insertion in the control contents, rule and layer rule `resource element`, attribute and content `external resource`, a failed descendant classified as `vector reference`, an added SVG root, depth 4, 32 visited nodes and truncation, with nested, previous and verified-layer flags set. Test 34 accepted pure local fragments (`#…`). The live Super Reaction used a `<use>` or `<image>` whose reference did not match that pattern.

**Offline finding.** On verified main after PR #59, the same sequence reproduced that comparison: accepted outer effect, nested marked wrapper, delayed SVG containing a presentation `<use>` whose reference was not a pure local fragment, focused hover, and invalidation. Test 34 accepted only in-document fragments and classified every other `<use>` or `<image>` reference as an external resource. Discord Super Reaction animations commonly reference presentation assets that are not pure in-document fragments. The live href value was not exported. The external-resource rejection is sufficient to explain the retained `vector reference` failure.

**What changed.** Inside an already verified decorative effect, a `<use>` or `<image>` used for presentation is accepted whether its reference is a local fragment or a presentation asset. The reference itself does not change the emoji, the selection state, or which message the reaction belongs to. Newly inserted effects still have to pass the structural check. An unverified effect is not accepted as a whole. Empty references, scripted schemes, interactive or focusable elements, `foreignObject` content, non-whitespace text, and attributes that affect identity, ownership, selection, navigation or interaction remain rejected. Reaction identity still comes only from the original control, emoji, selection state and counted label.

**Animation and focus.** Animation still suspends the affected operation immediately, clears consent and requires fresh complete evidence before any action. Suspension does not discard the prior verified scan of an unchanged emoji. Focus loss or restoration alone does not invalidate an otherwise semantically unchanged review.

**Diagnostics.** Optional bounded events now distinguish an accepted presentation vector reference from a local fragment, an external resource, and an interactive or identity-bearing change. The report still omits raw tag names, attribute names, attribute values, content, IDs and URLs. Recording stays off by default and does not change decisions.

**Why this remains safe.** Decorative artwork is still unused as identity. A presentation reference inside a verified hidden layer cannot introduce a new emoji identity, owner, selection or counted label. Animation still suspends immediately. Recovery still requires fresh complete evidence. Material changes to ownership, emoji identity, selection, counts, permissions, conversation, navigation and recycled rows still invalidate review or exclude the affected host. Held targets stay held. The structural check walks the changed tree; diagnostic sampling never decides.

**Why this covers the remaining cases.** Test 34 allowed local fragments inside a verified layer, but Super Reaction and custom emoji paints that reference a presentation asset still failed the resource-element rule. Accepting those presentation references keeps the paints decorative while continuing to reject interactive and identity-bearing content.

**Next controlled inspection.** Where authorized, enable local recording for one established DM review. Allow one natural Super Reaction hover that previously canceled the review. Leave Start untouched. Close and confirm that the review stayed valid, consent reset, and zero dispatches occurred. Then use **Scan again** once. Share only categories and aggregate counts. Signed-in Brave compatibility remains unverified.

## Test 34 local fragment references

**Release notes.** An established review can keep waiting when a verified decorative effect later inserts Super Reaction or custom emoji artwork that references a local SVG fragment through `<use>` or `<image>`. Start stays blocked, confirmation clears, and recovery still needs two fresh complete readings. External URLs, absolute paths, interactive controls, `foreignObject` content, non-whitespace text, and identity, ownership, selection or navigation attributes inside that layer continue to invalidate review. Discovery, heading isolation, preparation and execution rules are unchanged.

**What the reports establish.** After the Test 33 build, a Brave first scan and a Scan again attempt both completed with 6 messages and 6 recognized reactions. One first attempt also recorded a peer heading exclusion. Hover then detected animation while the document stayed focused. The outer decorative layer and later animation class changes were accepted. Reaction verification suspended. About 53 ms later a nested child insertion invalidated the review with “Reaction evidence changed during artwork verification. Scan again.” The retained comparison recorded a rejected child insertion in the control contents, rule and layer rule `resource element`, a failed descendant classified as `vector reference`, an added SVG root, depth 4, 32 visited nodes and truncation, with nested, previous and verified-layer flags set. Hovering one Super Reaction did not cancel the review; hovering another Super Reaction with a different SVG structure did.

**Offline finding.** On verified main after PR #58, the same sequence reproduced that comparison: accepted outer effect, nested marked wrapper, delayed SVG containing a local `<use href="#…">`, focused hover, and invalidation. Test 33 accepted arbitrary SVG presentation, then rejected every `use` and `image` as a resource element. Discord Super Reaction animations commonly use `<use>` to paint a local symbol or reuse a local fragment. The live href value was not exported. The resource-element rejection is sufficient to explain the retained `vector reference` failure.

**What changed.** Inside a decorative effect, a `<use>` or `<image>` is accepted only when every reference is a local fragment (`href="#…"`, `xlink:href="#…"`, or the namespaced equivalent). The fragment must stay inside the current SVG. External URLs, absolute paths, relative paths, empty references and any value that can load content from outside the SVG remain resource failures. Other resource-loading or embedding elements stay rejected. Newly inserted effects still have to pass the same structural check. An unverified effect is not accepted as a whole. Reaction identity still comes only from the original control, emoji, selection state and counted label.

**Animation and focus.** Animation still suspends the affected operation immediately, clears consent and requires fresh complete evidence before any action. Suspension does not discard the prior verified scan of an unchanged emoji. Focus loss or restoration alone does not invalidate an otherwise semantically unchanged review.

**Diagnostics.** Optional bounded events now distinguish an accepted local fragment reference from an external resource. The report still omits raw tag names, attribute names, attribute values, content, IDs and URLs. Recording stays off by default and does not change decisions.

**Why this remains safe.** A local fragment cannot introduce a new emoji identity, owner, selection or counted label. Decorative artwork is still unused as identity. Animation still suspends immediately. Recovery still requires fresh complete evidence. Material changes to ownership, emoji identity, selection, counts, permissions, conversation, navigation and recycled rows still invalidate review or exclude the affected host. Held targets stay held. The structural check walks the changed tree; diagnostic sampling never decides.

**Why this covers the remaining cases.** Test 33 allowed arbitrary SVG primitives inside a verified layer, but Super Reaction and custom emoji paints that instantiate a local symbol through `<use>` still failed the resource-element rule. Accepting only in-document fragments keeps those paints presentational while continuing to reject loads from outside the SVG.

**Next controlled inspection.** Where authorized, enable local recording for one established DM review. Allow one natural Super Reaction hover that previously canceled the review. Leave Start untouched. Close and confirm that the review stayed valid, consent reset, and zero dispatches occurred. Then use **Scan again** once. Share only categories and aggregate counts. Signed-in Brave compatibility remains unverified.

## Test 33 structural decorative animation

**Release notes.** An established review can keep waiting when a previously verified decorative effect inserts Super Reaction or custom emoji artwork whose SVG structure is not limited to a closed element set. Start stays blocked, confirmation clears, and recovery still needs two fresh complete readings. Interactive controls, resource-loading elements, non-whitespace text, and identity, ownership, selection or navigation attributes inside that layer continue to invalidate review. Discovery, heading isolation, preparation and execution rules are unchanged.

**What the reports establish.** After the Test 32 build, two Brave reviews both completed with 12 loaded rows, 6 messages, 6 recognized reactions and 0 held. Hover then detected animation while the document stayed focused. The outer decorative layer and later animation class changes were accepted. Reaction verification suspended. A nested child insertion then invalidated the review with “Reaction evidence changed during artwork verification. Scan again.” The retained comparison recorded a rejected child insertion in the control contents, rule and layer rule `unsupported element`, a failed descendant classified as `other vector`, an added SVG root, depth 4, 32 visited nodes and truncation, with nested, previous and existing-effect flags set. Elapsed time was about 13–16 ms. The exact live descendant tag was not exported.

**Offline finding.** On verified main after PR #57, the same sequence reproduced that comparison: accepted outer effect, nested marked wrapper, delayed SVG containing a descendant outside `div`, `span`, `svg`, `g`, `path` and `canvas`. Test 32 had allowed the SVG root attributes. The walker then rejected the first descendant outside that closed set. Super Reaction and custom emoji artwork can use arbitrary SVG structure, so enumerating tags does not scale. The live descendant remains unknown. The closed-set rejection is sufficient to explain the retained `other vector` failure.

**What changed.** Decorative verification no longer requires a whitelist of SVG tags or presentation attributes. Once a reaction control has been verified, later mutations that stay inside an already accepted accessibility-hidden effect attached only to the original control or artwork wrapper are presentation-only. The walker still rejects interactive or focusable elements, resource-loading or embedding elements, non-whitespace text, and attributes that affect identity, ownership, selection, navigation, interaction or accessibility. Local fragment paint-server references can remain. External resource values cannot. HTML inside the layer stays limited to wrappers and canvas. Arbitrary SVG primitives, gradients, masks, nested groups and animation markup are ignored for identity. Reaction identity still comes only from the original control, emoji, selection state and counted label. A newly inserted effect still has to pass that structural check. An unverified effect is not accepted as a whole.

**Animation and focus.** Animation still suspends the affected operation immediately, clears consent and requires fresh complete evidence before any action. Suspension does not discard the prior verified scan of an unchanged emoji. Focus loss or restoration alone does not invalidate an otherwise semantically unchanged review.

**First scan and Scan again.** Equivalent stable fixtures kept the same recognized reactions, holds and monitoring across first scan and Scan again. Offline leftover SVG, leftover animation, or existing nested effect markup on one host can still reduce the recognized count and drop that host from monitoring. Those reproductions do not prove a live second attempt dropped the same host.

**Diagnostics.** Optional bounded events now distinguish presentation-only mutation inside a verified decorative layer, introduction of interactive, resource, identity or ownership content, whether the layer was already verified, and nested versus root effect. The report still omits raw tag names, attribute names, attribute values, content, IDs and URLs. Recording stays off by default and does not change decisions.

**Why this remains safe.** Decorative artwork is still unused as identity. Animation still suspends immediately. Recovery still requires fresh complete evidence. Material changes to ownership, emoji identity, selection, counts, permissions, conversation, navigation and recycled rows still invalidate review or exclude the affected host. Held targets stay held. The structural check walks the changed tree; diagnostic sampling never decides.

**Next controlled inspection.** Where authorized, enable local recording for one established DM review. Allow one natural Super Reaction hover animation. Leave Start untouched. Close and confirm that the review stayed valid, consent reset, and zero dispatches occurred. Then use **Scan again** once and compare recognized, retained, held and excluded totals with the first attempt. Share only categories and aggregate counts. Signed-in Brave compatibility remains unverified.

## Test 32 decorative SVG presentation

**Release notes.** An established review can keep waiting when a nested reaction effect inserts a complex SVG whose attributes only affect painting or namespace metadata. Start stays blocked, confirmation clears, and recovery still needs two fresh complete readings. Unknown, resource, interaction, identity and accessibility attributes continue to invalidate review. Discovery, heading isolation, preparation and execution rules are unchanged.

**What the reports establish.** Two Brave reviews ended 47 ms and 41 ms after animation detection. Focus differed. Both retained the same structural comparison: a newly inserted SVG root inside a nested wrapper, rejected for an unsupported attribute classified as `other`. The failing root and the enclosing layer’s first failure were the same SVG. Diagnostic sampling stopped at 32 nodes and depth 4. The exact live attribute name and value were not exported.

**Offline finding.** On verified main, a compact SVG with only the previous paint attributes could be accepted. Independently created fixtures then inserted a delayed SVG after an accepted outer effect and a nested marked wrapper. Several ordinary attributes reproduced the same `other` rejection, including root `xmlns:xlink`, `focusable` and `overflow`. A descendant `fill-opacity` also failed on main, but the live comparison failed on the SVG root, so a child-only paint attribute does not match that location. `preserveAspectRatio` was already classified as `graphics` on the previous revision, so it cannot be the live attribute. Those fixtures show that the verifier treated decorative rendering as reaction identity. They do not identify which attribute signed-in Brave rendered. Because the walker reports the first failure, a live SVG root attribute can also hide later descendant problems.

The nested marked wrapper in the matching fixtures was not remembered when it arrived inside an unmarked wrapper or received its marker after insertion. That matches `previous = false` and an accepted ancestor layer. On verified main, a delayed root `xmlns:xlink` SVG in that sequence reproduced the retained location, rule, `other` category, wrapper target, vector failure, depth 4 and 32-node truncation. `focusable` and `overflow` on the same root also produced `other` on that revision. The live attribute remains unknown. Remembering a nested layer after the insertion has already passed does not accept unknown contents.

**What changed.** Decorative verification now allows a closed set of SVG painting attributes and `xmlns` declarations on SVG elements. Those attributes cannot identify a reaction, change ownership or selection, or create a control. `focusable`, `pointer-events`, resource references, `id`, links and unknown attributes still fail. Nested marked layers that survive that check are recorded for later comparisons. Existing negative checks for text, interactive nodes, ownership, identity writes and unsafe descendants remain.

**First scan and Scan again.** In the intercepted DM, an immediate heading-loss scan still recognized six reactions, retained four and excluded two. A later scan of that same document recognized the four remaining reactions. A preloaded stable rescan kept six. The owner’s second Brave attempt recognized three and excluded one row because reaction controls did not stabilize within the observation budget. Offline, leftover unidentified SVG, leftover animation, or existing nested effect markup on one host can also reduce the recognized count, and the excluded host then leaves monitoring. Those reproductions do not prove the live second attempt dropped the same host, and they do not show successful animation recovery. A later hover that no longer collapses review can mean the affected reaction was no longer bound. Equivalent stable fixtures kept the same recognized identities, holds and monitoring.

**Diagnostics.** Unsupported attributes now use fixed categories: presentation, namespace, rendering, resource, interaction, identity, ownership, selection, count, accessibility, navigation and unsupported. The report still omits attribute names and values. Optional events can show recognized and retained counts, whether a strip already had an effect, whether a nested effect was involved, focus at the comparison, and why a host left recognition. Recording stays off by default and does not change decisions.

**Why this remains safe.** Decorative artwork is still unused as identity. Animation still suspends the affected operation immediately. Recovery still requires fresh complete evidence. Material changes to ownership, emoji identity, selection, counts, permissions, conversation, navigation and recycled rows still invalidate review or exclude the affected host. Held targets stay held.

**Next controlled inspection.** Where authorized, enable local recording for one established DM review. Allow one natural hover or screenshot animation, including a nested SVG paint. Leave Start untouched. Close and compare the retained rule, attribute category, nested-effect flag, consent reset and zero dispatches. Then use **Scan again** once and compare recognized, retained, held and excluded totals with the first attempt. Share only categories and aggregate counts. If review stops again, the new category can narrow the remaining cause. Signed-in Brave compatibility remains unverified.

## Test 31 reaction mutation evidence

**Release notes.** A recorded review now keeps its invalidating strip comparison separately from the rolling timeline. Review can wait through comments and short runs of formatting whitespace inside a previously verified, accessibility-hidden effect. No new element or attribute is accepted. Discovery, positioning, peer heading and timestamp requirements, preparation and action checks are unchanged.

**What stopped review.** In Brave an insertion in the same control was rejected 42 ms after animation detection, before the first scheduled stability sample. The new target reference identifies the parent receiving children. It cannot identify which child was inserted or prove the parent was the earlier effect. Focus differed across reports. Hover, focus changes and screenshot activity remain unconfirmed as triggers.

**Offline finding.** A mutation observer reads the updated tree. Test 30 tested the entire enclosing effect before deciding whether an unmarked child qualified as nested graphics. A single non-element made that test fail and also failed the child check. In intercepted Chromium fixtures an empty effect followed by a compact SVG passed. Adding spaces around that SVG, a comment, meaningful text, a vector shape outside the supported set or a focusable canvas all produced the same rejection. These cases explain the ambiguity of the old report. They cannot identify the live child.

**Recovery limits.** A previous observer delivery must have admitted the same marked layer directly under the original control or its image wrapper, already hidden from the accessibility tree. Only comments and up to 128 ASCII formatting characters per whitespace node qualify there. The whole layer and each changed subtree still face the element, attribute and reaction evidence checks. Cleanup checks the removed subtree too. Removing the marker cannot leave formatted contents on the control. New layers cannot grant themselves this exception in the same delivery.

Animation still blocks Start immediately, clears consent and requires a new review revision. No animated or hidden image supplies identity. Recovery requires two complete readings at least 50 ms apart within the shared one-second budget. If otherwise intact evidence stays unreadable, the whole affected strip can time out independently. An unreadable sibling might duplicate any selection. Unknown contents or material conflicts can change binding, ownership or interaction, so the review still ends in those cases. Held targets stay held.

**Reading a recorded failure.** Open `executionDiagnostics.stripFailure` in the optional local report, or the corresponding retained attempt after reopening. Match the scan, revision, elapsed time, category and phase to the timeline. Closing the panel preserves the report on the same route. The normal attempt history limits still apply.

| Field in `structure` | Interpretation |
| --- | --- |
| `targetNode`, `control`, `artwork`, `wrapper`, `group`, `strip` | The mutation target and its position relative to each original anchor for this binding. |
| `layer`, `layerRelation`, `previous`, `acceptedLayer`, `acceptedRelation` | Nearest current marker, whether that marker was admitted earlier, and nearest tracked insertion at or above the target. A target can be the layer itself or a descendant. |
| `added`, `removed`, `root`, `failed` | Compare document-local references with the target. The failing root or descendant can fall outside the samples. |
| `source`, `location`, `rule`, `attribute` | Which side of the edit failed, where, and the fixed rule and attribute category. Control count or placement can reject before the paint check. |
| `layerRule`, `layerFailed`, `layerFailureInAddition` | Whether the enclosing check also failed and whether its first failure lies in the offending added subtree. This does not exclude simultaneous edits. |

Counts saturate at 255. Each side samples three roots and visits at most 32 nodes per root, counting the root at depth zero. The prior-layer search stops after 32 parent steps. An optional comparison after an earlier material rejection has a separate 64-node budget. Truncation flags indicate incomplete evidence. The decision never relies on a sample. Reference allocation retains its existing 2,048 limit. No node contents, unknown names, values or markup enter these fields.

**Next controlled inspection.** Where authorized, enable local recording for one established DM review and allow one natural animation. Leave Start untouched. Close the panel and check the last strip comparison or verified pair, consent reset and zero dispatches. Share only categories and aggregate counts. Signed-in Brave compatibility remains unverified.

## Test 30 reaction animation and late discovery

**Release notes.** Review can now wait while a marked effect adds, changes or removes decorative graphics in stages. An original image that remains temporarily hidden by an inline visibility or opacity change after its marker clears can finish within the same pause. Start stays blocked, prior confirmation clears and earlier revisions cannot start the recovered review. All episodes still share one second. Recovery requires two fresh, complete readings at least 50 ms apart on the original controls for the current binding.

**What the evidence establishes.** Two reported reviews ended about 40 ms after animation detection, before the first scheduled sample. Focus differed. The reports do not identify the mutation. Offline, inserting a nested graphic into an already accepted layer at 40 or 41 ms reproduced the stop. The old guard required each added node to carry its own animation marker. A separate fixture reproduced a stop when the marker cleared before the original image became visible. These are possible sequences on synthetic markup. Neither establishes what signed-in Brave rendered.

**What can change.** The guard checks both the marked layer and the changed subtree for an allowed set of graphical elements and attributes. Text, controls, count evidence and identity attributes cannot enter as decorations. Transition classes are permitted only inside a verified effect. Waiting for visibility requires the same previously marked control and its original image. A complete reading must still verify enabled state, selection, ownership, identity, variant, counted label, order, placement and uniqueness. Writes to identity evidence, even if reversed, or a replacement during verification invalidate review.

**Isolation.** A hidden emoji can duplicate any sibling or conflict with ownership of the other variant. Neither the previous reading nor a selected state can prove current uniqueness. If the strip stays unreadable through timeout, all its selected reactions leave the plan. Independently verified rows remain. A missing comparison or uncertain binding stops review. An accepted presentation replacement before animation retains its hold.

**Late discovery.** At 972 ms a mutation could supply the first complete reading while the 100 ms poll was still pending. The visit checked expiry before sampling, so even a clean timer callback at 1,027 ms could discard the strip. For an animating visit the first clean reading now schedules a check 50 ms later. The first reading must precede the original cutoff. Only its matching second check may finish beyond that cutoff, within 100 ms of the first reading, including timer delay. A recurrence requires a new pair and cannot move the first-reading cutoff. No allowance can use the 500 ms reserved for each later host or the handoff settling reserve. Recognition still has five seconds for at most eight original hosts. Preparation retains its own limits. Recovered discoveries remain held in the document.

**Reading the optional local report.** Match the scan and revision first. Within the existing bounded timeline, `review strip comparison` gives the phase, local references, focus, structural category, evidence and disposition. Elapsed time since detection is capped at 1,000 ms. The last invalidating comparison explains the general strip conflict. An unavailable reading or a rejected write alone does not prove deselection. A scheduled stability check records the first reading and available visit budget. Compare the subsequent stable observation or timeout with recognized, excluded, retained, held, admitted and hit-testable totals. Closing the panel preserves export and earlier attempt history.

**Positioning and next proof.** A stationary pointer can enter a reaction when a clipped strip moves into view in Chromium. Preloaded interactive strips need no discovery scroll. The separate loss of a peer heading and its timestamp remains unexplained. The isolated exclusion still requires the original row and independent evidence on every retained host. No new heading or later arrival supplies the missing proof.

Subject to platform authorization, compare immediate, intermediate and preloaded DM views in a controlled inspection. Move the pointer naturally, including a short and a sustained hover. Compare the first review and Scan again, note any naturally occurring replacement, and check the matching comparison, consent reset, counts and zero dispatches. Close without starting. Share only aggregate results and categories. Signed-in compatibility and release remain on hold.

## Test 29 reaction animation during review

**Release notes.** A published review can pause when normal or Super Reaction artwork animates on a fully verified, message-bound strip. The panel keeps the reviewed totals visible, disables Start and clears both confirmation fields. Suspension and recovery each advance the review revision. A queued command for either earlier revision cannot start the new one. The user must check the resulting scope and confirm again.

**Reproduction.** In the intercepted DM, hovering an unselected Super Reaction beside two selected normal reactions ended a published review. The identity reader stops at an animation marker. With one unreadable sibling the adapter cannot establish uniqueness anywhere on that strip. The previous failure report converted a missing match into a negative selection. The same hover now suspends verification and recovers after the artwork clears, with zero dispatches. The supplied paired observations also agreed on the review counts. Neither focus state alone explains the reported failures.

**Verification.** The original complete strip supplies a comparison for every control, including unselected siblings. Only known animation markers, decorative layers and presentation changes can pass the mutation checks. Identity writes, conflicting ownership, moved controls or uncertain row isolation invalidate review. Each affected strip needs two fresh complete readings at least 50 ms apart. They must agree with the original nodes, order, placement, identity, variant, enabled state, ownership and selection. The session also checks the original hosts, authors, dates, account, conversation and access. Animated artwork never supplies an identity. No new target can enter, and holds remain in force.

**Replacement before animation.** A verified control replacement used to leave the artwork comparison pointing at the detached control. Even hovering a sibling on another row could then invalidate the review. After all bindings on the affected row have been checked, a fresh complete strip must match the reviewed identities, order, variants, selection and ownership, including unselected siblings. Surviving controls must keep their placement. The session tracks class changes on the accepted strip and retires the old registration. A simplified presentation keeps only the logical comparison until complete controls return.

The replacement stays held for recognition across recovery, rescans and panel reopening in the same document. A replacement during suspension, a conflicting sibling or an ambiguous handoff still invalidates review. Replacing a control cannot grant more observation time or refresh another row’s comparison.

All episodes and rows share 1,000 ms of suspended time per review. A recurrence restarts sampling within the remaining time. On timeout, independently verified rows remain and each unsettled strip loses all its reactions. A failure to prove isolation ends review. Closing or rescanning cancels recovery. Discovery, preparation, execution and outstanding-action verification retain their separate rules.

**Diagnostics.** Match the scan and revision to the panel. While `suspended` is true, counts describe the retained plan and Start is unavailable. `excludedReactions` includes later timeout exclusions, so `recognized` still equals retained reactions plus exclusions. Optional events distinguish unavailable selection from verified deselection and record suspension, strip verification, recovery, timeout, exclusion or invalidation. The latest revision and earlier attempt history use the existing local export.

**First launch.** In offline immediate and intermediate views, Chromium delivered pointer entry as nearest-edge positioning brought a control beneath a stationary pointer. The fixture supplied the artwork response. Preloaded interactive controls needed no recognition scroll. These observations establish a possible trigger only. The signed-in cause of animation and the reason a peer heading and timestamp disappear together remain unknown. Retain the clipped-strip positioning rule and isolated heading exclusions. A later heading cannot prove continuity of the original timestamp.

**Next controlled proof.** Subject to [Discord’s automation policy](https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots), compare first reviews at immediate, intermediate and preloaded positions in separate disposable DM views. Compare an untouched review with a short hover over an unselected Super Reaction and a sustained hover. If a replacement occurs naturally, check the hold before and after hovering a sibling, then after reopening review. Record the replacement as unobserved if none occurs. Check the verification status, cleared consent, revisions, timeout exclusions and zero dispatches against the matching local export. Close without confirming or starting. Share only aggregate counts and outcome categories. Signed-in behavior remains unverified. Platform authorization and release remain on hold.

## Test 28 first launch observation and review counts

**Evidence.** All three reported DM launches reached review. The 10-row scan recorded one isolated peer heading loss and a separate timeout with animating artwork. The two 12-row scans began with interactive controls. The renderer’s reason for changing the heading, the effect of scroll position and the time until the artwork would have stabilized are unknown. Different loaded histories can contain different targets.

**What changed.** Recognition still visits at most eight original hosts in five seconds. A simplified strip can use up to 700 ms and animating artwork up to 1,000 ms when spare time remains after allowing 500 ms for each later visit. A focus handoff reserves the last 850 ms for the existing history stability check and scheduling. Timeouts can shorten or skip visits. Recognition moves only a clipped simplified strip in the bound history. An initially animating strip can settle in place even without a scrollport. A scan with fully interactive controls needs no new wait.

The first complete reading records each newly selected identity and holds it in this document, even if the panel closes during discovery. The selection stays outside the plan until two complete readings at least 50 ms apart match on controls, placement, identities, variants and selection evidence. The second must include a fresh timed check before the deadline.

If artwork starts animating between readings, the entire strip needs two fresh readings after it clears. Each recurrence resets the sample within the same budget. The earlier evidence still guards against changes to the controls, ownership, selection and identity. Confirmed bindings remain subject to strict verification. On timeout the unconfirmed identities count toward both `recognized` and `excludedReactions`. Other verified rows remain eligible. Preparation retains its separate five-second budget, 500 ms per target, and inspection-only pins. No recovery grants execution eligibility.

The nested heading carries the original timestamp. A later copy of the heading, or a continuation pointing to newly loaded history, cannot establish continuity of that node. Test 27’s isolated exclusion remains final for that scan. The separate profile-link case still requires the independent evidence described in Test 26.

**Reading the counts.** The initial passive snapshot samples the page before discovery. The following fields describe one recorded review.

| Field in `executionDiagnostics.review` | Meaning |
| --- | --- |
| `documentScan`, `revision` | Match both numbers to the panel in this document. |
| `dynamic` | Initial simplified rows, visits and stable observations during discovery. A subsequently excluded row can still contribute. |
| `recognized`, `excludedReactions` | Unique selected identities recognized, and how many were dropped before freezing the plan. Unreadable controls have no inferred identity or count. |
| `incompleteReactionRows`, `reactionExclusions` | Rows with incomplete evidence and reasons by row. Reasons can overlap. |
| `messages`, `reactions`, `eligible` | Frozen message and standalone reaction counts and their sum. |
| `held`, `admittedReactions`, `admitted` | Held reactions, remaining reactions and all targets included by Start. The experimental gate can still block Start. |
| `hitTestable` | Reaction controls passing the hit test at this revision, including any held ones. |

The panel and recorder share the same aggregate reading. `scan complete` records the initial revision. A binding change clears consent and records `review updated`. The latest aggregate survives event truncation and closure. Export retrieves the retained report without recounting the page. Losing a heading after observation explains how six observations can leave four standalone reactions. It cannot explain different observation totals for the same frozen scan. The earlier screen and export lacked a verified pairing. No serialization fault was established.

**Next controlled proof.** Subject to [Discord’s automation policy](https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots), compare separate fresh DM views at immediate launch, an intermediate offset and after preloading. Keep the profile visible, choose both operations and Everything, and record one untouched review each. Note the scan and review numbers, original scope, timeout reasons, observed and retained totals, holds, Start subset and hit count. Close without starting, export in the same tab and compare the matching revision. Check for zero dispatches. Share only sanitized totals. Offline fixtures cannot establish signed-in or native toolbar behavior. Platform authorization and release remain on hold.

## Test 27 peer heading loss

**What the two observations establish.** With the DM profile visible, the immediate scan started unfocused. It verified six own messages and identified six selected normal reactions on three peer hosts after focus returned and the history moved. All six reactions were held. After the second host visit, the first peer row remained connected while the H3 containing the username was removed. No replacement username was present at that observation. The scan stopped during recognition, before any inspection pin. There was one attempt and no action.

In that scan's initial graph, all seven ordinary group starts had a message wrapper with `groupStart` and `aria-labelledby`. A nested DIV contained the avatar and an H3. The H3 referenced its username SPAN and the original TIME under nested spans. The username contained a clickable SPAN with button semantics. It supplied no account ID. Each peer start had a separate decorative image without usable account evidence. Two own continuations referenced the preceding own heading. The Test 26 fixture below used a username profile link, a surviving timestamp outside the heading and an atomic replacement. Its successor checks cannot establish continuity for the observed removal.

With more history already present, a peer reaction row had no local heading. Its wrapper referenced the preceding peer group start and its own hidden time marker. Six selected reactions were interactive immediately. Review admitted six messages and six reactions without positioning. Both event timelines were complete. The second passive graph reached its node budget, so some timestamp ancestor chains are incomplete. Node references are local to a graph or timeline. They do not identify the same message between captures.

**Decision.** Earlier history might change the first group boundary. The evidence ends too early to tell whether the timestamp moved, a new heading appeared later, the row became a continuation, or author evidence was permanently lost. Waiting longer cannot prove any of those transitions safe. The extension never transfers this binding to a successor.

Only an initially simplified DM peer group start with an independent, loaded account avatar and a uniquely referenced nested time qualifies for isolation. The original row must remain unique and connected with the same wrapper. No other participating row can depend on that author row. Only during recognition or settling, before inspection, removal of the H3 can permanently exclude that host's reactions from this scan. All its targets must already be held if any were recognized. The observer continues to guard original row removal and identity. The scan drops the host from discovery and preparation, records the exclusion and keeps the scoped hold for subsequent readings. Neither a later heading nor a newly inserted earlier row can supply a target. Initial grouped rows still require the existing full continuity checks.

Other hosts go through the existing final binding, date, ownership, focus and access checks. A lost shared heading, changed message identity, replaced row, conflicting access evidence, unstable viewport or heading loss during preparation or review still stops the attempt. The observed reaction counts can include earlier observations on the excluded row. Only the final target counts describe the review. Single-target restrictions, unresolved-action blocks and confirmation are unchanged.

**Next review-only inspection.** In separate fresh controlled DM views, leave the sidebar open and review once from the bottom, once with older history present and once from an intermediate position. Close review without starting an action. With optional recording, compare the initial host count, positioning, any `peer reactions excluded` event, retained holds and final counts. Check for one scan and zero dispatches. If review stops, record only the stage and fixed comparison category. Signed-in results and Brave remain unknown.

## Test 26 preliminary heading verification

**What failed.** Test 24 stopped during preparation after the history offset moved from 1903 to 1023 and then 248. In Test 25, the first scan started partway through a DM with the profile open. It regained focus, moved from 1731 to 1222 and recognized three more selected reactions on two peer messages. All three stayed held. At 868 ms the observer saw an ancestor of a monitored username removed during settling. The history offset was then 603. The one recorded attempt had no omissions, dispatches or settled actions.

The scan saved the username element before positioning and guarded it like a final binding. That explains why a removal ended the scan even before preparation. The recording cannot establish the renderer involved, whether a usable successor appeared, whether the original row survived or what caused the later movement. The [offline reproduction](../tests/README.md#test-26-preliminary-heading-verification) isolates one possible presentation change. Nearest-edge positioning alone did not prevent it.

**When a heading can change.** In a one-on-one DM, the initial scan can identify a peer group head with a visible account-bearing avatar outside its heading and a separate peer profile link carrying the message-specific username ID inside it. The original message wrapper must reference that username and contain the original timestamp. Every participating host sharing that header must have an originally simplified, bound reaction strip. Eligible hosts, account, conversation and date scope come from the initial reading.

During recognition or settling, at most one direct, atomic replacement of that H3 in its original parent may qualify. The old heading and username must detach. The observer checks the surviving avatar, the new unique profile link, matching account and name, exact original row, wrapper, timestamp node and value, group ancestry and access. It verifies each affected strip and selected control again. A simultaneous promotion can supply new held targets during recognition. Settling cannot add targets. Direct username replacement, missing independent evidence, multi-step swaps, conflicting markers, replaced wrappers or timestamps and changed groups remain unsupported.

Before inspection, the scan checks the original hosts again and constructs fresh held bindings for the affected targets. Inspection starts only after this decision. A subsequent heading change stops review, including a change awaiting observer delivery when Start is pressed. No consent, successful inspection, pin or execution authority transfers. The existing focus, time, host and geometry limits, scoped holds, unresolved actions, local inclusive dates and experimental execution gates still apply. The extension does not fetch history or automatically restart a failed scan.

**Next controlled proof.** In separate fresh, controlled DM views, open review once immediately and once after loading older history. Leave the profile visible, enable both operations, Everything and optional recording, then let review finish or stop. Do not start or confirm an action. Compare original loaded and excluded counts, eligible targets, holds, focus and scroll readings. For a removed header check the stage, removed tag, row and header connectivity and whether a header candidate was present. A candidate alone proves nothing. Look for `preliminary heading checked`, its verification result, later preparation and exactly one scan with zero dispatches. If the structure never appears, report it as unobserved. Share only aggregate counts and fixed categories. The browser fixtures establish neither live Discord nor Brave compatibility. Platform authorization and release remain open.

## Test 25 first review after recognition

**Observed failure.** In a single recorded first launch, document focus returned and the viewport stabilized. One recognition request preceded a change in history offset from 1903 to 1023. Two original hosts supplied three held normal reactions. Preparation began with an available hit. About 300 ms after positioning, a child-list change invalidated the trial. The next reading still showed an available hit, with offset 248. No action was dispatched or settled.

The terminal message “A reviewed row or reaction was replaced” with comparison `removed monitored ancestor` came from the reviewed-anchor guard. Conversation controls and loaded rows have separate, earlier removal guards. A trial can also lose a reaction control without losing its host identity. The original report cannot identify the affected descendant, establish whether a replacement existed or explain the second offset change. A hit alone proves none of those things.

**Positioning and observation.** The old positioning calculation centered a clipped strip even when a shorter scroll would expose it. Recognition sampled each host for interactive controls and could immediately begin preparation while history was still moving. In the [intercepted reproduction](../tests/README.md#test-25-history-movement), centering crossed a simulated recycling boundary. Delaying preparation alone cannot save an identity that actually detaches.

Recognition still reads the current strip first. A fully interactive strip needs no recognition scroll. For a clipped strip or a necessary revisit, the extension now aligns the nearest edge inside the bound scrollport, with a small allowance for rounding. An already visible target stays in place. Preparation can still reposition a clipped control after a fresh hit test.

After an initially unfocused handoff that required recognition positioning and produced held targets, discovery closes before preparation. Six samples at 50 ms intervals must span at least 250 ms of stable window, main pane, list, scrollport, original recognition rows and strip geometry. This covers the delayed adjustment in the fixture even when one host qualifies at the first 100 ms observation. Movement restarts sampling within 750 ms and the existing five-second pass budget. Already-focused launches and scans with no recognition positioning retain their existing preparation timing. Sampling cannot rule out movement between readings or after the deadline.

Scope, access, focus, active surfaces and original hosts remain under observation. Closing cancels the wait. Unstable history, navigation, lost focus or lost identity stops the scan. Original message and reaction host anchors remain guarded through preparation. A replacement control cannot inherit a trial or a pin. A separately verified presentation can remain in review under an execution hold. No new row, automatic retry, execution admission or action follows from stabilization.

**Next controlled inspection.** With recording on, the profile sidebar open, both operations and Everything selected, open review once in a fresh controlled one-on-one DM. Leave it untouched. Check the first attempt’s loaded, eligible, admitted and held counts. Compare positioning requests, offset changes, `history settling began`, `history settled` and the first revisit. If the review stops, retain that attempt. Check `reviewed anchor removed`, `reaction control removed` and any inspection mutation for `anchorKind`, the local `anchor` and `removedRoot` references, and `relationship` (direct or ancestor). Compare the terminal guard and stage. Close and export locally in the same tab. Share only sanitized categories and counts. Do not confirm or start an action. Live compatibility, execution approval and release remain open.

## Diagnostic evidence

**Record Diagnostics** captures a read-only snapshot before the scan and retains its execution timeline in the same report. A failed scope check can coexist with individually verified row evidence. The popup can export the report after the panel closes or collect a standalone snapshot. [Recording and export](../README.md#record-diagnostics)

Recorded attempts advance across rescans and panel reopens on the same document path. The document scan number also advances for unrecorded scans. The latest timeline remains in `executionDiagnostics`. Up to three earlier timelines appear in chronological order in `previousAttempts`. Retention favors the initial attempt and first failed review. `historyOmitted` counts dropped attempts, their total events including prior omissions, and their omitted surface changes. Each timeline has its own relative clock, element references, scan boundary and terminal events. A replacement document has no report. Retrieval and passive refresh check the conversation path before exposing a recorded timeline.

A failed comparison can now identify the original row, missing or duplicate identity, timestamp value or node, author, Display Name, group ancestry, wrapper, header, access or monitored removal. Unclassified failures keep a fixed fallback category. The report contains no compared values. Relative timestamps and report-local references describe execution. The passive node graph and timeline each number their own elements. Hit tests capture ancestry, viewport and scroll geometry, focus and panel overlap. The timeline retains up to six More candidates per observation and 384 events, preserving the first 32 and the latest entries with an omission count.

The `action surfaces` entries capture a baseline before each message-action click, changes during the wait, and a snapshot at the end of the phase. They include recognized overlay and feedback hints as well as recently added, removed, or changed elements. Each entry contains up to five roots, eight sampled descendants per root, and four ID references per relationship attribute. Relationship entries give match counts, report-local node numbers, and a flag for references to the reviewed row, including after detachment. The trace records fixed UI vocabulary only. Other labels, CSS suffixes and IDs are redacted. Sampling and timing limits can leave some elements unrecorded. Observed structure is diagnostic evidence. The original executor checks determine whether to proceed or confirm an outcome.

The JSON includes up to 24 rows in document order. The collector reserves up to six slots each for reaction strips and labelled continuations, then fills the remaining slots from the start of the loaded history. Each selector sample includes up to 12 elements and the full candidate count. The graph records up to 512 nodes and counts omitted node visits. Within that limit it follows ancestry to the body, records duplicate accessibility targets, and uses report-local numbers to show when two nodes carry the same identity. It includes reaction-group children and state-bearing elements even when the adapter cannot identify a chip. The collector emits reviewed class stems and attribute patterns, replaces other values with placeholders, and drops raw text, IDs, timestamps, URLs, and CSS hashes. After a recorded scan, an explicit read-only refresh replaces only the optional `currentSnapshot` field. Each snapshot has its own bounded graph and reference numbers.

## Ordinary-use validation

Use the [unpacked installation and test steps](../README.md#install-for-a-controlled-test). Scan first in a controlled DM. Compare the conversation, selected operations, dates and aggregate counts against the expected matches, including a peer message with the same visible name if available. Repeat separately in an ordinary server text channel. Check unsupported views, navigation during pause, a missing date and a one-day interval. Each destructive test requires fresh consent in the in-page panel for its selected target.

After a recorded run stops, export the retained report from the toolbar. When it opens a review, the evidence counts can explain why only some rows qualified. The review lists reaction exclusions alongside the independently verified message count. If a menu or dialog fails verification, dismiss it in Discord. An Unknown outcome requires manual reconciliation. The panel's diagnostic wording and aggregate counts can be shared directly.

Record the browser version, locale, conversation type, selected operation and the wording of any block or outcome. A report can say that a peer row was excluded, a target-specific dialog could not be identified, or the remaining reaction became unselected. Omit actual identifiers and message text. No developer tools are required.

The code has no globally enabled conversation types or persistent compatibility flags. A confirmed controlled test permits further reviewed matches for that operation only while the same runtime conversation binding is valid. Offline regression results exercise code paths and do not establish live compatibility. Release, installed accessibility, and broader client compatibility remain open. The prior [safety audit](pre-beta-safety-audit.md) records the publication hold.
