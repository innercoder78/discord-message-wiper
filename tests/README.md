# Offline conversation regression suite

Run the suite from the repository root with Python, the Python Playwright package and Chromium already installed. The runner uses `CHROMIUM` when set, then looks for `chromium` on PATH, then tries Playwright’s installed Chromium. Running the suite requires no downloads, account, credentials, extension permissions or build step.

```sh
python tests/run.py
node --check content/content.js
node --check content/evidence.js
node --check tests/fixture.js
node --check tests/regression.js
python -m json.tool manifest.json > /dev/null
git diff --check origin/main
```

The runner exits nonzero on an assertion, unexpected browser request or page error. The browser context is offline with service workers blocked. Playwright fulfills an allowlist of fixture assets from disk and supplies inert HTML for intercepted Discord navigation. No request is forwarded. The production check reads the manifest and its declared popup, then deliberately loads each conversation fixture on three intercepted Discord origins and checks both the document click count and the fixture ledger. The installed manifest has no path to those scripts.

## Fixture contract

`fixture.html` provides the review and run controls. `fixture.js` constructs invented rows, a click ledger and separate in-memory records. Tests can unload DOM nodes while leaving the records intact. Only the fixture handlers and assertions access those records.

The synthetic route lives in the URL fragment. For a one-on-one DM, the selected DM link, header, peer profile, current account and list must agree. For an ordinary server text channel, the selected server link must match the route’s server ID. The selected channel link, header and primary message list must agree on server and channel IDs and positively identify the text-channel kind. The action layer and results area must also carry the same server and channel IDs. This models the [compatibility research](../docs/discord-compatibility-research.md) requirements with invented fields such as `data-kind` and `data-pane`.

Each ordinary row has its own conversation-scoped permalink, user profile and original sent time. Each identified author has an independent ID. Normal mode requires the operator’s ID and the exact row name for deletion, including when the fixture exposes moderation controls. Grouped rows without their own evidence and rows classified as thread starters are ineligible. Reaction chips identify the acting account, emoji, variant and selected state. A repeated key is ambiguous. Availability of these fields in Discord is unknown.

The menu and dialog openers in this fixture only present controls. Each opener identifies a fresh surface through `aria-controls`. The surface must appear in the bound action layer and identify the operation, account, conversation and message. A destructive control has a fresh `aria-details` binding to a possible result. A deletion needs both a target-specific positive receipt in the bound results area and absence of the reviewed row. A reaction needs the same host and chip with an explicit transition to unselected. The controller treats an unverified dispatch as unknown and disables Resume and Skip for that item. A pre-dispatch failure can resume the same phase or skip one item. A refusal after dispatch stays failed.

## Coverage

- The first eight named cases correspond in order to the controlled-browser findings in the [compatibility research](../docs/discord-compatibility-research.md). They assert the corrected behavior.
- Identity and scope cases include colliding display names with moderator controls, a missing operator ID, ambiguous lists, changes to the sender, date or permalink, nested reply previews, grouped rows and unloaded or recycled targets. Same-count substitutions and late-loaded rows cannot enter the reviewed set.
- Message controls are interrupted at the item delay, hover delay, menu wait, dialog wait and outcome wait. The matrix exercises Pause/Resume, Skip, Stop, close, restart, navigation, account switch and list replacement. The manual clock can deliberately deliver a cancelled callback. The reaction path exercises its delay and outcome wait separately.
- Surface and outcome cases include pre-existing, hidden, duplicated, replaced, disabled and wrong-target controls, delayed receipts, explicit refusal, disappearance, unsupported reaction controls, variant reordering, unknown outcomes and failure on the last target.
- One UI test uses the form, both checkboxes, typed confirmation and real timers. The deterministic tests check individual targets, dispatched controls, per-item outcomes and backing records. A same-day range spans the spring DST transition in America/New_York, including both local endpoints and the neighboring excluded milliseconds.
- Server-channel cases cover duplicate nicknames, both moderation-permission states, multiple authors, own reactions on retained rows, same-document server or channel navigation and account changes. Thread panes, search and pins contain copies of eligible rows. The cases exercise grouped rows, attachment-only replies, nested previews, thread starters, competing controls and unverified receipts. The server UI test exercises the selected-channel acknowledgment with real timers.

## Recorded validation

For the server text-channel extension based on `f8206083e5b5c5f597c9d462c8e1b81ef32e2b9b`, **131 checks passed, 0 failed** with Chromium 156.0.8078.79, Playwright 1.62.0 and Python 3.12.14. This includes all 106 original checks, 24 new deterministic server cases and one new server UI check. All four JavaScript syntax checks passed under Node 24.22.3. Manifest JSON validation and the Git whitespace check passed.

The server suite used the manifest-declared popup source and intercepted pages. An unpacked-extension install, other browsers and live Discord were outside this run. The fixture assumes reliable visible evidence for ordinary channel and row kinds, independent author and operator identity, exact reaction state and target-specific action controls and feedback. Their presence, stability and meaning in the real client remain unverified, including across locales and permission configurations.

### Earlier DM validation

On the branch based on `1d279420e0f3ab4da1c49f62feb39b2f39b118aa`, **106 checks passed, 0 failed** with Chromium 156.0.8078.79, Playwright 1.62.0 and Python 3.12.14. All four JavaScript files passed Node 24.22.3 syntax checks. Manifest JSON validation and the Git whitespace check passed.

During harness setup the managed browser blocked direct local-file navigation, and the fixture CSP blocked an evaluation-based wait. The recorded run served local bytes through interception and used a locator wait with the CSP in effect. A separate unpacked-extension smoke test could not open the extension URL (`ERR_BLOCKED_BY_CLIENT`), and loading it via the debugging protocol was unavailable. The manifest-declared popup was tested from its source.

Live Discord behavior, real ownership evidence, confirmation feedback, locale and client variations, real account permissions and policy authorization remain unverified. No live compatibility or destructive test was run. Synthetic success does not establish live Discord compatibility.
