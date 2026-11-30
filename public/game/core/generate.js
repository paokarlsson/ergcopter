// Uppdrag som Claude bygger (missions-plan.md §7): kraven för en nivå och ett rekord, prompten,
// schemat för strukturerad utdata och tolkningen av svaret. Höjderna räknas av koden, så att
// uppdraget hamnar på rätt nivå; Claude väljer platser, berättelse och radiobesked. Kontrollen
// (sim.js checkMission) körs alltid innan ett genererat uppdrag sparas. Ren logik: anropet
// görs utanför core/.

import { ceilingFor } from './physics.js';
import { DEFAULT_MILESTONES } from './milestones.js';
import { TARGET, LEVEL_NAMES, LENGTH_MIN } from './mission.js';

/** Platser i låglandet för låga rekord, med marken över havet. */
export const LOWLAND = [
  { name: 'Isen utanför Sundsvall', h: 0, home: 'Sundsvalls sjukhus' },
  { name: 'Havet vid Höga kusten', h: 0, home: 'Sundsvalls sjukhus' },
  { name: 'Storsjöns is', h: 292, home: 'Östersunds sjukhus' },
  { name: 'Skogen öster om Östersund', h: 320, home: 'Östersunds sjukhus' },
];

const round10 = (x) => Math.round(x / 10) * 10;

/** Dalbotten runt en topp, ungefär: dalarna ligger högt kring de högsta bergen. */
export const terrainOf = (peak) => round10(peak.h * (peak.h > 5000 ? 0.55 : 0.4));

/**
 * Kraven på ett uppdrag för en nivå och ett rekord i en helikopter: passens höjd, dalarnas och
 * vinschens spann och topparna passen kan ligga under.
 * @param {'easy'|'medium'|'hard'} level
 * @param {number} recordWkg  spelarens rekord nu
 * @param {{ liftWkg: number }} heli
 */
export function missionSpec(level, recordWkg, heli) {
  const at = (share) => Math.max(0, round10(ceilingFor((recordWkg * share) / heli.liftWkg)));
  const pass = at(TARGET[level]) - 25;
  const peaks = DEFAULT_MILESTONES.filter((p) => p.h > pass + 40 && pass >= 0.5 * p.h)
    .sort((a, b) => a.h - b.h)
    .slice(0, 6)
    .map((p) => ({ name: p.name, h: p.h, area: p.area ?? '', terrain: terrainOf(p) }));
  const lowland = pass < 800 ? LOWLAND.filter((x) => pass > x.h + 150) : [];
  return {
    level,
    passes: level === 'hard' ? 3 : 1,
    pass,
    valley: [at(0.6) - 25, at(0.75) - 25],
    winch: [at(0.6), at(0.8)],
    gateMax: at(0.82),
    drops: level !== 'easy',
    minutes: LENGTH_MIN[level],
    peaks,
    lowland,
  };
}

/** Schemat för strukturerad utdata: alla fält finns, de som inte gäller en del är null. */
export const MISSION_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'briefing', 'area', 'legs'],
  properties: {
    title: { type: 'string' },
    briefing: { type: 'string' },
    area: { type: 'string' },
    legs: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['type', 'name', 'say', 'peak', 'floor', 'holdS', 'at', 'from', 'gate'],
        properties: {
          type: { type: 'string', enum: ['valley', 'pass', 'winch', 'drop', 'home'] },
          name: { type: 'string' },
          say: { type: ['string', 'null'] },
          peak: { type: ['string', 'null'] },
          floor: { type: ['number', 'null'] },
          holdS: { type: ['number', 'null'] },
          at: { type: ['number', 'null'] },
          from: { type: ['number', 'null'] },
          gate: { type: ['number', 'null'] },
        },
      },
    },
  },
};

