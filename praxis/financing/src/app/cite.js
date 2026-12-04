/* The one cite line for the page and the feed. Pure: it imports only the date helpers. */
import { MONTHS, fmtDate } from './util.js';

export const HOME = 'https://www.emmanuelneneodjidja.org/praxis/financing/';
const today = () => new Date().toISOString().slice(0, 10);
const day = v => String(v).slice(0, 10);

// the line a reader pastes into a reference list: the edition's date, then the version of the data
export const citeText = ({ edition, version }) => {
  const ed = edition.split('-');
  return `PRAXIS. Terrorism Financing Tracker, edition of ${+ed[2]} ${MONTHS[+ed[1] - 1]} ${ed[0]}, version ${version || today()}. ${HOME}`;
};
// the footer line: the edition, and the day of the latest version when it differs
export const editionLine = ({ edition, version }) => {
  const base = `Edition of ${fmtDate(edition)}`;
  return version && day(version) !== edition ? `${base}, updated ${fmtDate(day(version))}` : base;
};
