/**
 * Связка жеста «Похвалить Чиби» в desktop-helper: onMouseMove → детектор → playPraiseReaction.
 * Петля PetSprite подменена минимальным двойником; проверяем реальные sprite/input.js и shared-core.js.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = new URL('../../runtime/electron-helper/', import.meta.url);
const read = (rel) => fs.readFileSync(fileURLToPath(new URL(rel, root)), 'utf8');
const ctx = vm.createContext({
  console: { log() {}, warn() {}, error() {} },
  URL, TextEncoder, TextDecoder, setTimeout, clearTimeout,
  performance: { now: () => ctx.__now },
  __now: 1000,
});
vm.runInContext(read('shared-core.js'), ctx);
vm.runInContext('function PetSprite() {}', ctx);
vm.runInContext(read('sprite/input.js'), ctx);

function makeSprite(overrides = {}) {
  const played = [];
  const sprite = new ctx.PetSprite();
  Object.assign(sprite, {
    pet: { id: 'main' },
    size: 462,
    hitRect: { x: 144.4, y: 57.8, w: 173.25, h: 205.7 },
    winOffset: { x: 231, y: 300 },
    pos: { x: 0, y: 0 },
    dragState: { active: false },
    menuOpen: false, chatOpen: false, todoOpen: false, noteOpen: false,
    sleeping: false, frozen: false, anim: 'idle', hoverBody: false, tipOn: false,
    animations: { clicks: ['点击回应-开心跃动', '点击回应-害羞惊讶', '点击回应-傲娇生气'] },
    praiseGesture: ctx.PetShared.createPraiseGesture({ maxRadius: 0.3 }),
    praiseTurn: 0,
    stopThrow() {}, stopMove() {}, setInteractive() {}, setTip() {}, renderTip() {},
    playOnce(name) { this.anim = name; played.push(name); },
    ...overrides,
  });
  ctx.VIEW = { x: 0, y: 0 };
  const hit = sprite.hitRect;
  const cx = hit.x + hit.w / 2;
  const cy = hit.y + hit.h * 0.386;
  sprite.circle = (radius, turns = 1, steps = 48) => {
    for (let i = 0; i <= turns * steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      ctx.__now += 16;
      sprite.onMouseMove({
        clientX: cx + Math.cos(a) * radius + sprite.winOffset.x,
        clientY: cy + Math.sin(a) * radius + sprite.winOffset.y,
        buttons: 0,
      });
    }
  };
  sprite.played = played;
  return sprite;
}

describe('Похвалить Чиби — desktop helper', () => {
  test('круг вокруг головы запускает радость, следующий круг — смущение', () => {
    const s = makeSprite();
    s.circle(80);
    assert.deepEqual(s.played, ['点击回应-开心跃动']);
    s.anim = 'idle'; // так handleEnded возвращает обычную анимацию
    s.circle(80);
    assert.deepEqual(s.played, ['点击回应-开心跃动', '点击回应-害羞惊讶']);
  });

  test('сон, заморозка и чужой шум не будят жест', () => {
    const s = makeSprite();
    s.sleeping = true; s.circle(80);
    s.sleeping = false; s.frozen = true; s.circle(80);
    s.frozen = false; s.circle(20); s.circle(160); s.circle(80, 0.5);
    assert.deepEqual(s.played, []);
  });

  test('пока играет этот ответ, следующий круг не перезапускает анимацию', () => {
    const s = makeSprite();
    s.circle(80);
    s.circle(80);
    assert.equal(s.played.length, 1);
  });
});
