// Local Compose only. Validate access boundaries without printing credentials or form URLs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { lab, endpoint, metrics, held } from './client.mjs';
import { loadCases } from '../src/data.mjs';
import { fields, project, minimize } from '../src/schema.mjs';
import { post } from '../src/http.mjs';
import { serveCollect } from '../src/collect.mjs';

assert.ok(!process.env.LAB_CLOUD_IP && !process.env.LAB_EDGE_IP, 'Use the local Compose project');
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
const config = name => JSON.parse(readFileSync('.runtime/' + name + '.json', 'utf8'));
const records = loadCases();
const edge = config('edge/config');
const cloud = config('cloud/config');
const client = config('client');

console.log('Node', process.version, 'Docker', docker('version', '--format', '{{.Server.Version}}'));
for (const role of ['cloud', 'edge']) {
  const id = docker('compose', 'ps', '-q', role);
  assert.ok(id, 'Start the Compose project first');
  const [container] = JSON.parse(docker('inspect', id));
  const host = container.HostConfig;
  assert.equal(container.Config.User, 'node');
  assert.equal(host.ReadonlyRootfs, true);
  assert.ok(host.CapDrop.includes('ALL'));
  assert.ok(host.SecurityOpt.includes('no-new-privileges:true'));
  assert.ok(container.Mounts.some(m => m.Destination === '/run/lab' && !m.RW));
  assert.ok(container.Mounts.every(m => !m.RW));
  assert.ok(host.PortBindings['8443/tcp'].every(b => b.HostIp === '127.0.0.1'));
  assert.equal(docker('exec', id, 'find', '/lab', '-name', '*.csv'), '');
  const files = docker('exec', id, 'ls', '-1', '/lab').split(/\r?\n/);
  assert.equal(files.includes('models'), role === 'cloud');
  assert.equal((await metrics(role)).role, role);
  console.log('PASS', role, 'non-root, read-only root and mounts, loopback, no CSV under /lab, model placement');
}
const routes = ['/metrics', '/predict', '/record'];
assert.deepEqual(Object.keys(edge.upstream).sort(), ['/flags', '/six']);
assert.deepEqual(Object.keys(edge.tokens).sort(), routes);
assert.deepEqual(Object.keys(cloud.tokens).sort(), ['/flags', ...routes, '/six']);
const issued = [...Object.values(edge.tokens), ...Object.values(cloud.tokens)];
assert.ok(issued.every(t => /^[a-f0-9]{64}$/.test(t)) && new Set(issued).size === 8);
for (const [role, server] of [['edge', edge], ['cloud', cloud]]) {
  assert.deepEqual(Object.keys(client[role]).sort(), routes);
  for (const path of routes) assert.ok(client[role][path] === server.tokens[path]);
}
for (const path of ['/flags', '/six']) {
  const token = edge.upstream[path];
  assert.ok(token === cloud.tokens[path]);
  for (const full of ['/record', '/predict']) {
    await assert.rejects(post({ ...endpoint('cloud', full), token }, records[0]), /HTTP 401/);
  }
  const reduced = { ...endpoint('cloud', path), token };
  const data = path === '/six' ? project(records[0]) : minimize(records[0]);
  await assert.rejects(post(reduced, { ...data, class: 'ckd' }), /HTTP 422/);
  await assert.rejects(post(reduced, { ...data, age: 'yes' }), /HTTP 422/);
}
console.log('PASS eight distinct credentials, restricted edge routes and reduced input checks');

// Submit through a short-lived connector. This tests the protocol without driving an emulator.
const receipts = [];
const { server, url } = await serveCollect(lab, 0, result => receipts.push(result));
try {
  const directory = await (await fetch(url + '/formList')).text();
  for (const mode of ['direct', 'edge', 'aiDirect', 'aiEdge']) {
    const ai = mode.startsWith('ai');
    const number = ai ? 2 : 1;
    const record = records[number - 1];
    assert.ok(directory.includes('kidney_' + mode));
    const xml = '<data id="kidney_' + mode + '" version="1"><sample>' + number + '</sample>'
      + fields.map(k => '<' + k + '>' + (record[k] ?? '') + '</' + k + '>').join('')
      + '<review/><meta><instanceID>uuid:lab-review</instanceID></meta></data>';
    const body = new FormData();
    body.set('xml_submission_file', new Blob([xml], { type: 'text/xml' }), 'sample.xml');
    const reply = await fetch(url + '/submission', { method: 'POST', body });
    assert.equal(reply.status, 201);
    await reply.text();
    const r = receipts.at(-1);
    assert.equal(r.mode, mode);
    assert.equal(r.cloudBytes, { direct: 291, edge: 65, aiDirect: 286, aiEdge: 63 }[mode]);
    if (ai) assert.ok(Math.abs(r.score - held.find(row => row.index === number - 1)[mode]) < 1e-5);
    else assert.deepEqual(r.missing, ['sod', 'pot']);
    console.log('PASS connector', mode, r.cloudBytes, 'cloud bytes');
  }
} finally {
  server.close();
}
