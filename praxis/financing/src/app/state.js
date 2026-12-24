/* What the rendering modules share: the model, the page state S, the loaded world and gold series, and the scene.
   main.js fills these once data has loaded; every other module reads the live bindings. S.hash is the address last applied or written. */
export let X = null, D = null, G = {}, M = {}, SRC = [], CH = [];
export let WORLD = null, GOLD = null, stage = null, EDITION_TEXT = '';
export const S = {
  sel: { type: 'none' }, region: 'all', view: 'table', reachOnly: false,
  map: 'all', rule: { rise: 10, months: 3 }, lf: { q: '', g: '', m: '', gr: '', mech: '', kind: '', src: '' }, movesAll: false, hubOpen: null, markRow: null, markSrc: null, askDel: null, mech: null, hash: null
};

export function setModel(model) { X = model; D = model.D; G = model.G; M = model.M; SRC = model.SRC; CH = model.CH; }
export function setLoaded({ world, gold, editionText }) { WORLD = world; GOLD = gold; EDITION_TEXT = editionText; }
export function setStage(s) { stage = s; }
// The live scene is on: scene.js decides it once, as the page starts, and turns it off for good when the stage fails.
export const live = () => document.documentElement.dataset.scene === 'live';

// the model's functions under the names the page code has always used
export const allRecs = () => X.allRecs();
export const srcOf = r => X.srcOf(r);
export const outcomeOf = r => X.outcomeOf(r);
export const gradeOf = r => X.gradeOf(r);
export const mechOf = (r, g) => X.mechOf(r, g);
export const recordsOf = (g, m) => X.recordsOf(g, m);
export const cellInfo = (g, m) => X.cellInfo(g, m);
export const cellName = (g, m) => X.cellName(g, m);
export const reachRanked = () => X.reachRanked();
export const methodName = m => X.methodName(m);
