# Pre-beta safety audit

**Release decision — hold.** Stage 12 rebuilt the audited version 1.1 candidate, verified all 16 inventory entries and passed all 613 offline checks. The [testing guide](beta-testing-guide.md) is available for controlled Windows and Chrome testing. Clean-profile installation, installed accessibility and passive evidence for a real conversation remain open.

## Revisions and scope

| Item | Evidence |
| --- | --- |
| Reference | The live main ref and fetched tracking ref both resolved to `f1be83a551c6ec034ec08bd7881410757fe7971b`. All 598 existing checks passed unchanged on that commit. |
| Audited source candidate | `141c9b1941481169972f87d42bbaed9b8a544d3b`. The documentation commit records this candidate. Its package source tree is `0db7a509fc8cc7816b4d270b7c12d25358e395f7`. |
| Preflight | No open pull requests. All advertised branch tips were in main's history. The preceding changes introduced the isolated preview, restored the full license and checked the moderator warning. The reference had no tracked CI workflows, reported commit statuses or push or pull-request workflow runs. The repository service reported normal operation. |
| Test environment | Managed 64-bit Linux desktop environment, Debian 13, Chromium 156.0.8078.79, Python 3.12.14 and browser test driver 1.62.0. Tests used disposable offline browser contexts with service workers blocked, local byte fulfillment and invented content. The UI language exercised was English. |

## Findings and corrections

| Finding | Correction and evidence |
| --- | --- |
| Unused host and injection privileges | The reference requested active-tab access, scripting and host patterns covering the service and its subdomains. Neither page called those APIs. Both permission arrays are now empty. Package validation checks both arrays and the complete manifest entry-point set. |
| A control could contradict the reviewed row | In direct messages, group messages and announcements, a moved reaction chip could enter the wrong row's plan. A final confirmation with a conflicting message ID could receive a simulated click. An announcement row could also disagree with its author's profile. Seven new fixture cases failed on the reference behavior. Controls and surfaces now have to agree on scope, operation, operator, message and author. The checks assert the reviewed keys, exact ledger or empty ledger, and backing record state. |
| Inclusive dates could select the neighboring day | A rollback just after midnight put part of the previous calendar date inside a numeric interval. A repeated last hour could also fall beyond the earlier end instant. The filter now checks the local calendar day and resolves repeated or skipped endpoints. The fixture separately validates an offset-bearing timestamp's written date before conversion. Four cases assert the exact reviewed messages across a rollback into the previous day, a missing last hour and a skipped civil date. |
| Reentrant delivery could compute one target twice | The preview now consumes a timer generation before consulting the binding or computing a result. A nested invocation of the same callback previously duplicated a calculation. The regression compares the ordered computations with the frozen review. Two further cases deliver a final refusal or unknown result, then attempt resume, skip, confirmation and stale delivery. Each target keeps one disposition. |
| Restart retained the previous review in hidden UI | Returning to settings now clears rendered target identities, outcomes, progress and the accessible meter value. Navigation stops the renderer's current run. A packaged-byte browser test stops a partial run, restarts and inspects the document and consent controls. |
| Host request instrumentation had a blind spot | The harness used to exempt any navigation to its host setup page. It now exempts only the initial GET in the designated host main frame. All subsequent host requests enter the ledger. An ordinary host interaction calibrates the expected click, gesture, mutation and request before the final comparison. |

## Package and runtime boundaries

Manifest version 3 declares a toolbar popup, four icon sizes and their toolbar equivalents. The popup is scriptless. Its sole action is a local link opening the preview in a new tab with opener and referrer isolation. The manifest exposes no content scripts, background worker, web-accessible resources, options page or messaging entry point.

The preview loads its stylesheet and five local scripts. `filters.js` checks value-only settings and dates. `evidence.js` creates frozen examples and recognizes their object identity. A copied example cannot open a review. `simulation.js` computes a disposition in memory. `guided.js` renders text and controls in the preview's own document. `preview.js` binds one selected example to the UI and automatically mounts only in a top-level extension page. Unknown types and competing histories show a reason and disable review.

