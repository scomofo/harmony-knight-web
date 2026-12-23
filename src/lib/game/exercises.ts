import {
  CADENCES,
  CIRCLE_OF_FIFTHS,
  C_MAJOR,
  INTERVAL_NAMES,
  KEYS,
  MAJOR_SCALE,
  NATURAL_MINOR_SCALE,
  ROMAN_NUMERALS,
  TONIC_MIDI,
  cadenceVoicing,
  closelyRelatedKeys,
  majorScaleNames,
  diatonicTriad,
  noteName,
  pick,
  shuffle,
  voiceNear,
  type RomanNumeral,
} from "./music.ts";

export type ExercisePlayback =
  "single" | "sequence" | "chord" | "progression" | "rhythm" | "silent";

export type Exercise = {
  type: string;
  prompt: string;
  notes: number[];
  correctAnswer: string;
  options: string[];
  hint?: string;
  /** Shown after answering — the teaching moment. */
  explain?: string;
  playback?: ExercisePlayback;
  metadata?: Record<string, unknown>;
};

function ensureOption<T extends { name: string }>(options: T[], correct: T): T[] {
  if (!options.some((o) => o.name === correct.name)) options[0] = correct;
  return options;
}

/* ---------------------------------------------------------------- Level 0 */

export function pitchHighLow(rng: () => number = Math.random): Exercise {
  const base = 60 + Math.floor(rng() * 8);
  const higher = rng() < 0.5;
  const offset = (3 + Math.floor(rng() * 5)) * (higher ? 1 : -1);
  return {
    type: "pitch",
    prompt: "Is the second tone higher or lower?",
    notes: [base, base + offset],
    correctAnswer: higher ? "Higher" : "Lower",
    options: ["Higher", "Lower"],
    playback: "sequence",
    explain: higher
      ? "The second tone climbed. Higher pitch means faster vibration — a thinner, lighter sound."
      : "The second tone dropped. Lower pitch means slower vibration — a heavier, darker sound.",
  };
}

export function dynamicsLoudSoft(rng: () => number = Math.random): Exercise {
  const loud = rng() < 0.5;
  const pitch = 60 + Math.floor(rng() * 12);
  return {
    type: "dynamics",
    prompt: "Does the second tone sound louder or softer?",
    notes: [pitch, pitch],
    correctAnswer: loud ? "Louder" : "Softer",
    options: ["Louder", "Softer"],
    playback: "sequence",
    metadata: { volumes: loud ? [0.2, 0.8] : [0.8, 0.2] },
    explain: loud
      ? "Composers write f — forte — for loud. Same pitch, more energy."
      : "Composers write p — piano — for soft. Same pitch, less energy.",
  };
}

const TIMBRES = ["Warm", "Hollow", "Bright", "Reed"] as const;
const TIMBRE_EXPLAIN: Record<(typeof TIMBRES)[number], string> = {
  Warm: "Warm: few overtones, soft edges — like a flute or a gently struck bell.",
  Hollow: "Hollow: only odd overtones, a woody centre — like a clarinet.",
  Bright: "Bright: many high overtones, a sharp edge — like a trumpet or violin.",
  Reed: "Reed: two slightly detuned voices beating together — like an accordion or oboe.",
};

export function timbreExercise(rng: () => number = Math.random): Exercise {
  const correct = pick(TIMBRES, rng);
  return {
    type: "timbre",
    prompt: "Which colour of sound is this?",
    notes: [60 + Math.floor(rng() * 7)],
    correctAnswer: correct,
    options: shuffle([...TIMBRES], rng),
    playback: "single",
    metadata: { timbre: correct },
    explain: TIMBRE_EXPLAIN[correct],
  };
}

export function sensoryExercise(rng: () => number = Math.random): Exercise {
  const roll = rng();
  if (roll < 0.34) return pitchHighLow(rng);
  if (roll < 0.67) return dynamicsLoudSoft(rng);
  return timbreExercise(rng);
}

