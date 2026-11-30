// Räddningsuppdragen (missions-plan.md §5): formatet, kontrollen och uppdraget som ett
// program i övningsmotorn. Ett uppdrag är en rutt av delar på fasta höjder och riktiga
// platser. Hur tungt det är räknas mot spelarens rekord (record.js), så samma uppdrag är
// lätt för en stark och svårt för en svagare. Ren logik.
//
//   behov(h) = växeln · (last)^1,5 · σ(h)^−1,5     W/kg som håller helikoptern svävande på h
//   andel    = behov(h) / rekordet                  ansträngningen för en del

import { hoverFactor } from './physics.js';
import { DEFAULT_MILESTONES } from './milestones.js';

/** Nivåerna i den ordning radion läser dem. */
export const LEVELS = ['easy', 'medium', 'hard'];
export const LEVEL_NAMES = { easy: 'Lätt', medium: 'Medel', hard: 'Svår' };

/** Säkerhetsgräns för ett uppdrag: det är rutten, inte klockan, som avgör. */
export const MISSION_MAX_S = 1800;

/** Andelen av rekordet nivåerna siktar på: högsta toppen för lätt, de hårda passen för medel och svår. */
export const TARGET = { easy: 0.85, medium: 0.95, hard: 0.95 };
const HARD = [0.92, 0.975]; // ett hårt pass
const EASY_MAX = [0.78, 0.89]; // högsta toppen i ett lätt uppdrag
const TOO_HEAVY = 0.975; // ingen del får kräva mer

/** Längden i minuter per nivå, mätt med provflygningen (sim.js testFlight). */
export const LENGTH_MIN = { easy: [2, 10], medium: [5, 15], hard: [10, 24] };

const WINCH_TOL_M = 50; // vinschbandet ±50 m, bredare än skolans hovring
const ABOVE_MARGIN_M = 25; // man ligger lite ovanför linjen
const HELPER = 'Andrepiloten'; // tar över om man inte hämtar upp i tid

// Inga träningsord i spelet (missions-plan.md §1): bara jobb, platser och väder.
const TRAINING_WORDS = /intervall|träning|tränings|\bzon(en|er|erna)?\b|workout|\bpuls\b|\bwatt\b|procent|w\/kg|uppvärmning|\bvila\b|tröskel/i;

const LEG_TYPES = ['valley', 'pass', 'winch', 'drop', 'home'];

/**
 * Kontrollerar formatet (missions-plan.md §5): kända delar, rimliga höjder och tider, pass under
 * sina toppar och inga träningsord. Provflygningen görs separat (sim.js testFlight).
 * @param {object} m  uppdraget
 * @param {{ peaks?: {name:string, h:number}[] }} [opts]
 * @returns {string[]} fel, tom lista om uppdraget är giltigt
 */
export function validateMission(m, { peaks = DEFAULT_MILESTONES } = {}) {
  const errors = [];
  const fail = (text) => errors.push(text);
  const isNum = (x, lo, hi) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi;
  const isText = (x, lo, hi) => typeof x === 'string' && x.trim().length >= lo && x.length <= hi;
  if (!m || typeof m !== 'object') return ['Uppdraget saknas'];
  if (typeof m.id !== 'string' || !/^[a-z0-9-]{3,80}$/.test(m.id)) fail('id: små bokstäver, siffror och bindestreck');
  if (!LEVELS.includes(m.level)) fail(`level: ${LEVELS.join(', ')}`);
  if (!isText(m.title, 3, 80)) fail('title: 3–80 tecken');
  if (!isText(m.briefing, 10, 300)) fail('briefing: 10–300 tecken');
  if (!isText(m.area, 2, 60)) fail('area: 2–60 tecken');
  if (!Array.isArray(m.legs) || m.legs.length < 2 || m.legs.length > 14) {
    fail('legs: 2–14 delar');
    return errors;
  }
  m.legs.forEach((leg, i) => {
    const at = `del ${i + 1}`;
    if (!LEG_TYPES.includes(leg?.type)) return fail(`${at}: okänd typ ${leg?.type}`);
    if (!isText(leg.name, 2, 80)) fail(`${at}: name 2–80 tecken`);
    if (leg.say !== undefined && !isText(leg.say, 2, 200)) fail(`${at}: say högst 200 tecken`);
    if (leg.type === 'winch') {
      if (!isNum(leg.at, 60, 9000)) fail(`${at}: at 60–9 000 m`);
      if (!isNum(leg.holdS, 10, 60)) fail(`${at}: holdS 10–60 s`);
    } else if (leg.type === 'drop') {
      if (!isNum(leg.from, 300, 9000) || !isNum(leg.gate, 100, 9000) || !isNum(leg.floor, 60, 9000)) {
        fail(`${at}: from, gate och floor i meter`);
      } else if (!(leg.from - leg.gate >= 150 && leg.gate - leg.floor >= 100)) {
        fail(`${at}: minst 150 m fall före gränsen och 100 m att hämta upp på`);
      }
    } else {
      if (!isNum(leg.floor, 0, 9000)) fail(`${at}: floor 0–9 000 m`);
      if (!isNum(leg.holdS, 5, 180)) fail(`${at}: holdS 5–180 s`);
    }
    if (leg.type === 'pass' && leg.peak !== undefined) {
      const peak = peaks.find((p) => p.name === leg.peak);
      if (!peak) fail(`${at}: okänd topp ${leg.peak}`);
      else if (!(leg.floor < peak.h && leg.floor >= 0.5 * peak.h)) fail(`${at}: passet ska ligga under ${peak.name} (${peak.h} m)`);
    }
  });
  if (m.legs.at(-1)?.type !== 'home') fail('sista delen ska vara home');
  if (!m.legs.some((l) => l.type === 'winch')) fail('minst en vinsch');
  const texts = [m.title, m.briefing, ...m.legs.flatMap((l) => [l.name, l.say])].filter((x) => typeof x === 'string');
  if (texts.some((t) => TRAINING_WORDS.test(t))) fail('inga träningsord: det är ett jobb, inte ett pass');
  return errors;
}

