// Förväntat utfall (spec §12.3): maxhöjden för några testpersoner i varje helikopter, och
// balanskontrollen för en stark person i räddningshelikoptern. Fysiken har inga rattar
// (physics-plan.md), så tabellerna visar vad databladen ger. Stadig stigning:
//   dh/dt = G · σ(h) · (P / P0 − σ(h)^−1,5)

import { steadyHeight } from './physics.js';
import { HELICOPTERS, freeFlightHelicopter, getHelicopter, liftPower } from './helicopters.js';

/** Förväntat utfall efter ett helt pass med jämn effekt (spec §12.3). */
export const PERSONS = [
  { name: 'Barn', klass: 'Barn', mass: 30, power: 40 },
  { name: 'Otränad vuxen', klass: 'Vuxen', mass: 70, power: 110 },
  { name: 'Motionär', klass: 'Vuxen', mass: 80, power: 180 },
  { name: 'Stark SkiErg-användare', klass: 'Vuxen', mass: 80, power: 300 },
  { name: 'Elit', klass: 'Vuxen', mass: 90, power: 420 },
];
export const PERSON_SECONDS = 480;

/** Balanskontroll: stark person på 80 kg i räddningshelikoptern (spec §12.3). */
export const BALANCE_MASS = 80;
export const BALANCE_HELICOPTER = 'rescue';
export const BALANCE = [
  { label: '30 s', s: 30, power: 450 },
  { label: '3 min', s: 180, power: 320 },
  { label: '5 min', s: 300, power: 295 },
  { label: '8 min', s: 480, power: 270 },
  { label: '10 min', s: 600, power: 260 },
  { label: '60 min', s: 3600, power: 200 },
];

/**
 * Maxhöjd för jämn effekt i t sekunder från marken (0 om man inte lättar), med helikopterns tak.
 * @param {object} heli  helikoptern (helicopters.js)
 */
export function heightAfter(heli, mass, power, t) {
  const h = steadyHeight(heli, power / liftPower(heli, mass), t);
  return heli.ceiling > 0 ? Math.min(h, heli.ceiling) : h;
}

/** Allt förhandsvisningen visar: testpersonerna i varje helikopter och balanskontrollen. */
export function preview() {
  return {
    helicopters: HELICOPTERS.map((base) => ({
      id: base.id,
      name: base.name,
      liftWkg: base.liftWkg,
      ceiling: base.ceiling,
      persons: PERSONS.map((p) => {
        // Barn flyger skolhelikoptern utan tak (physics-plan.md §4).
        const heli = base.id === 'school' ? freeFlightHelicopter({ klass: p.klass, rescue: false }) : base;
        const h = heightAfter(heli, p.mass, p.power, PERSON_SECONDS);
        return { ...p, P0: liftPower(heli, p.mass), h, capped: heli.ceiling > 0 && h >= heli.ceiling };
      }),
    })),
    balance: BALANCE.map((b) => ({ ...b, h: heightAfter(getHelicopter(BALANCE_HELICOPTER), BALANCE_MASS, b.power, b.s) })),
  };
}