/* ---------------------------------------------------------------- Level 4 */

const INTERVAL_EXPLAIN: Record<number, string> = {
  1: "A minor 2nd is the closest step — one semitone. Think of the Jaws theme.",
  2: "A major 2nd is a whole step. Happy Birthday rises by one after its repeated opening note.",
  3: "A minor 3rd — three semitones. Greensleeves opens with one.",
  4: "A major 3rd — four semitones. The first two notes of a major chord.",
  5: "A perfect 4th — five semitones. Here Comes the Bride.",
  6: "A tritone — six semitones, exactly half an octave. The Simpsons theme.",
  7: "A perfect 5th — seven semitones. Twinkle Twinkle leaps up a fifth after the repeated opening note.",
  8: "A minor 6th — eight semitones. The Entertainer's opening leap.",
  9: "A major 6th — nine semitones. My Bonnie Lies Over the Ocean.",
  10: "A minor 7th — ten semitones. Somewhere from West Side Story.",
  11: "A major 7th — eleven semitones. Take On Me's big leap.",
  12: "An octave — twelve semitones. Somewhere Over the Rainbow.",
};

export type IntervalDirection = "ascending" | "descending" | "harmonic";

export function intervalExercise(
  maxSemitones = 12,
  opts: { directions?: IntervalDirection[]; allowed?: number[]; rng?: () => number } = {},
): Exercise {
  const rng = opts.rng ?? Math.random;
  const directions = opts.directions ?? ["ascending"];
  const direction = pick(directions, rng);
  const intervals = Object.entries(INTERVAL_NAMES)
    .map(([k, v]) => ({ semitones: Number(k), name: v }))
    .filter(
      (i) =>
        i.semitones > 0 &&
        i.semitones <= maxSemitones &&
        (!opts.allowed || opts.allowed.includes(i.semitones)),
    );
  const correct = pick(intervals, rng);
  const base = 60 + Math.floor(rng() * 8);
  const options = ensureOption(shuffle(intervals, rng).slice(0, 4), correct);
  const notes =
    direction === "descending"
      ? [base + correct.semitones, base]
      : [base, base + correct.semitones];
  return {
    type: "interval",
    prompt:
      direction === "harmonic"
        ? "Two tones together. What interval is this?"
        : direction === "descending"
          ? "Falling. What interval is this?"
          : "What interval is this?",
    notes,
    correctAnswer: correct.name,
    options: shuffle(
      options.map((o) => o.name),
      rng,
    ),
    hint: "Listen, then name the distance.",
    playback: direction === "harmonic" ? "chord" : "sequence",
    explain: INTERVAL_EXPLAIN[correct.semitones],
    metadata: { direction, semitones: correct.semitones },
  };
}

/** Grade-aware interval drill: fewer, more distinct intervals early on. */
export function intervalExerciseForGrade(grade: number, rng: () => number = Math.random): Exercise {
  if (grade <= 4) {
    return intervalExercise(12, { allowed: [2, 4, 5, 7, 12], directions: ["ascending"], rng });
  }
  if (grade <= 6) {
    return intervalExercise(12, {
      allowed: [1, 2, 3, 4, 5, 7, 9, 12],
      directions: ["ascending", "descending"],
      rng,
    });
  }
  return intervalExercise(12, { directions: ["ascending", "descending", "harmonic"], rng });
}

export type TriadQuality = "Major" | "Minor" | "Augmented" | "Diminished";

const TRIAD_INTERVALS: Record<TriadQuality, [number, number]> = {
  Major: [4, 7],
  Minor: [3, 7],
  Augmented: [4, 8],
  Diminished: [3, 6],
};

const TRIAD_EXPLAIN: Record<TriadQuality, string> = {
  Major: "Major: a major 3rd then a minor 3rd (4 + 3 semitones). Bright and settled.",
  Minor: "Minor: a minor 3rd then a major 3rd (3 + 4 semitones). Darker, but still stable.",
  Augmented: "Augmented: two major 3rds (4 + 4). The fifth is stretched — it floats, unresolved.",
  Diminished:
    "Diminished: two minor 3rds (3 + 3). The fifth is squeezed — tense and wanting to move.",
};

