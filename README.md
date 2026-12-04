# Discord Message Wiper

This unpacked Chrome extension inspects messages loaded in the active Discord Web tab. It can use Discord’s visible controls to delete an identified message of yours or remove your selected reaction on a retained message. **One-on-one DMs and ordinary server text channels have experimental adapters. Neither has been verified on a signed-in Discord client.** Group DMs, announcements, threads, forum posts and voice chat remain unavailable.

## Install for a controlled test

1. Open **Extensions → Manage extensions** in desktop Chrome. Turn on **Developer mode** and choose **Load unpacked**. Select the `extension` directory in this checkout, which contains the manifest. To build an identical install directory from the package allowlist, run `python tools/package.py dist/unpacked` from the repository root and load that new directory.
2. Open a controlled conversation containing disposable messages. For a reaction test, use an emoji that both you and a peer have selected on a retained message. This lets the same reaction control remain visible after your selection is removed.
3. Open **Discord Message Wiper** from Chrome’s toolbar. For message deletion, enter the exact **Display Name** shown on your rows, including capitalization and spaces. The extension also checks your account ID against the row author. Choose **From** and **To**, or explicitly check **Everything currently loaded**. Selecting everything disables both date fields and keeps their values for when you uncheck it. Select the actions and click **Scan loaded messages**. Scroll Discord before opening the popup if you want to load a different portion of history. Dates include both local calendar days. Your standalone reactions can qualify on retained messages by any identified author. Reaction dates refer to the host message. The review shows the emoji and its normal or super variant.
4. Check the conversation, counts and individual targets in the popup. Each target shows the operation, author, account ID, original sent time and message ID. Choose exactly one target for the first test of each operation. Enable the controlled-test checkbox, acknowledge the irreversible action, type `DELETE`, and select **Act on selected targets** only when you consent to that real action.
5. Keep the popup open. After a confirmed test, scan again to select multiple targets for that same operation in the same conversation and popup session. Switching conversations, losing the binding or closing the popup expires this evidence. Progress uses the original selection. Pause holds the queue, Resume rechecks the item, Skip advances a paused item before its Discord controls are opened, and Stop cancels pending work.

**Unknown means the click may already have taken effect.** The extension stops the run and excludes that message and its reactions from later scans in the same Discord tab document. Closing the popup while an action is outstanding records it as Unknown and cancels the remaining steps. The block appears on the next scan after reopening the popup.

Check the exact message or reaction in Discord and dismiss any leftover menu or confirmation. Once you know the outcome, reopen the popup in that conversation and scan. Under **Resolve unknown actions**, acknowledge the exact target and select **Record manual reconciliation**. This records your check without changing anything in Discord. Any further action requires a fresh scan and confirmation. A full Discord reload or closing the tab ends the in-memory session. If that happens while an outcome is uncertain, check it manually before starting again.

## Report a bug

Open **Issues → New issue** in this repository. Include the extension version or commit, Chrome and OS versions, interface language, conversation type, selected operation and reaction variant if applicable. Describe the steps, expected result, actual result and the popup’s status. For a filter issue, describe the difference using invented names or relative dates. For an **Unknown** result, report what you observed afterward without repeating the action.

Replace account, server, channel, message and custom emoji IDs with consistent placeholders. Omit real names, conversation links, message text, attachments, credentials, tokens, cookies and network or console dumps. A text report from ordinary use is sufficient. If you include a screenshot, crop it to the relevant control and redact identifying details before submitting.

## Scope and privacy

The extension requests `activeTab` and `scripting` for an explicit toolbar invocation. It has no persistent host permissions, background process, storage or telemetry. The popup and top-level tab exchange review data locally in memory. The adapter reads rendered page elements and uses Discord’s normal controls. It does not access the Discord API, credentials or private client state. Discord can apply account enforcement for automation.

The supported evidence shapes and outstanding live checks are in the [compatibility notes](docs/live-compatibility.md). The [regression suite](tests/README.md) includes the archived offline simulation. The installation package contains only the live interface and its local resources.

**Publication remains on hold.** This branch is for controlled unpacked testing. Existing release and accessibility gates remain in effect. [Pre-beta audit](docs/pre-beta-safety-audit.md)
