"""Measure both guests while the benchmark client runs on the edge host."""
import json
from pathlib import Path
import subprocess as sp
import time

client = ["docker", "exec", "kidney-client", "node"]
local = ["python3", "deploy/vm/sample.py", "--azure"]
remote = ["ssh", "-T", "-o", "StrictHostKeyChecking=yes", "-o",
          "UserKnownHostsFile=/root/lab_hosts", "-o", "BatchMode=yes",
          "-i", "/root/transfer", "labuser@10.42.0.4", "sample"]


def window(monitors, action):
    for proc in monitors.values():
        print("start", file=proc.stdin, flush=True)
    for proc in monitors.values():
        if proc.stdout.readline().strip() != "ok":
            raise RuntimeError("Sampler failed to start")
    action()
    for proc in monitors.values():
        print("stop", file=proc.stdin, flush=True)
    return {name: json.loads(proc.stdout.readline()) for name, proc in monitors.items()}


for label in ("pass1", "pass2"):
    folder = Path("results") / label
    folder.mkdir()
    checks = sp.check_output(client + ["deploy/check.mjs"], text=True)
    print(checks, flush=True)
    (folder / "checks.txt").write_text(checks)
    monitors = {}
    metadata = {}
    try:
        for role, command in [("edge", local), ("cloud", remote)]:
            proc = sp.Popen(command, stdin=sp.PIPE, stdout=sp.PIPE, text=True)
            monitors[role] = proc
            metadata[role] = json.loads(proc.stdout.readline())
            if proc.stdout.readline().strip() != "ready":
                raise RuntimeError(f"Failed to prepare {role}")
        sp.run(["sync"], check=True)
        time.sleep(3)
        idle = window(monitors, lambda: time.sleep(5))
        loaded = window(monitors, lambda: sp.run(client + ["deploy/measure.mjs", "4"], check=True))
        (folder / "guests.json").write_text(json.dumps(
            dict(devices=metadata, idle=idle, loaded=loaded), indent=2) + "\n")
    finally:
        for proc in monitors.values():
            proc.stdin.close()
            proc.wait(timeout=10)
    run, = Path("results").glob("docker-*")
    for name in ("summary.json", "requests.csv"):
        (run / name).rename(folder / name)
    run.rmdir()
