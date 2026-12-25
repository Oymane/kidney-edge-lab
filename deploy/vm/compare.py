"""Check raw request logs and summarize the paired local VM runs. Standard library only."""
from collections import defaultdict
from pathlib import Path
from statistics import mean, median
import csv
import json
import math
import sys

MIB = 1024**2
CASES = ['1-native', '1-docker', '2-native', '2-docker']
BODIES = {'direct':116729, 'edge':25504, 'aiDirect':116850, 'aiEdge':26000}


def save(path, rows):
    with path.open('w', newline='') as out:
        writer = csv.DictWriter(out, fieldnames=list(rows[0]), lineterminator='\n')
        writer.writeheader()
        for row in rows:
            writer.writerow({k:round(v, 5) if isinstance(v, float) else v for k,v in row.items()})


def check(path):
    info = json.loads((path/'summary.json').read_text())
    assert info['client'] == info['service'] and info['warmup'] == 32
    assert (path/'checks.txt').read_text().count('PASS') == 5
    trials = info['trials']
    buckets = defaultdict(list)
    with (path/'requests.csv').open(newline='') as f:
        for row in csv.DictReader(f):
            key = (int(row['round']), int(row['concurrency']), row['mode'])
            buckets[key].append((int(row['position']), float(row['latency_ms']), int(row['cloud_body_bytes'])))
    assert len(trials) == info['rounds']*8
    assert set(buckets) == {(r,c,m) for r in range(1,info['rounds']+1) for c in (1,8) for m in BODIES}
    for t in trials:
        rows = buckets.pop((t['round'],t['concurrency'],t['mode']))
        assert [v[0] for v in rows] == list(range(1,401)) and t['count'] == 400
        assert t['bytes'] == BODIES[t['mode']] == sum(v[2] for v in rows)
        delays = sorted(v[1] for v in rows)
        assert delays[0] > 0 and math.isfinite(delays[-1])
        assert t['p95'] == delays[379] and t['p50'] == median(delays)
        assert math.isclose(t['rps'], 400000/t['elapsed'])
    assert not buckets
    return trials


def host_stats(idle, loaded):
    def delta(key):
        n = loaded[-1][key] - loaded[0][key]
        assert n >= 0
        return n
    assert len(idle) > 2 and len(loaded) > 2
    dt = delta('t')
    assert dt > 0 and delta('total') > 0
    def avg_mem(samples):
        return sum((a['usedKiB']+b['usedKiB'])*(b['t']-a['t'])/2
                   for a,b in zip(samples,samples[1:])) / (samples[-1]['t']-samples[0]['t']) / 1024
    return dict(seconds=dt, busy_s=delta('busy')/100, cpu_pct=100*delta('busy')/delta('total'),
                steal_pct=100*delta('steal')/delta('total'), idle_mib=avg_mem(idle),
                ram_mib=avg_mem(loaded), root_used_mib=loaded[-1]['rootBytes']/MIB,
                read_kib=delta('readBytes')/1024, write_kib=delta('writeBytes')/1024,
                rx_mib=delta('rxBytes')/MIB, tx_mib=delta('txBytes')/MIB)


