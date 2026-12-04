# Archived 1.1 Windows Chrome candidate guide

For the experimental live adapter, use the [current unpacked testing instructions](../README.md#install-for-a-controlled-test). The steps below reproduce the historical offline candidate.

Discord Message Wiper 1.1 is an unpacked candidate for controlled testing. It opens a local preview of invented conversations and simulates actions in memory. Live review, automated message deletion and automated reaction removal are disabled. The [pre-beta safety audit](pre-beta-safety-audit.md) records the open installation, accessibility and release gates.

## Build and load the candidate

1. Use a fresh repository checkout on Windows. Open PowerShell at its root with Git and Python 3.9 or later available. Check out the audited revision and build into a new folder beside the checkout.

   ```powershell
   git switch --detach 49a0df4831ec02d17518d35d854554bfa95f0cd2
   py -3 tools\package.py ..\unpacked-preview
   ```

   The generated folder contains `manifest.json`, the MIT license, the popup, the preview and the icons. Select this folder when loading the extension. If the folder already exists, choose another new destination. The [audit inventory](pre-beta-safety-audit.md#package-provenance) lists the 16 expected paths and hashes.

2. In desktop Chrome, use the profile menu to add a fresh local Chrome profile. Continue without an account and leave sync off. Use this profile for every browser step below.
3. Open `chrome://extensions` in the test profile. Turn on **Developer mode**, select **Load unpacked**, and select the generated `unpacked-preview` folder. Expect a card for **Discord Message Wiper**, version **1.1**. If browser or organization policy blocks the load, record the message and end the installed checks in that profile.
4. Open Chrome’s **Extensions** toolbar menu and select **Discord Message Wiper**. You can pin it for repeat testing. The popup should say **Live actions paused**. Select **Open invented conversation preview**. A new tab should open directly on **Choose settings**, with **In-memory dry run · Zero live actions** visible.

## Review the invented conversations

Run the default review for each of the eight choices with the exact name `River`, both actions checked and **Everything currently loaded** selected. The choices are one-on-one DM, group DM, server text channel, announcement channel, public thread, private thread, forum post and voice channel text chat.

Select **Review loaded targets**. Each default example should show two messages and one standalone reaction across the three loaded rows. Check the displayed conversation, action, author identity and original sent time for the individual targets. Open **Exclusions** to see why an item was outside the scope. In normal mode, a second account named `River` stays outside message deletion, and the operator’s own reaction on its retained message can be simulated. **Example with competing histories** and **Example with unknown conversation type** should explain the block and disable review.

Clear **Everything currently loaded** to test dates. Try a missing date and a reversed range. Expect an error and focus on the field to correct. Then use the same local date in both fields, choosing the original sent date of the reaction host from the default review. Check that the scope shows the inclusive range and local time zone and that out-of-range rows appear in **Exclusions**. A range from January 1, 2027 through the same day should show zero targets and offer **View outcome** without typed confirmation. Reaction filtering uses the host message’s original sent date.

## Confirm, run and cancel

- In a default review, select **Continue to confirmation**. **Start simulation** should require both acknowledgments and the exact uppercase phrase `DELETE`. Try the wrong case and leave an acknowledgment unchecked to verify each gate. Going back and editing settings should require fresh confirmation.
- In the **Server text channel** example, **Server / Channel Moderator Mode** starts unchecked. Turn it on and check for the multiple-author warning in settings, review and confirmation. At review, the two `River` accounts should appear with distinct identifiers and counts. Select each intended account individually. **Start simulation** also requires the moderator acknowledgment and the exact phrase `MODERATOR DELETE`. Try leaving each of those two requirements incomplete in turn. Moderator Mode is available only in this invented text channel.
- Allow a normal simulation to finish. The outcome should show three simulated confirmations, individual dispositions and zero live actions. The reviewed total should stay fixed throughout the run.
- Start another run and select **Pause** promptly. The settled count should stop changing and **Resume** should continue from the same item. Pause again and select **Skip** to settle one item as skipped. Select **Stop** while work remains. The outcome should show untouched items as **Unattempted**. The simulation runs quickly, so start another review if it finishes before you can test a control.
- In a separate run, select **Close**. Expect **Offline session closed** and the run controls to disappear. Open the preview again from the popup. In separate runs, navigate the preview tab to `about:blank`, reload it with `Ctrl+R`, and close the tab. Reopen the preview after navigation or closure. Expect fresh settings and cleared consent, with no prior progress or automatic resume.

Use only the supplied examples and, if needed, a blank tab in the test profile. The outcome label should always report zero live actions. The audit describes how the offline regression measures host events, DOM writes, requests and retained run data. The visible outcome alone only checks the label.

## Check keyboard, announcements and layout

- Use `Tab` and `Shift+Tab` to move, `Space` to toggle checkboxes, and `Enter` to activate links and buttons. Check visible focus, logical order, focus on the heading after a stage change, focus on the invalid field after an error, and focus recovery after pause, resume and close.
- Repeat a review and run with a screen reader such as Windows Narrator. Check that controls have meaningful names and that you can hear errors, review status, progress changes and the final outcome. Read the Moderator Mode warning at each of its three stages. Record what the reader actually announces.
- Repeat the popup and preview checks with light and dark appearance preferences. Change the Windows app color mode under **Settings → Personalization → Colors** and let Chrome follow the system appearance. The preview follows the preference and the popup uses a fixed dark palette. Check text, warnings, disabled controls and focus indicators in each appearance.
- In the preview tab, use Chrome’s **Zoom** menu to set native page zoom to **200%**. Check that all stages and controls remain readable and reachable in both themes, including in a narrow window. Check the toolbar popup for readability and record whether Chrome offers native zoom for that popup surface. Record any popup zoom check the browser leaves unavailable.

## Uninstall and report results

1. Open `chrome://extensions` in the test profile. Select **Remove** on **Discord Message Wiper** and confirm. Verify the extension card and toolbar entry disappear. An old preview address should no longer open the preview. Remove the disposable profile when finished.
2. Use **Issues → New issue** in this project’s GitHub repository to report a failure. Give the candidate version and commit, Windows and Chrome versions, profile type, theme, zoom and screen reader if used. Include the invented conversation choice, reproducible steps, expected result and actual result. If blocked, record the check and the redacted policy or error text.
3. Before posting, redact account and conversation identifiers, local paths, profile names, credentials and private browser content. Use invented examples in any screenshots or short logs and crop them to the candidate UI. Leave private conversations and full browser or network logs out of the report.
