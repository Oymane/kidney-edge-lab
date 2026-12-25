import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCases } from '../src/data.mjs';
import { fields, six, project, validSix, validRecord } from '../src/schema.mjs';
import { score } from '../src/inference.mjs';

const cases = loadCases();

test('projection retains only the six predictors, including missing values and measured zeros', () => {
  for (const record of cases) {
    const reduced = project(record);
    assert.deepEqual(Object.keys(reduced), six);
    assert.ok(validSix(reduced));
    for (const key of six) assert.equal(reduced[key], record[key]);
  }
});

test('category and number substitutions fail before scoring', () => {
  const full = cases[0];
  for (const bad of [{ age: 'yes' }, { bp: 70 }, { dm: '0' }, { htn: 'poor' },
    { sg: '15' }, { al: '6' }, { age: '1.2.3' }, { al: true }, { class: 'ckd' }]) {
    assert.equal(validRecord({ ...full, ...bad }), false);
    assert.equal(validSix({ ...project(full), ...bad }), false);
  }
  assert.equal(validRecord({ ...full, rbc: 'yes' }), false);
  assert.equal(validRecord({ ...full, hemo: 'normal' }), false);
  assert.equal(validSix({ ...project(full), age: undefined }), false);
  assert.equal(validSix(full), false);
});

test('the two serving snapshots reproduce all 160 fold-one scores without a server', () => {
  const [names, ...lines] = readFileSync(new URL('../evidence/oof.csv', import.meta.url), 'utf8')
    .trim().split(/\r?\n/).map(line => line.split(','));
  const held = lines.filter(row => row[names.indexOf('fold')] === '1');
  assert.equal(held.length, 80);
  for (const [name, expected] of [['full', fields], ['six', six]]) {
    const model = JSON.parse(readFileSync(new URL('../models/' + name + '.json', import.meta.url)));
    assert.deepEqual(model.fields, expected);
    assert.equal(model.medians.length, expected.length);
    const column = names.indexOf('xgb_' + name);
    for (const row of held) {
      const record = cases[Number(row[0]) - 1];
      const prediction = score(name === 'six' ? project(record) : record, name);
      assert.ok(Math.abs(prediction - Number(row[column])) < 1e-5, name + ' row ' + row[0]);
    }
  }
});
