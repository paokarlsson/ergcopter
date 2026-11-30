// Chefen och biblioteket (missions-plan.md §4, §7): tre larm efter rekordet, och paketen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { offerAlarms, missingLevels, alarmText } from '../public/game/core/chief.js';
import { missionLevel, designRecord } from '../public/game/core/mission.js';
import { MissionLibrary, readPack, makePack, PACK_FORMAT } from '../public/game/core/library.js';
import { checkMission } from '../public/game/core/sim.js';
import { getHelicopter } from '../public/game/core/helicopters.js';
import { SYLARNA } from './fixtures.js';

const rescue = getHelicopter('rescue');
const school = { ...getHelicopter('school'), ceiling: 0 };
const pack = JSON.parse(readFileSync(new URL('../public/packs/grundpaket.json', import.meta.url), 'utf8'));
const DAY = 24 * 3600 * 1000;

test('grundpaketet: alla uppdrag klarar hela kontrollen, med lätt, medel och svår', () => {
  assert.equal(pack.format, PACK_FORMAT);
  assert.ok(pack.missions.length >= 40, `${pack.missions.length} uppdrag`);
  for (const level of ['easy', 'medium', 'hard']) assert.ok(pack.missions.filter((m) => m.level === level).length >= 12, level);
  for (const m of pack.missions) assert.deepEqual(checkMission(m, rescue), [], m.id);
  assert.equal(new Set(pack.missions.map((m) => m.id)).size, pack.missions.length, 'unika id');
});

test('chefen erbjuder tre larm som passar rekordet, i räddningshelikoptern och för barn', () => {
  for (const [heli, records] of [[rescue, [1.3, 1.8, 2.5, 3.5]], [school, [1.0, 1.4, 2.0]]]) {
    for (const record of records) {
      const alarms = offerAlarms(pack.missions, heli, record);
      assert.deepEqual(alarms.map((a) => a.level), ['easy', 'medium', 'hard'], `${record} W/kg`);
      for (const a of alarms) {
        const fit = missionLevel(a.mission, heli, record);
        assert.ok(fit.top <= 1, `${a.mission.id} kräver högst rekordet`);
        if (a.fit === 'ok') assert.equal(fit.level, a.level);
      }
    }
  }
});

test('chefen undviker uppdrag som flögs nyss', () => {
  const record = designRecord(SYLARNA, rescue);
  const twin = { ...SYLARNA, id: 'sylarna-igen' };
  const fresh = offerAlarms([SYLARNA, twin], rescue, record, { now: 10 * DAY });
  const after = offerAlarms([SYLARNA, twin], rescue, record, { now: 10 * DAY, flown: { [fresh[0].mission.id]: { ts: 10 * DAY - 3600e3 } } });
  assert.notEqual(after[0].mission.id, fresh[0].mission.id);
});

test('inget som passar exakt: närmaste, och radion säger att det är lite lättare', () => {
  const record = designRecord(SYLARNA, rescue) * 1.2;
  const [alarm] = offerAlarms([SYLARNA], rescue, record);
  assert.equal(alarm.fit, 'lighter');
  assert.match(alarmText(alarm), /^Medel räddning\. Skadad skidåkare vid Sylarna\. .*Lite lättare än vanligt\.$/);
  assert.deepEqual(missingLevels([alarm]), ['easy', 'medium', 'hard']);
  assert.deepEqual(offerAlarms([SYLARNA], rescue, designRecord(SYLARNA, rescue) * 0.9), [], 'för tungt: inget larm');
  assert.deepEqual(offerAlarms(pack.missions, rescue, 0), [], 'utan rekord: inga larm');
});

test('paket: läses, ogiltiga uppdrag hoppas över och ljud utan data-URL rensas', () => {
  const text = JSON.stringify(
    makePack({ name: 'Test', missions: [SYLARNA, { id: 'trasig' }], audio: { [SYLARNA.briefing]: 'data:audio/mpeg;base64,AAA', x: 'https://x' } })
  );
  const p = readPack(text);
  assert.deepEqual(p.missions.map((m) => m.id), [SYLARNA.id]);
  assert.equal(p.skipped.length, 1);
  assert.deepEqual(Object.keys(p.audio), [SYLARNA.briefing]);
  assert.throws(() => readPack('{"format":"annat"}'), /inget uppdragspaket/);
});

test('biblioteket: inbyggt sparas inte, genererat och importerat sparas, export tar med ljudet', async () => {
  const saved = { missions: [], audio: {} };
  const store = {
    load: async () => saved,
    saveMission: async (m) => saved.missions.push(m),
    saveAudio: async (t, u) => (saved.audio[t] = u),
  };
  const lib = new MissionLibrary(store);
  await lib.addPack(pack, 'inbyggt');
  assert.equal(saved.missions.length, 0);
  await lib.add(SYLARNA, 'genererat');
  await lib.addAudio(SYLARNA.briefing, 'data:audio/mpeg;base64,AAA');
  assert.equal(saved.missions[0].source, 'genererat');
  const again = new MissionLibrary(store);
  await again.load();
  assert.deepEqual(again.list().map((m) => m.id), [SYLARNA.id]);
  assert.equal(again.sources.get(SYLARNA.id), 'genererat');
  assert.equal('source' in again.list()[0], false);
  const exported = lib.exportPack('Mitt');
  assert.equal(exported.missions.length, pack.missions.length + 1);
  assert.deepEqual(Object.keys(exported.audio), [SYLARNA.briefing]);
  await assert.rejects(() => lib.add({ id: 'x' }), /Ogiltigt uppdrag/);
});
