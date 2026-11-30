// Claude och ElevenLabs med egna nycklar (missions-plan.md §7). Nycklarna sparas bara i den här
// webbläsaren och följer aldrig med i ett paket, en flyglogg eller en export. Båda API:erna
// tillåter anrop direkt från webbläsaren, så spelet behöver ingen server och inga beroenden.

import { SYSTEM_PROMPT, MISSION_SCHEMA, missionPrompt, missionFromAnswer } from '../core/generate.js';

const KEYS = 'skierg.keys.v1';
/** En av ElevenLabs färdiga röster, som talar svenska med flerspråksmodellen. Går att byta i inställningarna. */
export const DEFAULT_VOICE = '21m00Tcm4TlvDq8ikWAM';

/** @returns {{ claude: string, elevenlabs: string, voice: string }} */
export function loadKeys() {
  try {
    return { claude: '', elevenlabs: '', voice: DEFAULT_VOICE, ...JSON.parse(localStorage.getItem(KEYS) ?? '{}') };
  } catch {
    return { claude: '', elevenlabs: '', voice: DEFAULT_VOICE };
  }
}

export function saveKeys(keys) {
  try {
    localStorage.setItem(KEYS, JSON.stringify({ claude: keys.claude.trim(), elevenlabs: keys.elevenlabs.trim(), voice: keys.voice.trim() || DEFAULT_VOICE }));
  } catch {}
}

/**
 * Ett uppdrag från Claude (claude-opus-5-5, strukturerad utdata). Utan SDK eftersom spelet saknar
 * byggsteg. Svaret kontrolleras inte här: det gör anroparen med sim.js checkMission.
 * @param {string} key
 * @param {ReturnType<import('../core/generate.js').missionSpec>} spec
 * @param {{ avoid?: string[], errors?: string[] }} [opts]
 */
export async function askClaude(key, spec, opts = {}) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2026-10-21',
      'anthropic-dangerous-direct-browser-access': 'true',
      'anthropic-beta': 'server-side-fallback-2026-07-01',
    },
    body: JSON.stringify({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      fallbacks: 'default', // om modellen avböjer tar en annan över i samma anrop
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: MISSION_SCHEMA } },
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: missionPrompt(spec, opts) }],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Claude svarade ${res.status}: ${data.error?.message ?? 'okänt fel'}`);
  if (data.stop_reason === 'refusal') throw new Error('Claude avböjde att skriva uppdraget');
  const text = data.content?.find((b) => b.type === 'text')?.text;
  if (!text) throw new Error('Claude svarade utan uppdrag');
  return missionFromAnswer(text, spec.level, Date.now());
}

/**
 * Radioljud från ElevenLabs som data-URL (mp3), redo för biblioteket och paketen.
 * @param {{ elevenlabs: string, voice: string }} keys
 */
export async function speakWithElevenLabs(keys, text) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(keys.voice)}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'audio/mpeg', 'xi-api-key': keys.elevenlabs },
    body: JSON.stringify({ text, model_id: 'eleven_multilingual_v2' }),
  });
  if (!res.ok) throw new Error(`ElevenLabs svarade ${res.status}`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^;]*;/, 'data:audio/mpeg;'));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
