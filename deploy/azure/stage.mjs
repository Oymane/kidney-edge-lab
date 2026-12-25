import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const stage = resolve(root, 'work/azure');
mkdirSync(stage, { recursive: true });
function pack(name, files) {
  execFileSync('tar', ['-czf', resolve(stage, name + '-public.tgz'), ...files], {cwd: root});
}
const service = ['Dockerfile', '.dockerignore', 'src/http.mjs', 'src/schema.mjs',
  'src/inference.mjs', 'deploy/gateway.mjs', 'deploy/azure/start.sh', 'deploy/vm/sample.py'];
pack('cloud', [...service,'deploy/init.mjs','deploy/openssl.cnf','models/full.json','models/six.json']);
pack('edge', [...service, 'deploy/azure/measure.py']);
pack('client', ['deploy/client.mjs','deploy/check.mjs','deploy/measure.mjs',
  'src/data.mjs','data/uci-ckd.csv','evidence/oof.csv']);
