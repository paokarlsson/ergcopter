#!/usr/bin/env node
// Bygger grundpaketet med räddningsuppdrag (missions-plan.md §7): berättelserna nedan är
// handskrivna, och verktyget lägger dem på riktiga toppar och höjder för en rad rekord, så att
// paketet täcker svaga till mycket starka spelare. Varje uppdrag går igenom hela kontrollen
// (formatet, nivån och provflygningen) innan det skrivs till public/packs/.
//
//   node tools/pack.js [--out public/packs/grundpaket.json]

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { ceilingFor } from '../public/game/core/physics.js';
import { DEFAULT_MILESTONES } from '../public/game/core/milestones.js';
import { getHelicopter } from '../public/game/core/helicopters.js';
import { makePack } from '../public/game/core/library.js';
import { checkMission } from '../public/game/core/sim.js';

const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : 'public/packs/grundpaket.json';
const rescue = getHelicopter('rescue');

/** Rekorden (W/kg i räddningshelikoptern) som paketet täcker, med ett uppdrag per nivå och rekord. */
const RECORDS = [1.15, 1.25, 1.35, 1.45, 1.55, 1.7, 1.85, 2.0, 2.2, 2.4, 2.65, 2.9, 3.2, 3.6, 4.0, 4.5];

// Berättelserna. {plats} är toppen eller trakten, {topp} toppen över passet.
// Låglandet för låga rekord: kusten ligger vid havet, Storsjön på 292 m.
const LOW = [
  {
    key: 'isflak',
    title: 'Isfiskare på drift utanför Sundsvall',
    briefing: 'Ett isflak med tre isfiskare har lossnat utanför Sundsvall och driver ut mot öppet vatten.',
    area: 'Isen utanför Sundsvall',
    terrain: 0,
    home: 'Sundsvalls sjukhus',
    winch: 'Isflaket',
    say: { start: 'Vi lyfter. Flaket driver fort i vinden.', winch: 'Vinschen går. En i taget nu.' },
  },
  {
    key: 'kajak',
    title: 'Kajakpaddlare saknas vid Höga kusten',
    briefing: 'En kajakpaddlare har inte kommit i land vid Höga kusten. Vågorna växer och vattnet är iskallt.',
    area: 'Havet vid Höga kusten',
    terrain: 0,
    home: 'Sundsvalls sjukhus',
    winch: 'Kajaken i vågorna',
    say: { start: 'Vi söker längs kusten norrut.', winch: 'Vi ser honom. Vinschen går, håll höjden.' },
  },
  {
    key: 'isolycka',
    title: 'Isolycka på Storsjön',
    briefing: 'Två skridskoåkare har gått genom isen på Storsjön. En har tagit sig upp, den andra hänger kvar i vaken.',
    area: 'Storsjöns is',
    terrain: 292,
    home: 'Östersunds sjukhus',
    winch: 'Vaken på Storsjöns is',
    say: { start: 'Vi lyfter. Isen är tunn längs hela stranden.', winch: 'Vinschen går. Lugnt nu, vi har henne snart.' },
  },
  {
    key: 'skogen',
    title: 'Barn borta i skogen',
    briefing: 'En sjuåring har gått vilse i skogen öster om Östersund. Det börjar mörkna och det är minusgrader.',
    area: 'Skogen öster om Östersund',
    terrain: 320,
    home: 'Östersunds sjukhus',
    winch: 'Gläntan där barnet sitter',
    say: { start: 'Värmekameran är på. Vi söker längs bäcken.', winch: 'Vi ser henne. Vinschen går, håll höjden.' },
  },
];

