import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

// Start a new Node process so the local CA bundle is loaded before TLS initialization.
if (!process.env.KIDNEY_LOCAL_TLS) {
  const { status, error } = spawnSync(process.execPath, process.argv.slice(1), {
    env: { ...process.env, KIDNEY_LOCAL_TLS: '1', NODE_EXTRA_CA_CERTS: '.runtime/trust.pem' }, stdio: 'inherit'
  });
  if (error) throw error;
  process.exit(status ?? 1);
}
const creds = JSON.parse(readFileSync('.runtime/client.json'));
export function endpoint(role, path) {
  const host = process.env['LAB_' + role.toUpperCase() + '_IP'] || '127.0.0.1';
  return { url: `https://${host}:${role === 'edge' ? 9444 : 9443}${path}`, token: creds[role][path] };
}
export const lab = {
  direct: endpoint('cloud', '/record'), edge: endpoint('edge', '/record'),
  aiDirect: endpoint('cloud', '/predict'), aiEdge: endpoint('edge', '/predict')
};
export async function metrics(role) {
  const { url, token } = endpoint(role, '/metrics');
  const res = await fetch(url, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error('Metrics unavailable. Check the gateway credentials.');
  return res.json();
}
export const held = readFileSync('evidence/oof.csv', 'utf8').trim().split(/\r?\n/).slice(1)
  .map(line => line.split(',').map(Number)).filter(row => row[1] === 1)
  .map(([id, , , , full, , reduced]) => ({ index: id - 1, aiDirect: full, aiEdge: reduced }));
