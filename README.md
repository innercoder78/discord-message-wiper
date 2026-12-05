# Discord Message Wiper

This unpacked Chrome extension inspects messages loaded in the active Discord Web tab. It can use Discord’s visible controls to delete an identified message of yours or remove your selected reaction on a retained message. **One-on-one DMs and ordinary server text channels have experimental adapters. A passive server-channel diagnostic informed the structural checks. End-to-end actions in a signed-in client remain unverified.** Group DMs, announcements, threads, forum posts and voice chat remain unavailable.

## Install for a controlled test

1. Open **Extensions → Manage extensions** in desktop Chrome. Turn on **Developer mode** and choose **Load unpacked**. Select the `extension` directory in this checkout, which contains the manifest. To build an identical install directory from the package allowlist, run `python tools/package.py dist/unpacked` from the repository root and load that new directory.
2. Open a controlled conversation containing disposable messages. For a reaction test, use an emoji that both you and a peer have selected on a retained message. This lets the same reaction control remain visible after your selection is removed.
3. Open **Discord Message Wiper** from Chrome’s toolbar. Under **Conversation type**, select **Direct Messages** for a one-on-one DM or **Server Text Channels** for an ordinary text channel. The other six choices are disabled. For message deletion, enter the exact **Display Name** shown on your rows, including capitalization and spaces. The extension also checks your account ID against the row author. Choose **From** and **To**, or explicitly check **Everything currently loaded**. Selecting everything disables both date fields and keeps their values for when you uncheck it. Select the actions and click **Open review in Discord**. Scroll Discord before opening the popup if you want to load a different portion of history. Dates include both local calendar days. Your standalone reactions can qualify on retained messages by any identified author. Reaction dates refer to the host message. The review shows the emoji and its normal or super variant.
4. The popup closes. In the Discord tab, check the conversation, filters and loaded matches. Each entry shows the operation, author, account ID, sent time and message ID. For an unverified operation, choose one disposable target in the review panel and check the controlled-test box. Acknowledge the irreversible action, type `DELETE`, and click **Act on reviewed targets** only when you consent.
5. Keep the Discord tab in front. The extension scrolls to each reviewed row and opens its actions automatically. Progress shows the outcome for each target. **Pause** holds the current step, **Resume** rechecks it, **Skip** advances a paused target before opening its controls, and **Stop** cancels the remaining work. **Close review** ends the session.
6. After a confirmed single-target test, **Scan again** in the same panel. All eligible loaded matches for the verified operation are included automatically. Review the new count and confirm again. A newly loaded message can enter the next scan only. Changing conversation, account, or session expires the trial evidence. To change filters, close the review and reopen the toolbar popup.

**Unknown means the action may already have taken effect.** An uncertain result stops the queue. Closing or losing the in-page panel after dispatch also blocks that message and its reactions in the same tab document. Check the exact target in Discord and dismiss any leftover menu or confirmation. Once you know the outcome, use **Resolve unknown actions** in the review panel to acknowledge the target and record manual reconciliation. Acting again requires a fresh scan and confirmation. Reloading or closing the Discord tab clears its in-memory record.

## Record an execution

Check **Record Execution Diagnostics** in the toolbar before opening the review. It starts unchecked. When a run finishes or stops, or a scan fails, choose **Export Execution Diagnostics** in the panel to save `discord-wiper-execution.json`. Closing the panel early also retains the trace. Open **Debug Mode → Run Diagnostics → Export Diagnostic Report** in the same tab document to find it under `executionDiagnostics`.

The trace follows eligibility, scrolling, focus, the More button, hit tests, panel overlap and the evidence for each menu, confirmation and outcome. Look for `action surfaces` entries for sampled interface structure around each click, including role-less containers and live regions that may never qualify as an action surface or receipt. A CSS-hover-only toolbar can remain hidden after the automatic reveal. A visible menu can also lack a target binding. In either case the trace records the last check the extension could make. An unconfirmed dispatch remains **Unknown**.

Each recorded scan replaces the previous trace. Recording uses relative milliseconds, structural samples and report-local element numbers. It keeps up to 384 events, preserving the opening 32 and the most recent events with an omission count. Reloading or closing the Discord tab clears the trace. Export writes a local file.

## Collect a Debug Mode report

1. Open the Discord Web view where you saw the problem. If the problem involves a message or reaction, bring it into the loaded conversation before opening the extension.
2. Open the extension from Chrome’s toolbar, check **Debug Mode**, and click **Run Diagnostics**. Debug Mode starts unchecked every time you open the popup. It inspects the loaded view even when the account or conversation check fails. It works on the Channels home page and in conversation types unavailable for actions.
3. Click **Export Diagnostic Report** to save `discord-wiper-diagnostics.json` locally. Attach the JSON when sharing the issue for analysis. This workflow uses the popup alone.

Debug Mode keeps Discord untouched. It reads the rendered interface without clicking, scrolling, opening menus, or sending network requests. The JSON includes selector results, counts, and samples of element types, class patterns, accessibility attributes, and relationships. It redacts names, message content, identifiers, timestamp values, URLs, and unknown attribute and class values. The report also includes the most recent execution failure in this tab document, even after reopening the popup or dismissing a menu. Its stage, control counts, menu links, confirmation checks and receipt checks explain where execution stopped. Reloading or closing the Discord tab clears this evidence. The popup discards its report when you leave Debug Mode or close the popup. Export saves a local copy.

Use Debug Mode before confirmation or after the run ends. Diagnostics refuse collection during a running or paused action. Leaving the Discord window clears unsubmitted confirmation in the panel.

## Report a bug

Open **Issues → New issue** in this repository. Include the extension version or commit, Chrome and OS versions, interface language, conversation type, selected operation and reaction variant if applicable. Include the popup’s diagnostic sentence or the counts of rows missing an author header, account ID or original sent time. A channel-type mismatch means the popup selection and open tab disagree. A missing account ID means the visible profile control could be located but could not establish ownership. For a filter issue, describe the difference using invented names or relative dates. For an **Unknown** result, report what you observed afterward without repeating the action.

Replace account, server, channel, message and custom emoji IDs with consistent placeholders. Omit real names, conversation links, message text, attachments, credentials, tokens, cookies and network or console dumps. A text report from ordinary use is sufficient. If you include a screenshot, crop it to the relevant control and redact identifying details before submitting.

## Scope and privacy

The extension requests `activeTab` and `scripting` for an explicit toolbar invocation. It has no persistent host permissions, background process, storage or telemetry. The popup passes settings to the active top-level document. The isolated content script keeps the review, queue and unresolved-action records in memory. The adapter reads rendered page elements and uses Discord’s normal controls. It does not access the Discord API, credentials or private client state. Discord can apply account enforcement for automation.

The supported evidence shapes and outstanding live checks are in the [compatibility notes](docs/live-compatibility.md). The [regression suite](tests/README.md) includes the archived offline simulation. The installation package contains only the live interface and its local resources.

**Publication remains on hold.** This branch is for controlled unpacked testing. Existing release and accessibility gates remain in effect. [Pre-beta audit](docs/pre-beta-safety-audit.md)
