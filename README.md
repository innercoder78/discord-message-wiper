# Discord Message Wiper

This unpacked Chrome extension inspects messages loaded in the active Discord Web tab. It can use Discord’s visible controls to delete an identified message of yours or remove your selected reaction on a retained message. The default conversation-type control lists only Direct Messages.

A small Enable Debug Mode checkbox at the bottom of the panel unlocks other recognized conversation types for inspection and shows the diagnostic controls. The checkbox is unchecked by default and persists across sessions. While it is off, Record Diagnostics, the recording help text, Collect snapshot, and Export Diagnostic Report stay hidden. Debug Mode does not enable Moderator Mode or any other unapproved path. The existing confirmation still gates any deletion.

In normal use the review panel shows only `Messages: N` and `Reactions: N`. Those counts are the eligible messages and eligible standalone reactions that Start will act on. The panel does not list exclusions, held reactions, inspected rows, or the reason Start is blocked. When Enable Debug Mode is checked, the same review shows a short structured summary of eligible, held, and excluded counts, inspected rows, exclusion categories, and whether Start is blocked. After the initial scan settles, a presentation-only animation or another non-material revision does not rewrite that visible text. Temporary structural changes inside an already-verified reaction, including an aria-hidden SVG, a SVG with a use or image, animation classes, or a temporary control-count difference, stay presentation for the duration of the animation. A peer Super Reaction’s ownership class or label inside an already-recognized reaction is also presentation for the duration of the animation. The animation timeout does not exclude the strip for those temporary shapes or for that temporary marker. A real change to identity or selection still invalidates the review. A change to the verified reaction group’s own ownership class still invalidates the review.

When verified artwork stops animating, review keeps its counts while the extension checks the original reactions twice, at least 50 ms apart. Each affected strip gets [150 ms from its first complete reading](docs/live-compatibility.md#post-animation-stabilization-in-established-reviews). Start stays disabled until verification finishes. Check the resulting counts and confirm again before starting. A strip that fails to settle can still be excluded.

## Install for a controlled test

1. Open Extensions → Manage extensions in desktop Chrome. Turn on Developer mode and choose Load unpacked. Select the extension directory in this checkout, which contains the manifest.
2. Open a controlled one-on-one DM containing disposable messages. For a reaction test, use an emoji that both you and a peer have selected on a retained message.
3. Open Discord Message Wiper from Chrome’s toolbar. Direct Messages is the only listed conversation type. Enter the exact Display Name shown on your rows. Choose From and To, or check Everything currently loaded. Select the actions and click Open review in Discord.
4. In the Discord tab, check the conversation, operations, date range, and the Messages and Reactions counts. With Debug Mode on, also check the structured diagnostic summary. Acknowledge permanent deletion, type DELETE, and choose Start. Keep the Discord tab in front. Progress shows confirmed deletions and reaction removals, skipped and failed targets, unknown outcomes, and remaining work. Pause holds the current step, Resume rechecks it, Skip advances a paused target, and Stop cancels remaining work.

## Notes

This extension works only with Discord Web in a Chromium-based browser.

It is made for one-on-one DMs. Other conversation types are available for inspection only when Debug Mode is on. Channel deletion remains on hold because Discord’s virtualized message list can remove a reviewed row and invalidate the review.

Review may reposition the message list to check already loaded reactions. Rows that appear during positioning cannot join that scan. In a one-on-one DM, an immediately preceding row that just loaded can verify the author when Discord groups two messages together. If the original message, sent time and complete reaction strip pass the [regrouping checks](docs/live-compatibility.md#verified-peer-regrouping), the same selected reactions stay in review as **held**. Start cannot remove them. You do not need to scroll, hover or scan again.

When focus returns from the toolbar, the selected DM can show a peer avatar alongside [independently verified artwork](docs/live-compatibility.md#navigation-artwork-and-root-classes). A single size or supported format change can qualify on the avatar or a verified secondary image. Discord can also add page classes in any position. Review checks the original conversation, controls and reactions again before regrouping. Ambiguous images, missing evidence or changed interaction still block recovery.

If a Super Reaction is already animating when Discord first shows its controls, review can take up to five seconds longer to [verify the original strip](docs/live-compatibility.md#artwork-before-first-confirmation). Other rows can still be checked. Even when a peer’s animation obscures your selections, the extension needs two complete readings before keeping newly discovered reactions in review. These reactions remain held. You can move the pointer normally. A strip that cannot settle in time stays excluded. A changed identity, owner or selection can still stop the scan.

The handoff also accepts a size change on a [strictly identified presentation image](docs/live-compatibility.md#artwork-before-first-confirmation) beside the original peer avatar. An unknown secondary image can still prevent regrouping. The extension never fetches the image to identify it.

When one of your messages qualifies for deletion, the extension reviews that row once as a message. It creates no separate reaction actions for that row. Another person’s reaction artwork can change while the message remains eligible. The original message, author, date, conversation and deletion controls still need to pass their own checks. These paths have offline Chromium coverage. Signed-in Brave behavior remains unverified.

Discord only loads part of a conversation at a time. The extension can only scan and wipe messages or reactions that Discord has loaded into the page.

Deleted messages and undone reactions cannot be restored by this extension.

Everything stays local in your browser. The extension does not use Discord’s API, tokens, bots, self-bots, analytics, telemetry, or outside servers.

End-to-end deletion in a signed-in client remains unverified. Platform authorization and release remain on hold.

## Record diagnostics

Check Enable Debug Mode first. The diagnostic controls appear only while that checkbox is on. Then check Record Diagnostics before opening a review. Close the panel, reopen the toolbar in the same tab, and click Export Diagnostic Report. The report is a local JSON file. It omits names, message text, Discord IDs, and private URLs.

For a first scan that excludes reactions during DM regrouping, [check the focus handoff and first scope conflict](docs/reaction-diagnostics.md#focus-handoff-decisions). Record one untouched review with both operations and Everything currently loaded. Leave confirmation blank, close without starting or retrying and export in that tab. The report separates an accepted avatar change from any later reason that recovery could not start.

When Discord removes a peer heading and its nested timestamp during discovery, the [heading-loss record](docs/reaction-diagnostics.md#nested-peer-heading-loss) shows whether the new group qualified, which reactions stayed held and what prevented recovery. Missing or conflicting evidence still causes exclusion or stops review. The record also identifies the first change seen on the preceding message and any rejected change. A verified text color change or a decorative fade on an unrelated Super Reaction can pass a fresh check. Unknown changes still block recovery or stop review. Recording does not affect these decisions.

For a read-only Super Reaction check, keep the one-on-one DM and its profile sidebar open. Choose Everything currently loaded and reaction removal only. Record the scan, observe the review, and use Scan again once if the counts or Start state look wrong. Leave the confirmation blank and close the review without starting. Export once from the same tab before reloading. Begin with `summary`, then follow its row number into the matching attempt. See the [report guide and coverage matrix](docs/reaction-diagnostics.md).

## Scope and privacy

The extension requests activeTab and scripting for an explicit toolbar invocation. It has no persistent host permissions, background process, or telemetry. The popup stores only the Debug Mode checkbox in local storage. The adapter reads rendered page elements and uses Discord’s normal controls. It does not access the Discord API, credentials, or private client state.

Publication remains on hold. This branch is for controlled unpacked testing.
