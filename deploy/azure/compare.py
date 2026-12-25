"""Compare the recorded two-VM Docker deployments using per-trial statistics."""
import csv
import json
from pathlib import Path
from statistics import median


def compare():
    evidence = Path(__file__).resolve().parents[2] / "evidence"
    local = evidence / "local-vm-2026-12-18"
    azure = evidence / "azure-2026-12-25"
    runs = {
        "Local KVM": [local / order / "2-docker" for order in ("forward", "reverse")],
        "Azure": [azure],
    }
    rows = []
    for environment, folders in runs.items():
        trials = []
        for folder in folders:
            result = json.loads((folder / "summary.json").read_text(encoding="utf-8"))
            trials.extend(result["trials"])
        for concurrency in (1, 8):
            for route in ("direct", "edge", "aiDirect", "aiEdge"):
                group = [t for t in trials if t["concurrency"] == concurrency and t["mode"] == route]
                assert len(group) == 4 * len(folders)
                assert all(t["count"] == 400 and t["bytes"] == t["services"]["cloud"]["bytes"]
                           for t in group)
                assert len({t["bytes"] for t in group}) == 1
                row = dict(environment=environment, concurrency=concurrency, route=route,
                           trials=len(group), calls_per_trial=400, cloud_body_bytes=group[0]["bytes"])
                for field, name in (("p50", "p50_ms"), ("p95", "p95_ms"), ("rps", "calls_per_s")):
                    row[name] = round(median(t[field] for t in group), 3)
                for role in ("cloud", "edge"):
                    for field, name in (("cpuMs", "cpu_ms"), ("endRssMiB", "final_rss_mib")):
                        values = [t["services"][role][field] for t in group if role in t["services"]]
                        assert len(values) == (len(group) if role == "cloud" or route in ("edge", "aiEdge") else 0)
                        row[f"{role}_{name}"] = round(median(values), 3) if values else ""
                rows.append(row)
    with (azure / "two-vm-comparison.csv").open("w", encoding="utf-8", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=rows[0], lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


if __name__ == "__main__":
    compare()
