import {readFileSync,writeFileSync} from 'node:fs';
const read = file => readFileSync(file,'utf8');
const json = file => JSON.parse(read(file));
const page = read('tools/explorer.html')
  .replace('__TRIALS__',JSON.stringify(json('evidence/docker/summary.json').trials))
  .replace('__MODELS__',JSON.stringify(json('evidence/training.json').models));
writeFileSync('submission/Explorer.html',page);