const MOUNTAIN = [
  {
    key: 'skidakare',
    regions: ['nordic', 'europe'],
    title: 'Skadad skidåkare vid {plats}',
    briefing: 'Skadad skidåkare vid {plats}. Benet är brutet och ovädret är på väg in.',
    winch: 'Olycksplatsen vid {plats}',
    say: { start: 'Vi lyfter. Ovädret kommer från väster.', pass: 'Över passet nu. Det blåser upp.', winch: 'Vinschen går. Lugnt, vi har honom snart.' },
  },
  {
    key: 'vandrare',
    regions: ['nordic', 'europe', 'world'],
    title: 'Vilsen vandrare under {topp}',
    briefing: 'En vandrare har gått vilse i dimman under {topp}. Telefonen har nästan inget batteri kvar.',
    winch: 'Leden under {topp}',
    say: { start: 'Dimman ligger tät i dalen. Vi går över passet.', pass: 'Passet ligger strax under oss.', winch: 'Där är hon. Vinschen går.' },
  },
  {
    key: 'lavin',
    regions: ['nordic', 'europe'],
    title: 'Lavin vid {topp}',
    briefing: 'Lavin vid {topp}. Kamraterna har grävt fram en skadad, och fler laviner kan gå när som helst.',
    winch: 'Lavinkäglan',
    say: { start: 'Lavinfara i hela området. Vi flyger högt.', pass: 'Håll höjden över passet, sluttningen är laddad.', winch: 'Vinschen går. Snabbt men lugnt.' },
  },
  {
    key: 'skoter',
    regions: ['nordic'],
    title: 'Skoteråkare fastklämd vid {plats}',
    briefing: 'En skoteråkare sitter fastklämd under sin skoter vid {plats}. Hon är nedkyld och kan inte röra benen.',
    winch: 'Skoterleden vid {plats}',
    say: { start: 'Vi lyfter mot fjället. Kallt i dag.', pass: 'Över passet. Leden ligger i nästa dal.', winch: 'Vinschen går. Vi har henne.' },
  },
  {
    key: 'klattrare',
    regions: ['nordic', 'europe', 'world'],
    title: 'Klättrare i nöd på {topp}',
    briefing: 'En klättrare har fallit och hänger i repet på {topp}. Kamraten håller honom men orkar inte länge till.',
    winch: 'Väggen på {topp}',
    say: { start: 'Vi lyfter. Väggen ligger i skugga.', pass: 'Över passet. Väggen syns framför oss.', winch: 'Nära väggen nu. Vinschen går.' },
  },
  {
    key: 'hjarta',
    regions: ['nordic', 'europe'],
    title: 'Hjärtstopp i stugan vid {plats}',
    briefing: 'En man har fått hjärtstopp i stugan vid {plats}. De ger hjärt- och lungräddning och väntar på oss.',
    winch: 'Stugan vid {plats}',
    say: { start: 'Bråttom nu. Vi tar raka vägen över passet.', pass: 'Över passet. Stugan ligger i nästa dal.', winch: 'Vinschen går. Läkaren är redo.' },
  },
  {
    key: 'hojdsjuk',
    regions: ['world'],
    title: 'Höjdsjuk bergsbestigare på {topp}',
    briefing: 'En bergsbestigare på {topp} är svårt höjdsjuk och kan inte gå ned själv. Han måste ned i tjockare luft.',
    winch: 'Lägret på {topp}',
    say: { start: 'Tunn luft där uppe. Helikoptern blir tung.', pass: 'Över passet. Lägret ligger på skuldran.', winch: 'Vinschen går. Ned med honom nu.' },
  },
];

/** Höjden där helikoptern med en andel av rekordet håller sig svävande. */
const heightAt = (record, share) => Math.round(ceilingFor(record * share) / 10) * 10;

/** De toppar ett pass kan ligga strax under, lägst först. */
function peaksOver(floor) {
  return DEFAULT_MILESTONES.filter((p) => p.h > floor + 40 && floor >= 0.5 * p.h).sort((a, b) => a.h - b.h);
}

/** Trakten för en topp: berättelserna passar inte överallt (ingen skoter på Kilimanjaro). */
function region(peak) {
  if (/Jämtland|Härjedalen|Sylarna|Norge|Sverige/.test(peak.area ?? '')) return 'nordic';
  if (/Tyskland|Spanien|Schweiz|Italien|Alpernas|Europas/.test(peak.area ?? '')) return 'europe';
  return 'world';
}

/** Dalbotten runt en topp, ungefär: dalarna ligger högt kring de högsta bergen. */
const terrainOf = (peak) => Math.round((peak.h * (peak.h > 5000 ? 0.55 : 0.4)) / 10) * 10;

/** Hem efter trakten, med sjukhusets eller basens höjd över havet. */
function homeOf(peak) {
  if (/Jämtland|Härjedalen|Sylarna/.test(peak.area ?? '')) return { name: 'Östersunds sjukhus', h: 310 };
  if (peak.name === 'Kebnekaise') return { name: 'Kiruna sjukhus', h: 530 };
  return { name: `Basen nedanför ${peak.name}`, h: terrainOf(peak) };
}

const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => vars[k]);
const slug = (s) =>
  s.toLowerCase().replace(/ø/g, 'o').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const clean = (leg) => Object.fromEntries(Object.entries(leg).filter(([, v]) => v !== undefined));

/**
 * Ett uppdrag för en nivå och ett rekord med en berättelse, på en topp (fjällen) eller i låglandet.
 * Dalar, vinsch och hämtning ligger alltid över terrängen.
 */
