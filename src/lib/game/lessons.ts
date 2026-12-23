import type { AppRoute } from "./curriculum.ts";
import { cadenceVoicing } from "./music.ts";

export type LessonExample = {
  label: string;
  /** Notes to play. For "progression", each inner array is a chord. */
  notes: number[] | number[][];
  mode: "sequence" | "chord" | "progression" | "timbre";
  /** For mode "timbre": which colour. */
  timbre?: "Warm" | "Hollow" | "Bright" | "Reed";
  /** Relative loudness for each note in a sequence. */
  volumes?: number[];
  /** Keep note spelling consistent with the lesson's score and explanation. */
  spellings?: Record<number, string>;
  rhythm?: { values: RhythmValue[]; bpm: number };
  /** Consecutive equal pitches in a voice sound from a single attack. */
  tieRepeated?: "both" | "bass";
  comparison?: LessonExample;
  /** Optional sequence timing in seconds, with labels for individual replay buttons. */
  sequence?: { gap: number; duration: number; noteLabels?: string[] };
};

/** Note lengths a rhythm picture can show. Dotted values carry their dot. */
export type RhythmValue =
  "whole" | "half" | "quarter" | "eighth" | "dotted-half" | "dotted-quarter";

export const RHYTHM_BEATS: Record<RhythmValue, number> = {
  whole: 4,
  half: 2,
  quarter: 1,
  eighth: 0.5,
  "dotted-half": 3,
  "dotted-quarter": 1.5,
};

/**
 * A picture that accompanies a section's text, so a learner can see what the
 * words describe before hearing it. Every kind carries a caption shown under
 * the picture and an alt text spoken by screen readers.
 */
/** One note or rest in a bar of a "measures" picture. */
export type RhythmEvent = {
  value: RhythmValue;
  rest?: boolean;
  /** Tied to the next event: one held sound, no second attack. */
  tie?: boolean;
  accent?: boolean;
  /** What to say while counting it, e.g. "1", "&", "ONE". */
  count?: string;
};

export type LessonVisual = { caption: string; alt: string } & (
  | {
      /** Notes at their staff positions, in Figurenotes colour, letter names underneath. */
      kind: "staff";
      neutral?: boolean;
      /** "grand" draws treble and bass staves with middle C on its own ledger line between them. */
      clef: "treble" | "bass" | "grand";
      /** A number is one note; an array is a chord stacked in one column. */
      notes: (number | number[])[];
      /** Text under each column instead of the letter name, e.g. Roman numerals or chord symbols. */
      labels?: string[];
      /** Marks drawn between neighbouring columns, e.g. "W" and "H" for whole and half steps. */
      gaps?: string[];
      /** Spell black keys as flats (Eb) instead of sharps (D#). */
      spell?: "sharp" | "flat";
      /** Per-MIDI spelling overrides for mixed accidental figures. */
      noteSpell?: Record<number, "sharp" | "flat">;
    }
  | {
      /** One octave or more of piano keys, with some keys lit. */
      kind: "keyboard";
      from: number;
      to: number;
      highlight: number[];
    }
  | {
      /** Note values drawn on one line with their beat counts. */
      kind: "rhythm";
      values: RhythmValue[];
    }
  | {
      /** Bars of notes and rests with bar lines, a meter, ties, accents and counting. */
      kind: "measures";
      bars: { meter?: string; events: RhythmEvent[] }[];
    }
  | {
      /** Rows of attacks on a shared grid of subdivisions, for polyrhythm. */
      kind: "grid";
      columns: number;
      rows: { label: string; hits: number[] }[];
    }
  | {
      /** The circle of fifths, with some keys lit. */
      kind: "circle";
      highlight: string[];
    }
  | {
      /** A treble staff with a major key's sharps or flats. */
      kind: "key-signature";
      tonic: string;
    }
);

export type LessonSection = {
  heading: string;
  body: string;
  example?: LessonExample;
  visual?: LessonVisual;
};

export type CheckQuestion = {
  prompt: string;
  options: string[];
  answer: string;
  why: string;
};

export type Lesson = {
  level: number;
  intro: string;
  sections: LessonSection[];
  /** Three quick questions — passing them is not required, but it teaches. */
  check: CheckQuestion[];
  drill: { to: AppRoute; label: string; why: string };
};

const I = cadenceVoicing(0);
const IV = cadenceVoicing(3);
const V = cadenceVoicing(4);
const vi = cadenceVoicing(5);
const durationValues: RhythmValue[] = ["whole", "half", "quarter", "eighth"];

/**
 * The reference layer. Section bodies here are preserved as the optional
 * in-lesson refresher (CourseUnit.reference); they are NOT the taught body.
 * The live teaching text is HUMANIZED_TEACHING in course.ts, which overrides
 * every unit. To change what a lesson teaches, edit course.ts.
 */
