// Helikoptertyper (plan.md §4, physics-plan.md). En helikopter är ett datablad ovanpå
// konfigurationen, plus utseende. Fysiken (physics.js) är densamma för alla.
//
// Databladet:
//   liftWkg    växeln: W på ergen per kg kroppsvikt som håller helikoptern svävande vid havsnivån.
//              Det enda spelvalet; resten är ungefärliga mått från riktiga helikoptrar.
//   massKg     helikopterns vikt, som lasten räknas mot
//   rotorR     rotorns radie (m) och hubH rotornavets höjd över marken (m): markeffekten
//   G          hovringseffekt per newton tyngd (m/s): √(diskbelastning / 2ρ) / verkningsgrad.
//              Stigfarten när effekten ligger en hel P0 över det som krävs.
//   rotorTauS  rotorbladens tröghet: tidskonstanten för varvet vid hovring vid havsnivån (s)
//   ceiling    taket (m, 0 = inget)
//   winchKg    vad vinschen hämtar i uppdragen (kg), och cargo vad det kallas

import { CHILD_CLASS } from './config.js';

/** Skolhelikopterns tak: når man Kebnekaise orkar man lyfta räddningshelikoptern (physics-plan.md §4). */
export const KEBNEKAISE_M = 2097;

export const HELICOPTERS = [
  {
    id: 'school',
    name: 'Skolhelikopter',
    // Lätt tvåsitsig skolhelikopter: 620 kg, rotor 7,7 m, diskbelastning 132 N/m², verkningsgrad 0,65.
    liftWkg: 0.75,
    massKg: 620,
    rotorR: 3.85,
    hubH: 2.7,
    G: 11,
    rotorTauS: 1,
    // På Kebnekaise kräver skolhelikoptern lika mycket som räddningshelikoptern vid havsnivån.
    ceiling: KEBNEKAISE_M,
    // Vinschen hämtar en packning på 25 kg: skolhelikoptern har ingen plats för en patient.
    winchKg: 25,
    cargo: 'packningen',
    livery: { body: '#f4f5f7', accent: '#c92f28', trim: '#ffffff', label: 'SKOLA', scheme: 'lower' },
  },
  {
    id: 'rescue',
    name: 'Lätt räddningshelikopter',
    // Belöningen för godkänd uppflygning eller Kebnekaise i skolhelikoptern.
    // 6 400 kg, rotor 13,8 m, diskbelastning 420 N/m², verkningsgrad 0,75.
    liftWkg: 1,
    massKg: 6400,
    rotorR: 6.9,
    hubH: 4.5,
    G: 17.5,
    rotorTauS: 2,
    ceiling: 0,
    // Vinschen hämtar patienten med bår, cirka 100 kg (physics-plan.md §6).
    winchKg: 100,
    cargo: 'patienten',
    livery: { body: '#f4f5f7', accent: '#d3302a', trim: '#ffffff', label: '112' },
  },
];

/** Fälten i databladet som fysiken använder. */
export const PHYSICS_FIELDS = ['liftWkg', 'massKg', 'rotorR', 'hubH', 'G', 'rotorTauS', 'ceiling'];

/** Instruktörens helikopter i "Följ instruktören". */
export const INSTRUCTOR_LIVERY = { body: '#2f6fd0', accent: '#f4f5f7', trim: '#1b2b44', label: 'INSTR' };

export function getHelicopter(id) {
  const heli = HELICOPTERS.find((h) => h.id === id);
  if (!heli) throw new Error(`Okänd helikopter: ${id}`);
  return heli;
}

/** Konfigurationen med helikopterns datablad ovanpå. */
export function helicopterConfig(cfg, heli) {
  return { ...cfg, ...Object.fromEntries(PHYSICS_FIELDS.map((k) => [k, heli[k]])) };
}

/** P0 i watt: effekten som håller helikoptern svävande vid havsnivån för en kroppsvikt. */
export function liftPower(heli, bodyMass) {
  return heli.liftWkg * bodyMass;
}

/**
 * Helikoptern i räddningsuppdragen (missions-plan.md §4): räddningshelikoptern för den som har
 * den, och skolhelikoptern utan tak för barn. Övriga får inga uppdrag än (null).
 * @param {{ klass: string, rescue: boolean }} player
 */
export function missionHelicopter({ klass, rescue }) {
  if (rescue) return getHelicopter('rescue');
  return klass === CHILD_CLASS ? { ...getHelicopter('school'), ceiling: 0 } : null;
}

/**
 * Helikoptern i "så högt som möjligt" och i fri flygning (physics-plan.md §4). Barn flyger
 * skolhelikoptern utan tak. Övriga flyger skolhelikoptern upp till Kebnekaise tills de har
 * nått dit (eller klarat uppflygningen), sedan räddningshelikoptern.
 * @param {{ klass: string, rescue: boolean }} player  rescue: har visat att hen orkar
 */
export function freeFlightHelicopter({ klass, rescue }) {
  if (rescue) return getHelicopter('rescue');
  const school = getHelicopter('school');
  return klass === CHILD_CLASS ? { ...school, ceiling: 0 } : school;
}
