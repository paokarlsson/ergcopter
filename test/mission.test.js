// Räddningsuppdragen (missions-plan.md §4–5): formatet, ansträngningen, nivån, programmet och provflygningen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateMission, missionNeeds, missionLevel, designRecord, missionProgram, MISSION_MAX_S } from '../public/game/core/mission.js';
import { checkMission, testFlight } from '../public/game/core/sim.js';
import { ExerciseRun } from '../public/game/core/exercise.js';
import { getHelicopter } from '../public/game/core/helicopters.js';
import { hoverFactor } from '../public/game/core/physics.js';
import { SYLARNA } from './fixtures.js';

const rescue = getHelicopter('rescue');
const school = { ...getHelicopter('school'), ceiling: 0 };

test('ett giltigt uppdrag går igenom kontrollen', () => {
  assert.deepEqual(validateMission(SYLARNA), []);
  assert.deepEqual(checkMission(SYLARNA), []);
});

test('kontrollen fångar fel i formatet', () => {
  const broken = (change) => validateMission({ ...SYLARNA, ...change });
  assert.ok(broken({ id: 'Med Versaler' }).some((e) => e.startsWith('id')));
  assert.ok(broken({ level: 'extrem' }).some((e) => e.startsWith('level')));
  assert.ok(broken({ legs: SYLARNA.legs.slice(0, 1) }).some((e) => e.startsWith('legs')));
  assert.ok(broken({ legs: SYLARNA.legs.slice(0, 4) }).some((e) => e.includes('home')));
  assert.ok(broken({ legs: SYLARNA.legs.filter((l) => l.type !== 'winch') }).some((e) => e.includes('vinsch')));
  const overPeak = SYLARNA.legs.map((l) => (l.type === 'pass' ? { ...l, floor: 1800 } : l));
  assert.ok(broken({ legs: overPeak }).some((e) => e.includes('under Storsylen')));
  const unknown = SYLARNA.legs.map((l) => (l.type === 'pass' ? { ...l, peak: 'Påhittat fjäll' } : l));
  assert.ok(broken({ legs: unknown }).some((e) => e.includes('okänd topp')));
});

test('inga träningsord: det är ett jobb, inte ett pass', () => {
  assert.ok(validateMission({ ...SYLARNA, briefing: 'Dags för intervaller i zon 4 vid Sylarna.' }).some((e) => e.includes('träningsord')));
  assert.deepEqual(validateMission({ ...SYLARNA, briefing: 'Flyg över passet vid Sylarna innan ovädret kommer.' }), []);
});

test('behovet: växeln gånger σ^−1,5, och tyngre när patienten är ombord', () => {
  const needs = missionNeeds(SYLARNA, rescue);
  assert.ok(Math.abs(needs[0].need - hoverFactor(625)) < 1e-9, 'dalen: 25 m över linjen');
  const load = (6500 / 6400) ** 1.5;
  assert.ok(Math.abs(needs[4].need - load * hoverFactor(475)) < 1e-9, 'hem med patienten');
  assert.ok(missionNeeds(SYLARNA, school)[0].need < needs[0].need, 'skolhelikoptern kräver mindre per kilo');
});

test('nivån följer rekordet: samma uppdrag är medel för en, lätt eller för tungt för andra', () => {
  const record = designRecord(SYLARNA, rescue);
  assert.equal(missionLevel(SYLARNA, rescue, record).level, 'medium');
  assert.ok(Math.abs(missionLevel(SYLARNA, rescue, record).passTop - 0.95) < 1e-9);
  assert.equal(missionLevel(SYLARNA, rescue, record * 0.9).level, null, 'för tungt: passet kräver över 97 %');
  assert.equal(missionLevel(SYLARNA, rescue, record * 1.12).level, 'easy', 'en starkare får det som lätt');
});

test('svår kräver tre hårda pass', () => {
  const pass = SYLARNA.legs[1];
  const drop = SYLARNA.legs[2];
  const hard = { ...SYLARNA, level: 'hard', legs: [SYLARNA.legs[0], pass, drop, pass, drop, pass, ...SYLARNA.legs.slice(2)] };
  const record = designRecord(hard, rescue);
  assert.equal(missionLevel(hard, rescue, record).hard, 3);
  assert.equal(missionLevel(hard, rescue, record).level, 'hard');
});

test('uppdraget blir ett program i övningsmotorn: platsen först, patienten i vinschen, andrepiloten tar över', () => {
  const program = missionProgram(SYLARNA, rescue);
  assert.equal(program.kind, 'mission');
  assert.equal(program.moments[0].maxS, MISSION_MAX_S);
  const steps = program.moments[0].steps;
  assert.deepEqual(steps.map((s) => s.type), ['above', 'above', 'freefall', 'winch', 'above']);
  assert.ok(steps.every((s) => s.unscored));
  assert.deepEqual([steps[3].load, steps[3].cargo, steps[3].tol], [100, 'patienten', 50]);
  assert.equal(steps[2].helper, 'Andrepiloten');
  assert.equal(missionProgram(SYLARNA, school).moments[0].steps[3].cargo, 'packningen');
  const run = new ExerciseRun(program);
  run.update({ t: 0, h: 0, v: 0, load: 0 }, 0);
  assert.equal(run.instruction, 'Dalen vid Handöl – håll dig ovanför 600 m: 0 av 40 s');
  assert.deepEqual(run.takeEvents().filter((e) => e.type === 'say'), [{ type: 'say', text: 'Vi lyfter mot Sylarna.' }]);
});

test('provflygningen kommer fram med rekordets effekt, men inte med för lite', () => {
  const ok = testFlight(SYLARNA, rescue);
  assert.ok(ok.ok, ok.failReason);
  assert.ok(ok.durationS > 4 * 60 && ok.durationS < 15 * 60, `${(ok.durationS / 60).toFixed(1)} min`);
  const weak = testFlight(SYLARNA, rescue, { recordWkg: designRecord(SYLARNA, rescue) * 0.75 });
  assert.equal(weak.ok, false);
});
