// Explicit opt-in. Interrupts the lab cloud and restores it in a finally block.
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import assert from 'node:assert/strict';
import { lab, metrics } from '../deploy/client.mjs';
import { loadCases } from '../src/data.mjs';
import { post } from '../src/http.mjs';

const compose = (...args) => promisify(execFile)('docker', ['compose', ...args]);
const row = loadCases()[1];
await metrics('edge');
await metrics('cloud');
try {
  await compose('stop', 'cloud');
  for (const route of ['edge', 'aiEdge']) {
    await assert.rejects(post(lab[route], row), /Service HTTP 502/);
    console.log('PASS', route, 'returned 502 with unavailable cloud');
  }
} finally {
  await compose('up', '-d', '--wait', 'cloud');
}
assert.equal((await post(lab.aiEdge, row)).cloudFields, 6);
console.log('PASS cloud restored and edge returned six input fields');
