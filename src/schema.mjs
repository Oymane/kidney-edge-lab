// No service imports the CSV. Only the client needs the public records.
export const fields = 'age bp sg al su rbc pc pcc ba bgr bu sc sod pot hemo pcv wbcc rbcc htn dm cad appet pe ane'.split(' ');
export const panel = {
  sg: 'Urine specific gravity', al: 'Urine albumin', bu: 'Blood urea',
  sc: 'Serum creatinine', sod: 'Sodium', pot: 'Potassium'
};
export const keys = Object.keys(panel);

// Accept the representations in the pinned UCI export, including explicit nulls.
const categories = {
  rbc: ['normal', 'abnormal'], pc: ['normal', 'abnormal'],
  pcc: ['present', 'notpresent'], ba: ['present', 'notpresent'],
  appet: ['good', 'poor'],
  ...Object.fromEntries(['htn', 'dm', 'cad', 'pe', 'ane'].map(k => [k, ['yes', 'no']]))
};
function validValue(key, value) {
  if (value === null) return true;
  if (typeof value !== 'string' || value.length > 16) return false;
  if (Object.hasOwn(categories, key)) return categories[key].includes(value);
  if (key === 'al' || key === 'su') return /^[0-5]$/.test(value);
  if (key === 'sg') return ['1.005', '1.01', '1.015', '1.02', '1.025'].includes(value);
  return /^\d+(\.\d+)?$/.test(value);
}

export function validRecord(record, flags = false) {
  const expected = flags ? keys : fields;
  return record !== null && typeof record === 'object' && !Array.isArray(record)
    && Object.keys(record).length === expected.length
    && expected.every(key => Object.hasOwn(record, key) && (flags
      ? typeof record[key] === 'boolean'
      : validValue(key, record[key])));
}

export function minimize(record) {
  if (!validRecord(record)) throw new Error('Invalid record');
  return Object.fromEntries(keys.map(key => [key, record[key] !== null]));
}

export function analyze(flags) {
  if (!validRecord(flags, true)) throw new Error('Invalid indicators');
  const missing = keys.filter(key => !flags[key]);
  return { available: keys.length - missing.length, missing };
}

export const six = ['age', 'bp', 'htn', 'dm', 'al', 'sg'];

export function project(record) {
  if (!validRecord(record)) throw new Error('Invalid input');
  return Object.fromEntries(six.map(k => [k, record[k]]));
}

export function validSix(input) {
  return input !== null && typeof input === 'object' && !Array.isArray(input)
    && Object.keys(input).length === six.length
    && six.every(k => Object.hasOwn(input, k) && validValue(k, input[k]));
}