/** Systemprompten: vad uppdragen är och reglerna som koden kontrollerar. */
export const SYSTEM_PROMPT = [
  'Du skriver räddningsuppdrag för ett svenskt helikopterspel som drivs av en SkiErg. Spelaren är räddningspilot',
  'och flyger rutter över riktiga fjäll. Uppdraget är ett jobb, inte ett träningspass: skriv aldrig träningsord',
  '(intervall, zon, puls, watt, procent, vila, uppvärmning). Allt skrivs på svenska, kort och konkret, som',
  'räddningscentralen pratar i radio.',
  '',
  'Ett uppdrag är en lista delar:',
  '- valley: flyg i en dal, håll dig ovanför floor meter i holdS sekunder (återhämtning).',
  '- pass: flyg över ett pass, håll dig ovanför floor i holdS sekunder. peak är toppen passet ligger under.',
  '- drop: släpp helikoptern från from, fånga upp den först under gate men ovanför floor (träden).',
  '- winch: hovra kring at meter i holdS sekunder medan vinschen hämtar den skadade.',
  '- home: flyg hem till basen eller sjukhuset, ovanför floor i holdS sekunder. Alltid sist.',
  'Höjderna är meter över havet. Fält som inte hör till en del är null. say är radiobeskedet när delen börjar.',
].join('\n');

/**
 * Prompten för ett uppdrag. Med `errors` (från förra försöket) får Claude rätta.
 * @param {ReturnType<typeof missionSpec>} spec
 * @param {{ avoid?: string[], errors?: string[] }} [opts]  avoid: titlar som redan finns
 */
export function missionPrompt(spec, { avoid = [], errors = [] } = {}) {
  const places = spec.peaks.length
    ? spec.peaks.map((p) => `- ${p.name}, ${p.h} m (${p.area}); dalbotten ungefär ${p.terrain} m`).join('\n')
    : spec.lowland.map((p) => `- ${p.name}, marken på ${p.h} m; hem: ${p.home}`).join('\n');
  const lines = [
    `Skriv ett nytt ${LEVEL_NAMES[spec.level].toLowerCase()}t räddningsuppdrag.`,
    '',
    'Platser att välja bland (välj en och håll dig i den trakten):',
    places || '- Fjällen i Jämtland',
    '',
    'Krav som koden kontrollerar:',
    `- Exakt ${spec.passes} pass, alla med floor ${spec.pass} m. ${spec.peaks.length ? 'peak är toppen du valde.' : 'peak är null.'}`,
    `- Dalar (valley) med floor mellan ${Math.max(0, spec.valley[0])} och ${spec.valley[1]} m, men minst 100 m över dalbotten.`,
    `- En vinsch (winch) med at mellan ${spec.winch[0]} och ${spec.winch[1]} m, minst 60 m över dalbotten, holdS 20–30 s.`,
    spec.drops
      ? `- Gärna en drop efter ett pass: from ${spec.pass + 25} m, gate högst ${spec.gateMax} m, floor minst 100 m under gate och över dalbotten.`
      : '- Ingen drop.',
    `- Sist en home, floor mellan ${Math.max(0, spec.valley[0])} och ${spec.valley[1]} m, holdS 10–20 s.`,
    `- Hela uppdraget ska ta ${spec.minutes[0]}–${spec.minutes[1]} minuter: holdS 15–60 s per dal och pass.`,
    '- title högst 60 tecken, briefing en eller två meningar, say kort.',
  ];
  if (avoid.length) lines.push('', `Undvik de här, de finns redan: ${avoid.slice(0, 30).join('; ')}.`);
  if (errors.length) lines.push('', `Förra försöket underkändes: ${errors.join('; ')}. Rätta det.`);
  return lines.join('\n');
}

/**
 * Uppdraget ur Claudes svar (JSON enligt MISSION_SCHEMA): null-fält tas bort, nivån och ett id läggs till.
 * @param {object|string} answer
 * @param {'easy'|'medium'|'hard'} level
 * @param {number} now  ms, till id:t
 */
export function missionFromAnswer(answer, level, now) {
  const a = typeof answer === 'string' ? JSON.parse(answer) : answer;
  const slug = String(a.title ?? 'uppdrag')
    .toLowerCase()
    .replace(/ø/g, 'o')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
  const legs = (a.legs ?? []).map((leg) => Object.fromEntries(Object.entries(leg).filter(([, v]) => v !== null && v !== '')));
  return { id: `${slug || 'uppdrag'}-${level}-${now.toString(36)}`, level, title: a.title, briefing: a.briefing, area: a.area, legs };
}
