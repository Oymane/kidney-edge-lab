# Research design

## Question

For the same 400 public kidney records, can a local edge service replace the measurements with six availability indicators and still let the cloud identify every missing panel item? What does that change in cloud-bound bytes, response time, CPU time and peak resident memory?

This is a data quality task. For example, a study coordinator may need to count incomplete records without seeing creatinine values. A missing field means the export has no value. It says nothing about whether a test was ordered or what care someone needs.

## Why this design

The UCI export has 24 predictors and a class label. Just 158 records have no missing predictor, so dropping incomplete cases would discard the phenomenon under study. We keep the original missingness. We selected two urine fields and four blood measurements as a fixed, illustrative research panel. In this export each has both missing and present values. See [source and transformations](../data/README.md).

The alternative of comparing a 24-input classifier with a six-input classifier would change both the information and the prediction model. It would require a separate evaluation of classification utility. Here the two routes must deliver the same answer on every example. The objective is narrower than general CKD monitoring.

| Key | Measurement | Missing rows out of 400 |
|---|---|---:|
| sg | Urine specific gravity | 47 |
| al | Urine albumin | 46 |
| bu | Blood urea | 19 |
| sc | Serum creatinine | 17 |
| sod | Sodium | 87 |
| pot | Potassium | 88 |

269 panels are complete. Each of the remaining 131 can contribute to more than one count. The edge removes 18 of 24 keys (75%) and transforms all six retained keys into booleans. No raw measurements reach the cloud in that arm. This metric describes disclosed fields. It does not quantify the risk of reidentification.

## Experimental protocol

1. Run `npm ci`, `npm test` and `npm run audit-data`. Run `npm run benchmark -- 4` on an otherwise quiet machine. Each paired round covers all 400 rows once per arm. A fixed stride of 137 permutes the 400 indices. Rotate the starting index by 23 per round. Alternate direct-first and edge-first rounds.
2. Create fresh Node processes for each arm. Warm each route with the same 30 requests. Run one measured request at a time, using the same HTTP client and JSON serialization. Both routes begin with the same 24-field object. The client checks each answer against the original missing cells, plus the cloud schema and input width. A failed run exits before writing a report. Do not discard failures silently.
3. Count UTF-8 JSON **request body bytes at cloud ingress** before parsing. Sum over the 400 measured requests in each arm. Compute savings as 100 × (1 − edge bytes / direct bytes). This excludes HTTP headers, responses, service control messages, the ODK form download and phone upload. Counting both service hops would change the result.
4. Time each call using a monotonic clock from immediately before JSON serialization through decoding the reply. Include edge processing and its extra HTTP hop. Record median and nearest-rank p95 by trial. Exclude form interaction, validation at the local ODK connector and reporting. Latencies are local client-to-response times.
5. For each service separately, take the change in user plus system CPU time across the measured loop. Divide by elapsed wall time and multiply by 100 to get percent of one logical core. Small differences may be timer noise. Report peak RSS in MiB over the service lifetime, including initialization and warm-up. See [Node process metrics](https://nodejs.org/docs/latest-v22.x/api/process.html#processresourceusage). Never sum process peaks as a simultaneous maximum.
6. Review the per-request CSV alongside the JSON summary. The position column indexes the replay sequence within a trial. The HTML view filters by round. Repeated rounds measure runtime variation on the same records, with no increase in the number of independent patients.

## Limitations and next experiments

- HTTP on one computer represents separate services but lacks a WAN, TLS, radio costs and competing clients. Repeat on isolated hosts with authenticated TLS, stated link conditions and additional loads before drawing deployment conclusions.
- The full-record baseline intentionally sends surplus information. A useful third control would generate the same flags on the phone and bypass the edge. This would test whether a separate edge service is justified when the client is programmable.
- The phone and trusted local connector see the full public record on both paths. A compromised edge can also observe it. Six flags can still disclose patterns, and the public source can be searched for matches. There is no anonymity guarantee.
- The dataset is retrospective. Mobile actions replay existing rows. The results cannot demonstrate clinical benefit, diagnostic accuracy, longitudinal change or real-world user behavior.
- A later ML extension should predefine inputs and compare models using the same stratified folds. Fit imputation and encoders on training folds only. Evaluate classification and explainability independently of the infrastructure benchmark. The six availability flags were chosen for a different task.