Both pages prohibit connections, base overrides and form submission. The preview allows local scripts and styles. The resource graph, CSS and script inspection found no external loads, dynamic injection, host selectors, automated host gestures, network client, telemetry, credential access, cross-tab reader or persistent storage path. The five PNGs and the license complete the 16 files. The 1024-pixel asset is packaged and has no manifest reference.

The builder copies an explicit list into a new directory through staging. The synthetic evidence reader in `content/evidence.js`, the fixture document and handlers, simulated gesture controller, test runners and backing records are outside that list. The fixture reader additionally checks the document origin before binding. Intercepted host tests deliberately loaded the fixture code and markup there and obtained an empty action ledger.

## Review, authority and outcome

Normal deletion requires the operator's independently bound account ID and exact display name on a unique eligible row. A name collision or a visible moderator control supplies no authority. Reaction removal requires the operator's selected, enabled chip on a retained row, with matching message, emoji and variant. A host selected for deletion contributes no separate reaction action. The date filter uses the host message's original sent time.

Moderator Mode starts unchecked and requires the ordinary server text scope, effective channel grant for the current operator and individually selected matching author IDs. The review lists per-account counts. The user must acknowledge the irreversible action and conversation, type `DELETE`, acknowledge the moderator scope and type `MODERATOR DELETE`. Fixtures cover conflicting identity, grant revocation and consent changes before and after simulated dispatch. Settings, review and confirmation display the multiple-author warning.

The review freezes the ordered keys, exclusions, scope, selected actions and authors, time zone and inclusive bounds. The harness keeps mutable node bindings outside the value snapshot. It rechecks scope and target evidence during each simulated phase. Late rows cannot enter a prior plan. Navigation, replacement, changed settings or date rules stop or invalidate the affected review. Pause, skip, stop, close, restart, reload and delayed callbacks are exercised with real timers or a deterministic clock.

The reviewed total stays fixed. Settled equals confirmed, skipped, failed and unknown combined. Remaining and unattempted account for the rest. A pre-dispatch retryable block leaves the item pending. After dispatch, a missing or conflicting outcome leaves the item unknown and blocks replay. A matching deletion receipt and row removal, or an observed transition on the same bound reaction, establish success in the fixture. A final 100% settled result can include a refusal or unknown outcome. Estimates use active time and confirmed samples.

The preview holds settings, consent and targets in page memory. Closing the preview or leaving the document tears down the run, timers and listeners. Reload opens fresh settings. After close the harness checked cookies, local and session storage, databases and caches. Fixture records and used control IDs have document lifetime in the test harness. No live message bodies, credentials or account data were supplied.

## Supported matrix

Every positive entry below covers the English desktop fixture and the standalone invented preview. The detailed layouts and grants are modeled by the fixture. The packaged preview uses a fixed example for each type. The shared UI was exercised in light and dark themes. Live evidence is absent for every listed kind, layout, locale, theme and permission state.

| Conversation | Offline layout and authority exercised | Live read-only support |
| --- | --- | --- |
| One-to-one direct message | Selected peer and primary history. Own messages and own reactions. | Disabled |
| Group direct message | Selected group, complete distinct roster and operator membership. Includes renamed groups and competing controls. | Disabled |
| Ordinary server text | Selected server and channel with and without effective moderation permission. Normal ownership and explicitly selected moderator authors. | Disabled |
| Announcement channel | Selected server and channel. Unpublished local rows eligible, followed copies and publication controls excluded. | Disabled |
| Public thread | Full page and side pane under text or announcement parents. Explicit open access, member and permitted nonmember cases. | Disabled |
| Private thread | Both thread layouts and parent kinds. Requires membership, open access and permission. | Disabled |
| Forum post | List and gallery, parent and post routes. Requires one open post, positive access and identifiable replies. Starters and cards excluded. | Disabled |
| Voice-channel text | One open text pane, with the call connected or disconnected. Requires channel access. Call controls excluded. | Disabled |
| Unknown type or competing histories | Packaged settings explain why review is unavailable. Ambiguous primary scope blocks fixture actions. | Disabled |

## Validation record

