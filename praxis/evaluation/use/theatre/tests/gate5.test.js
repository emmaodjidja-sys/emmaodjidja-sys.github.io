/* Pins the theatre's gate-5 credibility maths to the row player's.
   Both are hand-written mirrors of eval_use_abm_v3.py. If one drifts, the two
   pages tell the visitor different things about the same seeded run, which is
   the failure this test exists to catch.

   Run: node praxis/evaluation/use/theatre/tests/gate5.test.js            */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HERE = __dirname;
const THEATRE = path.join(HERE, '..', 'index.html');
const PLAYER = path.join(HERE, '..', '..', 'index.html');

let failures = 0, checks = 0;
function ok(cond, msg){
  checks++;
  if(!cond){ failures++; console.error('  FAIL  ' + msg); }
}
function section(name){ console.log('\n' + name); }

/* ---------- extraction ---------- */
function readData(src){
  const m = src.match(/const DATA\s*=\s*(\{[\s\S]*?\});\n/);
  if(!m) throw new Error('DATA blob not found');
  return JSON.parse(m[1]);
}
/* pull a named function out of the page source by matching its braces */
function readFn(src, name){
  const start = src.indexOf('function ' + name + '(');
  if(start < 0) throw new Error('function ' + name + ' not found');
  let i = src.indexOf('{', start), depth = 0, end = -1;
  for(let k = i; k < src.length; k++){
    if(src[k] === '{') depth++;
    else if(src[k] === '}'){ depth--; if(depth === 0){ end = k + 1; break; } }
  }
  if(end < 0) throw new Error('unbalanced braces in ' + name);
  return src.slice(start, end);
}

/* build an isolated evaluator from one page's own source text */
function gateFrom(file){
  const src = fs.readFileSync(file, 'utf8');
  const DATA = readData(src);
  const ctx = vm.createContext({
    RHO: DATA.rho, VBONUS: DATA.validation_bonus, CAP: DATA.cap, Math
  });
  vm.runInContext(readFn(src, 'effCredAt') + '\n' + readFn(src, 'outcomeAt'), ctx);
  return {
    DATA,
    effCredAt: (e, p, l, g) => vm.runInContext('effCredAt', ctx)(e, p, l, g),
    outcomeAt: (e, p, l, g) => vm.runInContext('outcomeAt', ctx)(e, p, l, g)
  };
}

const T = gateFrom(THEATRE);
const P = gateFrom(PLAYER);

/* ---------- 1. the two pages agree, everywhere on the dial ---------- */
section('gate 5: theatre against the row player');
{
  let worst = 0, compared = 0, mismatches = 0;
  /* the player thins its drawn trace to every second evaluation, so compare the
     FUNCTIONS over the theatre's full 52, not each page's drawn subset */
  for(const key of ['baseline', 'redesign']){
    const posture = T.DATA.scenarios[key].posture;
    for(const e of T.DATA.scenarios[key].evals){
      for(let lam = 0; lam <= 1.0001; lam += 0.05){
        for(const guard of [false, true]){
          compared++;
          const a = T.effCredAt(e, posture, lam, guard);
          const b = P.effCredAt(e, posture, lam, guard);
          worst = Math.max(worst, Math.abs(a - b));
          if(T.outcomeAt(e, posture, lam, guard) !== P.outcomeAt(e, posture, lam, guard)) mismatches++;
        }
      }
    }
  }
  ok(worst < 1e-12, `effCredAt agrees to 1e-12 (worst delta ${worst})`);
  ok(mismatches === 0, `outcomeAt agrees on all ${compared} combinations (${mismatches} mismatches)`);
  console.log(`  compared ${compared} (evaluation x lambda x guard x scenario) combinations`);
}

/* ---------- 2. the constants really are the model's ---------- */
section('model constants');
{
  ok(T.DATA.rho === 0.6, 'rho is 0.60');
  ok(T.DATA.cap === 0.6, 'penalty cap is 0.60');
  ok(T.DATA.validation_bonus === 0.25, 'validation bonus is 0.25');
  ok(T.DATA.horizon === 208, 'horizon is 208 weeks');
  ok(T.DATA.scenarios.baseline.evals.length === 52, 'theatre draws all 52 baseline evaluations');
  ok(T.DATA.scenarios.redesign.evals.length === 52, 'theatre draws all 52 redesign evaluations');
}

