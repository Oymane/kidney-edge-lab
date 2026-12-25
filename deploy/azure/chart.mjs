import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
const dir = process.argv[2];
const {trials} = JSON.parse(readFileSync(join(dir,'summary.json')));
const svg = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 540" width="1080" height="540" role="img" aria-label="Cloud request size and median latency for direct and filtered routes"><rect width="1080" height="540" fill="white"/><g font-family="Segoe UI,Arial,sans-serif" fill="#162d44">'];
const label=(x,y,t,size=17,bold=400)=>svg.push(`<text x="${x}" y="${y}" font-size="${size}" font-weight="${bold}">${t}</text>`);
const rect=(x,y,w,h,color)=>svg.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" rx="2"/>`);
label(36,48,'Azure  /  Cloud payload and response time',28,700);
const colors=['#25476d','#008378'];
for(const i of [0,1]) {
  rect(780+118*i,30,18,18,colors[i]);
  label(806+118*i,46,['Direct','Filtered'][i],17,600);
}
label(36,83,'Two VMs in Switzerland North   /   Four rounds   /   12,800 timed requests');
label(36,139,'Task',17,700);
label(273,139,'Cloud body size (kB per 400 calls)',17,700);
label(683,139,'Median latency (ms)',17,700);
for(let j=0;j<4;j++){
  const c=j<2?1:8, y=160+j*78;
  rect(36,y-7,1008,1,'#cddae0');
  label(36,y+19,j%2?'Classification':'Missing measurements',17,600);
  label(36,y+46,c===1?'1 request at a time':'8 concurrent requests',15);
  for(const i of [0,1]){
    const m=['direct','edge','aiDirect','aiEdge'][2*(j%2)+i];
    const set=trials.filter(t=>t.concurrency===c&&t.mode===m).sort((a,b)=>a.p50-b.p50);
    const b=set[0].bytes/1000, p=(set[1].p50+set[2].p50)/2, top=y+3+27*i;
    rect(273,top,b*2.4,19,colors[i]);label(283+b*2.4,top+16,b.toFixed(2),16,600);
    rect(683,top,p*39,19,colors[i]);label(693+p*39,top+16,p.toFixed(2),16,600);
  }
}
label(36,510,'Body sizes exclude headers and TLS. Latencies are medians of trial p50s. The client shared the edge VM.',16);
writeFileSync(join(dir,'comparison.svg'),svg.join('\n')+'</g></svg>');
