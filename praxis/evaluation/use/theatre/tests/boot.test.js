/* Boots the built theatre headlessly and asserts it renders.
   Three scroll depths (opening, mid act two, free play) plus a
   reduced-motion pass. Zero console errors tolerated at any depth.

   Run: node praxis/evaluation/use/theatre/tests/boot.test.js        */

const path = require('path');
const puppeteer = require('puppeteer');

const PAGE = 'file:///' + path.join(__dirname, '..', 'index.html').replace(/\\/g, '/');

async function canvasMetrics(page){
  /* painted = fraction of sampled pixels that are opaque at all. A canvas that
     was never drawn to is transparent black, so this collapses to zero.
     lit = fraction of the OPAQUE pixels that differ from the raw field colour.
     A painted but empty field gives painted 1, lit 0. Both must hold. */
  return page.evaluate(() => {
    const c = document.getElementById('sky');
    if(!c || !c.width || !c.height) return { painted:0, lit:0, w:c?c.width:0, h:c?c.height:0 };
    const x = c.getContext('2d');
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let painted = 0, lit = 0, n = 0;
    for(let i = 0; i < d.length; i += 4 * 97){
      n++;
      if(d[i+3] > 250){
        painted++;
        if(Math.abs(d[i] - 11) + Math.abs(d[i+1] - 17) + Math.abs(d[i+2] - 32) > 18) lit++;
      }
    }
    return { painted: painted / n, lit: painted ? lit / painted : 0, w: c.width, h: c.height };
  });
}

async function run(reducedMotion){
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900 });
  if(reducedMotion) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const errors = [];
  page.on('console', m => { if(m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(PAGE, { waitUntil: 'networkidle0' });

  const depths = [0.02, 0.30, 0.95];
  const metrics = [];
  for(const f of depths){
    await page.evaluate(fr => {
      const h = document.documentElement.scrollHeight - innerHeight;
      scrollTo(0, Math.round(h * fr));
    }, f);
    await new Promise(r => setTimeout(r, 1400));
    metrics.push(await canvasMetrics(page));
  }

  /* act copy must be visible somewhere mid-scroll */
  const actVisible = await page.evaluate(() =>
    !!document.querySelector('.act.on') || !!document.querySelector('.deck.on'));

  await browser.close();
  return { errors, metrics, actVisible };
}

(async () => {
  let failures = 0;
  const ok = (cond, msg) => { if(!cond){ failures++; console.error('  FAIL  ' + msg); } };

  for(const rm of [false, true]){
    const r = await run(rm);
    const tag = rm ? '[reduced motion] ' : '';
    ok(r.errors.length === 0, tag + 'console errors: ' + r.errors.join(' | '));
    r.metrics.forEach((m, i) => {
      ok(m.w > 0 && m.h > 0, tag + 'canvas has zero backing size at depth ' + i);
      ok(m.painted > 0.98, tag + 'canvas not fully painted at depth ' + i + ' (' + m.painted.toFixed(3) + ')');
      ok(m.lit > 0.06, tag + 'too little drawn content at depth ' + i + ' (' + m.lit.toFixed(3) + ')');
    });
    ok(r.actVisible, tag + 'no act copy or deck visible at final depth');
    console.log(tag + 'painted/lit per depth: ' + r.metrics.map(m => m.painted.toFixed(3) + '/' + m.lit.toFixed(3)).join(', '));
  }

  console.log(failures === 0 ? '\nboot test PASS' : '\nboot test FAIL (' + failures + ')');
  process.exit(failures === 0 ? 0 : 1);
})();
