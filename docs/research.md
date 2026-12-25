# Research design

The [paper](../submission/Research-paper.pdf) details the two tasks, and the [guide](../submission/Technical-guide.pdf) covers setup and deployment. Data sources and licensing are in the [dataset notes](../data/README.md).

## Trial design

How much information can a trusted edge service keep away from the cloud, and what does the change cost in latency, computing resources and task performance?

| Condition | Cloud receives | What we compare |
|---|---|---|
| Direct completeness | 24 fields | Missing key list against the original nulls |
| Edge completeness | Six flags for sg, al, bu, sc, sod and pot | Same missing key list |
| Direct AI | 24 predictors | Recorded CKD label against a full-input model |
| Edge AI | Age, BP, hypertension, diabetes, urine albumin and specific gravity | Recorded CKD label against a reduced-input model |

The two six-field contracts differ intentionally. The flag task never needs the value itself. The model task retains six values or nulls. No predicted outcome is a clinical diagnosis. Collect replays existing rows and never supplies the target label.

## Infrastructure

Four rounds rotate route order and alternate which concurrency runs first. There are 400 measured requests per trial, 32 warm-ups, and one or eight in-flight requests. Use [the implementation](../deploy/measure.mjs) to reproduce the calculations. The completeness task permutes all 400 rows once. Classification repeats the 80 first-fold holdouts five times. The paired arms use identical order within each round. Every response is checked against the source fields or a held-out model score. The launcher stops on errors or unexpected traffic.

- Count JSON body bytes at cloud ingress. Exclude request headers, replies and the Android form transfer. The edge sees the full row on its inbound hop. Cloud-bound savings and total traffic have different denominators.
- Start the monotonic timer before serialization and stop it after parsing the reply. Calculate per-trial mean, median, nearest-rank p95 and throughput. The explorer defaults to the median of four trial statistics. Tests use Docker Desktop on one host with no injected WAN delay.
- Advance CPU time counters by user plus system microseconds and divide by elapsed wall time. The results express percentages of one core. The services also sample resident memory at trial end and track process high-water observations after requests. Each process spans trials. Avoid interpreting the process maximum as a trial-specific peak.
- Run `python tools/audit.py` to cross-check the published measurements independently. The [earlier pilot](pilot/summary.json) used uncoupled host processes without TLS and had a different memory protocol. Keep these results separate.

## Local deployment comparison

The [follow-up experiment](../evidence/local-vm-2026-12-18/README.md) repeats the workload on one or two local Linux VMs, with and without Docker. It adds guest CPU, memory, virtual disk and network interface counters. The original Docker Desktop table measures process resources and JSON request bodies, so the two datasets have different measurement boundaries.

## AI and explainability

The [paired model review](../ml/README.md) explains how errors move between the 24- and six-input versions. Run `python ml/review.py` for row-level transitions. The [saved comparison](../evidence/ml-review.json) adds two fresh training repeats. The [paper](../submission/Research-paper.pdf) presents the three questions in Section 3, the protocol in Section 4 and the results in Section 5. Section 6 discusses each question. Appendix A contains the Android workflow screenshots.


`ml/train.py` creates five reproducible stratified folds with seed 42. It maps known categories to binary values. Fold training medians replace missing entries in both splits. Standardization for logistic regression is fit only on the training rows. XGBoost uses 80 depth-three trees, a learning rate of 0.08 and CUDA. No tuning or test-fold threshold adjustment is performed.

One held-out score per row supplies the [pooled and fold metrics](../evidence/training.json). CKD is the positive class. The decision threshold is 0.5. Mean absolute SHAP contributions use out-of-fold predictions and raw margins. The two [CPU inference snapshots](../models/) correspond to the first fold. `npm run lab:check` verifies all 160 held-out scores over TLS to within 0.00001.

## Access and storage review

The [review log](../evidence/service-review.txt) comes from a clean export of revision `69efe72` with the accompanying validation and review changes. This review reran the services and form protocol. It used the saved Docker and VM requests for performance analysis. Those timings apply to the original service code.

- **Data in transit.** The connector checks a public example before calling the services over HTTPS. The local ADB hop uses HTTP. Both the connector and the edge can inspect raw inputs. Missingness and six retained measurements may remain identifying.
- **Authorization.** The eight distinct credentials cover three edge and five cloud routes. The edge can call only `/flags` and `/six` upstream. Its two upstream credentials each failed against both full cloud routes. The client also holds the two monitoring credentials. Tokens have no built-in expiry. The health endpoint is public on loopback. Role names alone are returned there.
- **Storage.** Both Compose containers run as the non-root Node user with read-only root filesystems and read-only credential mounts. The application directory in each container contains no CSV and only the cloud has model files. The services process requests in memory. The host keeps the public dataset, experiment files and unencrypted credential files under local filesystem protections. The emulator can retain forms. Disk encryption and automatic deletion remain unverified. Keep `.runtime/` private and use public examples only.
- **Validation.** Both input sets require exact keys. Numeric fields use the dataset’s string representation. Categorical codes, specific gravity and albumin or sugar grades have explicit domains. A null is allowed. Age cannot carry a yes/no value. The edge rejects bad input before forwarding it. These are format checks, with no clinical interpretation.

Run `npm run lab:review` after `npm run lab:up` and `npm run lab:check` on local Compose. It checks live Docker settings, the role mapping and all four form submissions through a temporary loopback connector. It does not drive an emulator. Keep it separate from benchmarking. The optional `node tools/outage.mjs` deliberately stops this lab’s cloud and restores it. The saved outage test returned HTTP 502 for both filtered routes and verified a successful six-field prediction after recovery.

## Boundaries

The full-record baseline deliberately sends surplus information for the audit. A phone-side filter is a useful third control. External networks, other cohorts and simultaneous mobile devices need separate testing. Presence patterns still expose information, and the edge and connector can see raw values. The prototype makes no anonymity or clinical safety claim.
