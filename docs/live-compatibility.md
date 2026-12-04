# Experimental live compatibility

The adapters target the English desktop Discord Web layout. The previous implementation at `5ba60d7` identified loaded message elements, local dates and reaction controls. It also inferred ownership from names and adjacent rows, accepted generic dialogs and could count an unloaded row as success. The new adapter keeps loaded-row scanning and uses the existing inclusive local-date rules. It requires independent evidence for each action.

| Surface | Evidence required in the open tab | Live status |
| --- | --- | --- |
| One-on-one DM | DM route, selected conversation link with one peer identity, profile toggle in the chat header, identifiable operator, writable composer, unique primary history and channel-qualified message IDs | Experimental controlled test. No signed-in observation recorded |
| Ordinary server text | Guild and channel route, selected link for that exact guild and channel, positively labelled text-channel icon, operator, writable composer and unique primary history with matching channel-qualified rows | Experimental controlled test. No signed-in observation recorded |
| Group DM, announcement, thread, forum or voice chat | No adapter | Unavailable |
| Extra histories, unknown types and conflicting identity | Scan stops when it cannot bind a single supported scope | Unavailable |

## What qualifies a target

A row needs its own message ID, row-specific original timestamp with a UTC offset and a row-local author identity. Account-bearing profile links and recognized account avatar paths in Discord’s rendered UI can provide IDs. The operator ID must come from the account or status control inside the user panel. A shared nickname, default avatar, previous group header or available moderator control cannot establish authorship. Grouped rows without their own evidence are excluded. A reaction needs an identified host, a single emoji identity including its variant, and an enabled, explicitly pressed reaction control. Selecting message deletion absorbs reactions on that message.

Message deletion requires a row-owned action control, a linked menu that offers author editing as well as deletion, and a confirmation with an independent marker for the reviewed message. The candidate recognizes a timestamp element carrying the exact message ID or a matching conversation-and-message permalink outside user content. A plain confirmation that only repeats the body text is insufficient. Confirmation of success requires both row removal and newly rendered message-specific success feedback. A reaction needs the reviewed control to become explicitly unselected on the same host.

Discord may expose none of these bindings in a given build. A scan can find no eligible rows even when you can see messages. A menu can open and be left for manual dismissal. A real deletion may finish with **Unknown** if the client provides no target-specific receipt. Default avatars, compact layouts, server-specific profiles, changed labels and optimistic client updates need controlled live testing. Positive progress reports describe the observed client UI.

## Ordinary-use validation

Use the [unpacked installation and test steps](../README.md#install-for-a-controlled-test). Scan first in a controlled DM. Compare the displayed channel, author IDs and times against the expected messages, including a peer message with the same visible name if available. Repeat separately in an ordinary server text channel. Check unsupported views, navigation during pause, a missing date and a one-day interval. Each destructive test requires fresh consent in the popup for its selected target.

Record the browser version, locale, conversation type, selected operation and the wording of any block or outcome. A report can say that a peer row was excluded, a target-specific dialog could not be identified, or the remaining reaction became unselected. Omit actual identifiers and message text. No developer tools are required.

The code has no globally enabled conversation types or persistent compatibility flags. A confirmed controlled test permits further selections for that operation only while the same runtime conversation binding is valid. Offline regression results exercise code paths and do not establish live compatibility. Release, installed accessibility, and broader client compatibility remain open. The prior [safety audit](pre-beta-safety-audit.md) records the publication hold.