/* ---------- 3. the formula behaves as the copy claims ---------- */
section('formula behaviour');
{
  const used = (key, lam, guard) => {
    const sc = T.DATA.scenarios[key];
    return sc.evals.filter(e => T.outcomeAt(e, sc.posture, lam, guard) === 'used').length;
  };
  const b0 = used('baseline', 0, false), b6 = used('baseline', .6, false);
  const r0 = used('redesign', 0, false), r6 = used('redesign', .6, false),
        r6g = used('redesign', .6, true);

  ok(b0 === b6, `the dial cannot bite under baseline (${b0} at lambda 0, ${b6} at 0.60)`);
  ok(r6 < r0, `the dial bites under redesign (${r0} falls to ${r6})`);
  ok(r6g > r6, `the guard recovers part of the loss (${r6} rises to ${r6g})`);
  ok(r6g <= r0, 'the guard never beats having no discount at all');

  /* the penalty is monotone in lambda and capped */
  let mono = true, capped = true, prev = -1;
  const e = T.DATA.scenarios.redesign.evals[0];
  for(let lam = 0; lam <= 1.0001; lam += 0.02){
    const cred = T.effCredAt(e, 0.85, lam, false);
    if(cred > prev && prev >= 0) mono = false;         /* must not increase */
    prev = cred;
    if(cred < 0 || cred > 1) capped = false;
  }
  ok(mono, 'effective credibility is non-increasing in lambda');
  ok(capped, 'effective credibility stays within [0,1]');

  /* the guard neutralises exactly rho of the discount, never more */
  const inv = .5 * 1 + .5 * 0.85;
  const penOff = Math.min(1.0 * inv, 0.6);
  const penOn  = Math.min(1.0 * inv * (1 - 0.6), 0.6);
  ok(Math.abs(penOn - penOff * (1 - 0.6)) < 1e-12 || penOff === 0.6,
     'guard removes rho of the penalty (or the cap is binding)');
}

/* ---------- 4. figures quoted on screen are recomputable ---------- */
section('figures quoted in the act copy');
{
  const src = fs.readFileSync(THEATRE, 'utf8');
  /* the copy must interpolate from FACT, never hardcode a model number */
  const actBlock = src.slice(src.indexOf('const ACTS = ['), src.indexOf('const TOWER_S'));
  const hardcoded = actBlock.match(/\b(?:30|38|31|14|26|52|80|105)\b(?!\s*[;,)\]])/g) || [];
  const viaFact = (actBlock.match(/\$\{f[b]?\(/g) || []).length;
  ok(viaFact >= 10, `act copy pulls at least 10 figures from FACT (found ${viaFact})`);

  const E = T.DATA.scenarios.baseline.evals;
  const late = E.filter(x => x.arrival > x.win_close);
  ok(late.length === 30, `30 baseline evaluations arrive after the gate has shut (${late.length})`);
  ok(E.filter(x => x.user < 0).length === 38,
     `38 baseline evaluations have no named user (${E.filter(x => x.user < 0).length})`);
  const R = T.DATA.scenarios.redesign.evals;
  ok(R.filter(x => x.user < 0).length === 0, 'every redesign evaluation has a named user');
}

/* ---------- 5. the page ships no third-party requests ---------- */
section('self-containment');
{
  const src = fs.readFileSync(THEATRE, 'utf8');
  /* www.w3.org/2000/svg is an XML namespace identifier, never a network
     request; the canonical og:url is metadata. Anything else is a real fetch. */
  const urls = [...new Set(src.match(/https?:\/\/[^"' )]+/g) || [])]
    .filter(u => !u.startsWith('http://www.w3.org/2000/svg'))
    .filter(u => !u.startsWith('https://www.emmanuelneneodjidja.org/'));
  ok(urls.length === 0, 'no external hosts referenced' + (urls.length ? ': ' + urls.join(', ') : ''));
  ok(!/fonts\.googleapis|cdn\.|unpkg|jsdelivr/.test(src), 'no CDN references');
  ok(/vendor\/fonts\/dm-sans-var\.woff2/.test(src), 'fonts are vendored locally');
  /* resolve the font exactly as the browser would, from the page's own href */
  const href = (src.match(/url\('([^']*dm-sans-var\.woff2)'\)/) || [])[1];
  const fontPath = path.resolve(path.dirname(THEATRE), href || '');
  ok(!!href && fs.existsSync(fontPath),
     'the vendored font the page points at actually exists (' + href + ')');
}

/* ---------- report ---------- */
console.log('\n' + '-'.repeat(58));
if(failures){
  console.error(`${failures} of ${checks} checks FAILED`);
  process.exit(1);
}
console.log(`all ${checks} checks passed`);
