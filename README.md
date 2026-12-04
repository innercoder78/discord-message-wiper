# Discord Message Wiper

**Live automated message deletion and reaction removal are temporarily disabled in version 1.1, including in one-on-one DMs.** The Chrome extension displays the restriction in its popup. Use Discord’s manual controls to delete a message or remove a reaction.

Discord restricts normal-account automation. The offline tests also depend on evidence that has never been verified in the live client, including row-bound sender identity, the association between a message and its confirmation dialog, and affirmative action feedback. Enabling live actions would require both sufficient safety evidence and resolution of Discord’s policy concerns. [Compatibility research](docs/discord-compatibility-research.md) · [Discord’s automated user account policy](https://support.discord.com/hc/en-us/articles/115002192352-Automated-User-Accounts-Self-Bots)

## Install or update

1. Download or clone the [repository](https://github.com/innercoder78/discord-message-wiper).
2. From the repository root, run `python tools/package.py ../unpacked-preview`. Use a new output directory. The command copies 16 allowlisted files, including the complete MIT license. It exits if the source contains an unexpected file.
3. Open the browser’s extension manager, enable Developer mode, choose **Load unpacked** and select the generated directory. When replacing an older repository-root installation, remove the old copy and reload previously open host tabs to clear scripts from the earlier version.
4. Open the toolbar popup and choose **Open invented conversation preview**.

## Try a dry run

Choose one of the eight invented conversations, an exact display name, actions and a date range. The sample name is `River`. Review lists the original sent time and identity of each eligible target, plus reasons for exclusions. Competing histories and unknown conversation types have an explanation in Settings. Live review is unavailable in all eight conversation types because the account, history and row bindings are unverified.

Continue to confirmation, acknowledge the conversation and the simulated irreversible action, and type `DELETE`. In the ordinary text channel, Moderator Mode also requires selecting individual authors, acknowledging their scope and typing `MODERATOR DELETE`. Pause, resume, skip a paused item or stop while the simulation runs. The outcome keeps the original reviewed total, lists each disposition and reports zero live actions.

The preview computes results from invented records in memory. Closing or reloading discards the session. There is no automatic restart, host script, host request, storage or telemetry. The separate offline fixture below exercises synthetic menus, gestures and outcomes for regression testing.

## What the offline engine does

Use `tests/fixture.html` in a browser that permits local-file navigation, or run the offline browser suite below. Choose the invented conversation, mode, actions and date range, then review eligible targets and exclusions. The scope card shows the operator, local time zone, loaded-history limits, action counts and selected authors when applicable. Continue to the separate confirmation step to start the simulation, or view the outcome directly when there are no eligible targets. The fixture follows the browser’s light or dark theme.

The offline fixture models one-on-one DMs, group DMs, ordinary server text and announcement channels, public and private threads, open forum posts and the text chat of an ordinary voice channel. Review binds one selected conversation and primary message list to the operator account. A one-on-one DM requires a corroborated fixture peer. A group DM requires explicit group evidence and a complete fixture roster with distinct account IDs. The group title is displayed for review. A server channel requires agreeing fixture evidence for the selected server, channel kind and primary message list.

The plan shows individual message and reaction targets. In normal mode, message deletion requires the operator’s author profile ID **and** the exact display name shown on the row, which can be a server nickname. Other authors can share that name. Normal mode keeps deletion own-only even when the operator has Manage Messages. Reaction removal applies only to an individually identified emoji and variant selected by the operator on a retained message, including messages by other identified authors. Group membership notices, call events, group management controls, thread starters, reply previews, search results, pins and other panes are outside the fixture plan.

Both server channel kinds require positive fixture evidence that a row is an ordinary, unpublished local source. Published, followed, crossposted and reposted rows are excluded from both operations, including followed copies in ordinary text channels. Changes to source or publication evidence after review block the target. Publishing and following controls are outside the simulation.

Thread review independently verifies the server, parent text or announcement channel, child thread, operator and active child history. The fixture shows both channel IDs before confirmation. Full-page and side-pane layouts require explicit access, permission and membership evidence and an open, unlocked, unarchived thread. Only ordinary replies from the selected child history can qualify. Parent messages, starter references and thread-management controls are excluded. Changes to the bound scope, access or membership invalidate the review and stop any run.

Forum review binds the server, parent forum, selected open post, operator and active reply list. It requires explicit access and permission and an unlocked, unarchived post. Only ordinary replies in the active list can qualify. Listings, card reactions, previews, sibling posts, starters and post management stay outside the review. Both the post ID and the independently identified starter message ID are excluded from targeting. Navigation, closure or changed access requires a fresh review.

Voice-channel review binds the selected voice channel and its open text-chat pane, including the chat history and operator access. The fixture supports both connected and disconnected call states. Call controls, participants, notifications and background text histories are excluded.

**Server / Channel Moderator Mode** is an offline fixture option for ordinary server text channels only. It starts unchecked. A visible fixture grant must identify the operator and effective Manage Messages permission in the selected channel. The review groups exact Display Name matches by account ID and shows the message count for each. Select each intended author explicitly. Case and whitespace matter. Unresolved matching authorship blocks confirmation.

> Enabling this option may permanently delete messages from multiple users if they share the same Display Name.

Moderator Mode also requires a separate acknowledgment and the exact phrase `MODERATOR DELETE` alongside the usual confirmations. Changing the mode or selected authors, losing permission, or encountering conflicting identity evidence expires the confirmation. Both modes can remove only the operator’s own selected reactions on retained messages.

**Everything** covers the eligible rows loaded at review. A newly loaded message requires a fresh review. Date ranges use the host message’s original sent time, with inclusive local boundaries from `00:00:00.000` through `23:59:59.999`. Both endpoints may be on the same day. The fixture has no evidence of when a reaction was added.

The fixture requires acknowledgment of irreversibility, acknowledgment of the selected conversation and an exact typed `DELETE`. Changes to settings, scope, author selection, authorization, the local time zone or the resolved date boundaries require a fresh review and confirmation. It waits 1–2 seconds before each target and rechecks evidence before each control. Pause cancels the next step. Resume rechecks the same item and phase. Skip advances one uncommitted item. Stop, Close, a replacement review or loss of the bound context invalidates pending callbacks.

Progress uses the fixed reviewed total and shows the current item and phase. **Confirmed** requires affirmative evidence for that simulated action. **Skipped** records an explicit skip before dispatch. **Failed** records a terminal prerequisite failure or explicit refusal. **Unknown** means a dispatched action could not be verified and halts the queue. A retryable block stays in **Remaining** until it settles. When a run ends, untouched work becomes **Unattempted** and the percentage shows how much of the review settled. The outcome lists each item and the reason for any failure or skip.

Elapsed time counts active execution. An approximate remaining time appears while running after at least two confirmed actions and excludes time spent paused or blocked.

## Reproduce the regressions

With Python Playwright and Chromium available, run `python tests/run.py` from the repository root. The runner serves invented markup from local files inside an offline browser context. Test tooling is separate from extension installation. The fixture contract, commands, results and untested assumptions are recorded in the [regression notes](tests/README.md).

For a separate conversation backup tool, see [Discord DM Exporter](https://github.com/innercoder78/discord-dm-exporter).
