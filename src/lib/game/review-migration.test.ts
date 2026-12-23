import assert from "node:assert/strict";
import { it } from "node:test";
import { unitById } from "./course.ts";
import {
  advanceUnit,
  answerUnit,
  dueUnits,
  freshUnitProgress,
  servedChecks,
  startReviewProgress,
  type UnitProgress,
} from "./learning.ts";
import { generateRecallPair, RECALL_ROUNDS } from "./recall-gen.ts";
import {
  makeProgressBackup,
  readProgressBackup,
  restoreProgressBackup,
} from "./progress-backup.ts";
import { validateData } from "./save-schema.ts";
import { useGameStore } from "./store.ts";
// Produced by completing Pitch and its first due review via 1be2ee6's own store.
import oldSave from "./fixtures/pitch-review-1be2ee6.json" with { type: "json" };

const pitch = unitById("0-pitch")!;
const oldPitch = oldSave.state.unitProgress["0-pitch"];

function backup(data: unknown) {
  return readProgressBackup(
    JSON.stringify({
      format: "harmony-knight-progress",
      version: 1,
      exportedAt: oldSave.state.lastActiveAt,
      data,
    }),
  ).data;
}

it("recovers a prior pitch review from a backup without changing dates, credit or answers", () => {
  const state = backup(oldSave.state);
  const p = state.unitProgress[pitch.id]!;
  assert.deepEqual(p.answers, oldPitch.answers);
  assert.equal(p.nextReviewAt, oldPitch.nextReviewAt);
  assert.equal(p.reviewCount, 1);
  assert.equal(p.completedReviewRound, 0);
  assert.equal(p.recallVersion, 1);
  assert.equal(p.nextRecallRound, 1);
  assert.equal(state.practicalReviews[pitch.id]!.version, 1);
  assert.equal(state.harmonyPoints, 25);
  assert.deepEqual(state.conceptPractice, oldSave.state.conceptPractice);
  assert.deepEqual(
    servedChecks(pitch, p).map((q) => q.answer),
    Object.values(oldPitch.answers),
  );
  assert.deepEqual(readProgressBackup(makeProgressBackup(state)).data, state);
});

it("recovers both early and due first rounds for every historical generator", () => {
  const ids = [
    "0-pitch",
    "0-dynamics",
    "0-timbre",
    "2-duration",
    "2-meter",
    "2-dots",
    "3-major",
    "3-signatures",
    "3-circle",
    "3-minor",
    "4-intervals",
    "4-tension",
    "4-triads",
    "5-function",
    "5-cadences",
    "5-open-endings",
    "7-related",
  ];
  for (const id of ids) {
    const checks = generateRecallPair(id, 0, 1)!;
    for (const reviewCount of [0, 1]) {
      const answers = { 0: checks[0]!.answer, 1: checks[1]!.answer };
      const state = backup({
        ...oldSave.state,
        unitProgress: { [id]: { ...oldPitch, reviewCount, answers } },
        practicalReviews: {
          [id]: {
            round: 0,
            progress: { index: 0, tasks: {} },
            completedAt: oldSave.state.lastActiveAt,
          },
        },
      });
      const p = state.unitProgress[id]!;
      assert.equal(p.reviewCount, reviewCount, id);
      assert.deepEqual(p.answers, answers, id);
      assert.ok(p.completedReviewRound === 0 || p.legacyReviewUncertain, id);
      assert.deepEqual(backup(state), state, id);
    }
  }
});

it("retains ambiguous answers without grading them against a guessed pair", () => {
  // On first due completion the written seed was 0. The very same answers are
  // options in round 1, but the correct key differs.
  const unit = unitById("3-major")!;
  const p = { ...oldPitch, answers: { 0: "E", 1: "Half step" } };
  const data = backup({ ...oldSave.state, unitProgress: { [unit.id]: p } });
  const saved = data.unitProgress[unit.id]!;
  assert.equal(saved.legacyReviewUncertain, true);
  assert.equal(saved.completedReviewRound, undefined);
  assert.deepEqual(saved.answers, p.answers);
  assert.deepEqual(servedChecks(unit, saved), []);
  assert.deepEqual(backup(data), data);
  const next = startReviewProgress(saved, true, false, true);
  assert.equal(next.legacyReviewUncertain, undefined);
  assert.equal(next.recallVersion, 2);
  assert.equal(next.recallRound, 2);
  assert.equal(servedChecks(unit, next).length, 2);
  saved.answers[1] = "Never offered";
  assert.throws(() => backup(data), /incompatible/);
});

it("keeps the original practical draft and authored questions for a review in progress", () => {
  const unit = unitById("1-landmarks")!;
  const id = unit.id;
  const draft = [[72, 79, 65]];
  const oldTask = { draft, checks: 1, firstCorrect: true, assisted: false, solved: true };
  const state = backup({
    ...oldSave.state,
    unitProgress: {
      [id]: { ...oldPitch, step: 2, reviewing: true, answers: { 0: unit.checks[0]!.answer } },
    },
    practicalReviews: {
      [id]: { round: 0, progress: { index: 0, tasks: { "review-0": oldTask } }, completedAt: null },
    },
  });
  assert.equal(state.practicalReviews[id]!.version, 1);
  assert.deepEqual(state.practicalReviews[id]!.progress.tasks["review-0"]!.draft, draft);
  assert.equal(state.unitProgress[id]!.recallVersion, 1);
  assert.deepEqual(servedChecks(unit, state.unitProgress[id]!), unit.checks);
  assert.deepEqual(backup(state), state);
});

