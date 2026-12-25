import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { SaxesParser } from 'saxes';
import { loadCases } from '../src/data.mjs';
import { fields, keys, minimize, analyze, validRecord } from '../src/schema.mjs';
import { makeForms, parseSubmission } from '../src/form.mjs';
import { serveCollect } from '../src/collect.mjs';
import { post } from '../src/http.mjs';
import { startLab } from '../src/lab.mjs';

const records = loadCases();

test('all public cases survive import, labels and identifiers excluded', () => {
  assert.equal(records.length, 400);
  assert.equal(records.filter(r => !Object.values(r).includes(null)).length, 158);
  assert.equal(records.filter(r => keys.every(k => r[k] !== null)).length, 269);
  for (const r of records) {
    assert.deepEqual(Object.keys(r), fields);
    assert.equal(Object.hasOwn(r, 'class'), false);
    assert.ok(validRecord(r));
  }
});

test('edge retains only availability, including measured zeros', () => {
  const original = records[0];
  const flags = minimize(original);
  assert.deepEqual(flags, { sg: true, al: true, bu: true, sc: true, sod: false, pot: false });
  assert.deepEqual(analyze(flags), { available: 4, missing: ['sod', 'pot'] });
  assert.deepEqual(minimize({ ...original, al: '0', sc: '100', age: '9' }), flags);
  assert.throws(() => minimize({ ...original, name: 'extra' }));
  assert.throws(() => analyze({ ...flags, sc: '1.2' }));
});

test('all four XForms are well formed and omit the target', () => {
  const docs = makeForms(records, 'http://localhost', true);
  assert.equal(docs.size, 5);
  for (const xml of docs.values()) {
    new SaxesParser().write(xml).close();
    assert.doesNotMatch(xml, /<class>|>ckd<|>notckd</);
  }
});

function instance(mode) {
  return `<data id="kidney_${mode}" version="1"><sample>1</sample>`
    + fields.map(k => `<${k}>${records[0][k] ?? ''}</${k}>`).join('')
    + '<review/><meta><instanceID>uuid:local-test</instanceID></meta></data>';
}

test('only unmodified public examples reach the analysis routes', () => {
  const xml = instance('edge');
  assert.deepEqual(parseSubmission(xml, records), { mode: 'edge', record: records[0] });
  for (const bad of [xml.replace('48', '47'), xml.replace('<review/>', '<age>48</age>'),
    xml.replace('<review/>', '<name>Test</name>'), '<!DOCTYPE data>' + xml, xml.replace('kidney_edge', 'other')]) {
    assert.throws(() => parseSubmission(bad, records));
  }
});

test('credentials are specific to each route, with strict schema checks and no raw fallback', async t => {
  const lab = await startLab();
  t.after(() => lab.close());
  const flags = lab.services.cloud.endpoint('/flags');
  await assert.rejects(post({ ...flags, token: lab.direct.token }, minimize(records[0])), /401/);
  await assert.rejects(post({ ...lab.edge, token: 'wrong' }, records[0]), /401/);
  await assert.rejects(post(flags, records[0]), /422/);
  await assert.rejects(post(lab.direct, { ...records[0], class: 'ckd' }), /422/);
  lab.services.cloud.stop();
  await assert.rejects(post(lab.edge, records[0]), /502/);
});

test('OpenRosa discovery, HEAD and multipart submissions work through both routes', async t => {
  const lab = await startLab();
  const results = [];
  t.after(() => lab.close());
  const { url, server } = await serveCollect(lab, 0, r => results.push(r));
  t.after(async () => { server.close(); await once(server, 'close'); });
  assert.equal((await fetch(new URL('/formList', url))).status, 404);
  const list = await (await fetch(url + '/formList?deviceID=ignored')).text();
  for (const mode of ['direct', 'edge']) {
    const formUrl = `${url}/forms/kidney_${mode}.xml`;
    assert.ok(list.includes(formUrl));
    assert.equal((await fetch(formUrl)).status, 200);
    const endpoint = url + '/submission';
    assert.equal((await fetch(endpoint, { method: 'HEAD' })).status, 204);
    const body = new FormData();
    body.set('xml_submission_file', new Blob([instance(mode)], { type: 'text/xml' }), 'data.xml');
    const response = await fetch(endpoint, { method: 'POST', body });
    assert.equal(response.status, 201);
    assert.match(await response.text(), /4\/6 present/);
    assert.equal(results.at(-1).cloudFields, mode === 'edge' ? 6 : 24);
  }
  assert.deepEqual(results[0].missing, results[1].missing);
  assert.ok(results[1].cloudBytes < results[0].cloudBytes);
});