export function triadExercise(grade = 4, rng: () => number = Math.random): Exercise {
  const qualities: TriadQuality[] =
    grade <= 4 ? ["Major", "Minor"] : ["Major", "Minor", "Augmented", "Diminished"];
  const correct = pick(qualities, rng);
  const root = pick(C_MAJOR.slice(0, 6), rng);
  const [third, fifth] = TRIAD_INTERVALS[correct];
  return {
    type: "triad",
    prompt: "What quality is this triad?",
    notes: [root, root + third, root + fifth],
    correctAnswer: correct,
    options: shuffle(qualities, rng),
    playback: "chord",
    explain: `${TRIAD_EXPLAIN[correct]} Root: ${noteName(root)}.`,
  };
}

/* ---------------------------------------------------------------- Level 2 */

export type RhythmPattern = { name: string; beats: number[]; meter: string; body: string };

export const RHYTHMS: RhythmPattern[] = [
  { name: "Whole note", beats: [4], meter: "4/4", body: "Arms wide — one long hold." },
  { name: "Two half notes", beats: [2, 2], meter: "4/4", body: "Hands to the waist, twice." },
  { name: "Four quarter notes", beats: [1, 1, 1, 1], meter: "4/4", body: "Four steady claps." },
  {
    name: "Eighth notes",
    beats: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
    meter: "4/4",
    body: "Finger taps, twice per beat.",
  },
  { name: "Dotted half + quarter", beats: [3, 1], meter: "4/4", body: "Long hold, then one clap." },
  {
    name: "Dotted quarter + eighth",
    beats: [1.5, 0.5, 1.5, 0.5],
    meter: "4/4",
    body: "Long-short, long-short — a skip.",
  },
  { name: "Waltz: three quarters", beats: [1, 1, 1], meter: "3/4", body: "ONE two three." },
  { name: "Waltz: half + quarter", beats: [2, 1], meter: "3/4", body: "Hold, then step." },
  { name: "March: two quarters", beats: [1, 1], meter: "2/4", body: "Left, right." },
  {
    name: "Quarter + two eighths, twice",
    beats: [1, 0.5, 0.5, 1, 0.5, 0.5],
    meter: "4/4",
    body: "Clap, tap-tap, clap, tap-tap.",
  },
];

export function rhythmPatternsForGrade(grade: number): RhythmPattern[] {
  if (grade <= 2) return RHYTHMS.filter((r) => r.meter === "4/4" && r.beats.length <= 4);
  if (grade <= 4) return RHYTHMS.filter((r) => r.meter !== "3/4" || r.beats.length <= 3);
  return RHYTHMS;
}

export function rhythmExercise(grade = 2, rng: () => number = Math.random): Exercise {
  const pool = rhythmPatternsForGrade(grade);
  const correct = pick(pool, rng);
  const options = ensureOption(shuffle(pool, rng).slice(0, 4), correct);
  const total = correct.beats.reduce((a, b) => a + b, 0);
  return {
    type: "rhythm",
    prompt: `Which rhythm did you hear? (${correct.meter})`,
    notes: [60],
    correctAnswer: correct.name,
    options: shuffle(
      options.map((o) => o.name),
      rng,
    ),
    playback: "rhythm",
    metadata: { beats: correct.beats, meter: correct.meter },
    explain: `${correct.name}: ${correct.beats.join(" + ")} = ${total} beats in ${correct.meter}. ${correct.body}`,
  };
}

/* ---------------------------------------------------------------- Level 3 */