/**
 * Behovet i W/kg för varje del i helikoptern: det som håller den svävande på delens höjd,
 * med lasten från vinschen och framåt.
 * @returns {{ leg: object, need: number }[]}
 */
export function missionNeeds(m, heli) {
  let load = 1;
  return m.legs.map((leg) => {
    const h = leg.type === 'winch' ? leg.at : leg.type === 'drop' ? leg.gate : leg.floor + ABOVE_MARGIN_M;
    const need = heli.liftWkg * load ** 1.5 * hoverFactor(h);
    if (leg.type === 'winch') load = (heli.massKg + heli.winchKg) / heli.massKg; // lasten är ombord efter vinschen
    return { leg, need };
  });
}

/**
 * Hur tungt uppdraget är för ett rekord (missions-plan.md §4).
 * @returns {{ level: string|null, shares: number[], top: number, passTop: number, hard: number }}
 *   level: nivån uppdraget har för rekordet, null om det inte passar någon nivå;
 *   top: högsta andelen, passTop: högsta passet, hard: antal hårda pass
 */
export function missionLevel(m, heli, recordWkg) {
  const needs = missionNeeds(m, heli);
  const shares = needs.map((x) => x.need / recordWkg);
  const passes = shares.filter((_, i) => needs[i].leg.type === 'pass');
  const top = Math.max(...shares);
  const passTop = passes.length ? Math.max(...passes) : 0;
  const hard = passes.filter((x) => x >= HARD[0] && x <= HARD[1]).length;
  let level = null;
  if (top <= TOO_HEAVY) {
    if (hard === 0 && top >= EASY_MAX[0] && top <= EASY_MAX[1]) level = 'easy';
    else if (hard === 1 && shares.every((x, i) => x <= EASY_MAX[1] || (needs[i].leg.type === 'pass' && x >= HARD[0]))) level = 'medium';
    else if (hard >= 3) level = 'hard';
  }
  return { level, shares, top, passTop, hard };
}

/**
 * Rekordet (W/kg) där uppdraget ligger mitt på sin nivå: högsta toppen på 85 % för lätt,
 * de hårda passen på 95 % för medel och svår. Provflygningen och chefen räknar från det.
 */
export function designRecord(m, heli) {
  const needs = missionNeeds(m, heli);
  const key =
    m.level === 'easy'
      ? Math.max(...needs.map((x) => x.need))
      : Math.max(...needs.filter((x) => x.leg.type === 'pass').map((x) => x.need), 0);
  return key / TARGET[m.level];
}

/**
 * Uppdraget som ett program i övningsmotorn (exercise.js): ett moment med en del per steg.
 * Delarna ger inga stjärnor; uppdraget är ett jobb.
 * @param {object} heli  helikoptern som flygs, för vinschens last
 */
export function missionProgram(m, heli) {
  const steps = m.legs.map((leg) => {
    const common = { name: leg.name, say: leg.say, unscored: true };
    switch (leg.type) {
      case 'winch':
        return { type: 'winch', at: leg.at, tol: WINCH_TOL_M, holdS: leg.holdS, load: heli.winchKg, cargo: heli.cargo, ...common };
      case 'drop':
        return { type: 'freefall', from: leg.from, gate: leg.gate, floor: leg.floor, helper: HELPER, ...common };
      default:
        return { type: 'above', floor: leg.floor, holdS: leg.holdS, margin: 150, leg: leg.type, ...common };
    }
  });
  const first = m.legs[0];
  return {
    id: m.id,
    kind: 'mission',
    // Uppdraget börjar i luften, på väg mot första platsen: stigningen från basen är inget jobb.
    startH: first.type === 'winch' ? first.at : first.type === 'drop' ? first.from : first.floor + ABOVE_MARGIN_M,
    level: m.level,
    name: m.title,
    goal: m.briefing,
    intro: m.briefing,
    mission: m,
    moments: [{ id: m.id, name: m.title, goal: m.briefing, maxS: MISSION_MAX_S, steps }],
  };
}
