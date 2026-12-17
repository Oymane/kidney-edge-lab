import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { fields, validRecord, minimize, analyze, keys } from './schema.mjs';

export const sha256 = '0eeea8d17f5ad8792d854999d6ddf1602ec4e116616f6ccdfdaef0ba8109e694';
const file = new URL('../data/uci-ckd.csv', import.meta.url);

export function loadCases() {
  const csv = readFileSync(file);
  if (createHash('sha256').update(csv).digest('hex') !== sha256) throw new Error('Unexpected UCI file checksum');
  // This pinned export contains no quoted cells, embedded commas or newlines.
  const [header, ...lines] = csv.toString('utf8').trimEnd().split(/\r?\n/);
  if (header !== [...fields, 'class'].join(',') || lines.length !== 400) throw new Error('Unexpected UCI layout');
  return lines.map((line, i) => {
    const values = line.split(',').map(value => value.trim());
    const label = values.pop();
    const record = Object.fromEntries(fields.map((key, j) => [key, values[j] === 'NaN' ? null : values[j]]));
    if (!['ckd', 'notckd'].includes(label) || values.length !== fields.length || !validRecord(record)) {
      throw new Error(`Invalid UCI row ${i + 1}`);
    }
    return record;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const records = loadCases();
  console.log({
    sha256, rows: records.length, fields: fields.length,
    completeRecords: records.filter(r => !Object.values(r).includes(null)).length,
    completePanels: records.filter(r => !analyze(minimize(r)).missing.length).length,
    missing: Object.fromEntries(keys.map(k => [k, records.filter(r => r[k] === null).length]))
  });
}
