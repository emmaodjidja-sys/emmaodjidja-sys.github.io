// The live stage in a bare harness page, with WebGL on (SwiftShader). Bundles the scene and the harness script itself.
// Run alone: node --test --test-concurrency=1 tests/browser/stage.test.mjs
//
// Every page runs on a synthetic frame clock: each requestAnimationFrame callback gets a timestamp that advances by a
// fixed step, so the scene sees the same frame times on any machine. Tests wait on frames drawn (debug().frames), never
// on wall-clock sleeps, and none skips itself on measured speed.
const STAGE_SRC = 'src/stage';

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { startServer } from '../../scripts/serve.mjs';

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(APP, 'tests/out/stage');
const GL_ARGS = ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];
const LONG = 300000;
const HOST_A = { x: 0, y: 0, width: 1200, height: 700 };
const CENTRE = { x: 300, y: 175, width: 600, height: 350 };
const KNOWN = /GPU stall due to ReadPixels/;

let server, browser;

// The synthetic clock. window.__wallMs keeps the real frame time, for the record only.
const CLOCK = step => {
  let t = 0, last = 0; const raf = window.requestAnimationFrame.bind(window);
  window.__wallMs = 0;
  window.__realFrame = cb => raf(cb);
  window.requestAnimationFrame = cb => raf(() => {
    const now = performance.now(); if (last) window.__wallMs = window.__wallMs ? window.__wallMs + (now - last - window.__wallMs) * .05 : now - last; last = now;
    cb(t += step);
  });
};

async function openHarness(query = '', { step = 50, dpr = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1220, height: 1240 }, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !KNOWN.test(m.text())) errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url()));
  page.on('response', r => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });
  await page.addInitScript(CLOCK, step);
  await page.goto(server.origin + '/praxis/financing/tests/browser/stage-harness.html' + query);
  await page.waitForFunction(() => window.ready || window.failed, null, { timeout: 60000 });
  const failed = await page.evaluate(() => window.failed);
  assert.equal(failed, undefined, failed);
  return { page, errors, close: () => ctx.close() };
}

const dbg = page => page.evaluate(() => { const d = window.s.debug(); delete d.cells; delete d.at; return d; });
// settled on a target: no morph running and both ends name it
const phase = (page, name, timeout = LONG) => page.waitForFunction(n => { const d = window.s.debug(); return !d.morphing && d.cur === n && d.target === n; }, name, { timeout, polling: 100 });
async function frames(page, n) {
  const f0 = (await dbg(page)).frames;
  await page.waitForFunction(f => window.s.debug().frames >= f, f0 + n, { timeout: LONG, polling: 20 });
}
const hostBox = (page, id) => page.evaluate(i => { const r = document.getElementById(i).getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, id);
async function shot(page, name, clip = HOST_A) {
  const buf = await page.screenshot({ clip });
  if (name) fs.writeFileSync(path.join(OUT, name), buf);
  return buf.toString('base64');
}

// Pixel statistics, worked out in the page so the test needs no image library.
// mean: average sRGB colour; vsColor: share of pixels whose largest channel difference to color exceeds tol;
// vsB: the same against a second image; at: one pixel.
function analyse(page, a, { b, color, tol = 12, at } = {}) {
  return page.evaluate(async ({ a, b, color, tol, at }) => {
    const load = async b64 => {
      const bmp = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
      return { w: bmp.width, h: bmp.height, d: g.getImageData(0, 0, bmp.width, bmp.height).data };
    };
    const A = await load(a), B = b ? await load(b) : null, n = A.w * A.h, d = A.d;
    const col = color ? [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)) : null;
    let r = 0, g = 0, bl = 0, vc = 0, vb = 0;
    for (let i = 0; i < n * 4; i += 4) {
      r += d[i]; g += d[i + 1]; bl += d[i + 2];
      if (col && Math.max(Math.abs(d[i] - col[0]), Math.abs(d[i + 1] - col[1]), Math.abs(d[i + 2] - col[2])) > tol) vc++;
      if (B && Math.max(Math.abs(d[i] - B.d[i]), Math.abs(d[i + 1] - B.d[i + 1]), Math.abs(d[i + 2] - B.d[i + 2])) > tol) vb++;
    }
    const px = at ? Array.from(d.slice((at[1] * A.w + at[0]) * 4, (at[1] * A.w + at[0]) * 4 + 3)) : null;
    return { mean: [r / n, g / n, bl / n], vsColor: vc / n, vsB: vb / n, at: px };
  }, { a, b, color, tol, at });
}
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);

