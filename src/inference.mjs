import { readFileSync } from 'node:fs';

const models = new Map();
export function score(record, name) {
  if (!models.has(name)) {
    if (!['full', 'six'].includes(name)) throw new Error('Unknown model');
    models.set(name, JSON.parse(readFileSync(new URL(`../models/${name}.json`, import.meta.url))));
  }
  const { fields, medians, codes, trees } = models.get(name);
  const x = fields.map((key, i) => {
    const v = record[key];
    const n = v === null ? medians[i] : (Object.hasOwn(codes, v) ? codes[v] : Number(v));
    if (!Number.isFinite(n)) throw new Error('Invalid input');
    return Math.fround(n);
  });
  // XGBoost numeric splits use float32. The fixed base probability is 0.5 (zero margin).
  let margin = 0;
  for (let node of trees) {
    while (Array.isArray(node)) {
      const [column, cut, left, right] = node;
      node = x[column] < Math.fround(cut) ? left : right;
    }
    margin = Math.fround(margin + Math.fround(node));
  }
  return 1 / (1 + Math.exp(-margin));
}
