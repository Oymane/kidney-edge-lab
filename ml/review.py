"""Pair held-out predictions with public labels offline. Requires only Python 3.10+."""
import argparse
import csv
import hashlib
import json
from pathlib import Path

FAMILIES = ("logistic", "xgb")
SETS = ("full", "six")
KEYS = tuple(f"{family}_{size}" for family in FAMILIES for size in SETS)
SIX = ("age", "bp", "htn", "dm", "al", "sg")
CUTOFF = 0.5
ROOT = Path(__file__).resolve().parents[1]


def require(condition, message):
    if not condition:
        raise ValueError(message)


def read_csv(path):
    with path.open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream))


def read_run(folder, data_file, labels):
    info = json.loads((folder / "evidence/training.json").read_text(encoding="utf-8"))
    require(hashlib.sha256(data_file.read_bytes()).hexdigest() == info["inputSha256"], "Input mismatch")
    require(info["seed"] == 42 and set(info["models"]) == set(KEYS), "Unexpected experiment")
    rows = read_csv(folder / "evidence/oof.csv")
    require(len(rows) == len(labels) == 400 and sum(labels) == 250, "Incomplete cohort")
    for i, (row, label) in enumerate(zip(rows, labels), 1):
        require(int(row["public_row"]) == i and int(row["class_index"]) == label,
                f"Label or row mismatch at public row {i}")
        for key in KEYS:
            row[key] = float(row[key])
            require(0 <= row[key] <= 1, f"Invalid {key} score on row {i}")
    for fold in range(6):
        subset = [r for r in rows if not fold or r["fold"] == str(fold)]
        require(len(subset) == (80 if fold else 400) and
                sum(int(r["class_index"]) for r in subset) == (50 if fold else 250),
                f"Bad split for fold {fold}")
        for key in KEYS:
            model = info["models"][key]
            metrics = model["folds"][fold-1] if fold else model["pooled"]
            counts = dict(tn=0, fp=0, fn=0, tp=0)
            for r in subset:
                prediction = r[key] >= CUTOFF
                counts[("t" if prediction == int(r["class_index"]) else "f") +
                       ("p" if prediction else "n")] += 1
            require(all(metrics[k] == v for k, v in counts.items()), f"Inconsistent {key} fold {fold}")
    return info, rows


def paired(rows, family, label):
    groups = dict(bothCorrect=[], newErrors=[], recovered=[], bothWrong=[])
    for r in rows:
        if int(r["class_index"]) != label:
            continue
        full, six = [(r[f"{family}_{s}"] >= CUTOFF) != label for s in SETS]
        key = ("bothWrong" if six else "recovered") if full else ("newErrors" if six else "bothCorrect")
        groups[key].append(int(r["public_row"]))
    groups["bothCorrect"] = len(groups["bothCorrect"])
    return groups


def analyze(data, rows):
    report = {"threshold": CUTOFF, "rows": len(rows), "pairs": {}}
    for family in FAMILIES:
        report["pairs"][family] = {name: paired(rows, family, label)
                                    for label, name in enumerate(("notckd", "ckd"))}
    positives = {i for i,r in enumerate(rows, 1) if r["class_index"] == "1"}
    misses = {f: {i for i in positives if rows[i-1][f + "_six"] < CUTOFF} for f in FAMILIES}
    report["sharedSixMisses"] = sorted(misses["logistic"] & misses["xgb"])

    def profile(ids):
        subset = [data[i-1] for i in sorted(ids)]
        return dict(rows=len(ids),
                    noHtnOrDm=sum(r["htn"] == r["dm"] == "no" for r in subset),
                    zeroAlbuminAndSg102=sum(r["al"] == "0" and r["sg"] == "1.02" for r in subset),
                    missingBothUrineFields=sum(r["al"] == r["sg"] == "NaN" for r in subset),
                    anySixMissing=sum(any(r[k] == "NaN" for k in SIX) for r in subset))
    report["positiveProfiles"] = {
        "xgbSixMisses": profile(misses["xgb"]),
        "xgbSixCorrect": profile(positives - misses["xgb"]),
    }
    return report


def compare(ref, repeat):
    baseline, original = ref
    info, other = repeat
    for key in ("seed", "rounds", "params", "inputSha256"):
        require(info[key] == baseline[key], f"Different training parameter {key}")
    require([r["fold"] for r in original] == [r["fold"] for r in other], "Fold assignments changed")
    result = {k: info[k] for k in ("device", "gpu", "python", "numpy", "sklearn", "xgboost")}
    result["scores"] = {}
    for key in KEYS:
        scores = [(a[key], b[key]) for a,b in zip(original, other)]
        result["scores"][key] = dict(maxAbsDelta=max(abs(a-b) for a,b in scores),
                                     changedClasses=sum((a >= CUTOFF) != (b >= CUTOFF) for a,b in scores))
    result["sameModelMetricsAndShap"] = baseline["models"] == info["models"]
    return result


def review(root=ROOT, repeats=()):
    data_file = root / "data/uci-ckd.csv"
    data = [{k: v.strip() for k,v in r.items()} for r in read_csv(data_file)]
    labels = [{"ckd": 1, "notckd": 0}[r.pop("class")] for r in data]
    original = read_run(root, data_file, labels)
    report = analyze(data, original[1])
    if repeats:
        report["refits"] = []
        for path in repeats:
            comparison = compare(original, read_run(path, data_file, labels))
            comparison["sameServingSnapshots"] = {}
            for size in SETS:
                file = Path("models") / f"{size}.json"
                comparison["sameServingSnapshots"][size] = (
                    json.loads((root / file).read_text(encoding="utf-8")) ==
                    json.loads((path / file).read_text(encoding="utf-8")))
            report["refits"].append(comparison)
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repeat", action="append", default=[], type=Path,
                        help="Fresh output directory from train.py. Can be repeated.")
    parser.add_argument("--save", type=Path, help="Write the review as JSON instead of printing")
    args = parser.parse_args()
    result = review(repeats=args.repeat)
    output = json.dumps(result, indent=2, allow_nan=False) + "\n"
    if args.save:
        args.save.write_text(output, encoding="utf-8", newline="\n")
    else:
        print(output, end="")