- `python tests/run.py` reported **598 checks, 0 failures** at the reference and **613 checks, 0 failures** on the candidate. The 15 additions cover seven fixture binding cases, four calendar cases, nested timer delivery, two final-item outcomes and restart cleanup.
- Across 108 cases on three intercepted host origins, the deliberately loaded fixture produced zero automated clicks. Separately, the built popup opened the built preview. The test explicitly mounted it on the intercepted origin after confirming that bootstrap rejected the web origin. The separate host page retained only its calibration activity through review, confirmation, execution, interruption and close.
- All ten tracked JavaScript files passed `node --check`. Manifest JSON parsed successfully. The full change passed `git diff --check`. Package graph and license validation ran in the suite and on a fresh build of committed bytes.
- Native keyboard controls, stage focus, invalid-field focus, accessible names, status text and partial outcomes were exercised in the fixture. Both palettes passed 320 CSS-pixel reflow and 200% CSS zoom. Measured minimum text contrast was 6.46 to 1 in light mode and 8.73 to 1 in dark mode. Control and focus contrast reached 3.52 to 1 and 4.81 to 1 respectively. Earlier native page-zoom evidence is recorded in the test notes. This audit exercised CSS zoom.

## Package provenance

Two builds from a clean export of the audited source produced identical names and bytes. Every file matched its committed blob. The packaged MIT license matched the repository license byte for byte. All five RGBA images passed integrity checks and full decoding at their named dimensions. Their bytes matched the repository icons before the package reorganization. These comparisons establish repository provenance. Independent authorship of the historical artwork was outside the available evidence.

Negative builder checks rejected an extra source file, a symbolic link, an existing destination and a destination inside the source tree. The package is an unpacked directory. Its inventory SHA-256 is `7f4f250494bf2203a381c97d1ace835bc2c55c9ec641d3b1f17605414d2f1ad4`. The digest covers the following 16 lines, sorted by relative path, with two spaces after each lowercase SHA-256 and one LF per line.

```text
8ce4f5c6a7b45da6613518798f97031669b5c4759d5aba19f34f2659be652b11  LICENSE
eb76edee180a464f6b578941d909cd89ecf5d079a90497c52fe23f53b32f1fca  icons/icon1024-transparent.png
bd2ecf807b540f6803a878767cba84cfc2ae1665020ba9525be3c79fcb5b1ea4  icons/icon128.png
df631c1aedef70a0d053d938ee93fec1d6b37829605ac498045e277d9c32ca4a  icons/icon16.png
879396e99396e07fd46f2c588befc5ee5e8f13b0e2691153aac5a307153b2feb  icons/icon32.png
2bdc649c5cc4c132127432f7b50e257574ddc32521d35d7a4fa9ed9d7cf93947  icons/icon48.png
49c79fac8b82d25ed521e19cee3c3a5a4d473934fb3c5c0a4fd9b9328fb81f1a  manifest.json
330bf219215f689aa281e0f17516abe0d74de92a137db91720248c59581c0eb2  popup/popup.css
977d29a8655bb3d627682ae1f48f4dd37176644c4f4204f308614ac1d2e96dfe  popup/popup.html
e2e38b88d440acfc77c7690bb6dfa427db424380de490da65623fc845e7ed054  preview/evidence.js
770b13e10ecbf7e1d8edf9f80fa3c99703410c5219774094fc9bdec5c8e9b756  preview/filters.js
7dc10875ac3d3c3c428d489a91e71178348b40c221aa2c1eef72dc04c7090637  preview/guided.css
6827e37b11b940ce4d453ba4945c4f217b48798f9ae995bbafd67e8161f5410a  preview/guided.js
23b0ec029f9b4cc0b964e98c918e42fb6d75c3c90fee62134524909c297279f3  preview/index.html
a88adf610ad5600d3f6eaeaf4a406753ac2928f181432f012a991eb7c4b07076  preview/preview.js
647a11e0d4bd86d81426c79ca7b8c6f5bcd7d684f0698278271581fb20a31629  preview/simulation.js
```

## Stage 12 candidate validation

