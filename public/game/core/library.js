// Uppdragsbiblioteket och uppdragspaketen (missions-plan.md §7). Ett paket är en JSON-fil med
// uppdrag och radioljud (mp3 som data-URL, nyckel = texten som läses), så att en enda fil
// räcker och inget behöver genereras igen. Biblioteket samlar inbyggda, importerade och
// genererade uppdrag. Ren logik: lagringen skickas in (en IndexedDB i webbläsaren, inget i tester).

import { validateMission } from './mission.js';

export const PACK_FORMAT = 'ergcopter-uppdragspaket';
export const PACK_VERSION = 1;

/**
 * Ett paket av uppdrag och ljud, redo att sparas som JSON. Nycklar följer aldrig med.
 * @param {{ name: string, missions: object[], audio?: Record<string,string> }} p
 */
export function makePack({ name, missions, audio = {} }) {
  return { format: PACK_FORMAT, version: PACK_VERSION, name, missions, audio };
}

/**
 * Läser ett paket (objekt eller JSON-text). Uppdrag som inte klarar formatkontrollen hoppas över.
 * @returns {{ name: string, missions: object[], audio: Record<string,string>, skipped: {id:string, errors:string[]}[] }}
 */
export function readPack(input) {
  const pack = typeof input === 'string' ? JSON.parse(input) : input;
  if (!pack || pack.format !== PACK_FORMAT) throw new Error('Det här är inget uppdragspaket');
  if (pack.version > PACK_VERSION) throw new Error('Paketet är från en nyare version av spelet');
  const missions = [];
  const skipped = [];
  for (const m of Array.isArray(pack.missions) ? pack.missions : []) {
    const errors = validateMission(m);
    if (errors.length) skipped.push({ id: String(m?.id ?? '?'), errors });
    else missions.push(m);
  }
  const audio = Object.fromEntries(
    Object.entries(pack.audio ?? {}).filter(([text, url]) => typeof text === 'string' && typeof url === 'string' && url.startsWith('data:audio/'))
  );
  return { name: String(pack.name ?? 'Paket'), missions, audio, skipped };
}

export class MissionLibrary {
  /**
   * @param {{ load(): Promise<{missions: object[], audio: Record<string,string>}>, saveMission(m): Promise<void>,
   *   saveAudio(text: string, url: string): Promise<void> }|null} [store]  null = bara i minnet
   */
  constructor(store = null) {
    this.store = store;
    this.missions = new Map(); // id → uppdrag
    this.sources = new Map(); // id → 'inbyggt' | 'importerat' | 'genererat'
    this.audio = new Map(); // text → data-URL
  }

  /** Läser det sparade (importerat och genererat) från lagringen. */
  async load() {
    if (!this.store) return;
    const saved = await this.store.load();
    for (const m of saved.missions ?? []) if (!validateMission(m).length) this.#put(m, m.source ?? 'importerat');
    for (const [text, url] of Object.entries(saved.audio ?? {})) this.audio.set(text, url);
  }

  /**
   * Lägger in ett paket. Inbyggda paket sparas inte, eftersom de laddas vid varje start.
   * @returns {{ added: number, audio: number, skipped: number }}
   */
  async addPack(input, source = 'importerat') {
    const pack = readPack(input);
    for (const m of pack.missions) await this.add(m, source);
    for (const [text, url] of Object.entries(pack.audio)) await this.addAudio(text, url, source !== 'inbyggt');
    return { added: pack.missions.length, audio: Object.keys(pack.audio).length, skipped: pack.skipped.length };
  }

  /** Lägger in ett uppdrag som klarat kontrollen. */
  async add(m, source = 'genererat') {
    const errors = validateMission(m);
    if (errors.length) throw new Error(`Ogiltigt uppdrag: ${errors.join('; ')}`);
    this.#put(m, source);
    if (source !== 'inbyggt') await this.store?.saveMission({ ...m, source });
  }

  /** Radioljud för en text, t.ex. från ElevenLabs. */
  async addAudio(text, url, save = true) {
    this.audio.set(text, url);
    if (save) await this.store?.saveAudio(text, url);
  }

  /** Alla uppdrag. */
  list() {
    return [...this.missions.values()];
  }

  /** Texterna radion kan läsa i ett uppdrag: briefingen och beskeden. */
  static texts(m) {
    return [m.briefing, ...m.legs.map((l) => l.say)].filter(Boolean);
  }

  /**
   * Hela biblioteket som ett paket, med ljudet till uppdragens texter.
   * @param {string[]} [phrases]  radions fasta fraser, vars ljud också ska med
   */
  exportPack(name = 'Mitt bibliotek', phrases = []) {
    const missions = this.list();
    const texts = new Set([...phrases, ...missions.flatMap((m) => MissionLibrary.texts(m))]);
    const audio = Object.fromEntries([...this.audio].filter(([text]) => texts.has(text)));
    return makePack({ name, missions, audio });
  }

  #put(m, source) {
    const { source: _, ...clean } = m;
    this.missions.set(clean.id, clean);
    this.sources.set(clean.id, source);
  }
}
