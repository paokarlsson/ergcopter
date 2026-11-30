// Standardvärden för blandad publik (spec §12) och förväntat utfall i helikoptrarna (physics-plan.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, sanitize, CLASSES, classForAge } from '../public/game/core/config.js';
import { getHelicopter, helicopterConfig, liftPower } from '../public/game/core/helicopters.js';
import { steadyHeight } from '../public/game/core/physics.js';
import { runPhysicsOnly } from '../public/game/core/sim.js';
import { preview, heightAfter } from '../public/game/core/calibration.js';
import { Game } from '../public/game/core/game.js';
import { Leaderboard } from '../public/game/core/leaderboard.js';

const cfg = sanitize({ ...DEFAULT_CONFIG });
const nearW = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) <= 0.1, `${actual.toFixed(3)} W, väntat ${expected} W ±0,1`);
const nearH = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) / expected < 0.005, `${actual.toFixed(1)} m, väntat ${expected} m ±0,5 %`);

/** Helikoptern utan tak, för tabellerna. */
const open = (id) => ({ ...getHelicopter(id), ceiling: 0 });

test('standardvärden: 480 s pass, tidssteg 0,05 s och inga fysikparametrar i konfigurationen', () => {
  assert.deepEqual([cfg.maxSessionS, cfg.dt], [480, 0.05]);
  assert.equal('P_ref' in cfg || 'H_air' in cfg || 'G' in cfg, false);
});

test('P0-tabellen (§12.1): 0,75 W/kg i skolhelikoptern, 1 W/kg i räddningshelikoptern', () => {
  for (const [kg, school, rescue] of [[15, 11.25, 15], [30, 22.5, 30], [60, 45, 60], [80, 60, 80], [120, 90, 120]]) {
    nearW(liftPower(getHelicopter('school'), kg), school);
    nearW(liftPower(getHelicopter('rescue'), kg), rescue);
  }
});

// §12.3 förväntat utfall: maxhöjd efter 8 min jämn effekt, utan tak
const OUTCOME = [
  ['Barn', 30, 40, 2480, 1479],
  ['Otränad vuxen', 70, 110, 3310, 2385],
  ['Motionär', 80, 180, 5279, 4478],
  ['Stark SkiErg-användare', 80, 300, 8316, 7580],
  ['Elit', 90, 420, 9646, 8899],
];
for (const [who, kg, w, school, rescue] of OUTCOME) {
  test(`förväntat utfall: ${who} (${kg} kg, ${w} W, 8 min) ≈ ${school} m i skolhelikoptern, ${rescue} m i räddningshelikoptern`, () => {
    for (const [id, expected] of [['school', school], ['rescue', rescue]]) {
      const heli = open(id);
      nearH(heightAfter(heli, kg, w, 480), expected);
      const { hMax } = runPhysicsOnly(helicopterConfig(cfg, heli), kg, [{ s: 480, w }]); // samma fysik som spelet
      assert.ok(Math.abs(hMax - expected) / expected < 0.01, `${id}: fysiken ${hMax.toFixed(1)} m, väntat ${expected} m ±1 %`);
    }
  });
}

// §12.3 balanskontroll: stark person, 80 kg, räddningshelikoptern
const BALANCE = [
  [30, 450, 2107],
  [180, 320, 5485],
  [300, 295, 6470],
  [480, 270, 6939],
  [600, 260, 7030],
  [3600, 200, 5927],
];
for (const [s, w, expected] of BALANCE) {
  test(`balanskontroll: ${s} s @ ${w} W ≈ ${expected} m`, () => {
    nearH(steadyHeight(getHelicopter('rescue'), w / 80, s), expected); // tabellen är stadig stigning
  });
}

test('rotorn och farten ändrar balanskontrollen lite: under 6 % på 30 s, under 1 % från 3 min', () => {
  const rescue = helicopterConfig(cfg, getHelicopter('rescue'));
  for (const [s, w, expected] of BALANCE) {
    const h = runPhysicsOnly(rescue, 80, [{ s, w }]).hMax;
    const diff = Math.abs(h - expected) / expected;
    assert.ok(diff < (s < 180 ? 0.06 : 0.01), `${s} s @ ${w} W: ${h.toFixed(0)} m`);
  }
});

test('det bästa passet är ungefär hela passet: 8 min slår 5 min, och 10 min ger under 2 % mer', () => {
  const h = Object.fromEntries(preview().balance.map((b) => [b.label, b.h]));
  assert.ok(h['8 min'] > h['5 min'] && h['5 min'] > h['3 min']);
  assert.ok(h['10 min'] / h['8 min'] < 1.02, `10 min ${h['10 min'].toFixed(0)} m, 8 min ${h['8 min'].toFixed(0)} m`);
  assert.ok(h['60 min'] < h['8 min']);
});

test('förhandsvisningen: barn utan tak i skolhelikoptern, vuxna når högst Kebnekaise', () => {
  const [school, rescue] = preview().helicopters;
  assert.equal(school.id, 'school');
  assert.equal(rescue.id, 'rescue');
  const child = school.persons.find((p) => p.klass === 'Barn');
  assert.ok(child.h > 2097 && !child.capped, `barn ${child.h.toFixed(0)} m`);
  for (const p of school.persons.filter((x) => x.klass !== 'Barn')) assert.equal(p.h, 2097, p.name);
  assert.ok(rescue.persons.every((p) => !p.capped));
});

test('viktinmatning under 15 kg eller över 200 kg avvisas', () => {
  const tryMass = (mass) => {
    const game = new Game(cfg);
    game.openSetup();
    return game.submitSetup({ name: 'A', mass, klass: 'Barn' });
  };
  assert.match(tryMass(14), /15–200/);
  assert.match(tryMass(201), /15–200/);
  assert.equal(tryMass(15), null);
  assert.equal(tryMass(200), null);
});

test('klasserna Barn, Ungdom, Vuxen', () => {
  assert.deepEqual(CLASSES.map((c) => c.name), ['Barn', 'Ungdom', 'Vuxen']);
});

test('topplista per klass: placering och dagens rekord inom klassen', () => {
  const data = new Map();
  const lb = new Leaderboard({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) });
  const ts = Date.now();
  lb.add({ name: 'Vuxen 1', hMax: 5000, tHMax: 1, klass: 'Vuxen', ts });
  lb.add({ name: 'Barn 1', hMax: 1200, tHMax: 1, klass: 'Barn', ts });
  const { entry } = lb.add({ name: 'Barn 2', hMax: 1100, tHMax: 1, klass: 'Barn', ts });
  assert.deepEqual(lb.classRank(entry), { rank: 2, total: 2 });
  assert.deepEqual(lb.top(10, 'Barn').map((e) => e.name), ['Barn 1', 'Barn 2']);
  assert.equal(lb.todayBest(ts, 'Barn'), 1200);
  assert.equal(lb.todayBest(ts), 5000);
});

test('klassen följer åldern: till och med 12 barn, 13–17 ungdom, sedan vuxen', () => {
  assert.deepEqual([1, 12, 13, 17, 18, 120].map(classForAge), ['Barn', 'Barn', 'Ungdom', 'Ungdom', 'Vuxen', 'Vuxen']);
});
