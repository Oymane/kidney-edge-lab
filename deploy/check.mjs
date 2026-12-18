import assert from 'node:assert/strict';
import { lab, held, metrics, endpoint, runtime } from './client.mjs';
import { post } from '../src/http.mjs';
import { loadCases } from '../src/data.mjs';
import { minimize } from '../src/schema.mjs';
import { readFileSync } from 'node:fs';

const records = loadCases();
assert.equal(held.length, 80);
for (const role of ['cloud', 'edge']) {
  assert.equal((await metrics(role)).role, role);
  await assert.rejects(post({ ...endpoint(role, '/record'), token: 'wrong' }, records[0]), /401/);
  await assert.rejects(post(endpoint(role, '/record'), { ...records[0], id: 'extra' }), /422/);
  await assert.rejects(post(endpoint(role, '/predict'), { ...records[0], class: 'ckd' }), /422/);
}
const app = JSON.parse(readFileSync(runtime + '/edge/config.json'));
for (const path of ['/flags', '/six']) {
  await assert.rejects(post({ ...endpoint('cloud', path), token: lab.direct.token }, records[0]), /401/);
  await assert.rejects(post({ ...endpoint('cloud', path), token: app.upstream[path] }, records[0]), /422/);
}
await assert.rejects(post(lab.edge, minimize(records[0])), /422/);
console.log('PASS  Unauthorized calls, labels, extra keys and wrong input types rejected');
for (const mode of ['direct', 'edge']) {
  const r = await post(lab[mode], records[0]);
  assert.deepEqual(r.missing, ['sod', 'pot']);
  assert.equal(r.cloudFields, mode === 'direct' ? 24 : 6);
  console.log('PASS ', mode, r.cloudBytes, 'bytes, 4/6 fields present');
}
for (const mode of ['aiDirect', 'aiEdge']) {
  let diff = 0;
  for (const row of held) {
    const result = await post(lab[mode], records[row.index]);
    assert.equal(result.cloudFields, mode === 'aiDirect' ? 24 : 6);
    diff = Math.max(diff, Math.abs(result.score - row[mode]));
  }
  assert.ok(diff < 1e-5, 'Model export mismatch ' + diff);
  console.log('PASS ', mode, '80 held-out scores, maximum error', diff.toExponential(3));
}