def chart(root, rows):
    # Each panel starts at zero and uses its own unit.
    cloud = any(row['case'].startswith('azure-') for row in rows)
    extra = 39 if cloud else 0
    height = 652+2*extra
    title = 'Local and Azure VM comparison' if cloud else 'Local VM comparison'
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="{height}" viewBox="0 0 1100 {height}">',
           '<title>'+title+'</title>',
           '<rect width="1100" height="652" fill="white"/>',
           '<g font-family="Arial, sans-serif" fill="#16344C">']
    def text(x, y, label, size=17, bold=False, color='#16344C', anchor='start'):
        weight = 'bold' if bold else 'normal'
        svg.append(f'<text x="{x}" y="{y}" fill="{color}" font-size="{size}" '
                   f'font-weight="{weight}" text-anchor="{anchor}">{label}</text>')
    text(32, 44, 'Kidney Edge Lab   /   '+title, 28, True)
    total = int(rows[0]['requests']+rows[0]['warmups'])
    text(32, 78, f'Mean of two passes per setup, {total:,} requests including warm-ups. The Azure edge VM also ran the client.' if cloud else
         f'Mean per pass across two test orders, {total:,} requests including warm-ups. Each VM had 2 vCPUs and 2 GiB of RAM.', 17)
    panels = [('busy_s', 'CPU time', 'core-seconds', 1),
              ('ram_mib', 'Memory in use', 'MiB', 1),
              ('write_kib', 'Virtual disk writes', 'KiB', 0),
              ('network_mib', 'Guest network traffic', 'MiB sent + received', 2)]
    for j,(key,title,unit,places) in enumerate(panels):
        x,y = 32+530*(j%2),128+(227+extra)*(j//2)
        text(x,y,title,21,True)
        text(x+493,y,unit,16,False,'#526578','end')
        high = max(row[key] for row in rows) or 1
        for i,row in enumerate(rows):
            v = row[key]
            count,kind = row['case'].split('-')[-2:]
            label = ('1 VM' if count=='1' else '2 VMs')+' / '+('Docker' if kind=='docker' else 'native')
            fill = '#047B75' if kind=='docker' else '#2E5486'
            if row['case'].startswith('azure-'):
                label,fill = 'Azure / Docker','#B54B14'
            top = y+21+39*i
            text(x,top+16,label,16)
            svg.append(f'<rect x="{x+148}" y="{top}" width="{258*v/high:.2f}" height="19" fill="{fill}"/>')
            text(x+493,top+16,f'{v:,.{places}f}',17,True,anchor='end')
    text(32,579+2*extra,'Totals cover the active guests. The network sum includes both ends of each inter-VM transfer.',17)
    text(32,609+2*extra,'Disk counters include guest background activity. Small write differences can vary with filesystem flushes.',17)
    svg.append('</g></svg>')
    (root/'comparison.svg').write_text('\n'.join(svg)+'\n',encoding='utf-8')


def compare(root):
    passes, machines, routes, averages = [], [], [], []
    for case in CASES:
        repetitions, grouped = [], defaultdict(list)
        for label in ('forward','reverse'):
            path = root/label/case
            trials = check(path)
            for t in trials:
                grouped[t['mode'], t['concurrency']].append(t)
            g = json.loads((path/'guests.json').read_text())
            n = int(case[0])
            assert set(g['idle']) == set(g['loaded']) == set(['vm1','vm2'][:n])
            hosts = []
            for vm in g['loaded']:
                stats = host_stats(g['idle'][vm],g['loaded'][vm])
                hosts.append(stats)
                machines.append(dict(case=case, order=label, vm=vm, **stats))
            combined = {key:(mean if key in ('seconds','cpu_pct','steal_pct') else sum)
                        (s[key] for s in hosts) for key in hosts[0]}
            measured = len(trials)*400
            combined.update(requests=measured, warmups=len(trials)*32,
                            timed_rps=1000*measured/sum(t['elapsed'] for t in trials),
                            network_mib=combined['rx_mib']+combined['tx_mib'],
                            ram_above_idle_mib=combined['ram_mib']-combined['idle_mib'])
            passes.append(dict(case=case, order=label, **combined))
            repetitions.append(combined)
        assert repetitions[0]['requests'] == repetitions[1]['requests']
        averages.append(dict(case=case, **{k:mean(r[k] for r in repetitions) for k in repetitions[0]}))
        for (mode, concurrency), rows in sorted(grouped.items()):
            routes.append(dict(case=case, mode=mode, concurrency=concurrency, trials=len(rows),
                          p50_ms=median(t['p50'] for t in rows), p95_ms=median(t['p95'] for t in rows),
                          rps=median(t['rps'] for t in rows),
                          service_cpu_ms=median(sum(v['cpuMs'] for v in t['services'].values()) for t in rows),
                          active_service_rss_mib=median(sum(v['endRssMiB'] for v in t['services'].values()) for t in rows)))
    assert len({r['requests'] for r in passes}) == 1
    for name, rows in [('comparison',averages),('passes',passes),('machines',machines),('routes',routes)]:
        save(root/(name+'.csv'), rows)
    chart(root, averages)
    print('Checked',sum(r['requests'] for r in passes),'timed requests in',len(passes),'runs.')


if __name__ == '__main__':
    compare(Path(sys.argv[1]))
