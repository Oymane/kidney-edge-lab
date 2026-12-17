import { createHash } from 'node:crypto';
import { SaxesParser } from 'saxes';
import { fields, keys, panel } from './schema.mjs';

const routes = { direct: 'Direct cloud', edge: 'Edge filter', aiDirect: 'AI direct', aiEdge: 'AI via edge' };
const version = '1';

// Source values have already passed the strict alphanumeric/decimal schema.
export function makeForms(records, baseUrl, withAI = false) {
  const cases = records.map((row, i) => `<item><n>${i + 1}</n>`
    + fields.map(k => `<${k}>${row[k] ?? ''}</${k}>`).join('') + '</item>').join('');
  const documents = new Map();
  let list = '<xforms xmlns="http://openrosa.org/xforms/xformsList">';
  for (const [mode, name] of Object.entries(routes)) {
    if (!withAI && mode.startsWith('ai')) continue;
    const id = `kidney_${mode}`;
    const title = `Kidney lab | ${name}`;
    const detail = mode === 'aiEdge' ? 'Six values go to the research model. No diagnosis.'
      : mode === 'aiDirect' ? 'All 24 fields go to the research model. No diagnosis.'
      : mode === 'edge' ? 'The edge will share six availability flags.'
      : 'All 24 fields will reach the research cloud.';
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<h:html xmlns:h="http://www.w3.org/1999/xhtml" xmlns="http://www.w3.org/2002/xforms"
 xmlns:jr="http://openrosa.org/javarosa" xmlns:xsd="http://www.w3.org/2001/XMLSchema">
  <h:head>
    <h:title>${title}</h:title>
    <model>
      <instance>
        <data id="${id}" version="${version}">
          <sample/>${fields.map(k => `<${k}/>`).join('')}<review/>
          <meta><instanceID/></meta>
        </data>
      </instance>
      <instance id="cases"><root>${cases}</root></instance>
      <bind nodeset="/data/sample" type="int" required="true()" constraint=". &gt;= 1 and . &lt;= ${records.length}"/>
      ${fields.map(k => `<bind nodeset="/data/${k}" type="string" calculate="instance('cases')/root/item[n = /data/sample]/${k}"/>`).join('\n      ')}
      <bind nodeset="/data/review" type="string" readonly="true()"/>
      <bind nodeset="/data/meta/instanceID" type="string" readonly="true()" calculate="once(concat('uuid:', uuid()))"/>
    </model>
  </h:head>
  <h:body>
    <input ref="/data/sample">
      <label>Choose a public kidney record</label>
      <hint>Enter 1 to ${records.length}. Try 1 for an incomplete panel. Use public examples only. ${detail}</hint>
    </input>
    <input ref="/data/review">
      <label>Record <output value="/data/sample"/> • ${name}&#10;&#10;${(mode.startsWith('ai') ? ['age','bp','htn','dm','al','sg'] : keys).map(k => `${panel[k] ?? ({ age: 'Age', bp: 'Blood pressure', htn: 'Hypertension', dm: 'Diabetes' })[k]}  ·  <output value="if(string-length(/data/${k}) = 0, 'missing', 'present')"/>`).join('&#10;')}&#10;&#10;${detail}</label>
      <hint>Source: Rubini, Soundarapandian and Eswaran, UCI CKD (2015), CC BY 4.0. Labels removed. doi.org/10.24432/C5G020</hint>
    </input>
  </h:body>
</h:html>`;
    const path = `/forms/${id}.xml`;
    documents.set(path, xml);
    // OpenRosa requires MD5 as a cache validator. The dataset itself is SHA-256 pinned.
    const hash = createHash('md5').update(xml).digest('hex');
    list += `<xform><formID>${id}</formID><name>${title}</name><version>${version}</version>`
      + `<hash>md5:${hash}</hash><downloadUrl>${baseUrl}${path}</downloadUrl></xform>`;
  }
  documents.set('/formList', list + '</xforms>');
  return documents;
}

function invalid() { throw new Error('Unrecognized demo form'); }

// Accept only exact public samples. ODK instance metadata never enters a JSON payload.
export function parseSubmission(xml, records) {
  const parser = new SaxesParser();
  const stack = [];
  const values = new Map();
  let mode;
  parser.on('doctype', invalid);
  parser.on('cdata', invalid);
  parser.on('opentag', ({ name, attributes }) => {
    if (stack.length === 0) {
      mode = Object.keys(routes).find(route => attributes.id === `kidney_${route}`);
      if (name !== 'data' || !mode || attributes.version !== version) invalid();
    } else if (stack.length === 1) {
      if (![...fields, 'sample', 'review', 'meta'].includes(name) || values.has(name)) invalid();
      values.set(name, '');
    } else if (stack.length !== 2 || stack[1] !== 'meta' || name !== 'instanceID') invalid();
    stack.push(name);
  });
  parser.on('text', text => {
    if (stack.length === 2) values.set(stack[1], values.get(stack[1]) + text);
  });
  parser.on('closetag', () => stack.pop());
  parser.write(xml).close();
  const sample = Number(values.get('sample'));
  const original = records[sample - 1];
  if (!Number.isInteger(sample) || !original || !fields.every(k => values.get(k) === (original[k] ?? ''))) invalid();
  return { mode, record: Object.fromEntries(fields.map(k => [k, values.get(k) || null])) };
}
