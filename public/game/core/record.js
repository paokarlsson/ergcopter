// Rekordet (missions-plan.md §3): den högsta höjd man har nått, räknad om till W/kg.
// Det är taket räknat baklänges: effekten per kilo som håller helikoptern svävande
// där. Måttet gäller i båda helikoptrarna, och chefen skickar en aldrig högre än man
// har varit. Rekordet tappar 2 % i veckan, så att chefen märker när formen sjunker.
// Ren logik: tiden skickas in i ms.

import { hoverFactor, ceilingFor } from './physics.js';

/** Andel av rekordet som försvinner per vecka. */
export const DECAY_PER_WEEK = 0.02;
const WEEK_MS = 7 * 24 * 3600 * 1000;

/**
 * W/kg som håller helikoptern svävande på höjden h, högt över marken (0 om man inte lyfte).
 * @param {{ liftWkg: number }} heli  helikoptern som flögs (helicopters.js)
 */
export function recordWkg(heli, h) {
  return h > 0 ? heli.liftWkg * hoverFactor(h) : 0;
}

/**
 * Rekordets värde vid tiden now: 2 % mindre för varje vecka sedan det sattes.
 * @param {{ wkg: number, ts: number }|null} record
 */
export function recordNow(record, now) {
  if (!record) return 0;
  const weeks = Math.max(0, now - record.ts) / WEEK_MS;
  return record.wkg * (1 - DECAY_PER_WEEK) ** weeks;
}

/** Nytt rekord om flygningens W/kg slår det tappade värdet, annars det gamla. */
export function updateRecord(record, wkg, now) {
  return wkg > recordNow(record, now) ? { wkg, ts: now } : record ?? null;
}

/** Höjden där en effekt i W/kg håller helikoptern svävande: rekordet som höjd. */
export function recordHeight(heli, wkg) {
  return ceilingFor(wkg / heli.liftWkg);
}
