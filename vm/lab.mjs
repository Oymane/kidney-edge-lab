// Host-side controller for the VirtualBox experiment. Works the same in PowerShell and macOS/Linux shells.
//   npm run vm -- init                      create .runtime-vm credentials (before `vagrant up`)
//   npm run vm -- mode native|docker|stop   switch both VMs and print startup times
//   npm run vm -- check                     deployed checks against the VMs
//   npm run vm -- footprint                 VM memory, processes and disk use
//   npm run vm -- run native|docker [rounds] [startups]   full measured session into results/
//   npm run vm -- compare <dirA> <dirB>     side-by-side table of two sessions
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const runtime = '.runtime-vm';
const roles = ['cloud', 'edge'];   // cloud first: the edge depends on it
const env = extra => ({ ...process.env, LAB_TARGET: 'vm', ...extra });

function run(cmd, args, options = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...options });
  if (r.error) throw new Error(`${cmd} not found or failed to start: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} exited with ${r.status}\n${r.stderr ?? ''}`);
  return r.stdout ?? '';
}
const node = (script, args = [], extra = {}) =>
  run(process.execPath, [script, ...args], { stdio: 'inherit', env: env(extra) });
const lastJson = text => JSON.parse(text.trim().split(/\r?\n/).filter(l => l.startsWith('{')).pop());
const inVm = (role, script, arg = '') =>
  lastJson(run('vagrant', ['ssh', role, '-c', `sudo /opt/kidney-lab/vm/${script} ${arg}`.trim()]));

function sshConfig() {
  writeFileSync(runtime + '/ssh-config', run('vagrant', ['ssh-config', ...roles]), { mode: 0o600 });
}
function mode(name) {
  const order = name === 'stop' ? [...roles].reverse() : roles;
  const out = [];
  for (const role of order) {
    if (name === 'stop') run('vagrant', ['ssh', role, '-c', 'sudo /opt/kidney-lab/vm/mode.sh stop']);
    else out.push(inVm(role, 'mode.sh', name));
  }
  sshConfig();
  return out;
}
const footprint = () => roles.map(role => inVm(role, 'footprint.sh'));

const [command, ...args] = process.argv.slice(2);
switch (command) {
  case 'init':
    node('deploy/init.mjs');
    break;
  case 'mode':
    if (!['native', 'docker', 'stop'].includes(args[0])) throw new Error('Usage: mode native|docker|stop');
    console.log(mode(args[0]));
    break;
  case 'check':
    node('deploy/check.mjs');
    break;
  case 'footprint':
    console.log(footprint());
    break;
  case 'run': {
    const [name, rounds = '4', startups = '5'] = args;
    if (!['native', 'docker'].includes(name)) throw new Error('Usage: run native|docker [rounds] [startups]');
    const dir = `results/vm-${name}-${new Date().toISOString().replaceAll(':', '-')}`;
    mkdirSync(dir, { recursive: true });
    const startup = [];
    for (let i = 0; i < Number(startups); i++) startup.push(...mode(name));   // last start stays up
    console.log('Startup', startup);
    const idle = footprint();
    console.log('Idle footprint', idle);
    node('deploy/check.mjs');
    node('deploy/measure.mjs', [rounds], { LAB_LABEL: 'vm-' + name, LAB_OUT: dir });
    const loaded = footprint();
    writeFileSync(dir + '/vm.json', JSON.stringify({ mode: name, startup, idle, afterLoad: loaded }, null, 2) + '\n');
    console.log(dir);
    break;
  }
  case 'compare':
    node('tools/compare-vm.mjs', args);
    break;
  default:
    console.log('Usage: npm run vm -- init | mode native|docker|stop | check | footprint | run native|docker [rounds] [startups] | compare <dirA> <dirB>');
    process.exitCode = command ? 1 : 0;
}
