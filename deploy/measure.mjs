import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, release, platform } from 'node:os';
import { lab, held, metrics, vm, runtime } from './client.mjs';
import * as vmstat from './vmstat.mjs';
import { post } from '../src/http.mjs';
import { loadCases } from '../src/data.mjs';
import { keys } from '../src/schema.mjs';
import assert from 'node:assert/strict';

const records = loadCases();
const rounds = Number(process.argv[2] ?? 4);
assert.ok(Number.isInteger(rounds) && rounds >= 1 && rounds <= 20);
const warmup = 32;
const rows = [];
const trials = [];
const snapshot = async () => ({ cloud: await metrics('cloud'), edge: await metrics('edge') });
const now = () => performance.now();
assert.equal(held.length, 80);
// In the VirtualBox lab, also sample each guest as a whole around every trial.
const sshBusy = vm ? { cloud: vmstat.baseline('cloud', runtime), edge: vmstat.baseline('edge', runtime) } : null;
const guests = () => vm ? { cloud: vmstat.sample('cloud', runtime), edge: vmstat.sample('edge', runtime) } : null;

async function trial(mode, round, concurrency) {
  const ai = mode.startsWith('ai');
  const via = mode === 'edge' || mode === 'aiEdge';
  // One pass over all records or five cycles over the fold-one holdout.
  const order = Array.from({length:400}, (_, i) => (137*i + (round-1)*23) % (ai ? held.length : records.length));
  const send = i => post(lab[mode], records[ai ? held[i].index : i]);
  for (let i=0; i<warmup; i++) await send(order[i]);
  const before = await snapshot();
  const guestBefore = guests();
  let next = 0;
  const samples = [];
  const t0 = now();
  async function worker() {
    while (next < order.length) {
      const pos = next++;
      const i = order[pos];
      const start = now();
      const r = await send(i);
      const latency = now() - start;
      assert.equal(r.cloudFields, via ? 6 : 24);
      assert.equal(r.rawValuesAllowed, !(via && !ai));
      if (ai) assert.ok(Math.abs(r.score - held[i][mode]) < 1e-5);
      else assert.deepEqual(r.missing, keys.filter(k => records[i][k] === null));
      samples[pos] = { latency, bytes: r.cloudBytes };
    }
  }
  await Promise.all(Array.from({length:concurrency}, worker));
  const elapsed = now()-t0;
  const guestAfter = guests();
  const after = await snapshot();
  const services = {};
  const bytes = samples.reduce((total,v)=>total+v.bytes,0);
  for (const role of ['edge','cloud']) {
    const a = before[role], b = after[role];
    const calls = b.requests - a.requests;
    assert.equal(calls, role==='edge' && !via ? 0 : 400, 'Unexpected concurrent requests');
    assert.equal(b.failures, a.failures);
    if (role === 'cloud') assert.equal(b.bytes-a.bytes, bytes);
    if (!calls) continue;
    const cpuMs = (b.cpuUs-a.cpuUs)/1000;
    services[role] = { cpuMs, cpuPct: cpuMs/elapsed*100, endRssMiB:b.rss/1048576,
      processHighMiB:b.peak/1048576, bytes:b.bytes-a.bytes };
  }
  samples.forEach(({latency,bytes},i)=>rows.push([round,concurrency,mode,i+1,latency,bytes].join(',')));
  const ms = samples.map(x=>x.latency).sort((a,b)=>a-b);
  const p50 = (ms[199]+ms[200])/2, p95=ms[379];
  const vms = vm ? Object.fromEntries(['cloud','edge'].map(role =>
    [role, vmstat.usage(guestBefore[role], guestAfter[role], sshBusy[role], elapsed)])) : undefined;
  trials.push({round,concurrency,mode,count:ms.length,elapsed,bytes,services,vms,
    mean:ms.reduce((a,b)=>a+b,0)/ms.length,p50,p95,rps:ms.length*1000/elapsed});
  console.log(`${round}  c=${concurrency}  ${mode.padEnd(8)}  ${bytes} B  p50 ${p50.toFixed(2)}  p95 ${p95.toFixed(2)} ms  400 OK`);
}

const meta = { time:new Date().toISOString(), label:process.env.LAB_LABEL ?? 'docker', client:process.version, service:(await metrics('cloud')).node,
  cpu:cpus()[0].model, host:platform()+' '+release(),warmup,rounds,trials };
const modes = Object.keys(lab);
for (let round=1; round<=rounds; round++) {
  for (const concurrency of (round%2 ? [1,8] : [8,1])) {
    for (let i=0; i<modes.length; i++) await trial(modes[(i+round-1)%4],round,concurrency);
  }
}
const dir = process.env.LAB_OUT ?? 'results/'+meta.label+'-'+meta.time.replaceAll(':','-');
mkdirSync(dir, {recursive:true});
writeFileSync(dir+'/summary.json',JSON.stringify(meta,null,2)+'\n');
writeFileSync(dir+'/requests.csv','round,concurrency,mode,position,latency_ms,cloud_body_bytes\n'+rows.join('\n')+'\n');
console.log(dir);
