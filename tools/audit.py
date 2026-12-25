"""Verify published evidence from source and per-request measurements with Python stdlib."""
import csv
import json
import math
import statistics as st
import sys
from pathlib import Path

def load(path):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))

def close(a, b):
    assert math.isclose(a, b, rel_tol=1e-10, abs_tol=1e-10), (a, b)

def audit(run_dir=Path("evidence/docker")):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from ml.review import review
    saved = json.loads(Path("evidence/ml-review.json").read_text(encoding="utf-8"))
    saved.pop("refits")  # Hardware-specific. Verify by running train.py and review.py --repeat.
    if review() != saved:
        raise ValueError("Paired error review disagrees with the held-out scores")
    print("Verified row-level error transitions and missingness counts.")
    data = load("data/uci-ckd.csv")
    labels = [int(r.pop("class").strip() == "ckd") for r in data]
    data = [{k: None if v.strip()=="NaN" else v.strip() for k,v in row.items()} for row in data]
    oof = load("evidence/oof.csv")
    summary = json.loads((run_dir / "summary.json").read_text())
    models = json.loads(Path("evidence/training.json").read_text())["models"]
    assert len(oof) == len(data) == 400
    assert labels == [int(r["class_index"]) for r in oof]
    assert list(range(1,401)) == [int(r["public_row"]) for r in oof]
    hold = [i for i,r in enumerate(oof) if r["fold"]=="1"]
    assert len(hold) == 80
    for key, m in models.items():
        for fold, metrics in enumerate([m["pooled"]] + m["folds"]):
            cases = [(float(r[key]), labels[i]) for i,r in enumerate(oof) if fold==0 or int(r["fold"])==fold]
            positive = [s for s,y in cases if y]
            negative = [s for s,y in cases if not y]
            assert len(positive) == (50 if fold else 250) and len(negative) == (30 if fold else 150)
            auc = sum((a>b)+0.5*(a==b) for a in positive for b in negative)/(len(positive)*len(negative))
            tp = sum(s>=0.5 for s in positive)
            tn = sum(s<0.5 for s in negative)
            fp, fn = len(negative)-tn, len(positive)-tp
            for k,v in dict(auc=auc, accuracy=(tp+tn)/len(cases), precision=tp/(tp+fp),
                       sensitivity=tp/len(positive), specificity=tn/len(negative),
                       f1=2*tp/(2*tp+fp+fn),tp=tp,tn=tn,fp=fp,fn=fn).items():
                close(metrics[k], v)
    rows = load(run_dir / "requests.csv")
    assert len(rows) == 400*len(summary["trials"]) == 3200*summary["rounds"]
    for trial in summary["trials"]:
        mode, round_no = trial["mode"], trial["round"]
        selected = [r for r in rows if int(r["round"])==round_no and int(r["concurrency"])==trial["concurrency"] and r["mode"]==mode]
        assert len(selected)==400
        for i,r in enumerate(selected):
            assert int(r["position"])==i+1
            idx=(i*137+(round_no-1)*23)%400
            record=data[hold[idx%80] if mode.startswith("ai") else idx]
            if mode=="edge":
                record={k:record[k] is not None for k in "sg al bu sc sod pot".split()}
            if mode=="aiEdge":
                record={k:record[k] for k in "age bp htn dm al sg".split()}
            assert len(json.dumps(record,separators=(",",":")).encode())==int(r["cloud_body_bytes"])
        times=sorted(float(r["latency_ms"]) for r in selected)
        close(st.median(times),trial["p50"])
        close(times[379],trial["p95"])
        close(st.mean(times),trial["mean"])
        close(400000/trial["elapsed"],trial["rps"])
        assert sum(int(r["cloud_body_bytes"]) for r in selected)==trial["bytes"]==trial["services"]["cloud"]["bytes"]
        for svc in trial["services"].values():
            close(svc["cpuMs"]*100/trial["elapsed"],svc["cpuPct"])
    print("Verified",len(rows),"requests and all fold and pooled classification metrics.")
    print("Runtime", summary["client"],summary["service"])
    for c in [1,8]:
        for mode in ["direct","edge","aiDirect","aiEdge"]:
            t=[s for s in summary["trials"] if s["mode"]==mode and s["concurrency"]==c]
            avg=[st.median(s[k] for s in t) for k in ["mean","p50","p95","rps"]]
            costs=[st.median(s["services"][role][k] for s in t) for role in t[0]["services"] for k in ["cpuPct","endRssMiB"]]
            print(c,mode,t[0]["bytes"],[round(x,3) for x in avg+costs])
if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Auditing requires assertions. Run without -O.")
    import argparse
    parser = argparse.ArgumentParser(description="Audit a saved benchmark and the published model scores.")
    parser.add_argument("run_dir", type=Path, nargs="?", default=Path("evidence/docker"))
    audit(parser.parse_args().run_dir)
