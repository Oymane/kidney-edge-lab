"""Sample the guest without sending monitor traffic over its lab NIC."""
import json
import os
from pathlib import Path
import select
import sys
import time


def read():
    ticks = list(map(int, Path('/proc/stat').read_text().splitlines()[0].split()[1:9]))
    mem = {p[0]: int(p[1]) for p in (line.split() for line in
           Path('/proc/meminfo').read_text().splitlines()) if p[0] in ('MemTotal:', 'MemAvailable:')}
    sectors = Path('/sys/block/vda/stat').read_text().split()
    fs = os.statvfs('/')
    net = Path('/sys/class/net/lab0/statistics')
    return dict(t=time.monotonic(), busy=sum(ticks[:3]+ticks[5:7]), total=sum(ticks),
                steal=ticks[7], usedKiB=mem['MemTotal:'] - mem['MemAvailable:'],
                rootBytes=(fs.f_blocks-fs.f_bfree)*fs.f_frsize,
                readBytes=int(sectors[2])*512, writeBytes=int(sectors[6])*512,
                rxBytes=int((net/'rx_bytes').read_text()), txBytes=int((net/'tx_bytes').read_text()))


print('ready', flush=True)
for line in sys.stdin:
    if line.strip() != 'start':
        raise ValueError('unexpected command')
    samples = [read()]
    print('ok', flush=True)
    while not select.select([sys.stdin], [], [], 0.25)[0]:
        samples.append(read())
    if sys.stdin.readline().strip() != 'stop':
        raise ValueError('unexpected stop')
    samples.append(read())
    print(json.dumps(samples), flush=True)
