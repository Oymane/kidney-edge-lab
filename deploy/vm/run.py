"""Run from a fresh Linux work directory with node, ssh.conf and two prepared lab VMs."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess as sp
import time

repo = Path(__file__).resolve().parents[2]
work = Path.cwd()
ssh = ['ssh', '-F', str(work/'ssh.conf')]
node = str(work/'node')
addresses = {'vm1': '10.204.38.2', 'vm2': '10.204.38.3'}


def remote(vm, *args):
    sp.run([*ssh, vm, *args], check=True)


def guest(vm, *args):
    remote(vm, 'bash', 'app/deploy/vm/guest.sh', *args)


def window(monitors, action):
    for m in monitors.values():
        print('start', file=m.stdin, flush=True)
    for m in monitors.values():
        if m.stdout.readline().strip() != 'ok':
            raise RuntimeError('guest sampler failed')
    action()
    for m in monitors.values():
        print('stop', file=m.stdin, flush=True)
    return {vm: json.loads(m.stdout.readline()) for vm, m in monitors.items()}


def bench(name, rounds, output):
    count, kind = name.split('-')
    cloud = 'vm2' if count == '2' else 'vm1'
    active = list(addresses)[:int(count)]
    print('Preparing', name, flush=True)
    dest = output/name
    dest.mkdir(parents=True)
    cwd = work/'clients'/output.name/name
    cwd.mkdir(parents=True)
    for rel in ['src', 'deploy']:
        shutil.copytree(repo/rel, cwd/rel)
    for rel in ['data/uci-ckd.csv', 'evidence/oof.csv']:
        (cwd/rel).parent.mkdir()
        shutil.copyfile(repo/rel, cwd/rel)
    env = dict(os.environ, LAB_EDGE_IP=addresses['vm1'], LAB_CLOUD_IP=addresses[cloud])
    def client(script, *args, **kw):
        return sp.run([node, 'deploy/'+script+'.mjs', *args], cwd=cwd, env=env, check=True, **kw)
    client('init')
    for vm in addresses:
        guest(vm, 'reset', kind if vm in active else 'native')
    for role, vm in [('cloud', cloud), ('edge', 'vm1')]:
        # Send only the credentials of the role installed on this guest.
        sp.run(['scp','-F',str(work/'ssh.conf'),'-r',str(cwd/'.runtime'/role),vm+':app/'],check=True)
        guest(vm, 'start', kind, role, addresses[vm], addresses[cloud])
    time.sleep(2)
    with (dest/'checks.txt').open('w') as f:
        client('check', stdout=f)
    for vm in active:
        remote(vm, 'sync')
    time.sleep(3)
    monitors = {}
    try:
        for vm in active:
            m = sp.Popen([*ssh, vm, 'python3', 'app/deploy/vm/sample.py'],
                         stdin=sp.PIPE, stdout=sp.PIPE, text=True)
            monitors[vm] = m
            if m.stdout.readline().strip() != 'ready':
                raise RuntimeError('sampler did not start')
        idle = window(monitors, lambda: time.sleep(5))
        loaded = window(monitors, lambda: client('measure', str(rounds)))
        (dest/'guests.json').write_text(json.dumps(dict(idle=idle, loaded=loaded), indent=2)+'\n')
    finally:
        for m in monitors.values():
            m.stdin.close()
            m.wait(timeout=10)
    run, = (cwd/'results').iterdir()
    for file in ['summary.json','requests.csv']:
        shutil.copyfile(run/file, dest/file)
    print('Completed', name, flush=True)


if __name__ == '__main__':
    variants = ['1-native','1-docker','2-docker','2-native']
    cli = argparse.ArgumentParser()
    cli.add_argument('output', type=Path)
    cli.add_argument('--rounds',type=int,default=4,choices=range(1,21))
    cli.add_argument('--cases',nargs='+',choices=variants,default=variants)
    args = cli.parse_args()
    for variant in args.cases:
        bench(variant, args.rounds, args.output.resolve())
