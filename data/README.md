# Public kidney records

L. Rubini, P. Soundarapandian and P. Eswaran (2015). [Chronic Kidney Disease](https://doi.org/10.24432/C5G020). UCI Machine Learning Repository, dataset 336. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The file `uci-ckd.csv` is the unmodified [UCI CSV export](https://archive.ics.uci.edu/static/public/336/data.csv), retrieved 17 December 2026. Use the [UCI variable descriptions](https://archive.ics.uci.edu/dataset/336/chronic+kidney+disease). The CSV uses `wbcc` and `rbcc` for blood cell counts.

SHA-256 is `0eeea8d17f5ad8792d854999d6ddf1602ec4e116616f6ccdfdaef0ba8109e694`. Git preserves the file's original bytes. Run `npm run audit-data` to verify the file and reproduce missingness counts.

## Changes in the workload

- Trim whitespace in memory, including a stray tab in a diabetes entry and tabs in two labels. Retain numeric and categorical values as strings to preserve their source representation. Convert `NaN` to JSON null and to a blank node in the form. A recorded zero is present.
- Keep all 400 rows, including 242 with incomplete predictors. Drop the class label before creating any form or request. Use 1-based row numbers for local selection and held-out evidence, never in the JSON requests.
- Use six fields to audit data availability. These are a project choice, with no claim of clinical sufficiency. Do not interpret the source's single blood pressure field as a systolic/diastolic pair or the urine albumin code as a quantitative ratio.
- For the separate AI task, keep the recorded label in offline training and validation only. The edge model uses age, bp, htn, dm, al and sg. The observations predate this app integration. They have no mobile collection history or longitudinal outcomes in this experiment. Never add personal records or upload the original team attachments.
