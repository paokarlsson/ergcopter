// Radion från räddningscentralen (missions-plan.md §7): läser larmen och beskeden. Finns
// ljud i biblioteket (ElevenLabs) spelas det, annars läser webbläsarens svenska röst, och
// utan den syns bara texten på skärmen. Ett besked kan vara flera delar ("Medel räddning.",
// briefingen), så att fasta fraser bara behöver spelas in en gång.

export class Radio {
  #audio = null;
  #turn = 0; // ökar vid varje nytt besked, så att ett gammalt slutar läsa

  /** @param {{ audio: Map<string,string> }} library  uppdragsbiblioteket (core/library.js) */
  constructor(library) {
    this.library = library;
    this.enabled = true;
    this.voice = null; // webbläsarens svenska röst, om det finns en
    const pickVoice = () => {
      const voices = globalThis.speechSynthesis?.getVoices() ?? [];
      this.voice = voices.find((v) => v.lang?.toLowerCase().startsWith('sv')) ?? null;
    };
    pickVoice();
    globalThis.speechSynthesis?.addEventListener?.('voiceschanged', pickVoice);
  }

  /**
   * Läser ett besked, och avbryter det som läses nu.
   * @param {string|string[]} text  en text eller delar som läses i följd
   */
  async say(text) {
    this.stop();
    const turn = this.#turn;
    if (!this.enabled) return;
    for (const part of [text].flat().filter(Boolean)) {
      if (turn !== this.#turn) return;
      await this.#play(part);
    }
  }

  stop() {
    this.#turn++;
    this.#audio?.pause();
    this.#audio = null;
    globalThis.speechSynthesis?.cancel();
  }

  /** En del: inspelat ljud, annars webbläsarens röst. Löser när delen är läst (eller inte gick att läsa). */
  #play(text) {
    return new Promise((done) => {
      const clip = this.library.audio.get(text);
      if (clip) {
        this.#audio = new Audio(clip);
        this.#audio.onended = done;
        this.#audio.onerror = done;
        this.#audio.play().catch(done); // blockerat innan någon rört sidan: bara text
        return;
      }
      if (!globalThis.speechSynthesis || !this.voice) return done();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = this.voice;
      u.lang = this.voice.lang;
      u.rate = 1.05;
      u.onend = done;
      u.onerror = done;
      speechSynthesis.speak(u);
    });
  }
}