it("rejects fabricated answers and unsupported versions, and bounds draw seeds", () => {
  for (const patch of [
    { answers: { 0: "Never offered", 1: "More slowly" } },
    { recallVersion: 99 },
    { completedReviewRound: RECALL_ROUNDS },
    { recallRound: Number.MAX_SAFE_INTEGER },
    { nextRecallRound: -1 },
    { recallVersion: 2 }, // no legacy inference for an explicit modern first pass
  ]) {
    assert.throws(() =>
      validateData({ ...oldSave.state, unitProgress: { [pitch.id]: { ...oldPitch, ...patch } } }),
    );
  }
});

it("preserves previously accepted octave repairs, while rejecting drafts that never passed", () => {
  const repair = {
    draft: [[67, 65]],
    checks: 1,
    firstCorrect: true,
    assisted: false,
    solved: true,
  };
  const data = {
    ...oldSave.state,
    activityProgress: {
      "6-parallels": { index: 1, tasks: { "repair-octaves": repair } },
    },
  };
  assert.deepEqual(backup(data).activityProgress, data.activityProgress);
  repair.draft = [[72, 74]];
  assert.throws(() => backup(data), /incompatible/);
});

it("keeps current listening evidence and today's practice through export and import", () => {
  const state = backup(oldSave.state);
  state.activityProgress[pitch.id]!.tasks.up!.listeningMode = "played";
  state.activityProgress[pitch.id]!.tasks.down!.listeningMode = "silent";
  state.journey = {
    ...state.journey,
    goal: "ear",
    days: ["2026-08-02"],
    scaleMiss: { tonic: "D", degree: 3 },
    daily: {
      unitId: pitch.id,
      day: "2026-08-02",
      goal: "ear",
      round: 2,
      notes: [60, 62, 64, 60],
      title: "My call",
      recall: generateRecallPair(pitch.id, 2, 2)![0]!.answer,
      transfer: "Higher",
      assisted: false,
      finished: true,
    },
    transferAttempts: 1,
    transferCorrect: 1,
    sessions: 1,
    heard: 1,
    heardCorrect: 1,
    quiet: 1,
  };
  const file = readProgressBackup(makeProgressBackup(state));
  let raw = "";
  restoreProgressBackup(file, {
    setItem: (_key, text) => {
      raw = text;
    },
  });
  const restored = useGameStore.getState();
  assert.deepEqual(restored.journey, state.journey);
  assert.deepEqual(JSON.parse(raw).state.journey, state.journey);
  assert.deepEqual(restored.activityProgress, state.activityProgress);
  state.journey.heardCorrect = 2;
  assert.throws(() => backup(state), /incompatible/);
});

function finish(progress: UnitProgress, at: Date) {
  let p = progress;
  for (const q of servedChecks(pitch, p)) {
    p = advanceUnit(pitch, answerUnit(pitch, p, q.answer), at);
  }
  return p;
}

it("an early practice advances the next draw but only a due recall moves the schedule", () => {
  const now = new Date("2026-08-02T20:15:00Z");
  const first = finish({ ...freshUnitProgress(), step: 2 }, now);
  const early = finish(startReviewProgress(first, true, false, false), now);
  assert.equal(early.nextReviewAt, first.nextReviewAt);
  assert.equal(early.reviewCount, 0);
  const at = new Date(first.nextReviewAt!);
  assert.equal(dueUnits({ [pitch.id]: early }, new Date(at.getTime() - 1)).length, 0);
  assert.equal(dueUnits({ [pitch.id]: early }, at).length, 1);
  const reread = finish({ ...startReviewProgress(early, false, false, false), step: 2 }, at);
  assert.equal(reread.nextReviewAt, first.nextReviewAt);
  assert.equal(reread.reviewCount, 0);
  const due = startReviewProgress(reread, true, false, false);
  assert.equal(due.recallRound, 1);
  assert.notDeepEqual(servedChecks(pitch, early), servedChecks(pitch, due));
  const done = finish(due, at);
  assert.equal(done.reviewCount, 1);
  assert.equal(done.intervalDays, 3);
  assert.equal(done.completedReviewRound, 1);
});

it("the next new practical and written review use current generators after a legacy import", () => {
  useGameStore.getState().resetProgress();
  useGameStore.setState(backup(oldSave.state));
  useGameStore.getState().revisitUnit(pitch.id, true);
  const state = readProgressBackup(makeProgressBackup()).data;
  assert.equal(state.practicalReviews[pitch.id]!.version, 2);
  assert.equal(state.practicalReviews[pitch.id]!.round, 1);
  assert.equal(state.unitProgress[pitch.id]!.recallVersion, 2);
  assert.equal(state.unitProgress[pitch.id]!.recallRound, 1);
});