Live and fetched `main` both resolved to `49a0df4831ec02d17518d35d854554bfa95f0cd2` on December 4, 2026. The `extension` tree matched the audited source tree `0db7a509fc8cc7816b4d270b7c12d25358e395f7`. Preflight found no open pull requests or advertised branch tips outside main’s history, no tracked CI workflows, and no reported workflow runs or commit statuses. Repository access and the service status check succeeded.

| Check | Result |
| --- | --- |
| Candidate provenance | Built with the repository builder from an isolated, clean worktree at the verified revision. The unpacked directory had exactly the 16 inventory paths and hashes above, with inventory SHA-256 `7f4f250494bf2203a381c97d1ace835bc2c55c9ec641d3b1f17605414d2f1ad4`. Version 1.1, branding, all five icons and the complete MIT license matched the audited files. Both permission arrays were empty. The directory contained no development files or fixture executors. |
| Offline regression and static checks | `python tests/run.py` passed **613 checks with 0 failures** on Debian 13, Chromium 156.0.8078.79, Python 3.12.14 and Playwright 1.62.0. All ten tracked JavaScript files passed `node --check`. Manifest JSON validation and `git diff --check` passed. |
| Offline packaged behavior | The suite fulfilled the packaged bytes in an offline context and mounted the preview explicitly. It covered the popup link, all eight invented conversations, unavailable contexts, author selection, confirmation, dates and target review, progress, pause, skip, stop, close, navigation and reload. A separate keyboard pass with those bytes also covered pause and resume, validation and stage focus, accessible status, and layout at 360 CSS pixels in both preview palettes. The popup kept its fixed dark palette in both appearance preferences. |
| Offline host isolation and run data | The calibrated host ledgers recorded zero preview-originated host clicks, gestures, DOM writes or requests. The packaged-byte context found no cookies, local or session storage, databases or caches after close. The suite separately recorded zero fixture clicks in 108 intercepted host scenarios. |
| Fresh-profile installation attempt | Windows and desktop Chrome were unavailable. A new disposable profile in managed Chromium confirmed an effective machine-wide `ExtensionInstallBlocklist` of `*`. The extension manager exposed **Load unpacked**, and the headless session could not complete the native folder selection. No package was installed. The policy and existing browser profile were left untouched. |
| Installed checks left unrun | Toolbar popup, automatic mount at the extension origin, all review and run workflows in the installed build, navigation, reload, uninstall, and installed-origin host and data instrumentation. Installed keyboard navigation, screen-reader announcements, both appearance preferences and native 200% zoom also remain unverified. The offline suite checked accessibility markup, keyboard behavior, both preview palettes, 320 CSS-pixel reflow and 200% CSS zoom. |

## Outstanding release gates

1. **Clean-profile installation and removal.** Use a supported browser profile that permits the unpacked load. Rebuild the audited tree, verify the inventory, open the actual toolbar popup and observe automatic mount at the installed origin. Exercise review, cancellation, navigation, reload, close and uninstall. Measure extension-attributed host events, writes, requests and retained data throughout. Record the browser build, package digest and result.
2. **Installed accessibility.** Verify keyboard-only operation, focus recovery, accessible errors, moderator warnings, progress and final announcements with an actual screen reader. Check both appearance preferences, narrow widths and native 200% zoom in the installed preview. Check the toolbar popup’s readability and record any browser limitations on popup zoom. Other browsers, mobile devices, locales and layouts have no support claim.
3. **Live evidence for a connected review.** No authorized passive session was run. For every proposed surface, record the client build, browser, locale, theme, layout and permission state. Establish unique conversation and pane bindings, operator and author identity, original sent time, own reaction state, exclusions and permission loss using controlled accounts and invented content. Limit support to observed combinations. Moderator review additionally requires visible effective permission and revocation for the selected channel. The proposed local beta needs evidence for at least one claimed real conversation.
4. **Release candidate and instructions.** Stage 12 verified the unpacked candidate against the audited checksum and added the [Windows and Chrome testing guide](beta-testing-guide.md). Installed smoke results are still required for release. No release artifact or installation approval was issued.
5. **Future live automation.** Live automated actions remain disabled in every mode. Any future proposal requires separate authorization, resolution of platform restrictions, and independently verified target-specific controls and outcome signals. Offline results grant no authority for host interaction.
