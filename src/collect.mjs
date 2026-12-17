import { pathToFileURL } from 'node:url';
import { loadCases } from './data.mjs';
import { makeForms, parseSubmission } from './form.mjs';
import { listen, readBody, post } from './http.mjs';
import { startLab, secret } from './lab.mjs';

const maxBody = 65536;
function reply(res, status, message) {
  res.writeHead(status).end(`<OpenRosaResponse xmlns="http://openrosa.org/http/response"><message>${message}</message></OpenRosaResponse>`);
}

export async function serveCollect(lab, port = 0, report = console.log) {
  const records = loadCases();
  const prefix = '/' + secret();
  const server = await listen(async (req, res) => {
    res.setHeader('Content-Type', 'text/xml; charset=utf-8');
    res.setHeader('X-OpenRosa-Version', '1.0');
    res.setHeader('X-OpenRosa-Accept-Content-Length', String(maxBody));
    const path = req.url.split('?')[0];
    if (!path.startsWith(prefix + '/')) return reply(res, 404, 'Check project URL.');
    const route = path.slice(prefix.length);
    if (req.method === 'GET' && forms.has(route)) return res.end(forms.get(route));
    if (route !== '/submission') return reply(res, 404, 'Unknown route.');
    if (req.method === 'HEAD') return res.writeHead(204).end();
    if (req.method !== 'POST') return reply(res, 405, 'POST required.');
    let submission;
    try {
      const body = await readBody(req, maxBody);
      const parts = await new Response(body, { headers: { 'Content-Type': req.headers['content-type'] } }).formData();
      const part = parts.get('xml_submission_file');
      if (!(part instanceof Blob) || [...parts].length !== 1) throw new Error('Expected one XML file');
      submission = parseSubmission(await part.text(), records);
    } catch {
      return reply(res, 422, 'Use a matching, unchanged public example.');
    }
    const { mode, record } = submission;
    if (!Object.hasOwn(lab, mode)) return reply(res, 422, 'Unavailable mode.');
    try {
      const result = await post(lab[mode], record);
      report({ mode, ...result });
      if (mode.startsWith('ai')) return reply(res, 201, `Research score ${result.score.toFixed(3)} | ${result.cloudBytes} bytes at cloud | No diagnosis`);
      reply(res, 201, `${mode} | ${result.available}/6 present | ${result.cloudBytes} bytes at cloud`);
    } catch {
      reply(res, 502, 'Research service unavailable. Try again later.');
    }
  }, port);
  const url = `http://127.0.0.1:${server.address().port}${prefix}`;
  const forms = makeForms(records, url, !!lab.aiDirect);
  return { url, server };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const lab = await startLab();
  try {
    const { url, server } = await serveCollect(lab, Number(process.env.PORT ?? 8383));
    console.log(`ODK Collect project URL (private to this run): ${url}`);
    console.log(`For USB/emulator use: adb reverse tcp:${server.address().port} tcp:${server.address().port}`);
    process.once('SIGINT', () => { server.close(); lab.close(); });
  } catch (error) {
    lab.close();
    throw error;
  }
}
