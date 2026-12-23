import { activityForUnit } from "./activity-catalog.ts";
import type {
  ActivityProgress,
  ActivityTask,
  LessonActivity,
  RhythmTask,
  VoiceTask,
} from "./activities.ts";
import {
  MAJOR_SCALE,
  TONIC_MIDI,
  majorScaleNames,
  noteName,
  octaveOf,
  pitchClass,
} from "./music.ts";
import { taskNoteName } from "./activities.ts";

export type PracticalReview = {
  /** Absent on historical saves. Keep their exact round until the learner finishes. */
  version?: 1 | 2;
  round: number;
  progress: ActivityProgress;
  completedAt: string | null;
};
export type ConceptPractice = {
  attempts: number;
  independent: number;
  recent: boolean[];
  lastPractisedAt: string;
};
export function recordConcept(
  previous: ConceptPractice | undefined,
  independent: boolean,
  now = new Date(),
): ConceptPractice {
  return {
    attempts: (previous?.attempts ?? 0) + 1,
    independent: (previous?.independent ?? 0) + Number(independent),
    recent: [...(previous?.recent ?? []), independent].slice(-8),
    lastPractisedAt: now.toISOString(),
  };
}
export function conceptStatus(p?: ConceptPractice): string {
  if (!p?.attempts) return "Not practised yet";
  if (p.recent.filter(Boolean).length / p.recent.length < 0.8) return "Worth another practice";
  return p.recent.length < 3 ? "Building familiarity" : "Consistent recent practice";
}
const labels = (count: number) =>
  Array.from({ length: count }, (_, i) => `${Math.floor(i / 2) + 1}${i % 2 ? " &" : ""}`);

function rhythmReview(id: string, source: RhythmTask, round: number, legacy: boolean): RhythmTask {
  let cells = 8,
    stepBeats = 0.5,
    solution: number[][] = [[]],
    instruction = "",
    rows = ["Pattern"],
    pulse = false;
  if (id === "0-pulse") {
    const count = 3 + (round % 3);
    const subdivisions = legacy || round % 6 < 3 ? 1 : 2;
    cells = count * subdivisions;
    stepBeats = 1 / subdivisions;
    solution = [Array.from({ length: count }, (_, i) => i * subdivisions)];
    instruction = `Build ${count} evenly spaced beats, starting on beat 1. Leave any spaces between beats empty.`;
  } else if (id === "2-duration") {
    const patterns = [
      [2, 2, 4],
      [4, 2, 2],
      [2, 1, 1, 2, 2],
      [2, 4, 2],
      [1, 1, 4, 2],
      [4, 1, 1, 2],
    ];
    const lengths = patterns[round % (legacy ? 3 : patterns.length)]!;
    const names: Record<number, string> = { 1: "eighth", 2: "quarter", 4: "half" };
    let onset = 0;
    solution = [
      lengths.map((length) => {
        const at = onset;
        onset += length;
        return at;
      }),
    ];
    instruction = `Build one bar of 4/4 with these note values in order — ${lengths.map((n) => names[n]).join(", ")}.`;
  } else if (id === "2-dots") {
    const patterns: [number[], string][] = [
      [[0, 1, 4, 5], "Repeat an eighth followed by a dotted quarter twice"],
      [[0, 3, 4, 7], "Repeat a dotted quarter followed by an eighth twice"],
      [[0, 6], "Begin with a dotted half and end with a quarter"],
      [[0, 2], "Begin with a quarter and end with a dotted half"],
      [[0, 3, 4], "Play a dotted quarter, an eighth, then a half"],
      [[0, 4, 7], "Play a half, a dotted quarter, then an eighth"],
    ];
    const pattern = patterns[round % (legacy ? 2 : patterns.length)]!;
    solution = [pattern[0]];
    instruction = `${pattern[1]} in 4/4.`;
  } else if (id === "2-syncopation") {
    const start = [1, 3, 5][round % 3]!;
    const pickup = !legacy && round % 6 >= 3;
    solution = [pickup ? [0, start] : [start]];
    instruction = `${pickup ? "Begin on beat 1 and play again" : "Rest at first, then enter"} on the “and” of ${(start + 1) / 2}. Hold through the next beat to the bar line.`;
  } else if (id === "8-polyrhythm") {
    const cycles = legacy ? 2 - (round % 2) : 1 + (round % 3);
    cells = 6 * cycles;
    stepBeats = 1 / 3;
    rows = round % 2 === 0 ? ["Two-part", "Three-part"] : ["Three-part", "Two-part"];
    solution = rows.map((row) =>
      Array.from({ length: cells }, (_, i) => i).filter(
        (i) => i % (row === "Two-part" ? 3 : 2) === 0,
      ),
    );
    instruction = `Build ${cycles} cycle${cycles === 1 ? "" : "s"} of 3:2. Start each six-cell cycle together. Space each part's attacks evenly.`;
  } else {
    const simple = id === "2-meter";
    const patterns = simple
      ? [
          [3, 3],
          [2, 2, 2],
          [2, 2],
          [3, 3, 3],
          [2, 2, 2, 2],
          [3, 3, 3, 3],
        ]
      : [
          [3, 2, 2],
          [3, 2],
          [2, 2, 3],
          [2, 3],
          [2, 3, 2],
        ];
    const groups = patterns[round % (legacy ? 2 : patterns.length)]!;
    cells = groups.reduce((a, b) => a + b);
    pulse = true;
    rows = ["Accents"];
    let start = 0;
    solution = [
      groups.map((n) => {
        const at = start;
        start += n;
        return at;
      }),
    ];
    const meter = groups[0] === 3 ? `${cells}/8` : `${cells / 2}/4`;
    instruction = simple
      ? `Mark the usual main beats of ${meter}. Each cell is one eighth note.`
      : `Group ${cells} eighth notes as ${groups.join(" + ")}. Accent the first cell in each group.`;
  }
  return {
    ...source,
    labels:
      stepBeats === 0.5 && !pulse
        ? labels(cells)
        : Array.from({ length: cells }, (_, i) => String(i + 1)),
    title: "A fresh rhythm",
    instruction,
    hint: instruction,
    explanation: `The attacks match. ${instruction}`,
    rows,
    stepBeats,
    subdivisionPulse: pulse,
    solution,
    initial: rows.map(() => []),
  };
}

