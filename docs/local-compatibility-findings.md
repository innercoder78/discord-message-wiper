# Local compatibility findings

Investigation date **2026-12-03**. Verified baseline `5bb7d70af859d284dd8dbd2e032cdae0f030cce6`. This records stage 2 of the [beta-readiness plan](beta-readiness-plan.md).

**Live compatibility remains unverified.** No authorized browser session was available for passive observation, and the managed environment's network policy omitted the web client. The two priority conversation types passed the offline control. Both remain unavailable for integrated review pending visible evidence. Live automated deletion and reaction removal stay disabled.

## Preflight and environment

- The configured origin's advertised `main` and fetched `origin/main` matched the requested commit. The open PR list was empty. The starting checkout was clean and had no commits ahead of the baseline. The investigation ran in an isolated worktree.
- History shows that the earlier one-on-one safeguards were followed by a server text fixture and the beta-readiness plan. The baseline has no tracked CI workflows. The repository service listed zero workflows and zero runs on `main` in the preflight query.
- The public status pages listed the web client, search, repository Git operations, pull requests and workflow service as operational at preflight. That check establishes reported service health at the time of inspection. The managed network and authorized-session requirements still applied.
- Offline control used headless Chromium 156.0.8078.79 on Linux with a 1280 × 720 desktop viewport, browser locale `en-US`, English fixture labels, a fixed dark review layout and the `America/New_York` time zone. The fixture rendered one primary history and added competing panes in specific cases. Its server permission flag exercised both ordinary and message-management controls. Live browser version, client build, locale, theme, panel layout and permission state were unobserved.

## Compatibility matrix

“Blocked” means passive checks were planned and access was unavailable. “Untested” means the live context was outside the available observation scope. Fixture results below refer to invented surfaces.

| Conversation or surface | Offline control | Live status and evidence needed |
| --- | --- | --- |
| One-on-one DM | Positive review and simulated run. Rejects an explicit group marker, ambiguous scope and missing ownership. | **Blocked.** Identify the selected DM, single peer, current account and unique primary history independently. |
| Ordinary server text channel | Positive review and simulated run. Both fixture permission settings preserve own-only scope. Competing panes are excluded. | **Blocked.** Identify the selected server, ordinary text channel and primary history. Establish row ownership under both permission settings. |
| Group DM | Rejection with an explicit group marker. | **Untested.** Distinguish the group from one-on-one DMs, including renamed groups, roster changes and call UI. |
| Announcement channel | Rejection with an explicit kind marker. | **Untested.** Establish channel kind and distinguish source, published and followed-copy rows. |
| Public thread | Generic thread rejection and exclusion of a competing thread pane and thread starter. | **Untested.** Bind the child history and parent in both full-page and split-pane layouts. Distinguish starter and replies. |
| Private thread | No private-thread case. | **Untested.** Establish child and parent scope, private status and effective access using only a dedicated authorized test surface. |
| Forum post | Rejection with an explicit kind marker. | **Untested.** Distinguish listings, the open post, its starter and its reply list. |
| Voice channel text chat | Rejection with an explicit kind marker. | **Untested.** Identify the open chat pane and its channel independently of call controls, previews and background history. |
| Search, pins, previews and other panes | Fixture copies of matching rows in competing surfaces stay out of scope. A competing primary-list candidate blocks review. | **Untested.** Verify whether the primary history remains uniquely identifiable when copies or a second history are visible. |

Live scope is empty across locales and layouts. The single offline locale and desktop viewport provide no live coverage for another locale, theme, viewport, browser or alternate client layout.

