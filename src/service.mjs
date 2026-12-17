import { listen, post, readBody } from './http.mjs';
import { validRecord, minimize, analyze } from './schema.mjs';

// Run one service per process so its CPU time and peak memory can be isolated.
process.once('message', async ({ role, tokens, downstream }) => {
  const server = await listen(async (req, res) => {
    const flags = req.url === '/flags';
    const allowed = role === 'cloud' ? ['/record', '/flags'] : ['/record'];
    if (req.method !== 'POST' || !allowed.includes(req.url)) return res.writeHead(404).end();
    if (req.headers.authorization !== `Bearer ${tokens[req.url]}`) return res.writeHead(401).end();
    if (req.headers['content-type'] !== 'application/json') return res.writeHead(415).end();
    const body = await readBody(req, 4096);
    const input = JSON.parse(body);
    if (!validRecord(input, flags)) return res.writeHead(422).end();

    let result;
    if (role === 'edge') {
      try {
        result = await post(downstream, minimize(input));
      } catch {
        // Never fall back to uploading a raw record on failure.
        return res.writeHead(502).end();
      }
    } else {
      result = {
        ...analyze(flags ? input : minimize(input)),
        cloudBytes: body.length, cloudFields: Object.keys(input).length, rawValuesAllowed: !flags
      };
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
  });
  process.on('message', () => {
    const { user, system } = process.cpuUsage();
    process.send({ cpuUs: user + system, maxRSSKiB: process.resourceUsage().maxRSS });
  });
  process.send({ port: server.address().port });
});
process.on('disconnect', () => process.exit(0));