/** A key change has a diatonic distance as well as a semitone distance.
 * D to F natural and D to E sharp have different musical meanings. */
const transpositions = [
  [2, 1],
  [5, 3],
  [-2, -1],
  [7, 4],
  [-5, -3],
  [4, 2],
  [-7, -4],
  [-3, -2],
] as const;

function transposeLabel(name: string, targetMidi: number, letterSteps: number) {
  const letters = "CDEFGAB";
  const letter = letters[(letters.indexOf(name[0]!) + letterSteps + 14) % 7]!;
  const natural = [0, 2, 4, 5, 7, 9, 11][letters.indexOf(letter)]!;
  const offset = ((pitchClass(targetMidi) - natural + 18) % 12) - 6;
  const accidental = offset > 0 ? "#".repeat(offset) : "b".repeat(-offset);
  return letter + accidental + octaveOf(targetMidi - offset);
}

const numberless = (label: string) => label.replace(/-?\d+$/, "");
const chromatic = (start: number, end: number) =>
  Array.from({ length: end - start + 1 }, (_, i) => start + i);
const naturalNotes = (start: number, end: number) =>
  chromatic(start, end).filter((n) => !noteName(n).includes("#"));

/** Ask for a rule or a staff position. The worked pitches belong in Help. */
function readingReview(id: string, source: VoiceTask, round: number): VoiceTask {
  let title = source.title;
  let instruction: string;
  let notes: number[];
  let positions: string[] | undefined;
  let staffTargets: number[] | undefined;
  let palette: number[];
  let spelling: string[] | undefined;
  const down = round % 2 === 1;
  const pair = Math.floor(round / 2);
  const direction = down ? "down" : "up";
  switch (id) {
    case "1-landmarks": {
      const names: Record<number, string> = {
        53: "Bass, line 4",
        60: "Ledger line between staves",
        67: "Treble, line 2",
      };
      const anchors = [53, 60, 67];
      notes = anchors.map((_, i) => anchors[(pair + i) % 3]!);
      if (down) notes.reverse();
      positions = notes.map((n) => names[n]!);
      staffTargets = notes;
      palette = [53, 55, 60, 65, 67, 72];
      instruction =
        "Identify the three marked notes from left to right. Match each clef and octave.";
      break;
    }
    case "1-staff": {
      const treble = naturalNotes(64, 77);
      const start = pair % (treble.length - 2);
      notes = treble.slice(start, start + 3);
      if (down) notes.reverse();
      positions = notes.map((n) => {
        const i = treble.indexOf(n);
        return `Treble, ${i % 2 ? "space" : "line"} ${1 + Math.floor(i / 2)}`;
      });
      staffTargets = notes;
      palette = treble;
      title = "Read three treble notes";
      instruction =
        "Read the marked notes from left to right. Count staff lines and spaces from the bottom.";
      break;
    }
    case "1-alphabet": {
      palette = naturalNotes(55, 77);
      const i = 3 + (pair % 7);
      notes = [1, 2, 3].map((step) => palette[i + step * (down ? -1 : 1)]!);
      instruction = `Starting just ${down ? "below" : "above"} ${noteName(palette[i]!)}, choose the next three natural notes going ${direction}.`;
      break;
    }
    case "1-steps": {
      const start = [60, 62, 64, 65, 67, 69][pair % 6]!;
      const sizes = down ? [2, 1] : [1, 2];
      notes = [start, start + sizes[0]!, start + 3];
      palette = chromatic(start, start + 5);
      instruction = `Start on ${noteName(start)} and rise by ${down ? "a whole step, then a half step" : "a half step, then a whole step"}.`;
      break;
    }
    case "3-circle": {
      const start = [60, 65, 67, 62, 58, 57][round % 6]!;
      notes = [start, start + 7, start + 14];
      palette = naturalNotes(start - 1, start + 15);
      const names = ["C", "F", "G", "D", "Bb", "A"];
      const root = names[round % names.length]!;
      spelling = notes.map((n, i) => transposeLabel(root, n, 4 * i));
      instruction = `Start at ${spelling[0]} and move clockwise by two perfect fifths. Include your starting note.`;
      break;
    }
    case "4-intervals": {
      const root = naturalNotes(60, 71)[round % 7]!;
      const third = root + 3;
      notes = [root, third];
      spelling = [noteName(root), transposeLabel(noteName(root), third, 2)];
      palette = chromatic(root, root + 7);
      instruction = `Choose ${noteName(root)}, then the minor third above it. Count the letters as well as the half steps.`;
      break;
    }
    default: {
      const minor = id === "3-minor";
      const keys = minor
        ? ["A", "E", "D", "G", "C"]
        : id === "3-major"
          ? ["C", "G", "F", "D", "Bb"]
          : ["G", "F", "D", "Bb"];
      const key = keys[pair % keys.length]!;
      const tonic = TONIC_MIDI[key]!;
      const intervals = minor ? [0, 2, 3, 5, 7, 8, 11, 12] : MAJOR_SCALE;
      notes = intervals.map((offset) => tonic + offset);
      const letters = minor ? undefined : majorScaleNames(key);
      spelling = notes.map((n, i) =>
        letters ? letters[i]! + octaveOf(n) : transposeLabel(key, n, i),
      );
      if (down) {
        notes.reverse();
        spelling.reverse();
      }
      palette = chromatic(tonic, tonic + 12);
      title = `Build ${key} ${minor ? "harmonic minor" : "major"}`;
      instruction = `${title} from ${spelling[0]}, going ${direction} one octave. Include both tonics.`;
    }
  }
  const choices = [...new Set([...palette, ...notes])]
    .sort((a, b) => a - b)
    .map((midi) => ({
      midi,
      label: spelling?.[notes.indexOf(midi)] ?? noteName(midi),
    }));
  const labels = notes.map((n) => choices.find((c) => c.midi === n)!.label);
  return {
    ...source,
    title,
    instruction,
    choices,
    staffTargets,
    positions: positions ?? notes.map((_, i) => `Note ${i + 1}`),
    solution: [notes],
    initial: [notes.map(() => choices[0]!.midi)],
    bass: notes.map(() => 48),
    hint: "Check the starting point and each step in order.",
    explanation: `The notes are ${labels.join(" · ")}.`,
  };
}

