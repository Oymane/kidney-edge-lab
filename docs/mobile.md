# Run the Android demonstration

Use the existing [ODK Collect app](https://docs.getodk.org/collect-install/) on Android or a clean Android Studio emulator. The app renders four project-specific XForms. Each embeds all 400 label-free UCI examples so you can choose a row offline after downloading. The Node connector implements the [form list](https://docs.getodk.org/openrosa-form-list/) and [submission](https://docs.getodk.org/openrosa-form-submission/) operations used here. It does not require ODK Central or a hosted account.

## Start the services

1. Install Node.js 22.14 or newer and [Android SDK Platform Tools](https://developer.android.com/tools/releases/platform-tools). Install ODK Collect from Google Play or its [official releases](https://github.com/getodk/collect/releases). This demonstration was tested with [v2026.4.1](https://github.com/getodk/collect/releases/tag/v2026.4.1) on an Android 36.1 emulator.
2. In the repository run `npm ci`, `npm run lab:up`, `npm run lab:check` and then `npm run lab:mobile`. This launches two HTTPS containers and an ODK connector listening on the computer's loopback interface. Keep the terminal open. It prints a temporary URL beginning with `http://127.0.0.1:8383/`. Keep the random suffix private and out of screen recordings.
3. Connect one test emulator or authorized USB debugging device. In a second terminal run `adb devices`, followed by `adb reverse tcp:8383 tcp:8383`. With multiple devices, insert `-s SERIAL` after `adb` in each device command. [Reverse port forwarding](https://developer.android.com/develop/ui/views/layout/webapps/access-local-server) lets Collect reach the local connector without exposing the service on Wi-Fi.

## Submit the same record twice

1. In Collect, add a new project. Choose **Manually enter project details**. Enter the full URL printed by the server, including its random suffix. Leave username and password blank. Select **Add**.
2. Choose **Download form**. Select all four kidney forms, then **Get Selected**. If automatic downloads are enabled, look under **Start new form**.
3. Choose **Kidney lab | Direct cloud** and enter **1**. Select **Next**. The review should show sodium and potassium missing. Continue and select **Finalize**. Under **Ready to send**, select that form and tap **Send Selected**. Automatic sending may skip this last step.
4. Repeat with **Kidney lab | Edge filter** and the same number. Read the confirmation and watch the console. It reports the route, missing keys and cloud body length. Try **4** for an example with all six recorded.
5. Repeat with **Kidney lab | AI direct** and **Kidney lab | AI via edge** using public row **2**. It is in validation fold 1. In this run Collect showed research scores 0.978 and 0.965 with 286 and 63 cloud bytes. Classification uses six recorded values on the edge route. The audit uses six flags.
6. Stop the connector with Ctrl+C. Run `adb reverse --remove tcp:8383` to remove the mapping. Remove the temporary project from Collect if you want its cached examples and submitted forms removed from that device. Run `npm run lab:down` to stop the containers. Do not delete any unrelated projects.

## Verified Android result

The two screenshots show successful submissions of row 1. Both returned four present measurements. Cloud ingress was 291 bytes for direct and 65 for edge. The separate [batch experiment](research.md) uses the same JSON services with a controlled client.

<p>
<img src="direct-sent.png" width="38%" alt="ODK confirmed direct submission with 291 bytes at cloud">
<img src="edge-sent.png" width="38%" alt="ODK confirmed edge submission with 65 bytes at cloud">
</p>

## Android and cloud review

On 18 December 2026, we repeated the test with ODK Collect v2026.4.1 on an Android 36.1 emulator. We [selected the four forms](android-2026-12-18/download.png), checked the [downloaded list](android-2026-12-18/forms.png) and [sent all four together](android-2026-12-18/ready-to-send.png). The [upload results](android-2026-12-18/upload-results.png) matched the [connector receipts](../evidence/android-2026-12-18/mobile.txt).

| Public record | Form review | Cloud input | Cloud body | Result in Collect |
|---|---|---|---:|---|
| 1 | [Direct cloud](android-2026-12-18/direct-review.png) | 24 fields | 291 bytes | 4 of 6 tests present |
| 1 | [Edge filter](android-2026-12-18/edge-review.png) | 6 flags | 65 bytes | 4 of 6 tests present |
| 2 | [AI direct](android-2026-12-18/ai-direct-review.png) | 24 fields | 286 bytes | Score of 0.978 |
| 2 | [AI via edge](android-2026-12-18/ai-edge-review.png) | 6 values | 63 bytes | Score of 0.965 |

Both routes identified sodium and potassium as missing from record 1. The byte counts measure the JSON body received by the cloud. Collect rounds the research scores to three decimal places.

The separate [Docker service check](../evidence/android-2026-12-18/service-tests.txt) compared both models with the [Python predictions](../evidence/oof.csv) for the same 80 records in fold 1. Across 160 comparisons, the largest absolute difference was 8.199 × 10⁻⁸.

## Access and data handling

- The URL acts as a per-run access token. Anyone with local access and that URL can fetch these forms and submit matching examples. The app may retain its project configuration and sent forms on Android.
- The connector accepts one XML submission file and verifies all 24 fields against the selected example. It ignores the ODK instance ID and never forwards the row index. No endpoint accepts a patient profile for storage.
- The services require distinct bearer tokens from `.runtime` for each target. The edge worker only receives credentials for the reduced cloud schemas. The cloud rejects requests of the wrong shape. An upstream failure returns an error without a full-record retry.
- The connector prints task results for each submission. It does not persist submissions. Local trial evidence includes request sizes, timings and host specifications. The licensed CSV in the repo is public.
- These are process and application boundaries on a single host. The JSON paths use HTTPS. The phone-to-connector hop is local HTTP over ADB. A user with sufficient host access can read files and process memory. Use only the included public records. Any remote deployment would need separate trust boundaries, TLS and managed credentials.

## If something goes wrong

| Symptom | Check |
|---|---|
| No project or 404 after restarting | Use the new tokenized project URL. Every restart rotates it. |
| Can't connect | Verify the server is running, the correct emulator is online and `adb reverse --list` includes the port. |
| Port in use | In PowerShell set `$env:PORT='8384'` before starting. Use the printed URL and matching reverse command. |
| 422 on upload | Download the forms again and choose an unchanged public example. The connector rejects edited values. |
| 502 during submission | Check the service process. Restart the launcher if necessary and update the project URL. |
| Checksum error | Restore the unchanged CSV from this repository. Editing it in Excel may change bytes or line endings. |