function compose(level, record, story, peak) {
  const passShare = level === 'easy' ? 0.85 : 0.95;
  const passFloor = heightAt(record, passShare) - 25;
  const terrain = peak ? terrainOf(peak) : story.terrain;
  const home = peak ? homeOf(peak) : { name: story.home, h: story.terrain };
  const vars = { plats: peak?.name ?? story.area, topp: peak?.name ?? story.area };
  const above = (share, min) => Math.max(heightAt(record, share) - 25, min);
  const valleyName = peak ? `Dalen nedanför ${peak.name}` : story.area;
  const passName = peak ? `Passet under ${peak.name}` : `Höjden över ${story.area.charAt(0).toLowerCase()}${story.area.slice(1)}`;
  const valley = (share, holdS, name) => ({ type: 'valley', name, floor: above(share, terrain + 100), holdS });
  const pass = (holdS, name = passName, say) => clean({ type: 'pass', name, peak: peak?.name, floor: passFloor, holdS, say });
  const drop = () => {
    const floor = above(0.7, terrain + 100);
    const gate = Math.max(heightAt(record, 0.8), floor + 120);
    return { type: 'drop', name: 'Ned i dalen', from: passFloor + 25, gate, floor };
  };
  const winch = { type: 'winch', name: fill(story.winch, vars), at: above(0.72, terrain + 60), holdS: 25, say: story.say.winch };
  const last = { type: 'home', name: home.name, floor: above(0.62, home.h + 60), holdS: 15, say: 'Patienten är ombord. Vi flyger hem.' };
  let legs;
  if (level === 'easy') {
    legs = [{ ...valley(0.62, 60, valleyName), say: story.say.start }, pass(40, passName, story.say.pass), winch, last];
  } else if (level === 'medium') {
    legs = [{ ...valley(0.65, 45, valleyName), say: story.say.start }, pass(40, passName, story.say.pass), drop(), winch, last];
  } else {
    legs = [
      { ...valley(0.65, 20, valleyName), say: story.say.start },
      pass(25, passName, story.say.pass),
      drop(),
      valley(0.75, 15, 'Dalen bortom passet'),
      pass(25, `${passName}, andra gången`, 'Ett pass till. Ovädret tätnar.'),
      drop(),
      valley(0.75, 15, 'Sista dalen'),
      pass(25, `${passName}, tredje gången`, 'Sista passet. Sedan är vi framme.'),
      winch,
      last,
    ];
  }
  return {
    id: [story.key, peak && slug(peak.name), level, Math.round(record * 100)].filter(Boolean).join('-'),
    level,
    title: fill(story.title, vars),
    briefing: fill(story.briefing, vars),
    area: peak ? `${peak.name}, ${peak.area}` : story.area,
    legs: legs.map(clean),
  };
}

/** Alla försök för en nivå och ett rekord, i turordning: den första som klarar kontrollen tas. */
function candidates(level, record, turn) {
  const passFloor = heightAt(record, level === 'easy' ? 0.85 : 0.95) - 25;
  const list = [];
  for (const peak of peaksOver(passFloor)) {
    const stories = MOUNTAIN.filter((x) => x.regions.includes(region(peak)));
    for (let k = 0; k < stories.length; k++) list.push([stories[(turn + k) % stories.length], peak]);
  }
  for (let k = 0; k < LOW.length; k++) {
    const story = LOW[(turn + k) % LOW.length];
    if (passFloor > story.terrain + 150 && passFloor < 800) list.push([story, null]);
  }
  return list;
}

const missions = [];
const missing = [];
RECORDS.forEach((record, i) => {
  ['easy', 'medium', 'hard'].forEach((level, k) => {
    let last = null;
    for (const [story, peak] of candidates(level, record, i + k)) {
      const m = compose(level, record, story, peak);
      const errors = checkMission(m, rescue);
      if (!errors.length) {
        missions.push(m);
        return;
      }
      last = `${m.id}: ${errors.join('; ')}`;
    }
    missing.push(`${level} ${record}: ${last ?? 'ingen plats'}`);
  });
});

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(makePack({ name: 'Grundpaketet', missions }), null, 2)}\n`);
console.log(`${missions.length} uppdrag skrivna till ${out}`);
if (process.argv.includes('--list')) {
  for (const m of missions) console.log(`  ${m.id.padEnd(44)} ${m.legs.length} delar, ${m.title}`);
}
for (const x of missing) console.log(`  saknas ${x}`);