// With time frozen mid-morph, shoot a frame, bake the dots where they are and restart the morph from there, shoot again.
// The two frames must match: the CPU bake reproduces the vertex shader.
async function bakeCheck(page, name) {
  await page.waitForFunction(() => window.s.debug().morphT >= .4, null, { timeout: LONG, polling: 20 });
  await page.evaluate(() => window.s.debugHold(true));
  await frames(page, 2);
  const a1 = await shot(page, name + '.png');
  await frames(page, 1);
  const held = await analyse(page, a1, { b: await shot(page, null) });
  const morphT = (await dbg(page)).morphT;
  assert.ok(await page.evaluate(() => window.s.debugBake()), 'the bake ran');
  const d = await dbg(page);
  assert.ok(d.morphing && d.morphT === 0, 'the morph restarted from the baked state');
  await frames(page, 2);
  const r = await analyse(page, a1, { b: await shot(page, name + '-after-bake.png') });
  console.log(`bake check ${name} at morphT ${morphT.toFixed(3)}: ${(r.vsB * 100).toFixed(3)} % of pixels differ (same frame drawn twice without a bake: ${(held.vsB * 100).toFixed(3)} %)`);
  assert.ok(r.vsB < .01, `${(r.vsB * 100).toFixed(2)} % of pixels changed across the bake`);
  await page.evaluate(() => window.s.debugHold(false));
}

// A dead stage: every method is safe, returns false where it returns a boolean, and nothing draws again.
async function deadCheck(page, errors, clip) {
  const before = await dbg(page);
  assert.equal(before.dead, true);
  const img0 = await shot(page, null, clip);
  const r = await page.evaluate(() => {
    const s = window.s, out = { threw: [], ret: {} }, parent = document.getElementById('gl').parentElement.id;
    const calls = {
      start: () => s.start(window.hostA, { plate: '16', palette: window.pal['16'] }),
      attach: () => s.attach(window.hostB, { plate: '09', palette: window.pal['09'], target: 'globe' }),
      goPlate: () => s.goPlate('09', window.pal['09']),
      setMode: () => s.setMode('columns'),
      setSelection: () => s.setSelection({ type: 'group', g: 'jnim' }),
      setInsets: () => s.setInsets({ l: 100 }),
      setClear: () => s.setClear({ x: 10, y: 10, w: 200, h: 100 }),
      zoom: () => s.zoom(1), reset: () => s.reset(), resize: () => s.resize(), kick: () => s.kick(),
      addPlate: () => s.addPlate('20', new Uint8Array(window.tones['16'].length), { pos: [.5, .5], gain: 1 })
    };
    for (const [k, f] of Object.entries(calls)) { try { out.ret[k] = f(); } catch (e) { out.threw.push(k + ': ' + e.message); } }
    document.dispatchEvent(new Event('visibilitychange'));
    out.parentKept = document.getElementById('gl').parentElement.id === parent;
    return out;
  });
  assert.deepEqual(r.threw, []);
  for (const k of ['start', 'attach', 'goPlate']) assert.equal(r.ret[k], false, k + ' returns false');
  assert.ok(r.parentKept, 'attach did not move the canvas');
  await page.evaluate(() => new Promise(done => { let n = 0; const tick = () => (++n < 10 ? window.__realFrame(tick) : done()); window.__realFrame(tick); }));
  const after = await dbg(page);
  assert.equal(after.frames, before.frames, 'nothing drew');
  assert.equal(after.running, false); assert.equal(after.dead, true); assert.equal(after.plate, before.plate);
  const same = await analyse(page, img0, { b: await shot(page, null, clip) });
  assert.ok(same.vsB === 0, 'the canvas was left as it was');
  assert.deepEqual(errors, []);
}

