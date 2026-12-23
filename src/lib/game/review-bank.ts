import { unitById } from "./course.ts";
import type { CheckQuestion } from "./lessons.ts";
import { shuffle } from "./music.ts";
import { rngFor } from "./rng.ts";

// Each scenario is paired with a different original question on successive visits.
// These are curated examples for skills outside the theory generators.
type Scenario = [prompt: string, answer: string, alternative: string, other: string, why: string];
const scenarios: Record<string, [Scenario, Scenario]> = {
  "0-pulse": [
    [
      "A drummer plays two quick hits per foot tap. What keeps marking the beat?",
      "The steady foot taps",
      "Only the louder hit",
      "The pitch of the drum",
      "The pulse can stay steady while the rhythm gets busier.",
    ],
    [
      "You keep tapping through a bar of silence. What are you carrying through the gap?",
      "The pulse",
      "A change of pitch",
      "An instrument’s tone colour",
      "The underlying beat can continue even when no note sounds.",
    ],
  ],
  "1-alphabet": [
    [
      "A tune rises through F, G and the next letter. Where does it land?",
      "A",
      "H",
      "E",
      "Musical letters wrap from G to A.",
    ],
    [
      "Walk backwards through the note letters from B to A. What comes next?",
      "G",
      "C",
      "F",
      "Going down, G comes immediately before A.",
    ],
  ],
  "1-staff": [
    [
      "A dot moves from a line to the space immediately above. Which way did the melody go?",
      "Up",
      "Down",
      "It repeated",
      "On the same staff, moving higher on the page means a higher written pitch.",
    ],
    [
      "You count the spaces inside a five-line staff from the bottom. How many are there?",
      "Four",
      "Five",
      "Six",
      "Each adjacent pair of lines encloses one space.",
    ],
  ],
  "1-landmarks": [
    [
      "Start on treble G on the second line. Move one space up. Which letter is there?",
      "A",
      "F",
      "B",
      "The next letter after G is A.",
    ],
    [
      "Find bass F between the two clef dots. Which line is it, counting from the bottom?",
      "Fourth",
      "Second",
      "First",
      "The bass clef dots frame the fourth line, F below middle C.",
    ],
  ],
  "1-steps": [
    [
      "On a piano, move from B up to the very next C. How far did you move?",
      "A half step",
      "A whole step",
      "Two whole steps",
      "There is no intervening piano key between B and C.",
    ],
    [
      "You go from C to C♯ and then to D. What is the total distance?",
      "A whole step",
      "A half step",
      "Three half steps",
      "Two adjacent half steps make a whole step.",
    ],
  ],
  "2-syncopation": [
    [
      "You count 1 & 2 & and accent only the &s. What effect does that create?",
      "Syncopation",
      "A slower tempo",
      "A new key",
      "Emphasis falls between the numbered beats.",
    ],
    [
      "An accented note starts just before beat three and carries across it. What makes it syncopated?",
      "It stresses a weak subdivision",
      "It changes the key",
      "It must be loud throughout",
      "The onset anticipates a stronger beat and replaces its expected attack.",
    ],
  ],
  "4-inversions": [
    [
      "A C major chord has E in the bass. Which position do you hear?",
      "First inversion",
      "Root position",
      "Second inversion",
      "E is the third of C major. The lowest note determines the inversion.",
    ],
    [
      "An A minor triad has E below A and C. Which position is this?",
      "Second inversion",
      "First inversion",
      "Root position",
      "E is the fifth of A minor. The fifth in the bass gives second inversion.",
    ],
  ],
  "5-melody": [
    [
      "You want a stable melody note over F major. Which belongs to the chord?",
      "A",
      "B",
      "E",
      "F major contains F, A and C.",
    ],
    [
      "Over a held C major triad, a line moves E–F–G by step. What is F doing?",
      "Passing between chord tones",
      "Repeating the root",
      "Changing the bass",
      "F connects E and G by step while the underlying chord stays the same.",
    ],
  ],
  "6-voices": [
    [
      "The alto rises above the soprano at the same instant. What has happened?",
      "Voice crossing",
      "A rest",
      "A change of metre",
      "At that moment the normally lower voice is higher.",
    ],
    [
      "Which part is normally directly above the bass in a four-part SATB texture?",
      "Tenor",
      "Soprano",
      "Alto",
      "From low to high the usual order is bass, tenor, alto, soprano.",
    ],
  ],
  "6-parallels": [
    [
      "Two parts go from C–G to D–A, both rising together. What repeats?",
      "Perfect fifths",
      "Major thirds",
      "Octaves",
      "Each vertical interval spans seven semitones. In strict writing these are parallel fifths.",
    ],
    [
      "A low C and the C an octave above both rise a step to D. What would strict part-writing flag?",
      "Parallel octaves",
      "Contrary motion",
      "A suspension",
      "Both voices travel together while keeping the octave.",
    ],
  ],
  "6-motion": [
    [
      "The bass holds G while the top line goes from B to C. What kind of motion is this?",
      "Oblique",
      "Contrary",
      "Parallel",
      "Only one voice moves.",
    ],
    [
      "The bass rises a step as the treble drops a third. What kind of motion is this?",
      "Contrary",
      "Oblique",
      "Similar",
      "The voices travel in opposite directions.",
    ],
  ],
  "6-decoration": [
    [
      "Over C major a melody moves G–A–G. Which decoration is A?",
      "Upper neighbour",
      "Passing note",
      "Suspension",
      "It steps away from G and immediately returns.",
    ],
    [
      "A line connects C and E with D over a C major triad. What is D?",
      "Passing note",
      "Lower neighbour",
      "Chord root",
      "D fills the gap by step in the same direction.",
    ],
  ],
  "7-pivot": [
    [
      "C major gives way to G major through Am. What is Am in the new key?",
      "ii",
      "vi",
      "V",
      "Am changes from vi in C to ii in G. It belongs to both keys.",
    ],
    [
      "Which triad is diatonic in both C major and G major?",
      "E minor",
      "F major",
      "D major",
      "E–G–B fits both. F major needs F natural and D major needs F sharp.",
    ],
  ],
  "7-tonicization": [
    [
      "In C, D7 leads briefly to G before a clear return to C. What happened to G?",
      "It was tonicized",
      "It became the permanent key",
      "It became a minor chord",
      "G briefly receives its own dominant. The music soon reasserts C.",
    ],
    [
      "After leaving C, several phrases cadence in G and settle there. What does that suggest?",
      "Modulation to G",
      "Only a passing note",
      "A tempo change",
      "Repeated confirmation over a longer span establishes a new tonal centre.",
    ],
  ],
  "7-secondary": [
    [
      "In C major, which major triad can act as V of V?",
      "D major",
      "F major",
      "E major",
      "G is V in C. D major is the dominant of G.",
    ],
    [
      "In C major, E7 points to Am. How can you label E7 here?",
      "V7/vi",
      "V7/V",
      "IV",
      "A minor is vi and E7 is its own dominant seventh.",
    ],
  ],
  "8-sevenths": [
    [
      "Add B natural to C–E–G. Which chord results?",
      "Cmaj7",
      "C7",
      "Cm7",
      "B natural is a major seventh above C.",
    ],
    [
      "What note turns G–B–D into G7?",
      "F",
      "F♯",
      "E",
      "A dominant seventh adds the minor seventh above the root.",
    ],
  ],
  "8-extensions": [
    [
      "A pianist adds the ninth to Cmaj7. Which letter is added?",
      "D",
      "F",
      "A",
      "A ninth is an octave plus a second. Above C that gives D.",
    ],
    [
      "Which pitch is the natural thirteenth above C?",
      "A",
      "D",
      "F",
      "A thirteenth is an octave plus a sixth. Count C to A.",
    ],
  ],
  "8-borrowed": [
    [
      "In C major you replace F major with F minor. Which note changed?",
      "A became A♭",
      "F became F♯",
      "C became B",
      "The lowered third of F minor comes from parallel C minor.",
    ],
    [
      "A song in C major uses A♭ major as borrowed ♭VI. Which parallel key supplies it?",
      "C minor",
      "A minor",
      "G major",
      "C minor contains A♭, C and E♭.",
    ],
  ],
  "8-odd-meter": [
    [
      "A 7/8 bar groups eighths as 2 + 2 + 3. Where does the last group begin?",
      "Eighth 5",
      "Eighth 4",
      "Eighth 6",
      "Four eighths pass before the last three begin.",
    ],
    [
      "Which grouping fills a single bar of 5/8 in eighth notes?",
      "3 + 2",
      "3 + 3",
      "2 + 2 + 3",
      "Three eighths plus two more fill the five eighths of the bar.",
    ],
  ],
  "8-polyrhythm": [
    [
      "Divide six equal ticks into three evenly spaced attacks starting on tick 1. Which ticks do you play?",
      "1, 3, 5",
      "1, 2, 3",
      "1, 4, 6",
      "Every second tick divides the cycle into three equal parts.",
    ],
    [
      "A hand taps twice evenly against three even taps in the other hand over the same span. What is the ratio?",
      "3 against 2",
      "3 against 4",
      "2 against 1",
      "Both hands share the cycle but divide its duration differently.",
    ],
  ],
  "9-line": [
    [
      "Which line moves entirely by scale step in C major?",
      "E–F–G–A",
      "C–E–G–B",
      "D–A–G–C",
      "Each note in E–F–G–A is adjacent to the preceding one.",
    ],
    [
      "After a large upward leap, which gesture helps balance a singable line?",
      "Step back down",
      "Repeat the same leap upward",
      "Change instruments",
      "A small move in the opposite direction can restore balance after a leap.",
    ],
  ],
  "9-close": [
    [
      "The bass moves D to C while the top rises B to C an octave above it. How do they approach the octave?",
      "By contrary step",
      "By parallel motion",
      "By two leaps",
      "The upper part rises a half step as the bass falls a whole step.",
    ],
    [
      "To close in C, the bass descends D–C. Which upper motion rises by step to C?",
      "B–C",
      "D–C",
      "G–C",
      "B is the leading tone in C major and rises a half step to C.",
    ],
  ],
  "9-moving-species": [
    [
      "In second species, how many equal moving notes fit against one sustained note in a regular interior bar?",
      "Two",
      "Four",
      "One",
      "Second species trains two against one.",
    ],
    [
      "A counterpoint has four equal notes to each sustained note in its middle bars. Which species is this?",
      "Third",
      "First",
      "Second",
      "Third species uses four against one.",
    ],
  ],
  "9-suspensions": [
    [
      "Over a sustained C bass, a prepared F resolves down to E. What suspension is this?",
      "4–3",
      "7–6",
      "9–8",
      "Above C, F is a fourth and E is a third.",
    ],
    [
      "A held note becomes dissonant when the bass changes. How does a standard suspension resolve in the upper part?",
      "Down by step",
      "Up by an octave",
      "By changing the tempo",
      "A suspension prepares a consonance, holds it into tension and resolves down by step.",
    ],
  ],
  "10-fugue": [
    [
      "A second voice replies to a fugue subject in the dominant area. What is this entry called?",
      "Answer",
      "Coda",
      "Pedal",
      "The answer responds to the subject, typically around the dominant.",
    ],
    [
      "Which part of a fugue introduces successive entries of the subject and answer at the beginning?",
      "Exposition",
      "Final cadence",
      "Coda",
      "The opening exposition introduces the voices in turn.",
    ],
  ],
  "10-development": [
    [
      "Every duration of a motif is doubled at the same tempo. Which technique is this?",
      "Augmentation",
      "Diminution",
      "Inversion",
      "Augmentation lengthens the rhythmic values proportionally.",
    ],
    [
      "A rising third followed by a falling step becomes a falling third followed by a rising step. What changed?",
      "The intervals were inverted",
      "All values doubled",
      "The notes were repeated unchanged",
      "Melodic inversion reverses the direction of each interval.",
    ],
  ],
  "10-modes": [
    [
      "The white-key collection consistently settles on D over a D pedal. Which mode fits?",
      "D Dorian",
      "C Ionian",
      "A Aeolian",
      "D is the centre. The natural sixth, B, gives Dorian its distinctive colour here.",
    ],
    [
      "A G-centred tune uses only white keys and stresses F natural. Which mode fits?",
      "G Mixolydian",
      "G Ionian",
      "G Dorian",
      "G Mixolydian has a lowered seventh, F natural, and a major third, B.",
    ],
  ],
  "10-post-tonal": [
    [
      "With C = 0, which pitch class represents every G?",
      "7",
      "5",
      "11",
      "G lies seven semitones above C. Octave changes leave the class unchanged.",
    ],
    [
      "Transpose pitch classes {0, 4, 7} up two semitones. What do you get?",
      "{2, 6, 9}",
      "{0, 2, 7}",
      "{2, 4, 7}",
      "Add two to every class, reducing modulo twelve if needed.",
    ],
  ],
};

export function scenarioPair(id: string, round: number): CheckQuestion[] | undefined {
  const unit = unitById(id);
  const pool = scenarios[id];
  if (!unit || !pool) return;
  const [prompt, answer, b, c, why] = pool[round % 2]!;
  const rng = rngFor("scenario", id, round);
  const companion = unit.checks[(round + Math.floor(round / 2)) % 2]!;
  return [
    { prompt, answer, why, options: shuffle([answer, b, c], rng) },
    { ...companion, options: shuffle([...companion.options], rng) },
  ];
}