export function keySignatureExercise(
  maxAccidentals = 4,
  rng: () => number = Math.random,
): Exercise {
  const pool = KEYS.filter((k) => k.isMajor && k.accidentals <= maxAccidentals);
  const correct = pick(pool, rng);
  const options = ensureOption(shuffle(pool, rng).slice(0, 4), correct);
  const accWord =
    correct.kind === "none"
      ? "no sharps or flats"
      : `${correct.accidentals} ${correct.kind}${correct.accidentals === 1 ? "" : "s"}`;
  const showStaff = rng() < 0.6;
  return {
    type: "key",
    prompt: showStaff ? "Which major key is this signature?" : `Which major key has ${accWord}?`,
    notes: [],
    correctAnswer: correct.name,
    options: shuffle(
      options.map((o) => o.name),
      rng,
    ),
    playback: "silent",
    metadata: { tonic: correct.tonic, showStaff },
    explain:
      correct.kind === "none"
        ? "C major is the open plain — no sharps, no flats. Its relative minor is A minor."
        : correct.kind === "sharp"
          ? `${correct.name}: ${accWord}. The last sharp is one semitone below the tonic. Relative minor: ${correct.relative}.`
          : correct.accidentals === 1
            ? `${correct.name}: ${accWord}. The flat is B♭. This signature belongs to F major and D minor.`
            : `${correct.name}: ${accWord}. The second-to-last flat names the key. Relative minor: ${correct.relative}.`,
  };
}

export type ScaleMiss = { tonic: string; degree: number };

export function scaleExercise(
  grade = 3,
  rng: () => number = Math.random,
  retry?: ScaleMiss,
): Exercise {
  const majors = KEYS.filter((k) => k.isMajor && k.accidentals <= (grade <= 3 ? 2 : 4));
  const useMinor = !retry && grade >= 5 && rng() < 0.4;
  const correctKey = pick(
    majors.filter((k) => k.tonic !== retry?.tonic),
    rng,
  );
  const tonic = TONIC_MIDI[correctKey.tonic] ?? 60;

  if (useMinor) {
    // Natural minor built on the relative minor of the chosen key.
    const relTonic = tonic - 3;
    return {
      type: "scale",
      prompt: "Major or natural minor?",
      notes: NATURAL_MINOR_SCALE.map((s) => relTonic + s),
      correctAnswer: "Natural minor",
      options: ["Major", "Natural minor"],
      playback: "sequence",
      explain: `${correctKey.relative}, natural minor: the third step is lowered, so the scale sounds darker. Pattern: W H W W H W W.`,
    };
  }
  if (!retry && grade >= 5 && rng() < 0.4) {
    return {
      type: "scale",
      prompt: "Major or natural minor?",
      notes: MAJOR_SCALE.map((s) => tonic + s),
      correctAnswer: "Major",
      options: ["Major", "Natural minor"],
      playback: "sequence",
      explain: `${correctKey.name}, major: the bright third. Pattern: W W H W W W H.`,
    };
  }
  const degrees = majorScaleNames(correctKey.tonic);
  // Ask about an inner step, with the same letter in each spelling.
  const degree = retry?.degree ?? 1 + Math.floor(rng() * 6);
  const correct = degrees[degree]!;
  const letter = correct[0]!;
  const pattern = degrees.map((name, i) => (i === degree ? "?" : name)).join(" · ");
  return {
    type: "scale",
    prompt: `Which note completes ${correctKey.tonic} major? ${pattern}`,
    notes: MAJOR_SCALE.map((s) => tonic + s),
    correctAnswer: correct,
    options: shuffle([letter + "b", letter, letter + "#"], rng),
    playback: "sequence",
    metadata: { tonic: correctKey.tonic, degree, written: true },
    hint: retry
      ? `You practised degree ${degree + 1} in ${retry.tonic} major. Try the same step in a new key.`
      : undefined,
    explain: `Degree ${degree + 1} is ${correct}. ${degrees.join(" · ")} follows whole, whole, half, whole, whole, whole, half.`,
  };
}

/* ---------------------------------------------------------------- Level 7 */