const wall = [];
const noteMs = async (page, label) => { wall.push(label + ' ' + (await page.evaluate(() => window.__wallMs)).toFixed(1) + ' ms'); };
// start on host A with plate 16, timing create (measured by the harness) plus start for the record
const built = [];
async function startTimed(page, palette, label) {
  const ms = await page.evaluate(p => { const t0 = performance.now(); window.s.start(window.hostA, { plate: '16', palette: p }); return window.createMs + performance.now() - t0; }, palette);
  built.push(label + ' ' + ms.toFixed(1) + ' ms');
}

before(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const common = { bundle: true, format: 'iife', minify: true, target: 'es2020', logLevel: 'warning' };
  await build({ ...common, entryPoints: [path.join(APP, STAGE_SRC, 'entry.js')], outfile: path.join(OUT, 'stage.js') });
  await build({ ...common, entryPoints: [path.join(APP, 'tests/browser/stage-harness.js')], outfile: path.join(OUT, 'harness.js') });
  server = await startServer({ port: 0 });
  browser = await chromium.launch({ channel: 'chrome', args: GL_ARGS });
});
after(async () => {
  if (wall.length) console.log('real frame time averages (headless SwiftShader, for the record): ' + wall.join('; '));
  if (built.length) console.log('create plus start (headless SwiftShader, for the record): ' + built.join('; '));
  if (browser) await browser.close();
  if (server) await server.close();
});

