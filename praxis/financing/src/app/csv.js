/* The ledger as CSV. Pure. */
import { MECH_LABEL, STEP_LABEL } from './strings.js';
import { isMech, isStep } from './model.js';

const HEAD = ['No', 'Groups', 'Method', 'Mechanism', 'Step', 'Also', 'Statement', 'Figure', 'Covers', 'Source', 'Title', 'Published', 'Grade', 'URL', 'Flag', 'Origin', 'Case', 'Outcome sources'];

export function toCSV(rows, model) {
  const { G } = model;
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  // no cell may open as a spreadsheet formula: a record from this browser or a shared file, nor an edition figure such as +1/3
  const safe = v => { const s = String(v ?? ''); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };
  const mech = v => isMech(v) ? MECH_LABEL[v] : '';
  return [HEAD.map(q).join(',')].concat(rows.map(r => {
    const s = model.srcOf(r);
    const cells = [r.id, r.g.map(x => model.hasGroup(x) ? G[x].n : x).join('; '), model.methodName(r.m), mech(r.st), isStep(r.step) ? STEP_LABEL[r.step] : '', mech(r.also),
      r.t, r.fig || '', r.per || r.y || '', s.org, s.title, s.date, s.grade, s.url, r.flag || '', r.yours ? 'yours' : 'edition', r.case === true ? 'yes' : '',
      model.outcomeOf(r).map(o => `${o.org}, ${o.date}, ${o.url}`).join('; ')];
    return cells.map(safe).map(q).join(',');
  })).join('\r\n');
}
