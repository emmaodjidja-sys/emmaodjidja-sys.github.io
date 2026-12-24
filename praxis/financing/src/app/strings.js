/* Labels shown on the page. */
export const W_LABEL = ['No income recorded', 'Reported', 'Regular source', 'Major source', 'Main source'];
export const W_LABEL_CH = ['Not recorded', 'Reported', 'In use', 'Main channel', 'Main channel'];
export const R_LABEL = ['Out of community reach', 'Indirect reach', 'Direct lever, untested', 'Working precedent'];
export const MECH_LABEL = { raise: 'Raise', use: 'Use', move: 'Move', store: 'Store', manage: 'Manage', obscure: 'Obscure', response: 'Response' };
export const STEP_LABEL = { take: 'Take', convert: 'Convert' };
export const GRADE_LABEL = { A: 'Official source', B: 'Research source', C: 'Press or single account' };
// what a mark's ink says about the evidence behind it
export const MODE_LABEL = { solid: 'Official or research, recent', screen: 'Press, single or contested, recent', ring: '2023 or older' };
export const VERB = { tax: 'collect taxes or zakat', toll: 'charge road or sea tolls', kfr: 'kidnap for ransom', gold: 'earn from gold or other mining', herd: 'take or tax livestock', loot: 'loot or rob', trade: 'earn from contraband or trade', drug: 'earn from drugs', biz: 'run businesses or hold property', gift: 'collect donations', net: 'receive money from their wider network' };
// before the sources a record names for what came after the report it cites
export const NEXT = 'What happened next';
export const FLAG = { contested: 'Estimates differ.', single: 'Single account.' };
// The six sentences the Limits page and the feed both give for how to read the tracker.
export const READING = {
  scope: 'Groups the UN Monitoring Team reports on in Africa and Asia, with what FATF, UN panels and field researchers add. Each record is one statement from one source. A record of a court case can name further sources for what happened next.',
  weights: 'Five weights, from 0 to 4. For raising money: no income recorded, reported, regular, major, main. For moving it: not recorded, reported, in use, and main channel at both 3 and 4. Where a group\'s network transfers go out, the row reads pays out to other groups, at 0. Each weight is this edition\'s reading of the sources and each file states its basis. None is a dollar amount.',
  ink: 'Solid: at least one official or research record from 2024 or later, flagged neither single nor contested. Screened: evidence from 2024 or later, all of it press, a single account or contested; an older official or research record leaves it screened. Ring: nothing newer than 2023.',
  reach: 'Four levels: out of reach, indirect, direct lever untested, working precedent. Reach is this edition\'s assessment, and each file writes out its caution.',
  mechanisms: 'Every record is filed under one of six mechanisms, or under a seventh, response, for what states and others do against a group\'s money. Some are filed under a second mechanism too. A mechanism with no record says so.',
  grades: 'A: UN bodies, FATF, governments. B: research organisations. C: press, or one unconfirmed account. Where a report was read through press coverage, its source line says so.'
};
// The live stage's note on its columns: sparse is the screened ink, hollow the ring, as modeOf decides them.
export const COLUMNS = 'The table, stood up. Height is weight. Sparse columns stand on recent evidence that is all press, single accounts or contested; hollow ones have nothing newer than 2023. A lit base marks money within reach.';
