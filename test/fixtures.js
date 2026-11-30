// Testdata: ett räddningsuppdrag, och övningar som inte längre finns i flygskolan
// (missions-plan.md §8) men vars stegtyper finns kvar i övningsmotorn: motorstopp,
// följ instruktören, ringar och moln.

export const ELEVATOR = {
  id: 'elevator',
  name: 'Hissen',
  goal: 'Tre fall i rad: släpp på 700 m och hämta upp mellan 500 och 330 m',
  maxS: 600,
  steps: [
    { type: 'climb', to: 700 },
    { type: 'freefall', from: 700, gate: 500, floor: 330, reps: 3 },
  ],
};

export const ENGINE = {
  id: 'engine',
  name: 'Motorstopp',
  goal: 'Hovra kring 400 m. När motorn stannar faller du – hämta upp när den startar igen',
  maxS: 360,
  steps: [{ type: 'engineout', at: 400, tol: 50, cutAfter: [4, 12], drop: 100, floor: 180 }],
};

export const FOLLOW = {
  id: 'follow',
  name: 'Följ instruktören',
  goal: 'Instruktören flyger bredvid dig. Håll dig i nivå med hen i 80 s',
  maxS: 300,
  steps: [
    { type: 'hover', at: 150, tol: 25, holdS: 3, unscored: true },
    {
      type: 'follow',
      tol: 25,
      pass: 0.6,
      path: [[0, 150], [8, 150], [20, 250], [30, 250], [40, 180], [50, 180], [62, 320], [72, 320], [80, 220]],
    },
  ],
};

export const CLOUDS = {
  id: 'clouds',
  name: 'Molnflygning',
  goal: 'I molnet syns ingenting. Håll dig ovanför 350 m i 30 s med bara höjdmätaren',
  maxS: 360,
  steps: [{ type: 'above', floor: 350, holdS: 30, blind: true }],
};

export const RINGS = {
  id: 'rings',
  name: 'Ringbanan',
  goal: 'Flyg genom ringarna – minst 7 av 10',
  maxS: 300,
  steps: [
    { type: 'hover', at: 130, tol: 30, holdS: 3, unscored: true },
    {
      type: 'rings',
      tol: 30,
      pass: 7,
      rings: [[8, 130], [16, 170], [24, 140], [32, 200], [40, 250], [48, 210], [56, 160], [64, 220], [72, 180], [80, 130]].map(
        ([t, h]) => ({ t, h })
      ),
    },
  ],
};

/** Uppflygningen med motorstopp som det tredje momentet, som den såg ut före vinschen. */
export const ENGINE_EXAM_MOMENT = {
  id: 'exam-engine',
  name: 'Motorstopp',
  goal: 'Hovra kring 450 m tills motorn stannar. Hämta upp före 230 m när den startar igen',
  maxS: 240,
  steps: [{ type: 'engineout', at: 450, tol: 50, cutAfter: [3, 10], drop: 100, floor: 230 }],
};

/** Ett uppdrag på medelnivå vid Sylarna, som i planen. */
export const SYLARNA = {
  id: 'sylarna-skadad-skidakare',
  level: 'medium',
  title: 'Skadad skidåkare vid Sylarna',
  briefing: 'Skadad skidåkare vid Sylarna. Ovädret är på väg in.',
  area: 'Sylarna',
  legs: [
    { type: 'valley', name: 'Dalen vid Handöl', floor: 600, holdS: 40, say: 'Vi lyfter mot Sylarna.' },
    { type: 'pass', name: 'Passet under Storsylen', peak: 'Storsylen', floor: 1500, holdS: 40 },
    { type: 'drop', name: 'Ned i dalen', from: 1500, gate: 1000, floor: 750 },
    { type: 'winch', name: 'Sylstationen', at: 900, holdS: 25, say: 'Vinschen går. Lugnt nu.' },
    { type: 'home', name: 'Östersunds sjukhus', floor: 450, holdS: 10 },
  ],
};