The stage 7 [offline evidence](beta-readiness-plan.md#stage-7-offline-evidence) extends the historical voice-chat rejection case with an invented open pane, positive access evidence and separately scoped text actions. Live voice-chat evidence remains unverified.

## Evidence compared with the fixture

[Evidence module](../content/evidence.js) · [Offline controller](../tests/simulator.js) · [Fixture contract and coverage](../tests/README.md)

| Area | Observed offline behavior | Live evidence gap and adapter requirement |
| --- | --- | --- |
| Conversation kind and active history | A synthetic fragment agrees with selected navigation, header and message list. The server case also requires selected server, pane kind and scoped action and result layers. The DM case corroborates the peer. | Find read-only signals that agree on kind, stable scope and one primary history. A route shape can narrow candidates. A heading, a list label or proximity by itself leaves the binding ambiguous. |
| Stable conversation, author and message identity | Every eligible row has a direct scoped permalink, a row-local author profile and a unique message key. Normal-mode deletion compares independently identified author and operator IDs, followed by the exact display-name filter. The fixture exposes a moderator control on some other-author rows without qualifying them. | Establish the account and exact row author independently through ordinary UI. Verify that stable conversation and row identifiers agree and survive ordinary redisplay. Name equality, avatar similarity and an available Delete control are insufficient. Exclude missing, conflicting or duplicate row identities, even when visible names match. |
| Original sent time and row boundaries | Each eligible row has its own offset-bearing sent instant. Inclusive local-day filtering is tested across a clock change. The controller rechecks the same row and time before simulated dispatch. | Verify original sent time for the exact row, including edited, grouped, reply and attachment-only examples. Check whether abbreviated dates have an unambiguous full date, time and zone. Exclude rows whose only evidence comes from an edit time, date divider, adjacent group header or preview. |
| Grouped messages, replies and attachments | A grouped row with complete row-local evidence and an attachment-only reply with its own binding can qualify. A continuation missing evidence, a nested preview and a thread starter are excluded. | Check what survives when a group head leaves the loaded view. Bind the outer reply or attachment row independently of quoted, forwarded or embedded content. Document omissions per row shape. |
| Own reaction on a retained message | The exact host row, operator, emoji identity, variant, enabled control and explicit pressed state must agree. Duplicate and count-only controls are rejected. The filter uses the host's sent time. | Verify whether each own selected reaction and its variant can be identified on the exact host through visible UI. Counts, order, and appearance alone leave ownership ambiguous. Reaction creation time is unverified and unavailable to this filter. |
| Message-specific controls and confirmation | The fixture requires a fresh opener-to-menu and menu-to-dialog link, a single scoped surface and an outcome binding before dispatch. An affirmative target receipt plus row removal confirms simulated deletion. A reaction needs the same host and control to show an explicit unselected state. Ambiguous outcomes suspend the run. | Passively inspect whether menus and safely visible confirmation surfaces identify the reviewed row and operation. A generic action label, matching excerpt or recent focus leaves that association ambiguous. Outcome transitions remain untested under passive observation. A closed dialog, disappeared row or chip, or generic notice alone leaves the outcome unknown. |
| Navigation, account and permissions | The controller revalidates scope and bound elements, invalidates on navigation or binding loss, and checks for unloaded, replaced or recycled targets. Static fixture settings show that moderation controls cannot establish ownership. | Verify loss or change of active conversation, pane, operator or effective permission in the authorized layout. Establish which visible change invalidates a binding. Require a new review on scope loss, account switches or binding replacement, including a return to the same route. |

## Required adapter changes

1. Implement read-only binding for each verified conversation type using corroborating UI signals. Tie each binding to the current document, operator, selected scope and unique primary pane. Separate history from search, pins, thread side panes and previews. Report unsupported scope when the binding is ambiguous.
2. Normalize stable identifiers as opaque strings and keep the reviewed plan as immutable values. Keep node references in short-lived bindings. Record exclusions for incomplete rows and ambiguous reaction ownership. Require a fresh review after binding invalidation, and leave newly loaded, replaced or recycled rows out of an existing plan.
3. Resolve original sent instants for each eligible row and retain the reviewed local time zone and inclusive boundaries. Require independent author and operator identity for own messages. For own reactions, require a unique operator-selected emoji and variant on a retained row.
4. Keep review and simulation separate from fixture dispatch. Treat real menu, confirmation and outcome linkage as open evidence requirements. Keep destructive transitions in fixtures. Where effective permissions cannot be established, leave the affected capability unavailable.

## Validation and remaining work

- `python tests/run.py` passed **131 checks with 0 failures**. This includes both form-driven flows, deterministic interruption and outcome cases, the manifest-declared popup check, and zero automated clicks for either fixture kind on three intercepted production-like origins. The browser context was offline, blocked service workers and fulfilled test resources locally.
- All four JavaScript syntax checks, manifest JSON validation and the Git whitespace checks passed. The manifest declares no content scripts, background entry point or web-accessible resources. Its popup is scriptless and reports paused live actions.
- Unrun checks include an unpacked-extension install, live scope and row inspection, live control and outcome checks, actual permission changes, other locales and browsers, alternate layouts, and accessibility testing. The offline run verifies the synthetic contract.
- The minimum next step is one redacted, human-operated observation pass in an expressly authorized invented one-on-one DM and one ordinary server text channel. Record browser version, client build where visible, locale, theme, layout, permission setting and the presence or ambiguity of each signal above. Omit content, raw identifiers, markup and screenshots. Add a second locale or restrict any eventual support claim to the observed locale. Keep affected reviews disabled until the evidence supports them.
