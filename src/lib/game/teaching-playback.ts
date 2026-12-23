import type { ActivityTask, ListeningSound } from "./activities.ts";
import { RHYTHM_BEATS, type LessonExample } from "./lessons.ts";
import { noteName } from "./music.ts";

export type TeachingEvent = {
  at: number;
  duration: number;
  notes: number[];
  volume?: number;
  timbre?: ListeningSound["timbre"];
  click?: "accent" | "quiet";
  /** Let the fundamental sustain to the written release rather than decay immediately. */
  sustain?: boolean;
};
export type TeachingStep = { at: number; duration: number; label: string; notes: number[] };
export type TeachingPlan = { events: TeachingEvent[]; steps: TeachingStep[]; duration: number };
export type PlaybackPart = "together" | "upper" | "bass";

function plan(events: TeachingEvent[], steps: TeachingStep[]): TeachingPlan {
  return {
    events,
    steps,
    duration: Math.max(
      0,
      ...events.map((e) => e.at + e.duration + 0.03),
      ...steps.map((s) => s.at + s.duration),
    ),
  };
}
export function harmonyClipPlan(chords: number[][]): TeachingPlan {
  return examplePlan({ label: "Harmony example", mode: "progression", notes: chords });
}

export function soundPlan(sounds: ListeningSound[]): TeachingPlan {
  return plan(
    sounds.map((s, i) => ({
      at: i * 1.05,
      duration: 0.75,
      notes: [s.midi],
      volume: s.volume,
      timbre: s.timbre,
    })),
    sounds.map((s, i) => ({
      at: i * 1.05,
      duration: 0.78,
      label: sounds.length === 1 ? "Sound" : `Sound ${i + 1}`,
      notes: [s.midi],
    })),
  );
}
/** Hold the bass under moving notes and tie a suspension through its bass change. */
function lineEvents(notes: number[], gap: number, lower: boolean, tiePreparation = false) {
  const events: TeachingEvent[] = [];
  for (let i = 0; i < notes.length; i++) {
    let end = i + 1;
    if (lower) while (end < notes.length && notes[end] === notes[i]) end++;
    else if (tiePreparation && i === 0 && notes[0] === notes[1]) end = 2;
    events.push({
      at: i * gap,
      duration: (end - i) * gap - 0.03,
      notes: [notes[i]!],
      sustain: true,
      volume: lower ? 0.55 : 0.8,
    });
    i = end - 1;
  }
  return events;
}

export function examplePlan(example: LessonExample): TeachingPlan {
  if (example.mode === "timbre")
    return soundPlan([{ midi: example.notes[0] as number, timbre: example.timbre }]);
  const chords =
    example.mode === "progression"
      ? (example.notes as number[][])
      : example.mode === "chord"
        ? [example.notes as number[]]
        : (example.notes as number[]).map((n) => [n]);
  if (example.rhythm) {
    const { values, bpm } = example.rhythm;
    let at = 0;
    const steps = values.map((label, i) => {
      const duration = RHYTHM_BEATS[label] * (60 / bpm);
      const step = { at, duration, notes: chords[i]!, label };
      at += duration;
      return step;
    });
    return plan(
      steps.map(({ at, duration, notes }) => ({ at, duration, notes, sustain: true })),
      steps,
    );
  }
  const gap =
    example.mode === "progression"
      ? 0.85
      : (example.sequence?.gap ?? (chords.length > 5 ? 0.24 : 0.42));
  const duration =
    example.mode === "chord"
      ? 0.9
      : example.mode === "progression"
        ? 0.8
        : (example.sequence?.duration ?? (chords.length > 5 ? 0.32 : 0.5));
  const events = example.tieRepeated
    ? [
        ...lineEvents(
          chords.map((c) => c[0]!),
          gap,
          true,
        ),
        ...lineEvents(
          chords.map((c) => c[1]!),
          gap,
          false,
          example.tieRepeated === "both",
        ),
      ]
    : chords.map((notes, i) => ({ at: i * gap, duration, notes, volume: example.volumes?.[i] }));
  return plan(
    events,
    chords.map((notes, i) => ({
      at: i * gap,
      duration: example.tieRepeated
        ? gap
        : i < chords.length - 1
          ? Math.min(gap, duration + 0.03)
          : duration + 0.03,
      notes,
      label: notes.map((n) => example.spellings?.[n] ?? noteName(n)).join(" · "),
    })),
  );
}

/** A single score drives both sound scheduling and visual positions. */
export function activityPlan(
  task: ActivityTask,
  draft: number[][],
  part: PlaybackPart = "together",
): TeachingPlan {
  if (task.kind === "listening") return soundPlan(task.sounds);
  if (task.kind === "harmony-listening")
    return harmonyClipPlan(task.clips[task.solution[0]![0]]?.chords ?? task.clips[0]!.chords);
  if (task.kind === "chord")
    return examplePlan({
      label: task.title,
      mode: "progression",
      notes: [...(task.context ?? []), draft[0]!],
      spellings: {
        ...task.referenceLabels,
        ...Object.fromEntries(task.choices.map((choice) => [choice.midi, choice.label])),
      },
    });
  if (task.kind === "rhythm") {
    const stepSeconds = (60 / 72) * task.stepBeats;
    const events: TeachingEvent[] = [];
    if (task.subdivisionPulse) {
      for (let i = 0; i < task.labels.length; i++)
        events.push({
          at: i * stepSeconds,
          duration: 0.07,
          notes: [],
          click: draft.some((r) => r.includes(i)) ? "accent" : "quiet",
        });
    } else
      draft.forEach((row, r) => {
        const attacks = [...row].sort((a, b) => a - b);
        attacks.forEach((column, i) =>
          events.push({
            at: column * stepSeconds,
            duration: ((attacks[i + 1] ?? task.labels.length) - column) * stepSeconds - 0.02,
            notes: [r ? 55 : 67],
            sustain: true,
            volume: 0.65,
          }),
        );
      });
    return plan(
      events,
      task.labels.map((label, i) => ({
        at: i * stepSeconds,
        duration: stepSeconds,
        label,
        notes: draft.flatMap((row, r) => (row.some((n) => n <= i) ? [r ? 55 : 67] : [])),
      })),
    );
  }
  const upper = draft[0]!;
  const melodic = task.rule === "line" || task.rule === "exact";
  const gap = task.rule === "passing" ? 0.4 : melodic ? 0.55 : 0.75;
  const events: TeachingEvent[] = [];
  if (task.chords) {
    upper.forEach((n, i) =>
      events.push({
        at: i * gap,
        duration: gap - 0.03,
        notes:
          part === "upper" ? [n] : part === "bass" ? task.chords![i]! : [...task.chords![i]!, n],
      }),
    );
  } else {
    if (part !== "bass" || melodic)
      events.push(...lineEvents(upper, gap, false, task.rule === "suspension"));
    if (!melodic && part !== "upper") events.push(...lineEvents(task.bass, gap, true));
  }
  return plan(
    events,
    upper.map((n, i) => ({
      at: i * gap,
      duration: gap,
      label: `${i + 1}. ${task.positions[i]}`,
      notes:
        melodic || part === "upper"
          ? [n]
          : [...(task.chords?.[i] ?? [task.bass[i]!]), ...(part === "bass" ? [] : [n])],
    })),
  );
}

export function activeTeachingStep(plan: TeachingPlan, elapsed: number): number {
  return plan.steps.findIndex((step) => elapsed >= step.at && elapsed < step.at + step.duration);
}
