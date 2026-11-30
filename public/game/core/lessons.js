// Aspirantens flygskola (plan.md §3): lektioner som sätter ihop övningar till
// ett längre pass, och uppflygningen som ger graden junior. Lektionerna är
// valfria; uppflygningen krävs. Ren logik: dagen skickas in som 'YYYY-MM-DD'.

import { EXERCISES } from './exercise.js';

export const GRADES = {
  aspirant: 'Aspirant',
  junior: 'Junior fjällräddare',
};

/**
 * Lektionerna flygs i ordning. `moments` är övningarnas id, `intro` är
 * instruktörens hälsning och `teaser` visas efteråt, så att man vill komma tillbaka.
 */
export const LESSONS = [
  {
    id: 'lesson-1',
    number: 1,
    name: 'Lektion 1: Lyft och pass',
    goal: 'Lyfta, hovra och ta sig över trappstegen',
    intro: 'Välkommen till flygskolan! I dag lär vi oss att lyfta, hovra och ta oss över ett pass i taget.',
    moments: ['first-lift', 'hover', 'stairs'],
    teaser: 'Nästa lektion: fall och fånga. Då släpper du helikoptern på 1 000 m.',
  },
  {
    id: 'lesson-2',
    number: 2,
    name: 'Lektion 2: Fall och fånga',
    goal: 'Fritt fall och sen hämtning',
    intro: 'I dag faller vi. Vänta tills du passerat gränsen innan du hämtar upp – inte förr!',
    moments: ['freefall', 'late-catch'],
    teaser: 'Nästa lektion hänger vi en sandsäck i vinschen.',
  },
  {
    id: 'lesson-3',
    number: 3,
    name: 'Lektion 3: Vinschen',
    goal: 'Sandsäcken i vinschen',
    intro: 'Sista lektionen. Häng kvar i bandet medan vinschen går, och flyg vidare med lasten.',
    moments: ['sandbag'],
    teaser: 'Nu återstår bara uppflygningen. Examinatorn väntar.',
  },
];

/**
 * Uppflygningen: examinatorn bedömer varje moment strängt (inga nya försök)
 * och alla måste vara godkända.
 */
export const EXAM = {
  id: 'exam',
  kind: 'exam',
  name: 'Uppflygning',
  goal: 'Tre moment i ett pass. Alla ska vara godkända för att bli junior fjällräddare',
  intro: 'Jag är din examinator. Tre moment, inga omtag. Lycka till!',
  moments: [
    {
      id: 'exam-hover',
      name: 'Lyft och hovring',
      goal: 'Lyft och håll dig ovanför 150 m i 20 s',
      maxS: 180,
      steps: [{ type: 'above', floor: 150, holdS: 20 }],
    },
    {
      id: 'exam-freefall',
      name: 'Fritt fall',
      goal: 'Stig till 800 m och sluta dra. Hämta upp under 550 m men före 400 m',
      maxS: 300,
      steps: [
        { type: 'climb', to: 800 },
        { type: 'freefall', from: 800, gate: 550, floor: 400 },
      ],
    },
    {
      id: 'exam-winch',
      name: 'Vinschen',
      goal: 'Hovra kring 200 m medan vinschen hämtar sandsäcken, håll dig sedan ovanför 150 m med lasten',
      maxS: 240,
      steps: [
        { type: 'winch', at: 200, tol: 50, holdS: 20, load: 25 },
        { type: 'above', floor: 150, holdS: 15 },
      ],
    },
  ],
  teaser: 'Räddningscentralen har larm som väntar på dig.',
};

/** Övning, lektion eller uppflygningen med ett visst id (t.ex. för ?demo=). */
export function findProgram(id) {
  return [...EXERCISES, ...LESSONS, EXAM].find((x) => x.id === id) ?? null;
}

/**
 * Vad som är öppet för en profil i dag.
 *   lessons: [{ lesson, state }]  state: 'done' | 'next' | 'tomorrow' | 'later'
 *   exam:    'open' | 'tomorrow' | 'passed'
 *   suggestion: det ett drag i menyn startar (null = fri flygning)
 * Med `lessonPerDay` blir det en ny lektion per dag och ett försök på uppflygningen per dag.
 * Genomförda lektioner och alla övningar går alltid att flyga.
 * @param {object} profile  från Progress.profile()
 * @param {string} today    'YYYY-MM-DD'
 */
export function careerState(profile, today, { lessonPerDay = true } = {}) {
  const doneToday = Object.values(profile.lessons).includes(today);
  let nextFound = false;
  const lessons = LESSONS.map((lesson) => {
    if (profile.lessons[lesson.id]) return { lesson, state: 'done' };
    if (nextFound) return { lesson, state: 'later' };
    nextFound = true;
    return { lesson, state: lessonPerDay && doneToday ? 'tomorrow' : 'next' };
  });

  const exam =
    profile.grade !== 'aspirant' ? 'passed' : lessonPerDay && profile.exam.lastTry === today ? 'tomorrow' : 'open';

  let suggestion = null;
  if (profile.grade === 'aspirant') {
    const next = lessons.find((l) => l.state === 'next')?.lesson;
    const allLessons = lessons.every((l) => l.state === 'done');
    const exercise = EXERCISES.find((ex) => !profile.passed.has(ex.id));
    suggestion = next ?? (allLessons && exam === 'open' ? EXAM : null) ?? exercise ?? (exam === 'open' ? EXAM : null);
  }
  return { lessons, exam, suggestion };
}