export function relatedKeyExercise(rng: () => number = Math.random): Exercise {
  const home = pick(CIRCLE_OF_FIFTHS.slice(0, 6).concat(CIRCLE_OF_FIFTHS.slice(10)), rng);
  // The full family Level 7 teaches — dominant and subdominant majors plus
  // the relative minors — any of them can be the answer now.
  const related = closelyRelatedKeys(home);
  const correct = pick(related, rng);
  const allKeyNames = KEYS.flatMap((k) => [
    `${k.tonic} major`,
    k.relative.replace(/ Minor$/, " minor"),
  ]);
  const far = shuffle(
    allKeyNames.filter((n) => n !== `${home} major` && !related.includes(n)),
    rng,
  ).slice(0, 3);
  return {
    type: "modulation",
    prompt: `Which key is a close neighbour of ${home} major?`,
    notes: [],
    correctAnswer: correct,
    options: shuffle([correct, ...far], rng),
    playback: "silent",
    metadata: { tonic: home, showStaff: false },
    explain: `${home} major's close family is ${related.join(", ")} — the dominant and subdominant majors and the relative minors of all three: the same key signature or one accidental away. Those share the most chords, so pivot-chord modulation is smooth.`,
  };
}

/* ---------------------------------------------------------------- Level 5 */

const ROMAN_EXPLAIN: Record<RomanNumeral, string> = {
  I: "I — the tonic. Home base. Everything else is measured against it.",
  ii: "ii — the supertonic. A minor chord that often leads toward V.",
  iii: "iii — the mediant. Rare, gentle, halfway between I and V.",
  IV: "IV — the subdominant. Lifts away from home without much tension.",
  V: "V — the dominant. Contains the leading tone; it pulls hard back to I.",
  vi: "vi — the submediant, the relative minor. Shares two notes with I.",
  "vii°": "vii° — the leading-tone chord, diminished. Tense; it behaves like V.",
};

export function romanNumeralExercise(grade = 5, rng: () => number = Math.random): Exercise {
  const degrees = grade <= 5 ? [0, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6];
  const degree = pick(degrees, rng);
  const numeral = ROMAN_NUMERALS[degree]!;
  const tonic = 60;
  const chord = voiceNear(diatonicTriad(tonic, degree), 65);
  const optionSet = degrees.map((d) => ROMAN_NUMERALS[d]!);
  const options = shuffle(optionSet, rng).slice(0, 4);
  if (!options.includes(numeral)) options[0] = numeral;
  return {
    type: "roman",
    prompt: "In C major, which chord is this?",
    notes: [...voiceNear(diatonicTriad(tonic, 0), 65), ...chord],
    correctAnswer: numeral,
    options: shuffle(options, rng),
    playback: "progression",
    metadata: { chords: [voiceNear(diatonicTriad(tonic, 0), 65), chord] },
    explain: `${ROMAN_EXPLAIN[numeral]} You heard I first, then the chord in question.`,
  };
}

export function cadenceExercise(rng: () => number = Math.random): Exercise {
  const correct = pick(CADENCES, rng);
  const chords = correct.degrees.map(cadenceVoicing);
  return {
    type: "cadence",
    prompt: "Which cadence closes this phrase?",
    notes: chords.flat(),
    correctAnswer: correct.name,
    options: shuffle(
      CADENCES.map((c) => c.name),
      rng,
    ),
    playback: "progression",
    metadata: { chords: [cadenceVoicing(0), ...chords] },
    explain:
      correct.name === "Perfect (V–I)"
        ? "Perfect authentic cadence. Both chords are in root position, the bass moves from G to C and the top voice resolves B to C."
        : correct.name === "Deceptive (V–vi)"
          ? "Deceptive cadence. The bass rises from G to A while the top voice resolves B to C."
          : `${correct.name}. ${correct.feel}`,
  };
}

export function harmonyExercise(grade = 5, rng: () => number = Math.random): Exercise {
  return rng() < 0.5 ? romanNumeralExercise(grade, rng) : cadenceExercise(rng);
}

export { noteName };
