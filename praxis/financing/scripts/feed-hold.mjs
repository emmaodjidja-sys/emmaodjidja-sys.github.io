// What the tracker leaves out of the wallet files by the owner's decision of 26 December 2026: every TRX figure, and
// every `reactivated` event. The engine's export holds both, so run this on src/wallets after each export:
//   node scripts/feed-hold.mjs
// The build stops when src/wallets still holds either. It also takes both out of the copies that earlier versions
// published, and out of the change log, the one time a saved copy is changed (section 10.5 of the guide).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const HELD_ASSET = 'TRX';
export const HELD_EVENT = 'reactivated';
export const HELD_REASON = 'not_published';

const text = o => JSON.stringify(o, null, 2) + '\n';
const names = list => list.some(x => x.asset === HELD_ASSET);

// The measures with no TRX figure. A wallet or an entry that had one, or withheld it for another reason, says it is not published.
export function holdMetrics(t) {
  const m = JSON.parse(t);
  let cut = false;
  const hold = x => {
    if (!names(x.flows) && !x.withheld.some(w => w.asset === HELD_ASSET && w.reason !== HELD_REASON)) return x;
    cut = true;
    return { ...x, flows: x.flows.filter(f => f.asset !== HELD_ASSET), withheld: [...x.withheld.filter(w => w.asset !== HELD_ASSET), { asset: HELD_ASSET, reason: HELD_REASON }] };
  };
  const held = { ...m, wallets: m.wallets.map(hold), entries: m.entries.map(hold) };
  return cut ? text(held) : t;
}
// The events with none of the held type.
export function holdEvents(t) {
  const all = JSON.parse(t), kept = all.filter(e => e.type !== HELD_EVENT);
  return kept.length < all.length ? text(kept) : t;
}
export const heldEventIds = t => new Set(JSON.parse(t).filter(e => e.type === HELD_EVENT).map(e => e.id));
// The change log with those events named in no entry.
export function holdLog(changes, ids) {
  if (!ids.size) return changes;
  return changes.map(c => c.wallets?.events?.some(id => ids.has(id)) ? { ...c, wallets: { ...c.wallets, events: c.wallets.events.filter(id => !ids.has(id)) } } : c);
}
// The schema of the measures, with the reason the held figures give.
export function holdSchema(t) {
  if (t.includes(`"${HELD_REASON}"`)) return t;
  const swap = (s, from, to) => { if (s.split(from).length !== 2) throw new Error(`wallet_metrics.schema.json no longer holds ${from} once. Bring scripts/feed-hold.mjs up to date with it.`); return s.replace(from, () => to); };
  return swap(swap(t, '"enum": ["inflow_not_listed"]', `"enum": ["inflow_not_listed", "${HELD_REASON}"]`),
    'empty when nothing is withheld. inflow_not_listed:', `empty when nothing is withheld. ${HELD_REASON}: the tracker publishes no figure for the asset. inflow_not_listed:`);
}

// Stops the build when a file to publish still holds what is left out.
export function assertHeld(wallets) {
  const found = [holdMetrics(wallets['wallet_metrics.json']) !== wallets['wallet_metrics.json'] && `${HELD_ASSET} figures`, heldEventIds(wallets['wallet_changes.json']).size && `${HELD_EVENT} events`].filter(Boolean);
  if (found.length) throw new Error(`src/wallets holds ${found.join(' and ')}, which the tracker does not publish. Run node scripts/feed-hold.mjs, then build again.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/wallets');
  for (const [f, hold] of [['wallet_metrics.json', holdMetrics], ['wallet_changes.json', holdEvents], ['schemas/wallet_metrics.schema.json', holdSchema]]) {
    const p = path.join(at, f), was = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n'), now = hold(was);
    if (now !== was) fs.writeFileSync(p, now);
    console.log(`${f} ${now === was ? 'unchanged' : 'held'}`);
  }
}
