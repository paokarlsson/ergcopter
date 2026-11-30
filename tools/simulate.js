#!/usr/bin/env node
// Strategisimulator (spec §10, §12.3): kör effektprofiler genom samma motor och fysik som
// spelet och skriver ut h_max i båda helikoptrarna. Taket och maxSessionS ignoreras här.
// --set provar ett annat datablad, t.ex. --set rotorTauS=1 (physics-plan.md).
//
//   node tools/simulate.js [--spm 40] [--set namn=värde …]

import { DEFAULT_CONFIG } from '../public/game/core/config.js';
import { HELICOPTERS, getHelicopter, helicopterConfig, liftPower } from '../public/game/core/helicopters.js';
import { steadyHeight, ceilingFor } from '../public/game/core/physics.js';
import { PERSONS, PERSON_SECONDS, BALANCE, BALANCE_MASS, BALANCE_HELICOPTER } from '../public/game/core/calibration.js';
import { runProfile, runPhysicsOnly } from '../public/game/core/sim.js';

const args = process.argv.slice(2);
const overrides = {};
let spm = 40;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--set') {
    const [key, value] = (args[++i] ?? '').split('=');
    overrides[key] = Number(value);
  } else if (args[i] === '--spm') spm = Number(args[++i]);
}

const m = (h) => Math.round(h).toLocaleString('sv-SE').padStart(7);
const time = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const header = (first) =>
  `${first.padEnd(50)} ${'Stadig'.padStart(7)} ${'Fysik'.padStart(7)} ${'Spel'.padStart(7)} ${'Tak'.padStart(7)}  Tid till h_max`;

/** Helikoptern med eventuella --set ovanpå, utan tak. */
const heliOf = (id) => ({ ...getHelicopter(id), ...overrides, ceiling: 0 });

function row(heli, label, mass, profile, steady) {
  const cfg = helicopterConfig(DEFAULT_CONFIG, heli);
  const physics = runPhysicsOnly(cfg, mass, profile);
  const game = runProfile(cfg, mass, profile, { spm });
  const roof = ceilingFor(profile.at(-1).w / liftPower(heli, mass));
  console.log(
    `${label.padEnd(50)} ${steady === null ? '      –' : m(steady)} ${m(physics.hMax)} ${m(game.hMax)} ${m(roof)}  ${time(game.tHMax)}`
  );
}

for (const base of HELICOPTERS) {
  const heli = heliOf(base.id);
  console.log(
    `\n${heli.name}: ${heli.liftWkg} W/kg, ${heli.massKg} kg, rotor ${2 * heli.rotorR} m, G ${heli.G} m/s, ` +
      `rotorns tröghet ${heli.rotorTauS} s, ${spm} drag/min`
  );
  console.log(`Förväntat utfall efter ${PERSON_SECONDS / 60} min jämn effekt (spec §12.3)`);
  console.log(header('Person'));
  console.log('-'.repeat(102));
  for (const p of PERSONS) {
    const P0 = liftPower(heli, p.mass);
    const label = `${p.name} (${p.mass} kg, ${p.power} W, P0 ${P0.toFixed(1)} W)`;
    row(heli, label, p.mass, [{ s: PERSON_SECONDS, w: p.power }], steadyHeight(heli, p.power / P0, PERSON_SECONDS));
  }
}

const heli = heliOf(BALANCE_HELICOPTER);
const P0 = liftPower(heli, BALANCE_MASS);
console.log(`\nBalanskontroll, ${BALANCE_MASS} kg i ${heli.name.toLowerCase()} (spec §12.3)`);
console.log(header('Insats'));
console.log('-'.repeat(102));
for (const b of BALANCE) {
  row(heli, `${b.label} @ ${b.power} W`, BALANCE_MASS, [{ s: b.s, w: b.power }], steadyHeight(heli, b.power / P0, b.s));
}
row(heli, 'Slutspurt: 7 min @ 260 + 1 min @ 350', BALANCE_MASS, [{ s: 420, w: 260 }, { s: 60, w: 350 }], null);
row(heli, 'För hård start: 2 min @ 350 + 6 min @ 240', BALANCE_MASS, [{ s: 120, w: 350 }, { s: 360, w: 240 }], null);

console.log(
  `\nStadig = stigning där rotorn och farten ställer in sig direkt. Fysik = exakt effekt enligt profilen. ` +
    `Spel = drag var ${(60 / spm).toFixed(1)} s, där motorn ger senaste dragets effekt. Tak = jämviktshöjden för ` +
    `sista effekten. Fysik och Spel räknas till och med uppbromsningen.`
);