export const LESSONS: Lesson[] = [
  {
    level: 0,
    intro:
      "Before notes have names, they have qualities you already hear: higher or lower, louder or softer, and the colour of the sound itself. This level trains the ear before the eye.",
    sections: [
      {
        heading: "Pitch: high and low",
        body: "Pitch describes how high or low a sound is. Faster vibration produces a higher pitch; slower vibration produces a lower pitch. The example plays a lower note, pauses, then plays a higher note with the same sound and volume setting. You can also hear each note separately. Listening more than once is part of practice.",
        example: {
          label: "Compare lower, then higher",
          notes: [60, 72],
          mode: "sequence",
          sequence: { gap: 1.05, duration: 0.75, noteLabels: ["lower", "higher"] },
        },
      },
      {
        heading: "Dynamics: loud and soft",
        body: "Dynamics are volume. Musicians borrow Italian: forte (f) is loud, piano (p) is soft. The pitch does not change — only the energy does.",
        example: {
          label: "The same note, soft then loud",
          notes: [64, 64],
          mode: "sequence",
          volumes: [0.25, 0.85],
        },
      },
      {
        heading: "Timbre: the colour of sound",
        body: "Two instruments can play the same pitch at the same volume and still sound different. That difference is timbre. It comes from the overtones stacked above the note: few overtones sounds warm, many sounds bright.",
        example: { label: "A bright colour", notes: [64], mode: "timbre", timbre: "Bright" },
      },
    ],
    check: [
      {
        prompt: "A tone vibrates faster. It sounds…",
        options: ["Higher", "Lower", "Louder", "Warmer"],
        answer: "Higher",
        why: "Faster vibration is higher pitch. Volume and colour are separate.",
      },
      {
        prompt: "The marking p means…",
        options: ["Soft", "Loud", "Fast", "High"],
        answer: "Soft",
        why: "p is piano — soft. f is forte — loud.",
      },
      {
        prompt: "Two instruments play the same note. What makes them sound different?",
        options: ["Timbre", "Pitch", "Rhythm", "Key"],
        answer: "Timbre",
        why: "Timbre is the colour of a sound — the overtones above the note.",
      },
    ],
    drill: {
      to: "/sensory",
      label: "Listening drill",
      why: "Ten quick calls: higher or lower, loud or soft, which colour.",
    },
  },
  {
    level: 1,
    intro:
      "Figurenotes give every pitch a colour and a shape, so you can play before you can read. Then the staff fades in underneath, and three landmark notes anchor everything else.",
    sections: [
      {
        heading: "Colour is the note name",
        body: "The musical alphabet is A B C D E F G, then A again. In this app, colours and shapes help you recognise notes while you learn the letters. Notes an octave apart share a letter name: a high C is still C. These supports are optional; you can adjust them in the hall.",
        example: {
          label: "C D E F G — red to blue",
          notes: [60, 62, 64, 65, 67],
          mode: "sequence",
        },
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [60, 62, 64, 65, 67],
          caption:
            "C D E F G on the treble staff. Each note has its own colour, and the letter is written underneath.",
          alt: "Treble staff with five coloured notes rising step by step: C on a short line below the staff, D just under the first line, E on the first line, F in the first space, G on the second line.",
        },
      },
      {
        heading: "The staff: five lines, four spaces",
        body: "Notes sit on lines or in spaces. Moving up one position — line to space or space to line — is the next letter of the alphabet. After G comes A again.",
        example: {
          label: "Climbing the staff",
          notes: [64, 65, 67, 69, 71, 72, 74, 76],
          mode: "sequence",
        },
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [64, 65, 67, 69, 71, 72, 74, 76],
          caption:
            "Climbing from the bottom line: line, space, line, space. E F G A B C D E — after G the alphabet starts again at A.",
          alt: "Treble staff with eight notes climbing one position at a time, alternating line and space: E on the first line, F in the first space, G on the second line, A in the second space, B on the third line, C in the third space, D on the fourth line, E in the fourth space.",
        },
      },
      {
        heading: "Three landmarks",
        body: "Middle C sits between the two staves, on its own short line. Treble G is the note the treble clef curls around — the second line up. Bass F is the note between the two dots of the bass clef — the fourth line up. Find the landmark, then count steps.",
        example: { label: "Bass F, Middle C, Treble G", notes: [53, 60, 67], mode: "sequence" },
        visual: {
          kind: "staff",
          clef: "grand",
          notes: [53, 60, 67],
          caption:
            "The three landmarks. Bass F sits between the two dots of the bass clef. Middle C has its own short line between the staves. Treble G is the line the treble clef curls around.",
          alt: "Grand staff showing three notes: F on the fourth line of the bass staff between the clef's two dots, middle C on a short ledger line between the two staves, and G on the second line of the treble staff where the clef curls.",
        },
      },
    ],
    check: [
      {
        prompt: "Which colour is C in Figurenotes?",
        options: ["Red", "Blue", "Yellow", "Green"],
        answer: "Red",
        why: "C is red in every octave. G is blue, E is yellow, F is green.",
      },
      {
        prompt: "The treble clef curls around which line?",
        options: ["G — second line", "F — fourth line", "C — third line", "E — first line"],
        answer: "G — second line",
        why: "The treble clef is also called the G clef for this reason.",
      },
      {
        prompt: "The two dots of the bass clef surround…",
        options: ["F", "C", "G", "A"],
        answer: "F",
        why: "The bass clef is the F clef. Bass F is the fourth line up.",
      },
    ],
    drill: {
      to: "/practice",
      label: "Practice",
      why: "Read the staff. Colour first; the lines fade in as your confidence rises.",
    },
  },
  {
    level: 2,
    intro:
      "Rhythm is time, felt in the body. The Body Base-10 method maps note lengths to gestures so you count with your arms before you count with numbers.",
    sections: [
      {
        heading: "Note values",
        body: "In 4/4 a whole note lasts 4 beats. Stretch both arms wide. A half note lasts 2 beats. Put your hands at your waist. Clap once for a quarter note, then tap two eighth notes in the same time.",
        example: {
          label: "Whole, half, quarter, eighth",
          notes: durationValues.map(() => 60),
          rhythm: { values: durationValues, bpm: 120 },
          mode: "sequence",
        },
        visual: {
          kind: "rhythm",
          values: durationValues,
          caption:
            "Whole, half, quarter, eighth. Each is half as long as the one before. Beats are counted underneath.",
          alt: "Four note values in a row: a hollow whole note worth 4 beats, a hollow half note with a stem worth 2, a filled quarter note worth 1, and a filled eighth note with a flag worth half a beat.",
        },
      },
      {
        heading: "Time signatures",
        body: "In simple meters such as 4/4, 3/4 and 2/4, the top number counts beats per bar and the bottom names the beat unit. 4/4 has four quarter-note beats; 3/4 has three. Compound meter works differently: 6/8 contains six eighth notes, usually felt as TWO dotted-quarter beats, each divided into three.",
        visual: {
          kind: "measures",
          bars: [
            {
              meter: "4/4",
              events: [
                { value: "quarter", count: "1", accent: true },
                { value: "quarter", count: "2" },
                { value: "quarter", count: "3" },
                { value: "quarter", count: "4" },
              ],
            },
            {
              meter: "3/4",
              events: [
                { value: "quarter", count: "1", accent: true },
                { value: "quarter", count: "2" },
                { value: "quarter", count: "3" },
              ],
            },
            {
              meter: "6/8",
              events: [
                { value: "eighth", count: "1", accent: true },
                { value: "eighth", count: "2" },
                { value: "eighth", count: "3" },
                { value: "eighth", count: "4", accent: true },
                { value: "eighth", count: "5" },
                { value: "eighth", count: "6" },
              ],
            },
          ],
          caption:
            "Three bars, three meters. 4/4 has four quarter-note beats and 3/4 has three. 6/8 holds six eighth notes felt as two accented groups of three.",
          alt: "Three bars of rhythm. A 4/4 bar with four quarter notes counted 1 2 3 4, a 3/4 bar with three quarter notes counted 1 2 3, and a 6/8 bar with six eighth notes where beats 1 and 4 are accented.",
        },
      },
      {
        heading: "The dot",
        body: "A dot after a note adds half its value. A dotted half note is 2 + 1 = 3 beats, which fills a whole bar of 3/4. A dotted quarter is 1 + ½ = 1½ beats; pair it with an eighth to make a skipping long-short.",
        visual: {
          kind: "rhythm",
          values: ["half", "dotted-half", "quarter", "dotted-quarter", "eighth"],
          caption:
            "The dot adds half the value: a half note becomes 3 beats, a quarter becomes 1½. Dotted quarter plus eighth fills two beats as long-short.",
          alt: "Five note values: a half note worth 2 beats, a dotted half worth 3, a quarter worth 1, a dotted quarter worth 1 and a half, and an eighth worth half a beat.",
        },
      },
    ],
    check: [
      {
        prompt: "How many quarter notes fill a bar of 4/4?",
        options: ["4", "2", "3", "8"],
        answer: "4",
        why: "4/4 means four beats per bar and the quarter note gets the beat.",
      },
      {
        prompt: "A dotted half note lasts…",
        options: ["3 beats", "2 beats", "2½ beats", "4 beats"],
        answer: "3 beats",
        why: "The dot adds half the value: 2 + 1 = 3.",
      },
      {
        prompt: "Which meter is a waltz?",
        options: ["3/4", "4/4", "2/4", "6/8"],
        answer: "3/4",
        why: "ONE two three. Three quarter-note beats per bar.",
      },
    ],
    drill: {
      to: "/rhythm",
      label: "Rhythm",
      why: "Hear a pattern, name it, then tap it back and get scored on timing.",
    },
  },
  {
    level: 3,
    intro:
      "Every major scale is the same shape starting from a different note. The key signature at the start of a line tells you which notes are raised or lowered so that shape holds.",
    sections: [
      {
        heading: "The major scale pattern",
        body: "Whole, whole, half, whole, whole, whole, half. Start on C and you need no sharps or flats. Start anywhere else and some notes must shift to keep the pattern.",
        example: { label: "C major", notes: [60, 62, 64, 65, 67, 69, 71, 72], mode: "sequence" },
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [60, 62, 64, 65, 67, 69, 71, 72],
          gaps: ["W", "W", "H", "W", "W", "W", "H"],
          caption:
            "C major on the staff. W marks a whole step and H a half step: the half steps fall between E–F and B–C.",
          alt: "Treble staff with the C major scale from middle C up to the C in the third space, with W or H written between neighbouring notes: whole, whole, half, whole, whole, whole, half.",
        },
      },
      {
        heading: "Sharps and flats in order",
        body: "A key signature applies its sharps or flats to those letter names in every octave. Sharps appear in the order F C G D A E B — memorize it with “Father Charles Goes Down And Ends Battle”; flats reverse it: B E A D G C F — “Battle Ends And Down Goes Charles' Father”. In major sharp keys, go a semitone above the last sharp to find the tonic (home note). In major flat keys, the second-to-last flat names the key. The exception is F major: its single flat is Bb. A signature alone cannot distinguish a major key from its relative minor.",
        example: {
          label: "G major — one sharp, F#",
          notes: [67, 69, 71, 72, 74, 76, 78, 79],
          mode: "sequence",
        },
        visual: {
          kind: "key-signature",
          tonic: "D",
          caption:
            "D major's key signature: F# then C#, written in that order at the start of every line. A semitone above the last sharp, C#, is D.",
          alt: "Treble staff with two sharps at the start: F sharp on the top line, then C sharp in the third space.",
        },
      },
      {
        heading: "The circle of fifths",
        body: "Step clockwise from C and each key gains a sharp: G, D, A, E. Step counter-clockwise and each gains a flat: F, Bb, Eb, Ab. Neighbours on the circle share almost all their notes — they are the closest keys to travel between.",
        visual: {
          kind: "circle",
          highlight: ["F", "C", "G"],
          caption:
            "C at the top. Each step clockwise adds a sharp (G, D, A, E); each step anticlockwise adds a flat (F, Bb, Eb, Ab). C's neighbours, G and F, are lit.",
          alt: "The twelve major keys arranged in a ring in fifths, C at the top, with C and its two neighbours G and F highlighted.",
        },
      },
    ],
    check: [
      {
        prompt: "Which key has one sharp?",
        options: ["G major", "D major", "F major", "A major"],
        answer: "G major",
        why: "G major has F#. The last sharp (F#) is one step below the tonic (G).",
      },
      {
        prompt: "Which key has two flats?",
        options: ["Bb major", "F major", "Eb major", "G major"],
        answer: "Bb major",
        why: "Bb and Eb. The second-to-last flat — Bb — names the key.",
      },
      {
        prompt: "The major scale pattern begins…",
        options: [
          "Whole, whole, half",
          "Half, whole, whole",
          "Whole, half, whole",
          "Half, half, whole",
        ],
        answer: "Whole, whole, half",
        why: "W W H W W W H. The half steps fall between degrees 3–4 and 7–8.",
      },
    ],
    drill: {
      to: "/circle",
      label: "Key signatures",
      why: "Read the signature on the staff and name the key. Then travel the circle.",
    },
  },
  {
    level: 4,
    intro:
      "An interval is the distance between two notes. Stack two intervals and you have a triad — the basic chord. Learn to hear them and harmony becomes a set of shapes.",
    sections: [
      {
        heading: "Intervals by number and quality",
        body: "Count letter names to get the number: C to E is a third, C to G a fifth. Count semitones for the quality: a major 3rd is 4 semitones, a minor 3rd is 3. Perfect intervals — unison, 4th, 5th, octave — sound open and hollow.",
        example: {
          label: "Major 3rd, then perfect 5th",
          notes: [60, 64, 60, 67],
          mode: "sequence",
        },
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [60, 64, 60, 67],
          gaps: ["3rd", "", "5th"],
          caption:
            "C up to E spans three letter names, so it is a third. C up to G spans five, a fifth. Count both ends.",
          alt: "Treble staff showing middle C then E, labelled a third, and middle C then G, labelled a fifth.",
        },
      },
      {
        heading: "Consonance and dissonance",
        body: "Thirds, sixths, fifths and octaves blend — they are consonant. Seconds, sevenths and the tritone rub — they are dissonant and want to move. Neither is good or bad; music needs both.",
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [
            [60, 64],
            [60, 69],
            [60, 67],
            [60, 62],
            [60, 71],
            [60, 66],
          ],
          labels: ["3rd", "6th", "5th", "2nd", "7th", "tritone"],
          gaps: ["consonant", "", "", "dissonant", ""],
          caption:
            "Consonant pairs blend: a third, a sixth, a fifth. Dissonant pairs rub and want to move: a second, a seventh, the tritone.",
          alt: "Six two-note chords above middle C: C with E, C with A, C with G, then C with D, C with B, and C with F sharp.",
        },
        example: {
          label: "A blend, then a clash",
          spellings: { 61: "Db4" },
          notes: [
            [60, 64],
            [60, 61],
          ],
          mode: "progression",
        },
      },
      {
        heading: "Four triads",
        body: "Major: major 3rd + minor 3rd — bright. Minor: minor 3rd + major 3rd — darker. Diminished: two minor 3rds — squeezed and tense. Augmented: two major 3rds — stretched and floating.",
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [
            [60, 64, 67],
            [60, 63, 67],
            [60, 63, 66],
            [60, 64, 68],
          ],
          labels: ["major", "minor", "dim", "aug"],
          spell: "flat",
          noteSpell: { 68: "sharp" },
          caption:
            "Four triads on C. Only the changed note moves each time: Eb makes it minor, Gb as well makes it diminished, and G# on the major triad makes it augmented.",
          alt: "Four three-note chords on C: C E G major, C E flat G minor, C E flat G flat diminished, and C E G sharp augmented.",
        },
        example: {
          label: "Major, minor, diminished, augmented on C",
          spellings: { 63: "Eb4", 66: "Gb4" },
          notes: [
            [60, 64, 67],
            [60, 63, 67],
            [60, 63, 66],
            [60, 64, 68],
          ],
          mode: "progression",
        },
      },
    ],
    check: [
      {
        prompt: "How many semitones in a perfect 5th?",
        options: ["7", "5", "4", "12"],
        answer: "7",
        why: "C to G is seven semitones. Twinkle Twinkle opens with one.",
      },
      {
        prompt: "A minor triad is built from…",
        options: [
          "Minor 3rd + major 3rd",
          "Major 3rd + minor 3rd",
          "Two minor 3rds",
          "Two major 3rds",
        ],
        answer: "Minor 3rd + major 3rd",
        why: "3 semitones then 4. Lower the third of a major triad and it turns minor.",
      },
      {
        prompt: "Which interval is dissonant?",
        options: ["Minor 2nd", "Major 3rd", "Perfect 5th", "Octave"],
        answer: "Minor 2nd",
        why: "Seconds, sevenths and the tritone are dissonant — they want to resolve.",
      },
    ],
    drill: {
      to: "/interval",
      label: "Intervals",
      why: "Hear two notes, name the distance. Then move on to triads.",
    },
  },
  {
    level: 5,
    intro:
      "Chords built on each step of a scale get Roman numerals. Upper-case is major, lower-case is minor. Cadences are the punctuation — the way phrases stop.",
    sections: [
      {
        heading: "Roman numerals in a major key",
        body: "I, IV and V are major. ii, iii and vi are minor. vii° is diminished. I is home, V pulls back to home hardest because it holds the leading tone, and IV lifts gently away.",
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [
            [60, 64, 67],
            [65, 69, 72],
            [67, 71, 74],
            [60, 64, 67],
          ],
          labels: ["I", "IV", "V", "I"],
          caption:
            "I, IV and V in C major, each a triad built on that scale degree. Capital numerals are major chords.",
          alt: "Four chords on a treble staff: C E G, F A C, G B D, then C E G again, labelled I, IV, V, I.",
        },
        example: { label: "I — IV — V — I in C", notes: [I, IV, V, I], mode: "progression" },
      },
      {
        heading: "Perfect and plagal",
        body: "At a phrase ending, V to I is an authentic cadence (often called perfect in UK terminology). A perfect authentic cadence specifically requires both chords in root position and the tonic in the top voice of I; other V–I endings are imperfect authentic. IV to I is plagal. These describe musical context, not just any two adjacent chords.",
        visual: {
          kind: "staff",
          clef: "grand",
          notes: [V, I, IV, I],
          labels: ["V", "I", "IV", "I"],
          gaps: ["authentic", "", "plagal"],
          caption:
            "The perfect authentic cadence moves from root-position V to root-position I and ends on C in the top voice. IV to I gives a plagal ending.",
          alt: "G D G B moves to C E G C, a perfect authentic cadence. F C F A moves to C E G C, a plagal cadence.",
        },
        example: {
          label: "Perfect authentic cadence · V to I",
          notes: [V, I],
          mode: "progression",
          comparison: { label: "Plagal cadence · IV to I", notes: [IV, I], mode: "progression" },
        },
      },
      {
        heading: "Half and deceptive",
        body: "Stopping on V is a half cadence — a comma; the phrase is not finished. V to vi is the deceptive cadence — you expect home and get the relative minor instead.",
        visual: {
          kind: "staff",
          clef: "grand",
          notes: [I, V, V, vi],
          labels: ["I", "V", "V", "vi"],
          gaps: ["half", "", "deceptive"],
          caption:
            "Stopping on V is a half cadence, a comma. V moving to vi instead of I is the deceptive cadence: the bass rises one step to A and the chord turns minor.",
          alt: "C E G C to G D G B, a half cadence. G D G B to A C E C, a deceptive cadence with the bass rising from G to A.",
        },
        example: { label: "Deceptive: V to vi", notes: [V, vi], mode: "progression" },
      },
    ],
    check: [
      {
        prompt: "Which numerals are major in a major key?",
        options: ["I, IV, V", "ii, iii, vi", "I, ii, iii", "IV, V, vii°"],
        answer: "I, IV, V",
        why: "The primary chords. ii, iii and vi are minor; vii° is diminished.",
      },
      {
        prompt: "IV to I is called…",
        options: ["Plagal", "Perfect", "Half", "Deceptive"],
        answer: "Plagal",
        why: "The Amen cadence. Gentle because IV has no leading tone.",
      },
      {
        prompt: "V to vi is called…",
        options: ["Deceptive", "Perfect", "Plagal", "Half"],
        answer: "Deceptive",
        why: "You expect I and hear the relative minor instead.",
      },
    ],
    drill: {
      to: "/cadence",
      label: "Cadences",
      why: "Hear a phrase end. Name the cadence or the chord.",
    },
  },
  {
    level: 6,
    intro:
      "Part-writing is how independent melodies move together. The duel is first-species counterpoint: one note of yours against one of the Sentinel's, judged by the old rules.",
    sections: [
      {
        heading: "Consonance on every beat",
        body: "In first species every pair of notes must blend: a third, sixth, fifth, octave or unison. Prefer thirds and sixths — imperfect consonances keep the line moving. Fifths and octaves are for the start and the end.",
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [
            [60, 64],
            [62, 65],
            [64, 67],
          ],
          labels: ["3rd", "3rd", "3rd"],
          caption:
            "Bass C D E with E F G above: three thirds in a row. Every pair blends, and thirds keep the lines moving.",
          alt: "Three two-note pairs rising by step: C with E, D with F, E with G, each labelled a third.",
        },
        example: {
          label: "Thirds and sixths above C",
          notes: [
            [60, 64],
            [60, 69],
            [60, 67],
          ],
          mode: "progression",
        },
      },
      {
        heading: "No parallel fifths or octaves",
        body: "Parallel fifths or octaves occur when both voices move in the same direction from one perfect fifth to another, or one octave to another. Traditional part-writing avoids them to preserve independent lines. Repeating the same pair of notes without moving is not parallel motion. Other musical styles use parallel motion deliberately.",
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [
            [60, 67],
            [62, 69],
            [60, 67],
            [62, 65],
          ],
          labels: ["5th", "5th", "5th", "3rd"],
          gaps: ["parallel ✗", "", "fixed ✓"],
          caption:
            "Left: C–G to D–A, both voices rise and both pairs are fifths, a parallel fifth. Right: change the upper note to F and the fifth moves to a third.",
          alt: "Two pairs of chords. First C with G then D with A, both fifths, marked as parallel. Then C with G then D with F, a fifth moving to a third.",
        },
        example: {
          label: "Parallel fifths — avoid",
          notes: [
            [60, 67],
            [62, 69],
          ],
          mode: "progression",
        },
      },
      {
        heading: "Keep the voices apart",
        body: "Your line stays above the cantus. Do not cross below it, and do not leap into a fifth or octave with both voices moving the same way — that is a hidden fifth.",
      },
    ],
    check: [
      {
        prompt: "Which intervals are favoured in the middle of a first-species line?",
        options: ["Thirds and sixths", "Fifths and octaves", "Seconds and sevenths", "Unisons"],
        answer: "Thirds and sixths",
        why: "Imperfect consonances blend and keep independence.",
      },
      {
        prompt: "Two perfect fifths in a row are…",
        options: ["Forbidden — parallel fifths", "Ideal", "A cadence", "A tritone"],
        answer: "Forbidden — parallel fifths",
        why: "They make two voices sound like one.",
      },
      {
        prompt: "Your line moving below the cantus is…",
        options: ["Voice crossing", "A plagal cadence", "A hidden octave", "Allowed"],
        answer: "Voice crossing",
        why: "In the duel your voice stays above the Sentinel's.",
      },
    ],
    drill: {
      to: "/duel",
      label: "Duel",
      why: "Answer above the Sentinel. The meter fills when you blend.",
    },
  },
  {
    level: 7,
    intro:
      "Modulation is changing key mid-piece. The smoothest route is through a pivot chord — a chord that belongs to both the old key and the new one.",
    sections: [
      {
        heading: "Closely related keys",
        body: "Closely related keys have the same key signature or differ by one sharp or flat. From C major they are G major, F major, A minor, E minor and D minor. A minor shares all seven notes with C major; the other four share six. The tonic, or home note, changes even when the note collection stays the same.",
        visual: {
          kind: "circle",
          highlight: ["F", "C", "G"],
          caption:
            "C major with its neighbours G and F: the same signature or one sharp or flat away. Each of these three majors also brings its relative minor: A minor, E minor and D minor.",
          alt: "The circle of fifths with C at the top and its two neighbours, G and F, highlighted.",
        },
        example: {
          label: "C major, then G major",
          notes: [
            [60, 64, 67],
            [67, 71, 74],
          ],
          mode: "progression",
        },
      },
      {
        heading: "The pivot chord",
        body: "Find a chord that exists in both keys. A minor is vi in C major and ii in G major. Land on it as vi, leave it as ii, then cadence in G — the ear follows without a jolt.",
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [
            [60, 64, 67],
            [57, 60, 64],
            [62, 66, 69],
            [67, 71, 74],
          ],
          labels: ["I (C)", "vi = ii", "V (G)", "I (G)"],
          caption:
            "A minor is vi in C major and ii in G major. Arrive on it as vi, leave it as ii, and the D major chord with F# confirms the new key.",
          alt: "Four chords: C E G labelled I in C, A C E labelled vi in C and ii in G, D F sharp A labelled V in G, and G B D labelled I in G.",
        },
        example: {
          label: "C — Am (pivot) — D — G",
          notes: [
            [60, 64, 67],
            [57, 60, 64],
            [62, 66, 69],
            [67, 71, 74],
          ],
          mode: "progression",
        },
      },
    ],
    check: [
      {
        prompt: "Which key is NOT closely related to C major?",
        options: ["E major", "G major", "F major", "A minor"],
        answer: "E major",
        why: "E major has four sharps — far around the circle. G, F and A minor are neighbours.",
      },
      {
        prompt: "A pivot chord is…",
        options: ["A chord in both keys", "Always V", "A diminished chord", "The tonic"],
        answer: "A chord in both keys",
        why: "It belongs to the old key and the new one, so the ear can reinterpret it.",
      },
      {
        prompt: "A minor is vi in C major. In G major it is…",
        options: ["ii", "vi", "IV", "V"],
        answer: "ii",
        why: "G A B C D E F#: A is the second degree, so A minor is ii.",
      },
    ],
    drill: {
      to: "/circle",
      label: "Related keys",
      why: "Name the neighbours of each key on the circle.",
    },
  },
  {
    level: 8,
    intro:
      "Add a fourth note to a triad and you have a seventh chord — richer, more tense. Add a beat to a bar and you have an odd meter. This level widens the palette.",
    sections: [
      {
        heading: "Seventh chords",
        body: "The dominant seventh — V7 — adds a minor seventh above the root and pulls toward I even harder than V. A major seventh sounds dreamy; a minor seventh, mellow.",
        example: {
          label: "V7 to I",
          notes: [
            [55, 59, 62, 65],
            [60, 64, 67],
          ],
          mode: "progression",
        },
      },
      {
        heading: "Chromatic colour",
        body: "Borrow a chord from the parallel minor, or slide a bass note by a semitone, and a plain progression gains shadow. The Neapolitan — a major chord on the flattened second — is a classic pre-dominant surprise.",
        example: {
          label: "Neapolitan (Db) to V to I",
          spellings: { 61: "Db4", 68: "Ab4" },
          notes: [
            [61, 65, 68],
            [55, 59, 62],
            [60, 64, 67],
          ],
          mode: "progression",
        },
      },
      {
        heading: "Odd meters",
        body: "5/4 groups as 3 + 2 or 2 + 3. 7/8 as 2 + 2 + 3. Feel the long group as a stretched beat and the pulse stays steady even when the bars are uneven.",
        visual: {
          kind: "measures",
          bars: [
            {
              meter: "5/4",
              events: [
                { value: "quarter", count: "1", accent: true },
                { value: "quarter", count: "2" },
                { value: "quarter", count: "3" },
                { value: "quarter", count: "1", accent: true },
                { value: "quarter", count: "2" },
              ],
            },
            {
              meter: "7/8",
              events: [
                { value: "eighth", count: "1", accent: true },
                { value: "eighth", count: "2" },
                { value: "eighth", count: "1", accent: true },
                { value: "eighth", count: "2" },
                { value: "eighth", count: "1", accent: true },
                { value: "eighth", count: "2" },
                { value: "eighth", count: "3" },
              ],
            },
          ],
          caption:
            "5/4 counted as 3 + 2 and 7/8 as 2 + 2 + 3. The notes stay evenly spaced; only the accents move.",
          alt: "A 5/4 bar of five quarter notes accented on the first and fourth, then a 7/8 bar of seven eighth notes accented on the first, third and fifth.",
        },
      },
    ],
    check: [
      {
        prompt: "V7 adds which interval above the root?",
        options: ["Minor 7th", "Major 7th", "Major 6th", "Perfect 4th"],
        answer: "Minor 7th",
        why: "G B D F: the F is a minor seventh above G and resolves down to E.",
      },
      {
        prompt: "The Neapolitan chord is built on…",
        options: ["The flattened 2nd", "The 5th", "The raised 4th", "The 6th"],
        answer: "The flattened 2nd",
        why: "In C major that is a Db major chord, usually in first inversion.",
      },
      {
        prompt: "5/4 is commonly grouped as…",
        options: ["3 + 2", "4 + 4", "2 + 2 + 2", "1 + 4"],
        answer: "3 + 2",
        why: "Or 2 + 3. Take Five is 3 + 2.",
      },
    ],
    drill: {
      to: "/rhythm",
      label: "Rhythm",
      why: "Odd groupings and dotted skips. Then Strike to test it in time.",
    },
  },
  {
    level: 9,
    intro:
      "Species counterpoint is a ladder. First species is note against note; later species add passing tones, suspensions and free rhythm. Master the first rung and the rest follow.",
    sections: [
      {
        heading: "Shape the whole line",
        body: "A good counterpoint has one high point, mostly steps, a few leaps that are then filled in by steps the other way, and a final approach to the last note by step.",
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [60, 62, 64, 67, 65, 64, 62, 60],
          caption:
            "One arch: steps up to a single high point, G, reached by a leap that is filled in by steps coming down, ending by step on C.",
          alt: "Treble staff with the line C D E G F E D C: three rising steps, a leap to G at the peak, then four falling steps back to C.",
        },
      },
      {
        heading: "Begin and end on perfect consonances",
        body: "Open on a unison, fifth or octave. Close on a unison or octave, approaching from a sixth or a third so the last two notes converge.",
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [
            [62, 71],
            [60, 72],
          ],
          labels: ["6th", "octave"],
          gaps: ["contrary"],
          caption:
            "A major sixth, D up to B, opens out to an octave, C to C. The lower voice steps down and the upper steps up: contrary motion into the close.",
          alt: "Two two-note chords: D with B labelled a sixth, then C with the C an octave above, labelled octave.",
        },
        example: {
          label: "Sixth to octave close",
          notes: [
            [62, 71],
            [60, 72],
          ],
          mode: "progression",
        },
      },
      {
        heading: "Ghost resolutions",
        body: "When you clash, the ghost shows the nearest consonant answer. Accepting it is not cheating — it is how you learn the shape of a resolution until you can hear it unaided.",
      },
    ],
    check: [
      {
        prompt: "A first-species line should mostly move by…",
        options: ["Steps", "Leaps", "Repeated notes", "Octaves"],
        answer: "Steps",
        why: "Steps make a singable line. Leaps are rare and get filled in afterwards.",
      },
      {
        prompt: "The final interval should be…",
        options: ["Unison or octave", "A third", "A sixth", "A tritone"],
        answer: "Unison or octave",
        why: "A perfect consonance closes the phrase.",
      },
      {
        prompt: "How many high points should a line have?",
        options: ["One", "None", "Two", "As many as possible"],
        answer: "One",
        why: "A single climax gives the line direction.",
      },
    ],
    drill: {
      to: "/duel",
      label: "Duel",
      why: "Longer cantus, chromatic tones, a higher bar to win.",
    },
  },
  {
    level: 10,
    intro:
      "A fugue takes one subject and passes it between voices, transposed and transformed. Modern music may abandon keys entirely and build from intervals and patterns instead. Both reward the detective's ear.",
    sections: [
      {
        heading: "Subject and answer",
        body: "The subject is a fugue's recurring theme, usually heard alone at the start. Another voice answers in the dominant key, often a fifth up or a fourth down. A real answer transposes the intervals exactly; a tonal answer adjusts some to preserve the key relationship. A recurring companion melody is a countersubject, but not every fugue has one.",
        example: {
          label: "Subject, then answer a fifth up",
          notes: [60, 62, 64, 60, 67, 69, 71, 67],
          mode: "sequence",
        },
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [60, 62, 64, 60, 67, 69, 71, 67],
          caption:
            "The subject C D E C, then the real answer G A B G: the same shape moved up a fifth.",
          alt: "Treble staff with the four-note subject C D E C followed by the same shape starting on G: G A B G.",
        },
      },
      {
        heading: "Post-tonal patterns",
        body: "Some music organises around interval patterns rather than a major or minor key. A whole-tone collection divides the octave into six whole steps. A twelve-tone row orders all twelve pitch classes once before the row repeats; a pitch class groups octave-equivalent notes, such as every C. These are different techniques, not rules for all modern music.",
        visual: {
          kind: "staff",
          clef: "treble",
          notes: [60, 62, 64, 66, 68, 70, 72],
          labels: ["0", "2", "4", "6", "8", "10", "0"],
          gaps: ["W", "W", "W", "W", "W", "W"],
          caption:
            "The whole-tone collection: six equal whole steps divide the octave, so no note is home. Numbers are pitch classes with C = 0.",
          alt: "Treble staff with C, D, E, F sharp, G sharp, A sharp and C rising by whole steps, numbered 0 2 4 6 8 10 0.",
        },
        example: {
          label: "Whole-tone scale",
          notes: [60, 62, 64, 66, 68, 70, 72],
          mode: "sequence",
        },
      },
    ],
    check: [
      {
        prompt: "In a fugue, the answer is usually the subject…",
        options: ["A fifth higher", "Backwards", "In the same key", "An octave lower"],
        answer: "A fifth higher",
        why: "Subject in the tonic, answer in the dominant.",
      },
      {
        prompt: "A whole-tone scale contains…",
        options: ["Only whole steps", "Only half steps", "Alternating steps", "Twelve notes"],
        answer: "Only whole steps",
        why: "Six notes per octave, each a whole step apart. Debussy loved it.",
      },
      {
        prompt: "A twelve-tone row uses each pitch…",
        options: ["Once", "Twice", "Never", "In octaves"],
        answer: "Once",
        why: "All twelve pitch classes before any repeats.",
      },
    ],
    drill: {
      to: "/duel",
      label: "Duel",
      why: "The Sentinel's final phrase. Everything you know, in one line.",
    },
  },
];

export function lessonFor(level: number): Lesson {
  return LESSONS.find((l) => l.level === level) ?? LESSONS[0]!;
}
