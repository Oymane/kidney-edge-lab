// Access-control and TLS probes against the running lab (after `npm run lab:up`).
// Run from the repo root: node tools/access-probe.mjs. Prints route names, never token values.
import { request } from 'node:https';
import { request as httpRequest } from 'node:http';
import { readFileSync } from 'node:fs';

const ca = readFileSync('.runtime/trust.pem');
const client = JSON.parse(readFileSync('.runtime/client.json'));
const edgeCfg = JSON.parse(readFileSync('.runtime/edge/config.json'));
const cloudCfg = JSON.parse(readFileSync('.runtime/cloud/config.json'));
const record = JSON.parse(JSON.stringify((await import(process.cwd() + '/src/data.mjs')).loadCases()[0]));
const port = { cloud: 9443, edge: 9444 };

function call(role, path, { token, method = 'POST', body = record, type = 'application/json', tls = {} } = {}) {
  return new Promise(resolve => {
    const data = typeof body === 'string' ? body : JSON.stringify(body);
    const headers = { 'Content-Type': type };
    if (token) headers.Authorization = 'Bearer ' + token;
    const req = request({ host: '127.0.0.1', port: port[role], path, method, ca, headers, ...tls }, res => {
      res.resume(); res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', e => resolve('ERR ' + (e.code || e.message)));
    if (method === 'POST') req.write(data);
    req.end();
  });
}

const results = [];
async function expect(name, got, want) {
  const g = await got;
  const ok = want instanceof RegExp ? want.test(String(g)) : g === want;
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + ' -> ' + g);
}

// Token matrix facts (no token values printed)
console.log('cloud routes:', Object.keys(cloudCfg.tokens).join(' '));
console.log('edge routes:', Object.keys(edgeCfg.tokens).join(' '), '| edge upstream:', Object.keys(edgeCfg.upstream).join(' '));
console.log('client cloud routes:', Object.keys(client.cloud).join(' '), '| client edge routes:', Object.keys(client.edge).join(' '));
const all = [...Object.values(cloudCfg.tokens), ...Object.values(edgeCfg.tokens)];
console.log('all tokens distinct:', new Set(all).size === all.length);

await expect('no Authorization header on cloud /record', call('cloud', '/record'), 401);
await expect('edge-side /record token on cloud /record', call('cloud', '/record', { token: client.edge['/record'] }), 401);
await expect('edge upstream /flags token on cloud /record (full record)', call('cloud', '/record', { token: edgeCfg.upstream['/flags'] }), 401);
await expect('edge upstream /six token on cloud /predict (full record)', call('cloud', '/predict', { token: edgeCfg.upstream['/six'] }), 401);
await expect('cloud /record token reused on cloud /predict', call('cloud', '/predict', { token: client.cloud['/record'] }), 401);
await expect('client direct token on cloud /flags', call('cloud', '/flags', { token: client.cloud['/record'] }), 401);
await expect('edge metrics token on cloud /metrics', call('cloud', '/metrics', { method: 'GET', token: client.edge['/metrics'] }), 401);
await expect('unknown route', call('cloud', '/admin', { token: client.cloud['/record'] }), 404);
await expect('GET on /record with valid token', call('cloud', '/record', { method: 'GET', token: client.cloud['/record'] }), 405);
await expect('wrong content type', call('cloud', '/record', { token: client.cloud['/record'], type: 'text/plain' }), 415);
await expect('oversized body (8 KB)', call('cloud', '/record', { token: client.cloud['/record'], body: '{"a":"' + 'x'.repeat(8192) + '"}' }), /^(400|413|ERR)/);
await expect('malformed JSON', call('cloud', '/record', { token: client.cloud['/record'], body: '{bad' }), 400);
await expect('unauthenticated /health (role only)', call('cloud', '/health', { method: 'GET' }), 200);
await expect('TLS 1.1 handshake refused', call('cloud', '/health', { method: 'GET', tls: { maxVersion: 'TLSv1.1', minVersion: 'TLSv1' } }), /^ERR/);
await expect('TLS 1.3 handshake accepted', call('cloud', '/health', { method: 'GET', tls: { minVersion: 'TLSv1.3' } }), 200);
await expect('untrusted CA rejected by client', call('cloud', '/health', { method: 'GET', tls: { ca: undefined } }), /^ERR/);
await expect('plain HTTP to TLS port fails', new Promise(r => {
  const q = httpRequest({ host: '127.0.0.1', port: 9443, path: '/health' }, res => { res.resume(); r(res.statusCode); });
  q.on('error', e => r('ERR ' + e.code)); q.end();
}), /^(ERR|400)/);
await expect('valid direct /record still works', call('cloud', '/record', { token: client.cloud['/record'] }), 200);
console.log(`${results.filter(Boolean).length}/${results.length} probes as expected`);
