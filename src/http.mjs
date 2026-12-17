import { once } from 'node:events';
import { createServer } from 'node:http';

export async function listen(handler, port = 0) {
  const server = createServer({ requestTimeout: 10000 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      await handler(req, res);
    } catch {
      if (!res.headersSent) res.writeHead(400);
      res.end();
    }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

export async function readBody(req, limit) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > limit) throw new Error('Body too large');
    parts.push(part);
  }
  return Buffer.concat(parts);
}

export async function post({ url, token }, payload) {
  const response = await fetch(url, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload), signal: AbortSignal.timeout(5000), redirect: 'error'
  });
  if (response.status !== 200) throw new Error(`Service HTTP ${response.status}`);
  return response.json();
}
