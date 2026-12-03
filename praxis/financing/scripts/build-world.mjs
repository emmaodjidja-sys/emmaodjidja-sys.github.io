// Writes world.json: country outlines for the 2D dot map, from Natural Earth 1:50m through the world-atlas package.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {feature} from 'topojson-client';
import {geoCentroid} from 'd3-geo';
const APP=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const OUT=path.join(APP,'world.json');
const topo=JSON.parse(fs.readFileSync(path.join(APP,'node_modules/world-atlas/countries-50m.json')));
const fc=feature(topo, topo.objects.countries);
const BB=[-22,-38,132,47]; const Q=10; // 0.1 degree
const out=[];
const short={'Dem. Rep. Congo':'DR Congo','Central African Rep.':'CAR','S. Sudan':'South Sudan','Somaliland':'Somalia','Côte d\'Ivoire':'Côte d\'Ivoire','Eq. Guinea':'Eq. Guinea','W. Sahara':'W. Sahara','United Arab Emirates':'UAE','Saudi Arabia':'Saudi Arabia','eSwatini':'Eswatini'};
for(const f of fc.features){
  const g=f.geometry; if(!g) continue;
  const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;
  let rings=[]; let minx=999,miny=999,maxx=-999,maxy=-999;
  for(const poly of polys){
    const ring=poly[0]; // outer only
    let bx0=999,by0=999,bx1=-999,by1=-999;
    for(const [x,y] of ring){ if(x<bx0)bx0=x; if(x>bx1)bx1=x; if(y<by0)by0=y; if(y>by1)by1=y; }
    if(bx1<BB[0]||bx0>BB[2]||by1<BB[1]||by0>BB[3]) continue;
    if(bx1-bx0>300) continue; // antimeridian artefacts
    const area=(bx1-bx0)*(by1-by0); if(area<0.02) continue;
    const q=[]; let px=null,py=null;
    for(const [x,y] of ring){ const qx=Math.round(x*Q), qy=Math.round(y*Q); if(qx===px&&qy===py) continue; q.push(qx,qy); px=qx; py=qy; }
    if(q.length<8) continue;
    rings.push(q);
    minx=Math.min(minx,bx0); miny=Math.min(miny,by0); maxx=Math.max(maxx,bx1); maxy=Math.max(maxy,by1);
  }
  if(!rings.length) continue;
  const c=geoCentroid(f);
  const n=f.properties.name; 
  out.push({n:short[n]||n, b:[minx,miny,maxx,maxy].map(v=>Math.round(v*100)/100), c:[Math.round(c[0]*100)/100,Math.round(c[1]*100)/100], r:rings});
}
// One country per line, as a bare list. The page reads coordinates as tenths of a degree (Q).
fs.writeFileSync(OUT, '[\n' + out.map(o => JSON.stringify(o)).join(',\n') + '\n]\n');
console.log(out.length,'countries', (fs.statSync(OUT).size/1024).toFixed(0)+'KB');
console.log(out.map(o=>o.n).join(', '));
