/**
 * Жест «Похвалить Чиби» (runtime/electron-helper/shared-core.js): курсор рисует круг вокруг головы.
 * Чистая логика детектора проверяется без Electron. Та же функция встроена в lib/client.js.
 * Запуск: node --test scripts/tests/praise-gesture.test.mjs (входит в npm run test:ui).
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const coreUrl = new URL('../../runtime/electron-helper/shared-core.js', import.meta.url);
const ctx = vm.createContext({ console, URL, TextEncoder, TextDecoder, setTimeout, clearTimeout });
vm.runInContext(fs.readFileSync(fileURLToPath(coreUrl), 'utf8'), ctx);
const { createPraiseGesture } = ctx.PetShared;
const SIZE = 462;

function seeded(seed) {
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
}

function circlePoints(radius, turns, steps, jitter = 0, seed = 1) {
  const rnd = seeded(seed);
  const pts = [];
  for (let i = 0; i <= turns * steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = radius + (rnd() - 0.5) * 2 * jitter;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

function run(points, options = {}) {
  const gesture = createPraiseGesture({ maxRadius: 0.5, ...options });
  let hits = 0;
  let now = 1000;
  for (const [x, y] of points) {
    if (gesture.feed(x, y, now, SIZE)) hits++;
    now += 16;
  }
  return { hits, gesture };
}

describe('Похвалить Чиби — детектор круга вокруг головы', () => {
  test('один полный оборот по часовой и против — срабатывает', () => {
    assert.equal(run(circlePoints(80, 1, 48)).hits, 1);
    assert.equal(run(circlePoints(80, 1, 48).map(([x, y]) => [x, -y])).hits, 1);
  });

  test('меньше 0.8 оборота мало; 0.9 — уже да', () => {
    assert.equal(run(circlePoints(80, 0.5, 48)).hits, 0);
    assert.equal(run(circlePoints(80, 0.7, 48)).hits, 0);
    assert.equal(run(circlePoints(80, 0.9, 48)).hits, 1);
  });

  test('узкие и широкие круги вокруг головы тоже считаются', () => {
    assert.equal(run(circlePoints(16, 1, 48)).hits, 1);
    assert.equal(run(circlePoints(220, 1, 48)).hits, 1);
  });

  test('неровный круг с дрожанием курсора всё равно распознаётся', () => {
    assert.equal(run(circlePoints(80, 1.1, 60, 15, 3)).hits, 1);
    assert.equal(run(circlePoints(100, 1.2, 60, 25, 7)).hits, 1);
  });

  test('мелкое дрожание на месте, дуги туда-обратно и прямая — не срабатывают', () => {
    const rnd = seeded(42);
    let x = 0;
    let y = -70;
    const jitter = [];
    for (let i = 0; i < 600; i++) {
      x += (rnd() - 0.5) * 14;
      y += (rnd() - 0.5) * 14;
      if (Math.hypot(x, y) > 120) { x *= 0.3; y *= 0.3; }
      jitter.push([x, y]);
    }
    assert.equal(run(jitter).hits, 0);

    const arcs = [];
    for (let k = 0; k < 5; k++) {
      for (let i = 0; i <= 24; i++) arcs.push([Math.cos((i / 48) * Math.PI * 2) * 80, Math.sin((i / 48) * Math.PI * 2) * 80]);
      for (let i = 24; i >= 0; i--) arcs.push([Math.cos((i / 48) * Math.PI * 2) * 80, Math.sin((i / 48) * Math.PI * 2) * 80]);
    }
    assert.equal(run(arcs).hits, 0);

    const line = [];
    for (let i = 0; i <= 40; i++) line.push([-100 + i * 5, -10]);
    assert.equal(run(line).hits, 0);
  });

  test('слишком близко к центру и слишком далеко — не круг по голове', () => {
    assert.equal(run(circlePoints(8, 2, 48)).hits, 0);
    assert.equal(run(circlePoints(240, 2, 48)).hits, 0);
  });

  test('пауза дольше 500 мс сбрасывает попытку', () => {
    const pts = circlePoints(80, 1, 48);
    const gesture = createPraiseGesture({ maxRadius: 0.3 });
    let hits = 0;
    for (let i = 0; i < pts.length; i++) {
      const now = 1000 + i * 16 + (i >= 24 ? 600 : 0);
      if (gesture.feed(pts[i][0], pts[i][1], now, SIZE)) hits++;
    }
    assert.equal(hits, 0);
  });

  test('два оборота подряд — два срабатывания, и reset() сбрасывает прогресс', () => {
    assert.equal(run(circlePoints(80, 2, 48)).hits, 2);
    const gesture = createPraiseGesture({ maxRadius: 0.5 });
    const pts = circlePoints(80, 0.7, 48);
    let now = 1000;
    for (const [x, y] of pts) gesture.feed(x, y, now += 16, SIZE);
    assert.ok(gesture.progress() > 0);
    gesture.reset();
    assert.equal(gesture.progress(), 0);
  });
});
