import { RECALL_ROUNDS } from "./recall-gen.ts";
import { z } from "zod";
import { localDayKey } from "./learning.ts";

export const goals = {
  course: "Follow the course",
  ear: "Play by ear",
  read: "Read a score",
  write: "Write a song",
} as const;
export type Goal = keyof typeof goals;
const day = z.iso.date();
const count = z.int().nonnegative();
const goal = z.enum(["course", "ear", "read", "write"]);
const fields = z.object({
  goal: goal.default("course"),
  days: z.array(day).max(366).default([]),
  pitchDay: day.optional(),
  scaleMiss: z
    .object({
      tonic: z.string().regex(/^[A-G][#b]?$/),
      degree: z.int().min(1).max(6),
    })
    .optional(),
  delayedPitch: z
    .object({
      day: z.int().min(1).max(7),
      mode: z.enum(["audio", "visual"]),
      correct: z.boolean().optional(),
    })
    .optional(),
  firstReturn: z.int().min(1).max(7).optional(),
  reviews: count.default(0),
  recalled: count.default(0),
  heard: count.default(0),
  heardCorrect: count.default(0),
  quiet: count.default(0),
  guided: count.default(0),
  sessions: count.default(0),
  // Store the prompt inputs, so the day's exercise survives reloads and edits.
  daily: z
    .object({
      day,
      goal,
      unitId: z.string().max(80),
      round: z
        .int()
        .min(0)
        .max(RECALL_ROUNDS - 1),
      notes: z.array(z.int().min(60).max(72)).length(4).optional(),
      title: z.string().max(80).optional(),
      recallGuided: z.boolean().optional(),
      recall: z.string().max(500).optional(),
      transfer: z.string().max(100).optional(),
      visual: z.boolean().optional(),
      assisted: z.boolean().optional(),
      finished: z.boolean().optional(),
    })
    .optional(),
  earExamples: count.default(0),
  earCorrect: count.default(0),
  visualExamples: count.default(0),
  transferAttempts: count.default(0),
  transferCorrect: count.default(0),
});
export const journeySchema = fields.default(() => fields.parse({}));
export type Journey = z.output<typeof fields>;
export type Daily = NonNullable<Journey["daily"]>;

/** A return requires musical work. Opening a tab alone never counts. */
export function practise(journey: Journey, now = new Date(), newCheck = false): Journey {
  const today = localDayKey(now);
  const elapsed = journey.pitchDay ? (Date.parse(today) - Date.parse(journey.pitchDay)) / 864e5 : 0;
  return {
    ...journey,
    days: journey.days.includes(today) ? journey.days : [...journey.days, today].slice(-366),
    firstReturn:
      journey.firstReturn ?? (newCheck && elapsed >= 1 && elapsed <= 7 ? elapsed : undefined),
  };
}
