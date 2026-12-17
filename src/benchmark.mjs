import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, platform, arch, release } from 'node:os';
import { loadCases, sha256 } from './data.mjs';
import { keys } from './schema.mjs';
import { startLab } from './lab.mjs';
import { post } from './http.mjs';
import { render } from './report.mjs';

const records = loadCases();
const rounds = Number(process.argv[2] ?? 2);
if (!Number.isInteger(rounds) || rounds < 1 || rounds > 50) throw new Error('Choose 1 to 50 rounds');
const warmup = 30;
const measurements = [];
const trials = [];
const now = () => performance.now();
const pct = (samples, p) => samples[Math.ceil(samples.length * p) - 1];
const sum = values => values.reduce((total, value) => total + value, 0);

async function snapshot(lab) {
  const stats = {};
  for (const [name, service] of Object.entries(lab.services)) stats[name] = await service.stats();
  return stats;
}

async function run(mode, round, order) {
  const lab = await startLab(mode === 'edge');
  const samples = [];
  try {
    for (let i = 0; i < warmup; i++) await post(lab[mode], records[i]);
    const before = await snapshot(lab);
    const start = now();
    for (const index of order) {
      const record = records[index];
      const t0 = now();
      const result = await post(lab[mode], record);
      const ms = now() - t0;
      const missing = keys.filter(key => record[key] === null);
      if (missing.join() !== result.missing.join() || result.available !== keys.length - missing.length
        || result.rawValuesAllowed !== (mode === 'direct') || result.cloudFields !== (mode === 'direct' ? 24 : 6)) {
        throw new Error(`Unexpected cloud result in ${mode}`);
      }
      samples.push({ round, mode, position: samples.length + 1, ms, bytes: result.cloudBytes });
    }
    const wallMs = now() - start;
    const after = await snapshot(lab);
    const services = {};
    for (const name of Object.keys(after)) {
      const cpuMs = (after[name].cpuUs - before[name].cpuUs) / 1000;
      services[name] = { cpuMs, cpuPercentOfOneCore: cpuMs / wallMs * 100, peakMiB: after[name].maxRSSKiB / 1024 };
    }
    measurements.push(...samples);
    const times = samples.map(s => s.ms).sort((a, b) => a - b);
    const trial = {
      round, mode, requests: samples.length, bytes: sum(samples.map(s => s.bytes)),
      medianMs: (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2, p95Ms: pct(times, 0.95), wallMs, services
    };
    trials.push(trial);
    console.log(`${round} ${mode}: ${trial.requests} matched, ${trial.bytes} bytes, p95 ${trial.p95Ms.toFixed(3)} ms`);
  } finally {
    lab.close();
  }
}

for (let round = 1; round <= rounds; round++) {
  // A coprime stride permutes all 400 indices, mixing the class-sorted source.
  const order = records.map((_, i) => (i * 137 + (round - 1) * 23) % records.length);
  for (const mode of round % 2 ? ['direct', 'edge'] : ['edge', 'direct']) await run(mode, round, order);
}

const result = {
  generated: new Date().toISOString(), node: process.version, os: `${platform()} ${release()} ${arch()}`,
  cpu: cpus()[0]?.model, logicalCpus: cpus().length, sha256, warmup, concurrency: 1, trials
};
const folder = 'results/' + result.generated.replaceAll(':', '-');
mkdirSync(folder, { recursive: true });
writeFileSync(`${folder}/summary.json`, JSON.stringify(result, null, 2) + '\n');
writeFileSync(`${folder}/requests.csv`, 'round,mode,position,latency_ms,cloud_body_bytes\n'
  + measurements.map(s => [s.round, s.mode, s.position, s.ms, s.bytes].join(',')).join('\n') + '\n');
writeFileSync(`${folder}/report.html`, render(result, records));
console.log(`Open ${folder}/report.html`);
