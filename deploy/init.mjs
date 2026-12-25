import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { isIPv4 } from 'node:net';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = '.runtime';
if (existsSync(dir + '/client.json')) {
  console.log('Existing lab credentials retained.');
  process.exit(0);
}
mkdirSync(dir, { recursive: true, mode: 0o700 });
const token = () => randomBytes(32).toString('hex');
const shared = { '/flags': token(), '/six': token() };
const cloud = { ...shared, '/record': token(), '/predict': token(), '/metrics': token() };
const edge = { '/record': token(), '/predict': token(), '/metrics': token() };
for (const role of ['edge', 'cloud']) {
  const name = dir + '/' + role;
  const ip = process.env['LAB_' + role.toUpperCase() + '_IP'];
  if (ip && !isIPv4(ip)) throw new Error('Expected a service IPv4 address');
  mkdirSync(name, { recursive: true, mode: 0o700 });
  execFileSync('openssl', ['req', '-config', 'deploy/openssl.cnf', '-x509', '-newkey', 'rsa:2048', '-sha256', '-nodes',
    '-keyout', name + '/key.pem', '-out', name + '/cert.pem', '-days', '90',
    '-subj', '/CN=' + role, '-addext', 'subjectAltName=DNS:' + role + ',IP:127.0.0.1' + (ip ? ',IP:' + ip : '')],
  { stdio: ['ignore', 'ignore', 'pipe'] });
  const config = role === 'cloud' ? { tokens: cloud } : { tokens: edge, upstream: shared };
  writeFileSync(name + '/config.json', JSON.stringify(config), { mode: 0o600 });
}
const cert = role => readFileSync(dir + '/' + role + '/cert.pem', 'utf8');
writeFileSync(dir + '/edge/cloud.pem', cert('cloud'));
writeFileSync(dir + '/trust.pem', cert('cloud') + '\n' + cert('edge'));
const { '/flags': flags, '/six': six, ...clientCloud } = cloud;
writeFileSync(dir + '/client.json', JSON.stringify({ cloud: clientCloud, edge }), { mode: 0o600 });
console.log('Created local TLS and role credentials under .runtime. Keep this directory private.');