test('stage: plates, interrupted morphs, columns, globe, hosts, lost context', { timeout: 30 * 60000 }, async t => {
  const { page, errors, close } = await openHarness();
  const pal = await page.evaluate(() => window.pal);

  await t.test('one particle per printed dot', async () => {
    const d = await dbg(page);
    assert.equal(d.N, 47888);
    assert.equal(d.platesOnly, false);
  });

  await t.test('start prints plate 16 in its own inks', async () => {
    await startTimed(page, pal['16'], 'full stage');
    await phase(page, 'plate:16');
    await frames(page, 3);
    const d = await dbg(page);
    assert.deepEqual(d.host, { w: 1200, h: 700 });
    assert.equal(d.bg, pal['16'].ink4, 'the ground is the palette ink4');
    await shot(page, 'plate-16.png');
    const { mean } = await analyse(page, await shot(page, null, CENTRE));
    const mix = rgb(pal['16'].paper).map((v, i) => (v + rgb(pal['16'].ink4)[i]) / 2);
    assert.ok(dist(mean, mix) < dist(mean, [0, 0, 0]), `centre mean ${mean.map(Math.round)} is nearer black than the paper and ink4 mix ${mix}`);
    await noteMs(page, 'plate:16');
  });

  await t.test('adding a plate a second time keeps the laid-out target', async () => {
    const r = await page.evaluate(() => {
      window.s.addPlate('16', window.tones['16'], window.meta['16']);
      window.s.setMode('columns');
      return window.s.debugBuffers();
    });
    assert.ok(r.from > 1000, 'the columns morph starts from plate 16 where it was laid out, from-sum ' + r.from);
  });

  await t.test('goPlate 09 re-inks in red', async () => {
    await page.evaluate(p => window.s.goPlate('09', p), pal['09']);
    await phase(page, 'plate:09');
    await frames(page, 3);
    assert.equal((await dbg(page)).bg, pal['09'].ink4);
    await shot(page, 'plate-09.png');
    const { mean } = await analyse(page, await shot(page, null, CENTRE));
    assert.ok(mean[0] > mean[2], `mean red ${mean[0]} should exceed mean blue ${mean[2]}`);
    await noteMs(page, 'plate:09');
  });

  await t.test('a bake mid-morph (plate 09 to plate 16) leaves the picture as it was', async () => {
    await page.evaluate(p => window.s.goPlate('16', p), pal['16']);
    await bakeCheck(page, 'mid-morph');
    await phase(page, 'plate:16');
  });

  await t.test('goPlate 16 300 ms into a morph to 09 ends at plate 16 without a blank frame', async () => {
    const n09 = await page.evaluate(() => window.log.phases.filter(p => p === 'plate:09').length);
    await page.evaluate(p => window.s.goPlate('09', p), pal['09']);
    await frames(page, 6);                                        // six frames of 50 ms on the frame clock
    const mid = await dbg(page);
    assert.ok(mid.morphT > 0 && mid.morphT < 1, 'the first morph is running at the interruption, morphT ' + mid.morphT);
    await page.evaluate(p => window.s.goPlate('16', p), pal['16']);
    await frames(page, 1);
    const bg = (await dbg(page)).bg;
    const r = await analyse(page, await shot(page, 'interrupted.png'), { color: bg, tol: 8 });
    assert.ok(r.vsColor > .005, `only ${(r.vsColor * 100).toFixed(2)} % of pixels differ from the clear colour ${bg}`);
    await phase(page, 'plate:16');
    assert.equal(await page.evaluate(() => window.log.phases.filter(p => p === 'plate:09').length), n09, 'plate 09 never settled');
    assert.equal(await page.evaluate(() => window.log.phases.at(-1)), 'plate:16');
  });

  await t.test('setMode columns then globe', async () => {
    await page.evaluate(() => window.s.setMode('columns'));
    await phase(page, 'columns');
    await frames(page, 3);
    await shot(page, 'columns.png');
    await noteMs(page, 'columns');
    await page.evaluate(() => window.s.setMode('globe'));
    await bakeCheck(page, 'mid-morph-columns-globe');           // lighting, heat, column highlights and both matrices
    await phase(page, 'globe');
    await frames(page, 3);
    const d = await dbg(page);
    const g = await analyse(page, await shot(page, 'globe.png'), { at: [4, 4] });
    assert.ok(dist(g.at, rgb(d.bg)) <= 6, `corner pixel ${g.at} should be the ground ${d.bg} (linear mixing, sRGB output)`);
    await noteMs(page, 'globe');
    assert.deepEqual(await page.evaluate(() => window.log.phases.slice(-2)), ['columns', 'globe']);
  });

  await t.test('attach moves the canvas to a host of another size', async () => {
    await page.evaluate(p => window.s.attach(window.hostB, { plate: '09', palette: p, target: 'plate' }), pal['09']);
    assert.equal(await page.evaluate(() => document.getElementById('gl').parentElement.id), 'hostB');
    assert.deepEqual((await dbg(page)).host, { w: 800, h: 520 });
    await phase(page, 'plate:09');
    await frames(page, 3);
    const r = await analyse(page, await shot(page, 'attach-hostB-09.png', await hostBox(page, 'hostB')));
    assert.ok(r.mean[0] > r.mean[2], 'plate 09 in its red inks on host B');
    // the same host and the same target again: nothing restarts
    await page.evaluate(p => window.s.attach(window.hostB, { plate: '09', palette: p, target: 'plate' }), pal['09']);
    const d = await dbg(page);
    assert.equal(d.cur, 'plate:09'); assert.equal(d.target, 'plate:09'); assert.equal(d.morphing, false); assert.equal(d.morphT, 1); assert.equal(d.palT, 1);
  });

  await t.test('a host resized on every frame does not hold the plate morph back', async () => {
    try {
      await page.evaluate(p => window.s.goPlate('16', p), pal['16']);
      await frames(page, 1);
      const seen = [await dbg(page)];
      for (let i = 1; i <= 5; i++) {
        await page.evaluate(w => { window.hostB.style.width = w + 'px'; }, 800 - 10 * i);
        await frames(page, 1);
        seen.push(await dbg(page));
      }
      for (let i = 1; i < seen.length; i++) {
        assert.ok(seen[i].morphT > seen[i - 1].morphT, `morphT kept rising: ${seen.map(d => d.morphT.toFixed(3)).join(', ')}`);
        assert.equal(seen[i].target, 'plate:16');
      }
      // The observer reports after the frame's callbacks, so the last width lands one frame late or later. When two frames
      // pass in frames(page, 1) it has already landed before the last read, and the wait below then returns with no new
      // frame. So wait for the width, then for one more frame, and compare across that frame.
      await page.waitForFunction(() => window.s.debug().host.w === 750, null, { timeout: LONG, polling: 20 });
      const landed = await dbg(page);
      await frames(page, 1);
      const next = await dbg(page);
      const ts = [...seen, landed, next].map(d => d.frames + ':' + d.morphT.toFixed(3)).join(', ');
      assert.ok(landed.morphT >= seen.at(-1).morphT, `the last relayout kept the progress (frame:morphT) ${ts}`);
      assert.ok(next.morphT > landed.morphT, `still rising after the last resize (frame:morphT) ${ts}`);
      assert.equal(next.target, 'plate:16');
      await phase(page, 'plate:16');
    } finally {
      await page.evaluate(() => { window.hostB.style.width = '800px'; });
    }
  });

  await t.test('attach to the same host with another target morphs there and restarts nothing else', async () => {
    // The state the test before leaves, even when it failed: host B back at 800 px and plate 16 settled.
    await page.waitForFunction(() => window.s.debug().host.w === 800, null, { timeout: LONG, polling: 20 });
    await phase(page, 'plate:16');
    const f = (await dbg(page)).frames;
    await page.evaluate(p => window.s.attach(window.hostB, { plate: '16', palette: p, target: 'columns' }), pal['16']);
    const d = await dbg(page);
    assert.equal(d.target, 'columns'); assert.equal(d.cur, 'plate:16'); assert.equal(d.morphing, true);
    assert.deepEqual(d.host, { w: 800, h: 520 }); assert.equal(d.palT, 1, 'the palette was already in place');
    assert.equal(await page.evaluate(() => document.getElementById('gl').parentElement.id), 'hostB');
    assert.ok(d.frames >= f);
    await phase(page, 'columns');
  });

  await t.test('no page errors', () => {
    assert.deepEqual(errors, []);
  });

  await t.test('onLost fires when the context is lost, and the stage is dead after it', async () => {
    await page.evaluate(() => document.getElementById('gl').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await page.waitForFunction(() => window.log.lost === 1, null, { timeout: 30000 });
    assert.equal((await dbg(page)).running, false);
    await deadCheck(page, errors, await hostBox(page, 'hostB'));
    assert.equal(await page.evaluate(() => window.log.lost), 1);
  });
  await close();
});

test('stage: reduced motion lands at once', { timeout: 10 * 60000 }, async () => {
  const { page, errors, close } = await openHarness('?reduced');
  const pal = await page.evaluate(() => window.pal);
  const cur = await page.evaluate(p => {
    window.s.start(window.hostA, { plate: '16', palette: p });
    return window.s.debug().cur;
  }, pal['16']);
  assert.equal(cur, 'plate:16', 'start settled on the plate synchronously');
  const steps = await page.evaluate(p => {
    const out = [];
    window.s.goPlate('09', p['09']); out.push(window.s.debug().cur);
    window.s.setMode('globe'); out.push(window.s.debug().cur);
    window.s.attach(window.hostB, { plate: '16', palette: p['16'], target: 'columns' }); out.push(window.s.debug().cur, window.s.debug().host.w);
    return out;
  }, pal);
  assert.deepEqual(steps, ['plate:09', 'globe', 'columns', 800]);
  await page.waitForFunction(() => window.s.debug().frames > 0 && window.log.phases.at(-1) === 'columns', null, { timeout: LONG });
  await shot(page, 'reduced-columns-hostB.png', await hostBox(page, 'hostB'));
  assert.deepEqual(errors, []);
  await close();
});

// A resize applied inside a frame must not reset the frame clock: on 100 ms frames every frame moves the morph by the
// clamped step of 50 ms, whether or not it applied a resize.
test('stage: a resize inside a frame keeps the measured frame time', { timeout: 10 * 60000 }, async () => {
  const { page, errors, close } = await openHarness('?small', { step: 100 });
  const pal = await page.evaluate(() => window.pal);
  await page.evaluate(p => window.s.start(window.hostA, { plate: '16', palette: p }), pal['16']);
  await phase(page, 'plate:16');
  const r = await page.evaluate(p => new Promise(done => {
    window.s.goPlate('09', p);
    const seen = [];
    let n = 0;
    const tick = () => {
      const d = window.s.debug();
      seen.push({ f: d.frames, t: d.morphT, w: d.host.w, morphing: d.morphing });
      if (n < 5) window.hostA.style.width = (390 - 10 * n) + 'px';
      if (++n < 12) requestAnimationFrame(tick); else done(seen);
    };
    requestAnimationFrame(tick);
  }), pal['09']);
  const per = .05 / 1.9, pairs = [];
  for (let i = 1; i < r.length; i++) {
    const a = r[i - 1], b = r[i], df = b.f - a.f;
    if (df > 0 && a.morphing && b.morphing) pairs.push({ w: b.w, step: (b.t - a.t) / df });
  }
  const msg = 'morphT per frame (expected ' + per.toFixed(5) + '): ' + pairs.map(q => q.w + ':' + q.step.toFixed(5)).join(', ');
  assert.ok(pairs.length >= 8, msg);
  assert.ok(new Set(pairs.map(q => q.w)).size >= 5, 'the resizes landed during the window: ' + msg);
  for (const q of pairs) assert.ok(Math.abs(q.step - per) < 1e-6, msg);
  assert.deepEqual(errors, []);
  await close();
});

// Once the stage is dead, a drag that began before the death ends without a pick or a hover.
test('stage: pointer handlers do nothing on a dead stage', { timeout: 10 * 60000 }, async () => {
  const { page, errors, close } = await openHarness('?small');
  const pal = await page.evaluate(() => window.pal);
  await page.evaluate(p => window.s.start(window.hostA, { plate: '16', palette: p }), pal['16']);
  await phase(page, 'plate:16');
  await page.evaluate(() => window.s.setMode('globe'));
  await phase(page, 'globe');
  const box = await hostBox(page, 'hostA'), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.evaluate(() => document.getElementById('gl').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await page.waitForFunction(() => window.log.lost === 1, null, { timeout: 30000 });
  const before = await page.evaluate(() => ({ picks: window.log.picks, hovers: window.log.hovers }));
  await page.mouse.up();
  await page.mouse.move(cx + 40, cy + 20);
  await page.mouse.move(cx + 80, cy - 30);
  await page.evaluate(() => new Promise(done => window.__realFrame(() => window.__realFrame(done))));
  const after = await page.evaluate(() => ({ picks: window.log.picks, hovers: window.log.hovers }));
  assert.deepEqual(after, before, 'no pick and no hover after the death');
  assert.equal((await dbg(page)).dead, true);
  assert.deepEqual(errors, []);
  await close();
});

// The five plate-only pages build the stage without land, hubs, flows, cells, rows or columns.
test('stage: a plates-only stage prints plates and builds no globe or columns', { timeout: 10 * 60000 }, async () => {
  const { page, errors, close } = await openHarness('?plates');
  const pal = await page.evaluate(() => window.pal);
  await startTimed(page, pal['16'], 'plates-only stage');
  await phase(page, 'plate:16');
  const d0 = await dbg(page);
  assert.equal(d0.N, 47888);
  assert.equal(d0.platesOnly, true);

  await page.evaluate(p => window.s.goPlate('09', p), pal['09']);
  await phase(page, 'plate:09');
  await frames(page, 3);
  const c = await analyse(page, await shot(page, 'plates-only-09.png', CENTRE));
  assert.ok(c.mean[0] > c.mean[2], `mean red ${c.mean[0]} should exceed mean blue ${c.mean[2]}`);

  await page.evaluate(p => window.s.attach(window.hostB, { plate: '09', palette: p, target: 'plate' }), pal['09']);
  assert.equal(await page.evaluate(() => document.getElementById('gl').parentElement.id), 'hostB');
  assert.deepEqual((await dbg(page)).host, { w: 800, h: 520 });
  await phase(page, 'plate:09');
  await frames(page, 3);
  const b = await analyse(page, await shot(page, 'plates-only-hostB-09.png', await hostBox(page, 'hostB')));
  assert.ok(b.mean[0] > b.mean[2], 'plate 09 in its red inks on host B');

  // globe and columns do nothing; the calls that steer them are safe
  const threw = await page.evaluate(() => {
    const s = window.s, out = [];
    const calls = [() => s.setMode('globe'), () => s.setMode('columns'), () => s.setSelection({ type: 'group', g: 'jnim' }),
      () => s.setInsets({ l: 100 }), () => s.zoom(1), () => s.reset(), () => s.setSelection(null), () => s.setInsets({ l: 0 })];
    for (const f of calls) { try { f(); } catch (e) { out.push(e.message); } }
    return out;
  });
  assert.deepEqual(threw, []);
  await frames(page, 6);
  const d1 = await dbg(page);
  assert.equal(d1.target, 'plate:09'); assert.equal(d1.cur, 'plate:09'); assert.equal(d1.morphing, false);
  const phases = await page.evaluate(() => window.log.phases);
  assert.ok(!phases.includes('globe') && !phases.includes('columns'), 'phases: ' + phases.join(', '));

  // pointer movement and a click over the canvas reach neither onPick nor onHover
  const box = await hostBox(page, 'hostB'), cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.move(cx + 40, cy + 20);
  await page.mouse.click(cx + 40, cy + 20);
  await page.mouse.move(cx - 60, cy - 30);
  await frames(page, 2);
  assert.deepEqual(await page.evaluate(() => ({ picks: window.log.picks, hovers: window.log.hovers })), { picks: 0, hovers: 0 });

  // some of the globe and column inputs without the rest is a caller's mistake
  const msg = await page.evaluate(() => {
    try { window.TFTStage.create({ canvas: document.createElement('canvas'), grid: { w: 1, h: 1 }, land: { n: 0, b64: '' } }); return 'no error'; } catch (e) { return e.message; }
  });
  assert.match(msg, /\bcells\b/);

  assert.deepEqual(errors, []);
  await close();
});

// The slow-machine guard on the frame clock. Frames during the first scatter morph do not count; then each 90 counted
// frames over 45 ms on average take one step.
async function slowRun({ step, dpr, until }) {
  const h = await openHarness('?adaptive&small', { step, dpr });
  const pal = await h.page.evaluate(() => window.pal);
  await h.page.evaluate(p => window.s.start(window.hostA, { plate: '16', palette: p }), pal['16']);
  await h.page.waitForFunction(u => { const d = window.s.debug(); return d.dead || d.perfCount >= u; }, until, { timeout: LONG, polling: 50 });
  return h;
}

test('stage: the slow-machine guard', { timeout: 30 * 60000 }, async t => {
  await t.test('100 ms frames at pixel ratio 2: two pixel-ratio steps, bloom off, then onSlow once and a dead stage', async () => {
    const { page, errors, close } = await slowRun({ step: 100, dpr: 2, until: 1e9 });
    const d = await dbg(page);
    assert.deepEqual(d.slowSteps, [['dpr', 90], ['dpr', 180], ['bloom', 270], ['slow', 360]]);
    assert.equal(d.dpr, 1); assert.equal(d.bloom, false); assert.equal(d.running, false);
    assert.equal(await page.evaluate(() => window.log.slow), 1);
    await deadCheck(page, errors, await hostBox(page, 'hostA'));
    assert.equal(await page.evaluate(() => window.log.slow), 1, 'onSlow fired once');
    await close();
  });

  await t.test('800 ms frames at pixel ratio 1: the guard still counts them, bloom off at 90, onSlow at 180', async () => {
    const { page, errors, close } = await slowRun({ step: 800, dpr: 1, until: 1e9 });
    const d = await dbg(page);
    assert.deepEqual(d.slowSteps, [['bloom', 90], ['slow', 180]]);
    assert.equal(await page.evaluate(() => window.log.slow), 1);
    await deadCheck(page, errors, await hostBox(page, 'hostA'));
    await close();
  });

  await t.test('16 ms frames: no step fires', async () => {
    const { page, errors, close } = await slowRun({ step: 16, dpr: 2, until: 370 });
    const d = await dbg(page);
    assert.ok(d.perfCount >= 370);
    assert.deepEqual(d.slowSteps, []);
    assert.equal(d.dead, false); assert.equal(d.running, true); assert.equal(d.bloom, true); assert.equal(d.dpr, 2);
    assert.equal(await page.evaluate(() => window.log.slow), 0);
    assert.deepEqual(errors, []);
    await close();
  });
});
