"""Verify ten recorded passes and rebuild the five-configuration tables."""
from pathlib import Path
from statistics import mean
import csv
import json
import sys

repo = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(repo / "deploy/vm"))
from compare import CASES, chart, check, host_stats, save

local = repo / "evidence/local-vm-2026-12-18"
root = repo / "evidence/azure-vm-2026-12-25"
machines, passes, averages = [], [], []
for case in [*CASES, "azure-2-docker"]:
    azure = case.startswith("azure")
    runs = []
    for label in (("pass1", "pass2") if azure else ("forward", "reverse")):
        folder = root / label if azure else local / label / case
        trials = check(folder)
        assert len(trials) == 32
        guests = json.loads((folder / "guests.json").read_text())
        roles = ["edge", "cloud"] if azure else ["vm1", "vm2"][:int(case[0])]
        hosts = []
        for name in roles:
            if azure:
                assert guests["devices"][name]["ticks"] == 100
                assert guests["devices"][name]["cpus"] == 2
            stats = host_stats(guests["idle"][name], guests["loaded"][name])
            assert stats["seconds"] >= sum(t["elapsed"] for t in trials) / 1000
            machines.append(dict(case=case, order=label, vm=name, **stats))
            hosts.append(stats)
        values = {k: (mean if k in ("seconds", "cpu_pct", "steal_pct") else sum)
                  (h[k] for h in hosts) for k in hosts[0]}
        values.update(requests=12800, warmups=1024,
                      timed_rps=12800000/sum(t["elapsed"] for t in trials),
                      network_mib=values["rx_mib"]+values["tx_mib"],
                      ram_above_idle_mib=values["ram_mib"]-values["idle_mib"])
        runs.append(values)
        passes.append(dict(case=case, order=label, **values))
    averages.append(dict(case=case, **{k: mean(r[k] for r in runs) for k in runs[0]}))

with (local / "comparison.csv").open() as stream:
    for original, new in zip(csv.DictReader(stream), averages[:4], strict=True):
        assert original["case"] == new["case"]
        for k in new.keys() - {"case"}:
            assert abs(float(original[k])-new[k]) < 0.000006, k
for name, rows in (("comparison", averages), ("passes", passes), ("machines", machines)):
    save(root / (name + ".csv"), rows)
chart(root, averages)
print("Verified 128,000 timed requests in ten passes.")
