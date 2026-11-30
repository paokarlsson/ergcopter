// Rekordet (missions-plan.md §3): högsta höjden i W/kg, som tappar 2 % i veckan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordWkg, recordNow, updateRecord, recordHeight, DECAY_PER_WEEK } from '../public/game/core/record.js';
import { getHelicopter, KEBNEKAISE_M } from '../public/game/core/helicopters.js';
import { Progress } from '../public/game/core/progress.js';

const school = getHelicopter('school');
const rescue = getHelicopter('rescue');
const WEEK = 7 * 24 * 3600 * 1000;
const T0 = new Date(2026, 10, 30, 12).getTime();
const near = (a, b, tol = 0.005) => assert.ok(Math.abs(a - b) <= tol, `${a.toFixed(4)}, väntat ${b}`);

test('rekordet är taket räknat baklänges: Kebnekaise ger 1,02 W/kg i skolhelikoptern och 1,36 i räddningshelikoptern', () => {
  near(recordWkg(school, KEBNEKAISE_M), 1.02);
  near(recordWkg(rescue, KEBNEKAISE_M), 1.36);
  assert.equal(recordWkg(rescue, 0), 0, 'lyfte aldrig: inget rekord');
});

test('rekordet som höjd är omvänt: samma höjd i båda helikoptrarna', () => {
  for (const h of [500, 2097, 6000]) {
    near(recordHeight(rescue, recordWkg(rescue, h)), h, 0.01);
    near(recordHeight(school, recordWkg(school, h)), h, 0.01);
  }
});

test('tappet: 2 % i veckan, 77 % kvar efter tre månader', () => {
  const r = { wkg: 2, ts: T0 };
  assert.equal(DECAY_PER_WEEK, 0.02);
  assert.equal(recordNow(r, T0), 2);
  near(recordNow(r, T0 + WEEK), 1.96);
  near(recordNow(r, T0 + 13 * WEEK) / 2, 0.77);
  assert.equal(recordNow(r, T0 - WEEK), 2, 'en tid före rekordet tappar inget');
  assert.equal(recordNow(null, T0), 0);
});

test('nytt rekord när flygningen slår det tappade värdet, annars ligger det gamla kvar', () => {
  const r = { wkg: 2, ts: T0 };
  assert.equal(updateRecord(r, 1.9, T0 + WEEK), r, '1,9 slår inte 1,96');
  assert.deepEqual(updateRecord(r, 1.9, T0 + 4 * WEEK), { wkg: 1.9, ts: T0 + 4 * WEEK }, 'efter fyra veckor är 2 nere i 1,84');
  assert.deepEqual(updateRecord(null, 1.2, T0), { wkg: 1.2, ts: T0 });
  assert.equal(updateRecord(null, 0, T0), null);
});

test('profilen sparar rekordet från fri flygning och säger när det blev nytt', () => {
  const p = new Progress(null);
  const first = p.record('Kim', { kind: 'free', flightS: 300, recordWkg: 1.5 }, T0);
  assert.equal(first.record, true);
  assert.deepEqual(p.profile('Kim').record, { wkg: 1.5, ts: T0 });
  assert.equal(p.record('Kim', { kind: 'free', flightS: 300, recordWkg: 1.4 }, T0 + WEEK).record, false);
  assert.equal(p.record('Kim', { kind: 'exercise', id: 'hover', flightS: 60 }, T0).record, false, 'övningar sätter inget rekord');
  assert.equal(p.profile('Kim').record.wkg, 1.5);
});

test('profilen minns uppdragen: när de flögs och svaret på "Bra uppdrag?", utan stjärnor', () => {
  const p = new Progress(null);
  const moments = [{ id: 'sylarna', name: 'Sylarna', status: 'passed', stars: 3, score: 0, summary: '' }];
  p.record('Kim', { kind: 'mission', id: 'sylarna', status: 'passed', flightS: 600, moments, recordWkg: 1.4 }, T0);
  p.rateMission('Kim', 'sylarna', true);
  const prof = p.profile('Kim');
  assert.deepEqual(prof.missions.sylarna, { ts: T0, rating: true });
  assert.equal(prof.passed.has('sylarna'), false, 'uppdrag är inga övningar');
  assert.deepEqual(prof.best, {});
  assert.equal(prof.record.wkg, 1.4, 'uppdrag kan sätta rekordet');
});
