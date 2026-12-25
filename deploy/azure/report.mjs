import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const [, , dir, environment] = process.argv;
const { trials, rounds, time, warmup } = JSON.parse(readFileSync(join(dir,'summary.json')));
const rows = readFileSync(join(dir,'requests.csv'),'utf8').trim().split(/\r?\n/).slice(1);
assert.equal(rows.length, rounds * 8 * 400);
assert.equal(trials.length, rounds * 8);
const report = [
  '# Kidney Edge Lab measurements', '',
  environment, '', time, '',
  `${rounds} rounds, ${rows.length} timed requests, ${warmup} warm-ups excluded per trial.`,
  'Each entry is the median across trials of 400 calls. Latency includes the client connection.',
  'Bytes cover cloud request bodies only. CPU time and final resident memory are per Node process.', '',
  '| Clients | Route | Cloud bytes | p50 ms | p95 ms | Calls/s | Cloud CPU ms | Edge CPU ms | Cloud MiB | Edge MiB |',
  '|---:|:---|---:|---:|---:|---:|---:|---:|---:|---:|'
];
for (const c of [1,8]) for (const mode of ['direct','edge','aiDirect','aiEdge']) {
  const set = trials.filter(t=>t.concurrency===c && t.mode===mode);
  assert.equal(set.length, rounds);
  assert.equal(new Set(set.map(t=>t.round)).size, rounds);
  for (const t of set) {
    const selected = rows.filter(r=>r.startsWith(`${t.round},${c},${mode},`));
    assert.equal(selected.length,400);
    assert.equal(selected.reduce((s,r)=>s+Number(r.split(',')[5]),0),t.bytes);
  }
  const median = fn => {
    const a = set.map(fn).sort((x,y)=>x-y);
    if (a[0]===undefined) return '—';
    assert(a.every(Number.isFinite));
    return ((a[Math.floor((rounds-1)/2)]+a[Math.floor(rounds/2)])/2).toFixed(2);
  };
  const values = [c,mode,median(t=>t.bytes),median(t=>t.p50),median(t=>t.p95),median(t=>t.rps)];
  for (const key of ['cpuMs','endRssMiB']) for (const role of ['cloud','edge'])
    values.push(median(t=>t.services[role]?.[key]));
  report.push('| '+values.join(' | ')+' |');
}
writeFileSync(join(dir,'report.md'),report.join('\n')+'\n');
console.log(report.join('\n'));
