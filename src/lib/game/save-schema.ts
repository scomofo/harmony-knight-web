import { z } from "zod";
import { unitById, type CourseUnit } from "./course.ts";
import { activityForUnit } from "./activity-catalog.ts";
import { reviewActivity } from "./practical-review.ts";
import { evaluateActivity, type ActivityProgress, type LessonActivity } from "./activities.ts";
import { validCreation } from "./creations.ts";
import { servedChecks, type UnitProgress } from "./learning.ts";
import { generateRecallPair, RECALL_ROUNDS } from "./recall-gen.ts";
import { journeySchema } from "./journey.ts";
import { limitNoteInterval } from "./sr.ts";
import type { GameSave } from "./store.ts";

const count = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const generatorVersion = z.union([z.literal(1), z.literal(2)]);
const draw = z.number().int().min(0).lt(RECALL_ROUNDS);
export const saveDate = z.string().datetime({ offset: true });
const fraction = z.number().min(0).max(1);
const grade = z.number().int().min(0).max(10);
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,120}$/);
const rows = z.array(z.array(z.number().int().min(-1).max(127)).max(64)).max(8);
const task = z.object({
  draft: rows,
  checks: count,
  firstCorrect: z.boolean().nullable(),
  assisted: z.boolean(),
  solved: z.boolean(),
  listeningMode: z.enum(["silent", "played"]).optional(),
  feedback: z.object({ correct: z.boolean(), message: z.string().max(4000) }).optional(),
  hintLevel: z.number().int().min(0).max(3).optional(),
  beforeCorrection: rows.optional(),
});
const activity = z.object({ index: z.number().int().min(0).max(30), tasks: z.record(id, task) });
const creation = z.object({
  title: z.string().max(80),
  notes: z.array(z.number().int()).max(32),
  rhythm: rows,
  chords: z.array(z.string().max(12)).max(32),
  tempo: z.number().int().min(40).max(160),
  savedId: id.optional(),
});
const schema = z.object({
  journey: journeySchema,
  onboardingDone: z.boolean(),
  confidence: fraction,
  currentStreak: count,
  bestStreak: count,
  totalNotesPlayed: count,
  totalCorrectNotes: count,
  recentAtGrade: z.array(z.boolean()).max(100),
  gradeTopicCorrect: z.record(id, z.number().int().min(0).max(3)).default({}),
  lessonsRead: z.array(grade).max(11),
  unitProgress: z.record(
    id,
    z.object({
      step: z.number().int().min(0).max(4),
      answers: z.partialRecord(z.enum(["0", "1"]), z.string().max(1000)),
      completedAt: saveDate.nullable(),
      nextReviewAt: saveDate.nullable(),
      intervalDays: z.number().int().min(0).max(30),
      reviewCount: count,
      reviewing: z.boolean(),
      assisted: z.boolean(),
      recallVersion: generatorVersion.optional(),
      recallRound: draw.optional(),
      nextRecallRound: draw.optional(),
      completedReviewRound: draw.optional(),
      legacyReviewUncertain: z.boolean().optional(),
    }),
  ),
  activityProgress: z.record(id, activity).default({}),
  practicalReviews: z
    .record(
      id,
      z.object({
        round: z.number().int().min(0).max(1_000_000),
        version: generatorVersion.default(1),
        progress: activity,
        completedAt: saveDate.nullable(),
      }),
    )
    .default({}),
  conceptPractice: z
    .record(
      id,
      z.object({
        attempts: count,
        independent: count,
        recent: z.array(z.boolean()).min(1).max(8),
        lastPractisedAt: saveDate,
      }),
    )
    .default({}),
  creationDrafts: z.record(z.string().regex(/^(?:[0-9]|10)$/), creation).default({}),
  creations: z
    .array(creation.extend({ id, chapter: grade, updatedAt: saveDate }))
    .max(200)
    .default([]),
  activeUnitId: id.nullable(),
  learningDays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(366),
  lastActiveAt: saveDate,
  inBrokenBladeRecovery: z.boolean(),
  gradeLevel: grade,
  duelWins: count,
  duelIntroSeen: z.boolean(),
  harmonyPoints: count,
  weakNotesMidi: z.array(z.number().int().min(0).max(127)).max(128),
  questsDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quests: z
    .array(
      z.object({
        id,
        title: z.string().max(200),
        mode: z.enum(["practice", "realtime", "duel", "recovery", "study"]),
        targetCount: count,
        progressCount: count,
        rewardHarmonyPoints: count,
        claimed: z.boolean(),
      }),
    )
    .max(50),
  mastery: z.record(
    id,
    z.object({
      topicId: id,
      attempts: count,
      correct: count,
      totalResponseMs: z.number().nonnegative(),
      bestConfidence: fraction,
      recentCorrect: z.array(z.boolean()).max(100),
    }),
  ),
  srItems: z.record(
    id,
    z
      .object({
        id,
        topic: z.string().max(100),
        gradeLevel: grade,
        easeFactor: z.number().min(1.3).max(1000),
        intervalDays: count,
        repetitions: count,
        nextReviewAt: saveDate,
        lastReviewedAt: saveDate.nullable(),
      })
      .transform((item) => limitNoteInterval(item)),
  ),
  heatmap: z.record(
    z.string().regex(/^\d{1,3}$/),
    z.object({
      attempts: count,
      correct: count,
      recentCorrect: z.array(z.boolean()).max(10).optional(),
    }),
  ),
  settings: z.object({
    focusMode: z.boolean(),
    highContrast: z.boolean(),
    reducedMotion: z.boolean(),
    sessionMinutes: z.number().int().min(1).max(60),
    masterVolume: fraction,
    muted: z.boolean(),
  }),
});

