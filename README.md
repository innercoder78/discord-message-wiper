# Discord Message Wiper

This unpacked Chrome extension inspects messages loaded in the active Discord Web tab. It can use Discord’s visible controls to delete an identified message of yours or remove your selected reaction on a retained message. **One-on-one DMs and ordinary server text channels have experimental adapters. A passive server-channel diagnostic informed the structural checks. End-to-end actions in a signed-in client remain unverified.** Group DMs, announcements, threads, forum posts and voice chat remain unavailable.

Open review immediately or after scrolling to load older messages. You can leave the profile sidebar open and start anywhere in the loaded history. Review may pause for focus and move the history pane to inspect reaction controls. Later arrivals stay outside the scan.

Review can wait briefly for simplified controls or animating artwork on already-loaded rows. The observation counts describe what appeared during those checks. **Standalone reactions** are the ones retained for review. A peer’s username and timestamp disappearing together can exclude that row’s reactions even after observation. A shared heading or a change during final verification can still stop review. Newly recognized reactions stay held across **Scan again** and reopening the panel in the same document. [Test 28 changes and limits](docs/live-compatibility.md#test-28-first-launch-observation-and-review-counts)

**If a reaction animates during review**, the panel can keep your results visible through several stages of the animation while it checks the original controls again. Start is disabled and both confirmation fields clear. After verification, check the new review number, counts and exclusions before confirming again. A strip that stays unreadable can lose all its reactions from the review. Conflicting evidence stops the review.

On the first scan or **Scan again**, artwork that clears near the end of a visit can get a second check 50 ms later if time remains. This adds no scrolling. Reactions found this way stay held. [Test 30 release notes and diagnostic guide](docs/live-compatibility.md#test-30-reaction-animation-and-late-discovery)

**If an animation stops review**, the optional local report now keeps the last failed strip comparison. It distinguishes the changed parent from the inserted or removed nodes and identifies the rule that failed. Close without starting and check the [Test 31 release notes and diagnostic guide](docs/live-compatibility.md#test-31-reaction-mutation-evidence).

Review can also wait through nested Super Reaction SVG paints that only change decorative presentation. Start stays disabled until the original controls verify again. The exact live SVG attribute from the last Brave report is still unknown. [Test 32 release notes and diagnostic guide](docs/live-compatibility.md#test-32-decorative-svg-presentation)

An established review can keep waiting when a verified decorative effect later inserts arbitrary Super Reaction or custom emoji artwork. Hovering that animation does not reset the review to **Scan again**. Interactive, resource, identity or ownership content inside the same layer still stops review. [Test 33 release notes and diagnostic guide](docs/live-compatibility.md#test-33-structural-decorative-animation)

The same review can also keep waiting when that artwork uses a local `<use>` or `<image>` fragment such as `href="#…"`. External URLs and absolute paths still stop review. [Test 34 release notes and diagnostic guide](docs/live-compatibility.md#test-34-local-fragment-references)

## Install for a controlled test

1. Open **Extensions → Manage extensions** in desktop Chrome. Turn on **Developer mode** and choose **Load unpacked**. Select the `extension` directory in this checkout, which contains the manifest. To build an identical install directory from the package allowlist, run `python tools/package.py dist/unpacked` from the repository root and load that new directory.
2. Open a controlled conversation containing disposable messages. For a reaction test, use an emoji that both you and a peer have selected on a retained message. This lets the same reaction control remain visible after your selection is removed.
3. Open **Discord Message Wiper** from Chrome’s toolbar. Under **Conversation type**, select **Direct Messages** for a one-on-one DM or **Server Text Channels** for an ordinary text channel. The other six choices are disabled. For message deletion, enter the exact **Display Name** shown on your rows, including capitalization and spaces. The extension also checks your account ID against the row author. Choose **From** and **To**, or explicitly check **Everything currently loaded**. Selecting everything disables both date fields and keeps their values for when you uncheck it. Select the actions and click **Open review in Discord**. Scroll Discord before opening the popup if you want to load a different portion of history. Dates include both local calendar days. Your standalone reactions can qualify on retained messages by any identified author. Reaction dates refer to the host message.
4. In the Discord tab, check the conversation, operations, date range, eligible counts and exclusions. **Everything currently loaded** includes all eligible matches present at scan time. The Start counts exclude reactions held for recognition. An experimental operation requires a controlled conversation with exactly one executable target across the selected operations. If Start is blocked, use a disposable conversation or narrow the dates and scan again.
5. Acknowledge permanent deletion, type `DELETE`, and choose **Start**. Keep the Discord tab in front. Progress shows confirmed deletions and reaction removals, skipped and failed targets, unknown outcomes and remaining work. **Pause** holds the current step, **Resume** rechecks it, **Skip** advances a paused target before its controls open, and **Stop** cancels remaining work.
6. A confirmed test permits multiple matches of the same operation in that account, conversation and panel session. Normal and super reactions have separate proofs. **Scan again** reviews a fresh set and clears confirmation. To change filters, close the review and reopen the toolbar.

**Dates.** Empty fields show **Select date** at rest and when you open the calendar with the pointer. Tab into a field or type to edit native date segments. The browser controls the regional display. Native placeholders may still appear during editing or alongside the cue in other browser builds.

**Unknown means the action may already have taken effect.** An uncertain result stops the queue. Closing or losing the in-page panel after dispatch also blocks that message and its reactions in the same tab document. Check the exact target in Discord and dismiss any leftover menu or confirmation. Once you know the outcome, use **Resolve unknown actions** in the review panel to acknowledge the target and record manual reconciliation. Acting again requires a fresh scan and confirmation. Reloading or closing the Discord tab clears its in-memory record.

## Record diagnostics

Check **Record Diagnostics** in the toolbar before opening a review. It starts unchecked each time the popup opens. The report captures the rendered interface at scan time, including account and conversation checks, the header and toolbar, and row evidence. A timeline follows eligibility decisions, focus, scrolling, hit tests, menus, confirmation, outcomes and cancellation. A blocked scan still has a report.

Look for **Recording scan diagnostics in this tab** in the review panel. Close the panel, reopen the toolbar in the same tab and click **Export Diagnostic Report**. Leave recording unchecked. Export reads the latest report directly from that document and requests a local download of `discord-wiper-diagnostics.json`. The toolbar identifies a recorded timeline or a passive snapshot without a timeline. If the report is missing, an operation is active, or the download could not start, the toolbar explains what happened.

Match **Scan** and **Review** beside the panel counts to `documentScan` and `revision` in `executionDiagnostics.review`. A change in the current controls can update the review revision. The scan number advances even when recording is off, so an earlier report can still be identified. These numbers apply only within the same tab document.

Closing the panel preserves the report. **Scan again** and recorded panel reopens on the same conversation path keep up to four timelines, favoring the first attempt, the first failure and recent attempts. Earlier timelines appear in `previousAttempts`. Export before navigating or reloading. The report counts omitted attempts and events.

For a read-only inspection, choose **Collect snapshot** and use the same export button. If the document already has a recorded scan, the report adds the current snapshot alongside the original scan and timeline. This works on a Discord channels view even when scanning is unavailable. Standalone inspection reads visible structure without interacting with Discord and is blocked during scrolling scans and during running or paused actions. The report uses relative times, structural samples, omission counts and local references. It omits names, message text, Discord IDs and private URLs.

## Report a bug

Open **Issues → New issue** in this repository. Include the extension version or commit, Chrome and OS versions, interface language, conversation type, selected operation and reaction variant if applicable. Include the popup’s diagnostic sentence or the counts of rows missing an author header, account ID or original sent time. A channel-type mismatch means the popup selection and open tab disagree. A missing account ID means the visible profile control could be located but could not establish ownership. For a filter issue, describe the difference using invented names or relative dates. For an **Unknown** result, report what you observed afterward without repeating the action.

Replace account, server, channel, message and custom emoji IDs with consistent placeholders. Omit real names, conversation links, message text, attachments, credentials, tokens, cookies and network or console dumps. A text report from ordinary use is sufficient. If you include a screenshot, crop it to the relevant control and redact identifying details before submitting.

## Scope and privacy

The extension requests `activeTab` and `scripting` for an explicit toolbar invocation. It has no persistent host permissions, background process, storage or telemetry. The popup passes settings to the active top-level document. The isolated content script keeps the review, queue and unresolved-action records in memory. The adapter reads rendered page elements and uses Discord’s normal controls. It does not access the Discord API, credentials or private client state. Discord can apply account enforcement for automation.

The supported evidence shapes and outstanding live checks are in the [compatibility notes](docs/live-compatibility.md). The [regression suite](tests/README.md) includes the archived offline simulation. The installation package contains only the live interface and its local resources.

**Publication remains on hold.** This branch is for controlled unpacked testing. Platform authorization, live compatibility and installed accessibility remain open. [Discord self-bot policy](https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots) · [Pre-beta audit](docs/pre-beta-safety-audit.md)
