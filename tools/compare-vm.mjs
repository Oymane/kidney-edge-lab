// Compare two measured VirtualBox sessions, e.g. native vs Docker.
// Usage: node tools/compare-vm.mjs results/vm-native-<time> results/vm-docker-<time>
// Every figure is the median over rounds of the per-trial statistic, as in the paper's Table 3.
import { readFileSync } from 'node:fs';

const dirs = process.argv.slice(2);
if (dirs.length !== 2) throw new Error('Give two result directories');
const load = dir => ({ ...JSON.parse(readFileSync(dir + '/summary.json', 'utf8')),
  vm: JSON.parse(readFileSync(dir + '/vm.json', 'utf8')) });
const [a, b] = dirs.map(load);
const median = xs => { const s = xs.filter(Number.isFinite).sort((x, y) => x - y), n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
const f = (x, d = 2) => Number.isFinite(x) ? x.toFixed(d) : '-';
const name = s => s.vm.mode;

console.log(`\n## Startup and footprint (${name(a)} vs ${name(b)})\n`);
console.log(`| Measure | ${name(a)} | ${name(b)} |\n|---|---:|---:|`);
for (const role of ['cloud', 'edge']) {
  const start = s => median(s.vm.startup.filter(x => x.role === role).map(x => x.startupMs));
  const fp = (s, when, key) => s.vm[when].find(x => x.role === role)?.[key];
  console.log(`| ${role}: startup to healthy, median ms (n=${a.vm.startup.filter(x => x.role === role).length}) | ${f(start(a), 0)} | ${f(start(b), 0)} |`);
  for (const [key, label] of [['vmUsedMiB', 'VM memory used, idle MiB'], ['nodeRssMiB', 'service RSS, idle MiB'],
    ['dockerStackRssMiB', 'Docker daemon stack RSS, idle MiB'], ['processes', 'processes in VM, idle']])
    console.log(`| ${role}: ${label} | ${fp(a, 'idle', key)} | ${fp(b, 'idle', key)} |`);
  console.log(`| ${role}: VM memory used after load, MiB | ${fp(a, 'afterLoad', 'vmUsedMiB')} | ${fp(b, 'afterLoad', 'vmUsedMiB')} |`);
  console.log(`| ${role}: image or runtime on disk, MiB | ${fp(a, 'idle', 'nodeInstallMiB')} (Node) | ${fp(b, 'idle', 'imageMiB')} (image) |`);
}

console.log(`\n## Load (${a.rounds} and ${b.rounds} rounds; latency and req/s are medians, CPU is pooled over rounds)\n`);
console.log('| Route | Load | Config | p50 ms | p95 ms | req/s | Cloud process CPU % | Cloud VM CPU % | Edge process CPU % | Edge VM CPU % |');
console.log('|---|---:|---|---:|---:|---:|---:|---:|---:|---:|');
for (const mode of ['direct', 'edge', 'aiDirect', 'aiEdge']) for (const concurrency of [1, 8]) for (const s of [a, b]) {
  const t = s.trials.filter(x => x.mode === mode && x.concurrency === concurrency);
  const m = fn => median(t.map(fn));
  // CPU is pooled: total CPU time over total trial time. A trial lasts ~0.1-0.3 s and /proc/stat
  // counts in 10 ms jiffies, so a per-trial percentage is too coarse to take a median of.
  const sum = fn => t.reduce((acc, x) => acc + (fn(x) ?? NaN), 0);
  const pooled = fn => sum(fn) / sum(x => x.elapsed) * 100;
  const via = mode === 'edge' || mode === 'aiEdge';
  console.log(`| ${mode} | ${concurrency} | ${name(s)} | ${f(m(x => x.p50))} | ${f(m(x => x.p95))} | ${f(m(x => x.rps), 0)} | ` +
    `${f(pooled(x => x.services.cloud?.cpuMs), 1)} | ${f(pooled(x => x.vms?.cloud.cpuMs), 1)} | ` +
    `${via ? f(pooled(x => x.services.edge?.cpuMs), 1) : '-'} | ${f(pooled(x => x.vms?.edge.cpuMs), 1)} |`);
}
console.log('\nProcess CPU comes from the service /metrics (Node only). VM CPU is all busy time in the guest, ' +
  'from /proc/stat, minus the measured cost of the SSH sample. Both are total CPU time over total trial time ' +
  '(resolution 10 ms per trial). 100% is one full core.');
