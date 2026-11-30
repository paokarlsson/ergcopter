// Räddningscentralen (missions-plan.md §4): chefen erbjuder alltid tre larm, lätt, medel och
// svår, ur biblioteket efter spelarens rekord. Finns inget som passar exakt tas det närmaste,
// och radion säger att det är lite lättare eller tyngre än vanligt. Ren logik.

import { missionLevel, TARGET, LEVELS } from './mission.js';

const DAY_MS = 24 * 3600 * 1000;
const NEAR = [0.6, 1]; // närmaste uppdrag: aldrig över 100 % av rekordet

/**
 * Chefens larm: för varje nivå det uppdrag som passar rekordet bäst och inte flögs nyss.
 * @param {object[]} missions   biblioteket (mission.js-format)
 * @param {object} heli         helikoptern spelaren flyger uppdrag med
 * @param {number} recordWkg    rekordet nu, efter tappet (record.js recordNow)
 * @param {{ now?: number, flown?: Record<string, {ts:number, rating?:boolean}> }} [opts]
 * @returns {{ level: string, mission: object, fit: 'ok'|'lighter'|'heavier' }[]}  i ordningen lätt, medel, svår
 */
export function offerAlarms(missions, heli, recordWkg, { now = 0, flown = {} } = {}) {
  if (!(recordWkg > 0)) return [];
  return LEVELS.map((level) => {
    let best = null;
    for (const m of missions) {
      if (m.level !== level) continue;
      const fit = missionLevel(m, heli, recordWkg);
      const key = level === 'easy' ? fit.top : fit.passTop;
      if (key < NEAR[0] || key > NEAR[1]) continue;
      const ok = fit.level === level;
      const last = flown[m.id];
      const recent = !last ? 0 : now - last.ts < DAY_MS ? 0.3 : now - last.ts < 7 * DAY_MS ? 0.05 : 0;
      const score = (ok ? 0 : 1) + Math.abs(key - TARGET[level]) + recent - (last?.rating ? 0.01 : 0);
      if (!best || score < best.score) best = { level, mission: m, fit: ok ? 'ok' : key < TARGET[level] ? 'lighter' : 'heavier', score };
    }
    return best && { level, mission: best.mission, fit: best.fit };
  }).filter(Boolean);
}

/** Nivåerna som saknar ett uppdrag som passar exakt: där kan Claude bygga ett nytt. */
export function missingLevels(alarms) {
  return LEVELS.filter((level) => !alarms.some((a) => a.level === level && a.fit === 'ok'));
}

/** Chefens besked när spelaren saknar rekord: först en flygning så högt man kan. */
export const NO_RECORD_TEXT = 'Vi behöver veta vad du klarar. Flyg så högt du kan, så har vi jobb åt dig sedan.';

/** Radions fasta fraser, som spelas in en gång (ElevenLabs) och följer med i paketen. */
export const RADIO_PHRASES = {
  easy: 'Lätt räddning.',
  medium: 'Medel räddning.',
  hard: 'Svår räddning.',
  lighter: 'Lite lättare än vanligt.',
  heavier: 'Lite tyngre än vanligt.',
  rate: 'Bra uppdrag? Dra en gång om det var ett bra jobb.',
  thanks: 'Tack. Uppdraget är sparat som ett bra jobb.',
  noRecord: NO_RECORD_TEXT,
};

/** Radions besked om ett larm i delar: nivån, briefingen och om det är lite lättare eller tyngre. */
export function alarmParts(alarm) {
  return [RADIO_PHRASES[alarm.level], alarm.mission.briefing, alarm.fit === 'ok' ? null : RADIO_PHRASES[alarm.fit]].filter(Boolean);
}

/** Radions besked om ett larm, t.ex. "Medel räddning. Skadad skidåkare vid Sylarna. …". */
export function alarmText(alarm) {
  return alarmParts(alarm).join(' ');
}
