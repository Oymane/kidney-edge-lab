import { panel, keys } from './schema.mjs';

const fmt = n => n.toLocaleString('en-US');
const ms = n => n.toFixed(3);
const size = service => service ? service.peakMiB.toFixed(1) : '–';
const cpu = service => service ? service.cpuPercentOfOneCore.toFixed(1) : '–';

export function render(result, records) {
  const { trials, generated } = result;
  const direct = trials.find(t => t.mode === 'direct');
  const edge = trials.find(t => t.mode === 'edge');
  const saving = (100 * (1 - edge.bytes / direct.bytes)).toFixed(1);
  const complete = records.filter(r => keys.every(k => r[k] !== null)).length;
  const names = { direct: 'Direct cloud', edge: 'Edge filter' };
  const rows = trials.map(t => `<tr data-round="${t.round}"><td>${t.round}</td><th scope="row">${names[t.mode]}</th>
    <td>${ms(t.medianMs)}</td><td>${ms(t.p95Ms)}</td><td>${cpu(t.services.cloud)}</td>
    <td>${size(t.services.cloud)}</td><td>${cpu(t.services.edge)}</td><td>${size(t.services.edge)}</td></tr>`).join('');
  const bars = [direct, edge].map(t => `<div class="measure ${t.mode}"><b>${names[t.mode]}</b>
    <span>${fmt(t.bytes)} B</span><div class="track"><div style="width:${t.bytes / direct.bytes * 100}%"></div></div></div>`).join('');
  const missing = keys.map(k => {
    const count = records.filter(r => r[k] === null).length;
    return `<div class="measure"><b>${panel[k]}</b><span>${count}</span>
      <div class="track"><div style="width:${count / records.length * 100}%"></div></div></div>`;
  }).join('');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kidney Edge Lab | Local experiment</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f1f4f2;color:#152e34;font:16px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1110px;margin:auto;padding:30px 22px}header,.measure,nav{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px}
header{font-size:13px;font-weight:650;margin-bottom:18px;color:#466367}
h1,h2,p{margin:0}h1{font:500 clamp(34px,5vw,58px)/1.08 Georgia,serif;letter-spacing:-.028em}h2{font-size:20px;letter-spacing:-.03em}
p{margin-top:8px;max-width:70ch;color:#486165;font-size:15px}
.hero{background:#123d40;color:white;padding:30px;border-radius:16px}.hero p{color:#d2e4e2}.hero strong{color:#a7efcf;font-weight:500}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:16px 0}section{background:white;border:1px solid #dce4e0;border-radius:14px;padding:22px;min-width:0}
.measure{margin-top:10px;font-size:14px}.measure b{font-weight:550}.track{width:100%;height:5px;background:#eaf0ef;border-radius:4px}
.track div{height:100%;background:#b26436;border-radius:4px}.direct,.edge{margin:22px 0;font-size:16px}.direct .track,.edge .track{height:16px}
.direct .track div{background:#526ea3}.edge .track div{background:#118369}
.table{overflow:auto;margin:14px 0}table{border-collapse:collapse;width:100%;font-size:14px;white-space:nowrap}
th,td{padding:10px 12px;text-align:right;border-bottom:1px solid #e0e7e5}th:first-child,th[scope=row],td:first-child{text-align:left}
thead{background:#f1f5f4;color:#3e5a60}select{border:1px solid #c5d1cc;border-radius:7px;padding:6px 10px;font:inherit;background:white;color:inherit}
footer{padding:12px 0}footer p,section>p:last-child,label{font-size:13px}a{color:#086253}
@media(max-width:720px){.grid{grid-template-columns:1fr}main{padding:16px 12px}section,.hero{padding:18px}}
</style></head>
<body><main>
<header><span>G4 &nbsp; / &nbsp; KIDNEY EDGE LAB</span><span>LOCAL REPLAY &nbsp; · &nbsp; ${generated.slice(0,10)} UTC</span></header>
<div class="hero">
<h1><strong>${saving}% fewer bytes</strong> at the cloud</h1>
<p>Both routes returned the correct list of missing measurements for all ${records.length} public records in every round.</p>
</div>
<div class="grid">
<section><h2>What reached the cloud?</h2><p>JSON request bodies per ${records.length} records. Each route sent one request per record.</p>
${bars}
<p>The direct route sent 24 fields. The edge removed 18 fields and replaced the six remaining measurements with yes/no flags.</p>
<p>These flags still reveal which measurements were recorded. The comparison excludes HTTP headers and the phone upload.</p></section>
<section><h2>Missing measurements</h2><p>${complete} of ${records.length} records contained all six. Counts overlap.</p>${missing}</section>
</div>
<section><nav><h2>Latency and resource use</h2><label>Show &nbsp;<select id="round"><option value="">All rounds</option>${Array.from(new Set(trials.map(t => t.round)), r => `<option value="${r}">Round ${r}</option>`).join('')}</select></label></nav>
<div class="table"><table><thead><tr><th>Round</th><th>Route</th><th>Median ms</th><th>p95 ms</th>
<th>Cloud CPU %</th><th>Cloud MiB</th><th>Edge CPU %</th><th>Edge MiB</th></tr></thead><tbody>${rows}</tbody></table></div>
<p>CPU is process time as a percentage of one core. Memory is peak process RSS including warm-up. A dash means there was no edge process. Timing begins at the local JSON client and ends after decoding the reply.</p></section>
<footer><p>Loopback HTTP · Node ${result.node} · One request at a time · ${result.warmup} warm-ups per route · ${trials.length * records.length} measured requests</p>
<p>Data adapted from Rubini, Soundarapandian and Eswaran, <a href="https://doi.org/10.24432/C5G020">UCI Chronic Kidney Disease</a> (2015), <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Research demonstration only.</p></footer>
</main><script>document.querySelector('#round').onchange = function () {
  for (const row of document.querySelectorAll('[data-round]')) row.hidden = !!this.value && row.dataset.round !== this.value;
};</script></body></html>`;
}