export function safeKeys(value: unknown, depth = 0): void {
  if (depth > 30) throw new Error("This file contains unsupported nested data.");
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    if (["__proto__", "prototype", "constructor"].includes(key))
      throw new Error("This file contains unsupported data.");
    safeKeys(child, depth + 1);
  }
}
function validActivity(activity: LessonActivity | undefined, progress: ActivityProgress) {
  if (!activity || !activity.tasks[progress.index]) return false;
  for (const [id, p] of Object.entries(progress.tasks)) {
    const task = activity.tasks.find((t) => t.id === id);
    if (!task) return false;
    for (const draft of [p.draft, ...(p.beforeCorrection ? [p.beforeCorrection] : [])]) {
      if (task.kind === "rhythm") {
        if (
          draft.length !== task.rows.length ||
          draft.some(
            (r) => new Set(r).size !== r.length || r.some((n) => n < 0 || n >= task.labels.length),
          )
        )
          return false;
      } else if (task.kind === "listening" || task.kind === "harmony-listening") {
        if (
          draft.length !== 1 ||
          draft[0]!.length > 1 ||
          draft[0]!.some((n) => n < 0 || n >= task.options.length)
        )
          return false;
      } else if (
        draft.length !== 1 ||
        (task.kind === "voice" && draft[0]!.length !== task.positions.length) ||
        (new Set(draft[0]).size !== draft[0]!.length && task.kind === "chord") ||
        draft[0]!.some((n) => !task.choices.some((c) => c.midi === n))
      )
        return false;
    }
    if (p.solved && !evaluateActivity(task, p.draft).correct) {
      // A former first-pass exercise checked the parallel but not the opening octave.
      // Preserve earned credit only when the original evaluator accepted this draft.
      if (
        task.kind !== "voice" ||
        task.id !== "repair-octaves" ||
        !evaluateActivity({ ...task, keepOpeningOctave: false }, p.draft).correct
      )
        return false;
    }
    if (p.firstCorrect === true && p.checks === 0) return false;
  }
  return true;
}

/** Mutate only the parsed copy. Old generated reviews saved the answers but
 * not the draw. Early attempts kept their seed, due attempts incremented it.
 * Never infer a score when more than one historical pair fits both answers. */
