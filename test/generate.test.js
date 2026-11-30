// Uppdrag som Claude bygger (missions-plan.md §7): kraven, prompten och tolkningen av svaret.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missionSpec, missionPrompt, missionFromAnswer, MISSION_SCHEMA, SYSTEM_PROMPT } from '../public/game/core/generate.js';
import { missionLevel } from '../public/game/core/mission.js';
import { checkMission } from '../public/game/core/sim.js';
import { getHelicopter } from '../public/game/core/helicopters.js';
import { hoverFactor } from '../public/game/core/physics.js';

const rescue = getHelicopter('rescue');

test('kraven: passen på 95 % av rekordet för medel, riktiga toppar ovanför', () => {
  const spec = missionSpec('medium', 1.6, rescue);
  assert.ok(Math.abs(hoverFactor(spec.pass + 25) / 1.6 - 0.95) < 0.01, `pass ${spec.pass} m`);
  assert.equal(spec.passes, 1);
  assert.ok(spec.peaks.length > 0 && spec.peaks.every((p) => p.h > spec.pass && spec.pass >= 0.5 * p.h));
  assert.equal(missionSpec('hard', 1.6, rescue).passes, 3);
  assert.equal(missionSpec('easy', 1.6, rescue).drops, false);
  const low = missionSpec('easy', 1.25, rescue);
  assert.equal(low.peaks.length, 0, 'under fjällen');
  assert.deepEqual(low.lowland.map((p) => p.h), [0, 0], 'låga rekord: kusten vid havet');
});

test('prompten innehåller kraven, platserna och felen från förra försöket', () => {
  const spec = missionSpec('medium', 1.6, rescue);
  const prompt = missionPrompt(spec, { avoid: ['Lavin vid Helags'], errors: ['sista delen ska vara home'] });
  assert.match(prompt, /medelt räddningsuppdrag/);
  assert.match(prompt, new RegExp(`floor ${spec.pass} m`));
  assert.match(prompt, new RegExp(spec.peaks[0].name));
  assert.match(prompt, /Lavin vid Helags/);
  assert.match(prompt, /Förra försöket underkändes: sista delen ska vara home/);
  assert.match(SYSTEM_PROMPT, /aldrig träningsord/);
  assert.deepEqual(MISSION_SCHEMA.properties.legs.items.properties.type.enum, ['valley', 'pass', 'winch', 'drop', 'home']);
});

test('ett svar enligt kraven blir ett uppdrag som klarar kontrollen', () => {
  const spec = missionSpec('medium', 1.6, rescue);
  const peak = spec.peaks[0];
  const valley = Math.max(spec.valley[0], peak.terrain + 100);
  const answer = {
    title: `Skadad skidåkare vid ${peak.name}`,
    briefing: `Skadad skidåkare vid ${peak.name}. Ovädret är på väg in.`,
    area: peak.name,
    legs: [
      { type: 'valley', name: `Dalen under ${peak.name}`, say: 'Vi lyfter.', peak: null, floor: valley, holdS: 40, at: null, from: null, gate: null },
      { type: 'pass', name: `Passet under ${peak.name}`, say: null, peak: peak.name, floor: spec.pass, holdS: 40, at: null, from: null, gate: null },
      { type: 'winch', name: 'Olycksplatsen', say: 'Vinschen går.', peak: null, floor: null, holdS: 25, at: Math.max(spec.winch[0], peak.terrain + 60), from: null, gate: null },
      { type: 'home', name: 'Basen', say: null, peak: null, floor: valley, holdS: 15, at: null, from: null, gate: null },
    ],
  };
  const m = missionFromAnswer(JSON.stringify(answer), 'medium', Date.UTC(2026, 10, 30));
  assert.match(m.id, /^skadad-skidakare-vid-[a-z0-9-]+-medium-[a-z0-9]+$/);
  assert.equal('say' in m.legs[1], false, 'null-fält tas bort');
  assert.deepEqual(checkMission(m, rescue), []);
  assert.equal(missionLevel(m, rescue, 1.6).level, 'medium');
});
