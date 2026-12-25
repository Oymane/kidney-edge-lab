import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:https';
import { readFileSync } from 'node:fs';
import { readBody, post } from '../src/http.mjs';
import { validRecord, analyze, minimize, project, validSix } from '../src/schema.mjs';
import { score } from '../src/inference.mjs';

const role = process.env.ROLE;
const local = role === 'edge';
const file = name => readFileSync((process.env.LAB_CONFIG_DIR || '/run/lab') + '/' + name);
const { tokens, upstream } = JSON.parse(file('config.json'));
const counts = { requests: 0, bytes: 0, failures: 0 };
let peak = process.memoryUsage.rss();

createServer({ cert: file('cert.pem'), key: file('key.pem'), minVersion: 'TLSv1.2', requestTimeout: 10000 },
  async (req, res) => {
    const path = req.url;
    function send(code, body) {
      if (code >= 400) counts.failures++;
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    }
    if (path === '/health' && req.method === 'GET') return send(200, { role });
    if (!Object.hasOwn(tokens, path)) return send(404);
    const presented = Buffer.from(req.headers.authorization ?? '');
    const expected = Buffer.from('Bearer ' + tokens[path]);
    if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) return send(401);
    if (path === '/metrics' && req.method === 'GET') {
      const { user, system } = process.cpuUsage();
      const rss = process.memoryUsage.rss();
      return send(200, { role, ...counts, cpuUs: user + system, rss, peak: Math.max(peak, rss), node: process.version });
    }
    if (path === '/metrics' || req.method !== 'POST') return send(405);
    if (req.headers['content-type'] !== 'application/json') return send(415);
    try {
      const body = await readBody(req, 4096);
      const data = JSON.parse(body);
      if (!(path === '/six' ? validSix(data) : validRecord(data, path === '/flags'))) return send(422);
      const ai = path === '/predict' || path === '/six';
      counts.requests++;
      counts.bytes += body.length;
      if (local) {
        const dest = ai ? '/six' : '/flags';
        try {
          const result = await post({ url: 'https://' + (process.env.LAB_CLOUD_HOST || 'cloud:8443') + dest, token: upstream[dest] },
            ai ? project(data) : minimize(data));
          return send(200, result);
        } catch {
          return send(502);
        }
      }
      const result = ai ? { score: score(data, path === '/six' ? 'six' : 'full') }
        : analyze(path === '/flags' ? data : minimize(data));
      send(200, { ...result, cloudBytes: body.length, cloudFields: Object.keys(data).length,
        rawValuesAllowed: path !== '/flags' });
    } catch {
      send(400);
    } finally {
      peak = Math.max(peak, process.memoryUsage.rss());
    }
  }).listen(Number(process.env.LAB_PORT || 8443), process.env.LAB_BIND || '0.0.0.0',
    () => console.log(role + ' ready on HTTPS'));
