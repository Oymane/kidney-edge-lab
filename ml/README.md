# CKD training and missed-label review

**Hamza Barchan’s assignment.** Check whether the training pipeline reproduces the original results and explain which errors change when the cloud receives six fields. The [public UCI export](../data/README.md) contains a recorded CKD label for each row. It cannot answer whether a person will develop kidney failure later.

## What happened when the edge removed 18 fields?

The [out-of-fold scores](../evidence/oof.csv) let us compare the same 400 rows at a cutoff of 0.50. CKD is positive. Sensitivity uses the 250 positives. Specificity uses the 150 negatives. The [training results](../evidence/training.json) include all five folds and pooled metrics.

| Model | Inputs | ROC AUC | Accuracy | Sensitivity | Specificity | TP | FN | TN | FP |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Logistic regression | 24 | 0.99997 | 99.75% | 99.6% | 100% | 249 | 1 | 150 | 0 |
| Logistic regression | 6 | 0.98757 | 97.25% | 95.6% | 100% | 239 | 11 | 150 | 0 |
| XGBoost | 24 | 0.99939 | 98.50% | 98.8% | 98% | 247 | 3 | 147 | 3 |
| XGBoost | 6 | 0.98763 | 97.75% | 96.4% | 100% | 241 | 9 | 150 | 0 |

TP and TN count correctly classified positive and negative labels. FN means missed positive. FP means false alarm. AUC ranks scores independent of the cutoff.

**A 0.75 percentage point drop in XGBoost accuracy hides six additional missed positives.** Eight previously correct positives became misses. Two mistakes became correct and one remained wrong. All three false alarms disappeared. This explains why the total error count rose by only three.

| Among 250 positive rows | Correct with both | New misses with six | Recovered with six | Missed with both |
|---|---:|---:|---:|---:|
| Logistic regression | 238 | 11 | 1 | 0 |
| XGBoost | 239 | 8 | 2 | 1 |

Both six-input models missed public rows **90, 118, 167, 168, 175, 183, 189, 210 and 225**. Logistic regression also missed 182 and 248. Only 168 was missed by both XGBoost versions. The six-input XGBoost recovered positives 1 and 244 and corrected negative rows 274, 320 and 331. These indices are one-based positions in the public export. They never enter the cloud payload.

### What distinguishes the nine shared misses?

| Observation in the raw inputs | Six-field XGBoost misses | Correct six-field XGBoost positives |
|---|---:|---:|
| Both hypertension and diabetes recorded as no | 9 / 9 | 63 / 241 |
| Albumin code 0 and specific gravity 1.020 | 6 / 9 | 1 / 241 |
| Both urine fields missing | 3 / 9 | 36 / 241 |
| At least one of the six inputs missing | 4 / 9 | 54 / 241 |

These patterns overlap. Five misses had all six inputs present, so imputation alone cannot account for every error. Public row 167, for example, lacked both urine fields. Its held-out XGBoost score changed from 0.976 to 0.053. Row 168 had both values and scored below 0.50 in both versions.

The full XGBoost model gave the largest average absolute SHAP contributions to hemoglobin, specific gravity and serum creatinine. Only specific gravity remained among the six. Mean absolute SHAP measures influence on the fitted model’s raw margin, in either direction. The paired analysis cannot prove which omitted field caused a particular error. Both models were refitted. The observations above were identified after scoring, so they are hypotheses for a new cohort.

**Implication for RQ1.** Six flags preserved the missing-test result exactly. Six measured values cut classification bytes at cloud ingress by 77.7%, with lower sensitivity. Changing classifier alone left nine shared misses. A useful next experiment would predefine a third input set that adds hemoglobin and creatinine and compare sensitivity and transmitted bytes on separate data. Keep the current cutoff and test folds fixed for the published comparison.

## Training checks

- [train.py](train.py) checks the SHA-256 digest, trims whitespace and removes the label before building feature matrices. All 400 rows remain, including 242 with missing predictors. The six values are age, blood pressure, hypertension, diabetes, urine albumin and specific gravity.
- The two algorithms use the same shuffled stratified five-fold split with seed 42. Every fold trains on 320 rows and holds out 50 positives and 30 negatives. Each row receives one held-out score per configuration.
- Binary codes are fixed. Replacement medians are learned from training rows only. Logistic regression uses a training-only standard scaler. XGBoost uses 80 histogram trees of maximum depth 3, learning rate 0.08 and base probability 0.5. Each fit checks the requested device and verifies that SHAP contributions plus the bias sum to the model margin.
- The [refit comparison](../evidence/ml-review.json) used Python 3.12.16 with the pinned ML packages. The RTX 4060 Laptop GPU repeated all 1,600 scores, metrics, mean absolute SHAP values and both exported fold-one models from the original RTX 2060 run. CPU training changed some XGBoost scores by up to 0.07286 for 24 fields and 0.04980 for six. All class decisions matched at 0.50.
- The [service check](../evidence/service-review.txt) separately tested both deployed fold-one models on 80 held-out records each. Repeating these records in a timing trial does not add independent observations. Serving uses CPU inference on the original snapshots, regardless of the training device.

## Reproduce the comparison

From the repository root, use Python 3.12. No ML dependencies are needed to review the saved results.

```powershell
python ml/review.py
python -m unittest ml.test_review
python tools/audit.py
```

For a fresh CPU comparison, install the pinned packages in an isolated environment. The last command compares all four score columns and checks that the original and new folds align.

```powershell
uv venv --python 3.12 .venv
uv pip install --python .venv/Scripts/python.exe -r ml/requirements.txt
$py = '.venv/Scripts/python.exe'
& $py ml/train.py --device cpu --output-dir results/cpu
& $py ml/review.py --repeat results/cpu
```

On a compatible NVIDIA machine, run the following after the CPU commands to reproduce both comparisons.

```powershell
& $py ml/train.py --device cuda --output-dir results/cuda
& $py ml/review.py --repeat results/cuda --repeat results/cpu --save results/ml-review.json
```

The default output directory is `results/refit/`. Each run writes its own `models/` and `evidence/` subdirectories. Reusing a run directory replaces that run. The original serving files stay in the project root. Do not point `--output-dir` at the project root during verification. The offline audit recalculates paired counts from the original scores. Rechecking device-specific differences requires fresh training.

For background see [Misir et al. on the complete-case CKD subset](https://pmc.ncbi.nlm.nih.gov/articles/PMC5497482/), [Kapoor and Narayanan on leakage](https://doi.org/10.1016/j.patter.2023.100804) and [Lundberg and Lee on SHAP](https://proceedings.neurips.cc/paper_files/paper/2017/hash/8a20a8621978632d76c43dfd28b67767-Abstract.html). All numerical comparisons above come from this repository. A single retrospective dataset and one split seed cannot establish clinical performance.
