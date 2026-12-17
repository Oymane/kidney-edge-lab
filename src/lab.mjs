import { randomBytes } from 'node:crypto';
import { fork } from 'node:child_process';
import { once } from 'node:events';

export const secret = () => randomBytes(18).toString('hex');

async function worker(role, tokens, downstream) {
  const child = fork(new URL('./service.mjs', import.meta.url), [], { execArgv: [] });
  async function request(message) {
    if (!child.connected) throw new Error(`${role} stopped`);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const reply = once(child, 'message', { signal: controller.signal });
      child.send(message);
      return (await reply)[0];
    } finally {
      clearTimeout(timeout);
    }
  }
  const stop = () => child.kill();
  try {
    const { port } = await request({ role, tokens, downstream });
    const endpoint = path => ({ url: `http://127.0.0.1:${port}${path}`, token: tokens[path] });
    return { endpoint, stats: () => request('stats'), stop };
  } catch (error) {
    stop();
    throw error;
  }
}

export async function startLab(withEdge = true) {
  const cloud = await worker('cloud', { '/record': secret(), '/flags': secret() });
  let edge;
  try {
    if (withEdge) edge = await worker('edge', { '/record': secret() }, cloud.endpoint('/flags'));
    return {
      direct: cloud.endpoint('/record'), edge: edge?.endpoint('/record'),
      services: edge ? { cloud, edge } : { cloud },
      close() { edge?.stop(); cloud.stop(); }
    };
  } catch (error) {
    cloud.stop();
    throw error;
  }
}