/** The task index and its register advance on separate cycles so each
 * quality appears in multiple keys. Stored v1 rounds retain their old MIDI. */
export function reviewActivity(
  unitId: string,
  round: number,
  version: 1 | 2 = 2,
): LessonActivity | undefined {
  const original = activityForUnit(unitId);
  if (!original) return;
  const legacy = version === 1;
  const cycle = legacy ? round : Math.floor(round / original.tasks.length);
  // Reorder recognition answers across cycles instead of always asking e.g.
  // higher, lower, same. Each cycle still covers every answer once.
  const offset = !legacy && original.tasks[0]!.kind === "listening" ? cycle : 0;
  const source = original.tasks[(round + offset) % original.tasks.length]!;
  const early = source.kind === "voice" && source.rule === "exact" && !source.transformation;
  const [shift, letterSteps] =
    early || source.kind === "harmony-listening"
      ? [
          [12, 0],
          [-12, 0],
          [24, 0],
          [0, 0],
        ][cycle % 4]!
      : transpositions[cycle % (legacy ? 4 : transpositions.length)]!;
  const move = (notes: number[]) => notes.map((n) => n + shift);
  let task: ActivityTask;
  if (source.kind === "harmony-listening") {
    const swap = !legacy && [1, 3, 4, 6].includes(cycle % 8);
    const clips = source.clips.map((clip, i) => ({
      label: clip.label,
      chords: source.clips[swap ? 1 - i : i]!.chords.map(move),
    }));
    const relabel = (s: string) =>
      swap
        ? s.replace(
            /((?:example|clip) )([AB])\b/gi,
            (_, prefix, name) => prefix + (name === "A" ? "B" : "A"),
          )
        : s;
    task = {
      ...source,
      clips,
      solution: swap ? [[1 - source.solution[0]![0]!]] : source.solution,
      explanation: relabel(source.explanation),
      hint: relabel(source.hint),
      writtenClue: relabel(source.writtenClue),
    };
  } else if (source.kind === "listening") {
    const sounds = source.sounds.map((s) => ({ ...s, midi: s.midi + shift }));
    // The original upward example was C to A. Preserve it for older draws.
    if (legacy && source.skill === "pitch" && source.id === "up") sounds[1]!.midi = 69 + shift;
    const answer = source.options[source.solution[0]![0]!]!;
    if (!legacy && source.skill === "pitch") {
      const distance = [5, 2, 7, 3, 12, 1, 4, 9][cycle % 8]!;
      sounds[1]!.midi = sounds[0]!.midi + distance * Math.sign(sounds[1]!.midi - sounds[0]!.midi);
    } else if (!legacy && source.skill === "dynamics") {
      // Vary the contrast around a comfortable middle level, preserving direction.
      const contrast = [1, 0.7, 0.85, 0.55][cycle % 4]!;
      for (const sound of sounds) {
        sound.volume = 0.5 + contrast * ((sound.volume ?? 0.5) - 0.5);
      }
    }
    const clue =
      source.skill === "pitch"
        ? `First ${noteName(sounds[0]!.midi)}, then ${noteName(sounds[1]!.midi)}. ${answer}.`
        : source.skill === "dynamics"
          ? `Loudness of the second sound compared to the first — ${answer.toLowerCase()}. Both notes have the same pitch.`
          : `The mystery sound matches ${answer}.`;
    task = {
      ...source,
      sounds,
      explanation: clue,
      writtenClue: clue,
      references: source.references?.map((r) => ({
        ...r,
        sound: { ...r.sound, midi: r.sound.midi + shift },
      })),
    };
  } else if (source.kind === "rhythm") task = rhythmReview(unitId, source, round, legacy);
  else if (early && !legacy) task = readingReview(unitId, source, round);
  else {
    const spell = (n: number) =>
      unitId === "10-post-tonal"
        ? noteName(n + shift)
        : transposeLabel(taskNoteName(source, n), n + shift, letterSteps);
    const choices = source.choices.map((c) => ({ midi: c.midi + shift, label: spell(c.midi) }));
    const solution = source.solution.map(move);
    const initial = source.initial.map(move);
    const example = source.solution[0]!.map(spell).join(" · ");
    if (source.kind === "chord") {
      const direction = `${Math.abs(shift)} semitones ${shift > 0 ? "higher" : "lower"}`;
      const reference = source.solution[0]!.map((n) => taskNoteName(source, n)).join(" · ");
      task = {
        ...source,
        choices,
        solution,
        initial,
        context: source.context?.map(move),
        referenceLabels: Object.fromEntries(
          (source.context?.flat() ?? []).map((n) => [n + shift, spell(n)]),
        ),
        openSpacing: false,
        title: `Transpose ${source.title}`,
        instruction: `Start with ${reference}. Move every note ${direction}, keeping the same intervals.`,
        hint: "Move every note by the same number of semitones, keeping the distances between notes.",
        explanation: `The same voicing moved ${direction} gives ${example}.`,
      };
    } else {
      const home = source.tonic ?? (source.rule === "dorian" ? 62 : 60);
      const bass = move(source.bass);
      const chords = source.chords?.map(move);
      const referenceLabels = Object.fromEntries(
        [...source.bass, ...(source.chords?.flat() ?? [])].map((n) => [n + shift, spell(n)]),
      );
      let title = source.title;
      let positions = source.positions;
      if (chords) {
        positions = chords.map(
          ([root, third]) =>
            numberless(referenceLabels[root!]!) + (third! - root! === 3 ? "m" : ""),
        );
        title = `Five notes over ${positions.join("–")}`;
      } else if (unitId === "6-parallels") {
        title = source.keepOpeningOctave
          ? "Repair the parallel octaves"
          : "Repair the parallel fifths";
      } else if (source.rule === "passing")
        title = `A weak passing tone over ${spell(source.bass[0]!)}`;
      const keepOpeningOctave = !legacy && source.keepOpeningOctave;
      let exact = "Finish this saved register exercise. " + example;
      if (source.transformation || early) {
        title = early ? "Finish your saved note pattern" : "Transform the reference phrase";
        positions = bass.map((_, i) => `Note ${i + 1}`);
        if (source.transformation === "transpose") {
          const distance = solution[0]![0]! - bass[0]!;
          exact = `Transpose every reference note ${distance < 0 ? "down" : "up"} ${Math.abs(distance)} semitones. Keep the notes in order.`;
        } else if (source.transformation === "invert") {
          exact = `Invert the reference around ${referenceLabels[bass[0]!]} by reversing each interval's direction and keeping its size.`;
        } else if (source.transformation === "retrograde") {
          exact = "Play the reference in retrograde. Use the same pitches in reverse order.";
        }
      }
      const directions: Record<VoiceTask["rule"], string> = {
        consonant: keepOpeningOctave
          ? "Keep the first octave and choose a consonance for the second position that avoids moving parallel octaves."
          : "Choose consonances above the bass. Avoid parallel fifths and octaves and leaping into a perfect interval in similar motion.",
        contrary:
          "Make the upper voice move opposite to the bass at every change, using consonances.",
        cadence: "Close with contrary steps into an octave above the final bass.",
        passing:
          "Connect two consonances with a weak dissonance, approached and left by step in the same direction.",
        suspension:
          "Prepare a consonance, hold it as a fourth over the changing bass, then resolve down by step to a third.",
        chordTones: "Choose a melody note belonging to each chord shown below it.",
        line: `Begin and end on ${spell(home)}. Use one unique highest note. Keep leaps within a fifth and recover each leap by step in the opposite direction.`,
        dorian: `Use the minor third and natural sixth of ${numberless(spell(home))} Dorian. Finish on ${spell(home)}.`,
        exact,
      };
      task = {
        ...source,
        choices,
        initial,
        solution,
        bass,
        positions,
        chords,
        referenceLabels,
        keepOpeningOctave,
        staffTargets: undefined,
        tonic: home + shift,
        title,
        instruction: directions[source.rule],
        hint:
          source.rule === "dorian"
            ? `Include ${spell(home + 3)} and ${spell(home + 9)}.`
            : directions[source.rule],
        explanation:
          source.rule === "exact"
            ? `The pitches are ${example}.`
            : "This phrase satisfies the task. " + directions[source.rule],
      };
    }
  }
  task = { ...task, id: `review-${round}`, initial: task.initial.map((r) => [...r]) };
  return { title: "Practical recall · a fresh example", tasks: [task] };
}
