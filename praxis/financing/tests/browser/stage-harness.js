// Builds the stage in a bare page for tests/browser/stage.test.mjs, with the same arguments the tracker page passes.
// ?reduced and ?adaptive switch those options on; ?small makes the first host 400 by 240 so many frames draw quickly.
// ?plates builds a plates-only stage: no land, hubs, flows or cells, and empty rows and columns.
import { createModel } from '../../src/app/model.js';

const q = new URLSearchParams(location.search);
const get = f => fetch('../../' + f).then(r => { if (!r.ok) throw new Error(f + ' ' + r.status); return r; });
const PLATES = ['16', '09'];

// The globe and the columns, as the tracker page builds them from data.json and land.json.
async function world() {
  const [D, land] = await Promise.all(['data.json', 'land.json'].map(f => get(f).then(r => r.json())));
  const { cellInfo } = createModel(D);
  const cells = {};
  for (const k of Object.keys(D.cells)) { const c = cellInfo(...k.split(':')); if (c) cells[k] = { w: c.w, mode: c.mode, reach: c.reach, out: c.out }; }
  const hubs = D.hubs.map(h => ({ ...h, w: Math.max(1, ...h.cells.map(k => (cellInfo(...k.split(':')) || {}).w || 1)) }));
  return { labels: document.getElementById('labels'), land, hubs, flows: D.flows, rows: D.groups, cols: D.methods, cells };
}

(async () => {
  if (q.has('small')) Object.assign(document.getElementById('hostA').style, { width: '400px', height: '240px' });
  const [W, P] = await Promise.all([q.has('plates') ? { rows: [], cols: [] } : world(), get('plates.json').then(r => r.json())]);
  const tones = await Promise.all(PLATES.map(id => get(P.plates[id].file).then(r => r.arrayBuffer()).then(b => new Uint8Array(b))));
  const log = window.log = { phases: [], lost: 0, slow: 0, picks: 0, hovers: 0 };
  const t0 = performance.now();
  const s = window.TFTStage.create({
    canvas: document.getElementById('gl'), ...W, grid: { w: P.w, h: P.h },
    reduced: q.has('reduced'), adaptive: q.has('adaptive'),
    onPick: () => { log.picks++; }, onHover: () => { log.hovers++; },
    onPhase: n => log.phases.push(n), onLost: () => { log.lost++; }, onSlow: () => { log.slow++; }
  });
  window.createMs = performance.now() - t0;                      // for the record only
  PLATES.forEach((id, i) => s.addPlate(id, tones[i], P.plates[id]));
  window.tones = Object.fromEntries(PLATES.map((id, i) => [id, tones[i]]));
  window.meta = Object.fromEntries(PLATES.map(id => [id, P.plates[id]]));
  window.pal = Object.fromEntries(PLATES.map(id => [id, P.plates[id].palette]));
  window.hostA = document.getElementById('hostA'); window.hostB = document.getElementById('hostB');
  window.s = s;
  window.ready = true;
})().catch(e => { window.failed = String(e && e.stack || e); });
