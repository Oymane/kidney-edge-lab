// VM-wide CPU and memory, read over SSH from each VirtualBox guest (LAB_TARGET=vm only).
// Unlike /metrics, this includes everything the guest runs: dockerd, containerd, the shim and the proxy.
import { execFileSync } from 'node:child_process';

const command = 'head -1 /proc/stat; grep -E "^(MemTotal|MemAvailable):" /proc/meminfo; nproc';

export function sample(role, runtime) {
  const out = execFileSync('ssh', ['-F', runtime + '/ssh-config', '-o', 'LogLevel=ERROR', role, command],
    { encoding: 'utf8', timeout: 20000 }).trim().split('\n');
  const jiffies = out[0].trim().split(/\s+/).slice(1, 9).map(Number);
  const [user, nice, system, idle, iowait, irq, softirq, steal] = jiffies;
  const kb = line => Number(line.split(/\s+/)[1]);
  return {
    busy: user + nice + system + irq + softirq + steal,
    total: user + nice + system + idle + iowait + irq + softirq + steal,
    usedMiB: (kb(out[1]) - kb(out[2])) / 1024,
    cores: Number(out[3])
  };
}

// Busy jiffies consumed by one SSH sampling round trip with no load, subtracted from each trial.
export function baseline(role, runtime, repeats = 5) {
  const costs = [];
  for (let i = 0; i < repeats; i++) {
    const a = sample(role, runtime), b = sample(role, runtime);
    costs.push(b.busy - a.busy);
  }
  return costs.sort((x, y) => x - y)[Math.floor(repeats / 2)];
}

// USER_HZ is 100 on Linux, so one jiffy is 10 ms of CPU time.
export function usage(before, after, sshBusy, elapsedMs) {
  const cpuMs = Math.max(0, after.busy - before.busy - sshBusy) * 10;
  return { cpuMs, cpuPct: cpuMs / elapsedMs * 100, usedMiB: after.usedMiB, cores: after.cores };
}
