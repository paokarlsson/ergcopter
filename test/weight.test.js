import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getHelicopter, liftPower } from '../public/game/core/helicopters.js';

const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) <= 0.1, `${actual.toFixed(3)} W, väntat ${expected} W ±0,1`);

// En regel (spec §6): kroppsvikten gånger helikopterns växel. P0-tabellen testas i defaults.test.js.
test('lyfteffekten är vikten gånger växeln: 60 → 45 / 60 W, 100 → 75 / 100 W', () => {
  near(liftPower(getHelicopter('school'), 60), 45);
  near(liftPower(getHelicopter('rescue'), 60), 60);
  near(liftPower(getHelicopter('school'), 100), 75);
  near(liftPower(getHelicopter('rescue'), 100), 100);
});

test('dubbla vikten kräver dubbla effekten: inget viktläge som jämnar ut', () => {
  const heli = getHelicopter('rescue');
  assert.equal(liftPower(heli, 120) / liftPower(heli, 60), 2);
});