function validateRecall(unit: CourseUnit, p: UnitProgress, hadPracticalReview: boolean) {
  const matches = (checks: CourseUnit["checks"]) =>
    Object.entries(p.answers).every(([i, answer]) => checks[Number(i)]?.options.includes(answer));
  const legacy = p.recallVersion === undefined || p.legacyReviewUncertain;
  p.recallVersion ??= 1;
  if (p.reviewing) p.recallRound ??= p.nextRecallRound ?? p.reviewCount % RECALL_ROUNDS;
  if (p.completedReviewRound !== undefined)
    p.nextRecallRound ??= (p.completedReviewRound + 1) % RECALL_ROUNDS;
  const authored = matches(unit.checks);
  const missingRound =
    legacy &&
    p.recallVersion === 1 &&
    !p.reviewing &&
    p.step === 4 &&
    p.completedAt &&
    p.completedReviewRound === undefined &&
    Object.keys(p.answers).length === 2 &&
    (hadPracticalReview || p.reviewCount > 0 || !authored);
  if (!missingRound) return !p.legacyReviewUncertain && matches(servedChecks(unit, p));

  const rounds = [p.reviewCount, p.reviewCount - 1].filter((round) => {
    if (round < 0 || round >= RECALL_ROUNDS) return false;
    const pair = generateRecallPair(unit.id, round, 1);
    return pair && matches(pair);
  });
  if (!rounds.length) return !p.legacyReviewUncertain && authored;
  // Skip every possible previous draw on the next new review.
  p.nextRecallRound = (rounds[0]! + 1) % RECALL_ROUNDS;
  if (rounds.length > 1 || authored) {
    p.legacyReviewUncertain = true;
  } else {
    p.completedReviewRound = rounds[0];
    delete p.legacyReviewUncertain;
  }
  return true;
}

export function validateData(input: unknown): GameSave {
  safeKeys(input);
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new Error(
      "This backup has missing or invalid progress fields. Nothing has been changed.",
    );
  const data = parsed.data as GameSave;
  const fail = () => {
    throw new Error(
      "This backup contains incompatible lesson, review or music data. Nothing has been changed.",
    );
  };
  if (
    data.totalCorrectNotes > data.totalNotesPlayed ||
    data.journey.recalled > data.journey.reviews ||
    data.journey.heardCorrect > data.journey.heard ||
    data.journey.transferCorrect > data.journey.transferAttempts ||
    data.journey.earCorrect > data.journey.earExamples ||
    (data.journey.daily && !unitById(data.journey.daily.unitId)) ||
    new Set(data.creations.map((c) => c.id)).size !== data.creations.length
  )
    fail();
  if (data.activeUnitId && !unitById(data.activeUnitId)) fail();
  for (const [id, p] of Object.entries(data.unitProgress)) {
    const unit = unitById(id);
    if (!unit || !validateRecall(unit, p, Boolean(data.practicalReviews[id]?.completedAt))) fail();
  }
  for (const [id, p] of Object.entries(data.activityProgress))
    if (!validActivity(activityForUnit(id), p)) fail();
  for (const [id, p] of Object.entries(data.practicalReviews))
    if (!validActivity(reviewActivity(id, p.round, p.version), p.progress)) fail();
  for (const [id, p] of Object.entries(data.conceptPractice))
    if (!unitById(id) || p.independent > p.attempts || p.recent.length > p.attempts) fail();
  for (const [chapter, draft] of Object.entries(data.creationDrafts))
    if (!validCreation(Number(chapter), draft)) fail();
  for (const piece of data.creations) if (!validCreation(piece.chapter, piece)) fail();
  for (const [midi, p] of Object.entries(data.heatmap))
    if (Number(midi) > 127 || p.correct > p.attempts) fail();
  for (const p of Object.values(data.mastery)) if (p.correct > p.attempts) fail();
  for (const p of data.quests) if (p.progressCount > p.targetCount) fail();
  return data;
}
