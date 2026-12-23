import { COURSE_UNITS } from "./course.ts";
import type { GameSave } from "./store.ts";
import type { Daily } from "./journey.ts";
import { localDayKey, servedChecks, dueUnits } from "./learning.ts";
import { generateRecallPair, RECALL_ROUNDS } from "./recall-gen.ts";
import { rngFor } from "./rng.ts";
import { noteName, shuffle } from "./music.ts";

type LearningRecord = Pick<GameSave, "journey" | "unitProgress" | "conceptPractice" | "creations">;
export function needsPractice(state: LearningRecord, id: string) {
  const p = state.unitProgress[id];
  const unit = COURSE_UNITS.find((u) => u.id === id);
  if (!p || !unit || p.step !== 4) return false;
  return (
    p.assisted ||
    state.conceptPractice[id]?.recent.at(-1) === false ||
    servedChecks(unit, p).some((q, i) => q.answer !== p.answers[i] && p.answers[i] !== undefined)
  );
}

export function prioritisedReviews(state: LearningRecord, now = new Date()) {
  return dueUnits(state.unitProgress, now)
    .filter((u) => state.unitProgress[u.id]?.step === 4)
    .sort((a, b) => Number(needsPractice(state, b.id)) - Number(needsPractice(state, a.id)));
}

export function planDaily(state: LearningRecord, now = new Date()): Daily | undefined {
  const { journey, unitProgress } = state;
  const day = localDayKey(now);
  if (journey.daily?.day === day) return journey.daily;
  const completed = COURSE_UNITS.filter((u) => unitProgress[u.id]?.step === 4);
  if (!completed.length) return;
  const weak = completed.filter((u) => needsPractice(state, u.id));
  const candidates = weak.length ? weak : completed;
  const unit =
    prioritisedReviews(state, now)[0] ?? candidates[journey.sessions % candidates.length];
  if (!unit) return;
  const song = journey.daily?.notes
    ? undefined
    : [...state.creations]
        .reverse()
        .find(
          (c) =>
            c.chapter === 1 &&
            c.notes.every((n) => n >= 60) &&
            localDayKey(new Date(c.updatedAt)) < day,
        );
  return {
    day,
    unitId: unit.id,
    goal: journey.goal,
    round: journey.sessions % RECALL_ROUNDS,
    notes: song?.notes.slice(),
    title: song?.title,
  };
}

export function recallToday(d: Daily) {
  if (!d.notes) {
    // Keep the short check separate from the scheduled draw and its interval.
    const question = generateRecallPair(d.unitId, d.round + 17)![0]!;
    return { ...question, clips: [] };
  }
  const foil = [...d.notes.slice(0, 3), d.notes[3] === 60 ? 62 : 60];
  const flip = rngFor("order", d.day, d.round)() < 0.5;
  const clips = flip ? [foil, d.notes] : [d.notes, foil];
  const answer = flip ? "B" : "A";
  return {
    prompt: "Which ending did you save?",
    options: ["A", "B"],
    answer,
    clips,
    why:
      "Your tune was " +
      d.notes.map((n) => noteName(n)).join(" · ") +
      ". Only the last note changed.",
  };
}

export function transferToday(d: Daily) {
  const rng = rngFor("transfer", d.day, d.round);
  if (d.goal === "read") {
    const positions = ["first line", "first space", "second line", "second space", "third line"];
    const i = Math.floor(rng() * positions.length);
    const answer = ["E", "F", "G", "A", "B"][i]!;
    return {
      kind: "staff",
      notes: [[64, 65, 67, 69, 71][i]!],
      prompt: "Read this note in treble clef.",
      position: "Treble clef, " + positions[i] + " from the bottom",
      answer,
      options: shuffle(["E", "F", "G", "A", "B"], rng),
      why: "The lines start E, G, B. The spaces between them are F and A.",
    };
  }
  if (d.goal === "write") {
    const chords = [
      ["C", "C E G", "E"],
      ["F", "F A C", "A"],
      ["G", "G B D", "B"],
    ];
    const [answer, tones, note] = chords[Math.floor(rng() * 3)]!;
    return {
      kind: "chord",
      notes: [],
      prompt: "Which of these major chords contains the melody note " + note + "?",
      answer: answer!,
      options: shuffle(["C", "F", "G"], rng),
      why: answer + " major contains " + tones + ". Try singing " + note + " over it.",
    };
  }
  // Avoid repeating any of the pairs from the first Pitch lesson.
  const start = [62, 64, 65, 69, 71][Math.floor(rng() * 5)]!;
  const difference =
    rng() < 0.2 ? 0 : (rng() < 0.5 ? -1 : 1) * [2, 3, 5, 7][Math.floor(rng() * 4)]!;
  const notes = [start, start + difference];
  const answer = difference === 0 ? "Same pitch" : difference > 0 ? "Higher" : "Lower";
  return {
    kind: "ear",
    notes,
    prompt: "Where does the second note go?",
    answer,
    options: ["Higher", "Lower", "Same pitch"],
    why:
      notes.map((n) => noteName(n)).join(" → ") +
      (difference === 0
        ? ". Listen for the repeated pitch."
        : ". The second sound is " +
          answer.toLowerCase() +
          ". Hum the change or trace it with your hand."),
  };
}
