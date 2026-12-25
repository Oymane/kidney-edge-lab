"""Stratified paired experiment. Run from the project root, no input from the network."""
import argparse
import csv
import hashlib
import json
import platform
import subprocess
from pathlib import Path

import numpy as np
import sklearn
import xgboost as xgb
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import confusion_matrix, f1_score, precision_score, roc_auc_score
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import StandardScaler

SEED = 42
SHORT = "age bp htn dm al sg".split()
CODES = {"normal": 0, "abnormal": 1, "notpresent": 0, "present": 1,
         "good": 0, "poor": 1, "no": 0, "yes": 1}
PARAMS = dict(max_depth=3, eta=0.08, objective="binary:logistic", base_score=0.5,
              tree_method="hist", seed=SEED, nthread=4)
ROUNDS = 80


def number(s):
    s = s.strip()
    return CODES[s] if s in CODES else float(s)


def read():
    file = Path("data/uci-ckd.csv")
    sha = hashlib.sha256(file.read_bytes()).hexdigest()
    if sha != "0eeea8d17f5ad8792d854999d6ddf1602ec4e116616f6ccdfdaef0ba8109e694":
        raise ValueError("Unexpected input")
    with file.open(encoding="utf-8") as stream:
        rows = list(csv.DictReader(stream))
    labels = np.array([{"ckd": 1, "notckd": 0}[r.pop("class").strip()] for r in rows])
    assert len(labels) == 400 and labels.sum() == 250
    return rows, labels, sha


def stats(y, scores):
    pred = scores >= .5
    tn, fp, fn, tp = map(int, confusion_matrix(y, pred).ravel())
    return dict(auc=float(roc_auc_score(y, scores)), accuracy=float(np.mean(pred == y)),
                precision=float(precision_score(y, pred)), sensitivity=tp/(tp+fn),
                specificity=tn/(tn+fp), f1=float(f1_score(y, pred)), tn=tn, fp=fp, fn=fn, tp=tp)


def compact(node):
    if "leaf" in node:
        return node["leaf"]
    children = {c["nodeid"]: c for c in node["children"]}
    return [int(node["split"][1:]), node["split_condition"],
            compact(children[node["yes"]]), compact(children[node["no"]])]


def write(file, data, indent=2):
    Path(file).write_text(json.dumps(data, indent=indent, allow_nan=False) + "\n", encoding="utf-8", newline="\n")


def run(device, output_dir):
    rows, y, sha = read()
    out = output_dir / "evidence"
    snapshots = output_dir / "models"
    out.mkdir(exist_ok=True, parents=True)
    snapshots.mkdir(exist_ok=True, parents=True)
    gpu = subprocess.check_output(["nvidia-smi", "--query-gpu=name,driver_version",
                                   "--format=csv,noheader", "-i", "0"], text=True).strip() if device == "cuda" else None
    result = dict(seed=SEED, params=PARAMS, rounds=ROUNDS, inputSha256=sha,
                  python=platform.python_version(), numpy=np.__version__, sklearn=sklearn.__version__,
                  xgboost=xgb.__version__, gpu=gpu, device=device, models={})
    splits = list(StratifiedKFold(5, shuffle=True, random_state=SEED).split(rows, y))
    scores = {}
    fold_no = np.zeros(len(rows), dtype=int)
    for label, fields in [("full", list(rows[0])), ("six", SHORT)]:
        matrix = np.array([[number(row[f]) for f in fields] for row in rows], dtype=np.float32)
        hold = np.zeros_like(matrix)
        predictions = {m: np.full(len(rows), np.nan) for m in ["logistic", "xgb"]}
        fold_metrics = {m: [] for m in predictions}
        for fold, (train, test) in enumerate(splits, 1):
            fold_no[test] = fold
            medians = np.nanmedian(matrix[train], axis=0)
            values = np.where(np.isnan(matrix), medians, matrix)
            scaler = StandardScaler().fit(values[train])
            baseline = LogisticRegression(max_iter=2000).fit(scaler.transform(values[train]), y[train])
            predictions["logistic"][test] = baseline.predict_proba(scaler.transform(values[test]))[:, 1]
            data = xgb.DMatrix(values[train], label=y[train])
            val = xgb.DMatrix(values[test])
            model = xgb.train({**PARAMS, "device": device}, data, num_boost_round=ROUNDS)
            actual = json.loads(model.save_config())["learner"]["generic_param"]["device"]
            if not actual.startswith(device):
                raise RuntimeError("Unexpected training device: " + actual)
            predictions["xgb"][test] = model.predict(val)
            contributions = model.predict(val, pred_contribs=True)
            np.testing.assert_allclose(contributions.sum(axis=1), model.predict(val, output_margin=True), atol=2e-5)
            hold[test] = contributions[:, :-1]
            for kind, pred in predictions.items():
                fold_metrics[kind].append(stats(y[test], pred[test]))
            print(f"{label:4}  fold {fold}  {actual}  train {len(train)}  test {len(test)}  "
                  f"AUC {fold_metrics['xgb'][-1]['auc']:.4f}", flush=True)
            if fold == 1:
                # Fixed demo model, never selected on performance. JS consumes numeric tree splits.
                write(snapshots / f"{label}.json", dict(fields=fields, medians=medians.tolist(), codes=CODES,
                      trees=[compact(json.loads(t)) for t in model.get_dump(dump_format="json")]), None)
        for kind, pred in predictions.items():
            key = f"{kind}_{label}"
            metrics = stats(y, pred)
            result["models"][key] = dict(pooled=metrics, folds=fold_metrics[kind])
            scores[key] = pred
            print(key, {k: round(v, 4) for k, v in metrics.items()})
        importance = dict(zip(fields, np.abs(hold).mean(axis=0).tolist()))
        result["models"][f"xgb_{label}"]["meanAbsShap"] = dict(sorted(importance.items(), key=lambda p: -p[1]))
    with (out/"oof.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["public_row", "fold", "class_index", *scores])
        writer.writerows(zip(range(1, len(rows)+1), fold_no, y, *scores.values()))
    write(out/"training.json", result)
    print("Verified devices and SHAP additivity. Saved fold 1 inference artifacts.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--device", choices=["cuda", "cpu"], default="cuda")
    parser.add_argument("--output-dir", type=Path, default=Path("results/refit"),
                        help="Parent of models/ and evidence/. Use . only to replace published files.")
    args = parser.parse_args()
    run(args.device, args.output_dir)
