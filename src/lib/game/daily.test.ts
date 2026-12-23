import assert from "node:assert/strict";
import { beforeEach, it } from "node:test";
import { activityForUnit } from "./activity-catalog.ts";
import { unitById } from "./course.ts";
import { freshCreation } from "./creations.ts";
import {
  needsPractice,
  planDaily,
  prioritisedReviews,
  recallToday,
  transferToday,
} from "./daily.ts";
import { localDayKey, servedChecks } from "./learning.ts";
import { reviewActivity } from "./practical-review.ts";
import { makeProgressBackup, readProgressBackup } from "./progress-backup.ts";
import { useGameStore } from "./store.ts";

const state = useGameStore.getState;
const pitch = "0-pitch";
const dynamics = "0-dynamics";
const march = (day: number, hour = 12, minute = 0) =>
  new Date(2026, 2, day, hour, minute).getTime();
beforeEach(() => state().resetProgress());

// Go through the same practical tasks, written checks and completion gate as the lesson.
function finish(id: string, { review = false, miss = false } = {}) {
  const s = state();
  if (review) s.revisitUnit(id, true);
  else {
    s.openUnit(id);
    s.advanceLearningUnit(id);
  }
  const draw = state().practicalReviews[id];
  const activity = review ? reviewActivity(id, draw!.round, draw!.version) : activityForUnit(id);
  assert.ok(activity);
  for (const [i, task] of activity.tasks.entries()) {
    if (i) s.updateLearningActivity(id, { type: "next" });
    s.updateLearningActivity(id, { type: "edit", draft: task.solution });
    s.updateLearningActivity(id, { type: "check", listeningMode: "played" });
  }
  s.advanceLearningUnit(id);
  const checks = servedChecks(unitById(id)!, state().unitProgress[id]!);
  for (const [i, q] of checks.entries()) {
    s.answerLearningUnit(id, miss && i === 0 ? q.options.find((o) => o !== q.answer)! : q.answer);
    s.advanceLearningUnit(id);
  }
  assert.equal(state().unitProgress[id]?.step, 4);
}

it("uses an earlier saved tune, changes just its ending, and preserves today's prompt across edits and backup", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: march(7, 23, 59) });
  assert.equal(planDaily(state()), undefined);
  finish(pitch);
  const tune = { ...freshCreation(1), title: "My reply", notes: [72, 69, 67, 60] };
  state().editCreation(1, tune);
  assert.ok(state().saveCreation(1));
  assert.ok(state().saveVariation(1, { ...tune, notes: [60, 62, -1, 69] }));
  assert.equal(planDaily(state())?.notes, undefined);
  t.mock.timers.setTime(march(8, 0, 1));
  const d = planDaily(state())!;
  assert.deepEqual(d.notes, tune.notes);
  assert.equal(d.title, tune.title);
  const { clips, answer } = recallToday(d);
  assert.deepEqual(clips[answer === "A" ? 0 : 1], tune.notes);
  assert.deepEqual(clips[answer === "A" ? 1 : 0], [72, 69, 67, 62]);
  state().saveDaily({ ...d, recall: answer, recallGuided: true });
  state().editCreation(1, { notes: [60, 62, 64, 67] });
  assert.ok(state().saveCreation(1));
  state().chooseGoal("read");
  const restored = readProgressBackup(makeProgressBackup()).data;
  assert.equal(restored.journey.daily?.recallGuided, true);
  assert.deepEqual(recallToday(planDaily(restored)!), recallToday(d));
  assert.equal(planDaily(restored)?.goal, d.goal);
  t.mock.timers.setTime(march(9));
  const next = planDaily(restored)!;
  assert.equal(next.goal, "read");
  assert.equal(next.unitId, pitch);
  assert.deepEqual(recallToday(next).clips, []);
});

it("varies the saved tune's position by day and labels higher, lower and unison pairs from the actual pitches", () => {
  const positions = new Set<string>();
  const directions = new Set<string>();
  for (let day = 1; day <= 31; day++) {
    const d = {
      day: localDayKey(new Date(march(day))),
      round: 0,
      unitId: pitch,
      goal: "ear" as const,
      notes: [60, 62, 64, 67],
    };
    const q = recallToday(d);
    positions.add(q.answer);
    assert.deepEqual(q.clips[q.answer === "A" ? 0 : 1], d.notes);
    assert.deepEqual(q.clips[q.answer === "A" ? 1 : 0], [60, 62, 64, 60]);
    const transfer = transferToday(d);
    assert.deepEqual(transferToday(d), transfer);
    const [a, b] = transfer.notes;
    assert.equal(transfer.answer, b === a ? "Same pitch" : b! > a! ? "Higher" : "Lower");
    directions.add(transfer.answer);
  }
  assert.deepEqual(positions, new Set(["A", "B"]));
  assert.deepEqual(directions, new Set(["Higher", "Lower", "Same pitch"]));
});

it("records the first new check one through seven local dates after Pitch, including across a DST change", (t) => {
  t.mock.timers.enable({ apis: ["Date"] });
  for (const elapsed of [0, 1, 7, 8]) {
    t.mock.timers.setTime(march(7, 23, 59));
    state().resetProgress();
    finish(pitch);
    assert.equal(state().journey.pitchDay, "2026-03-07");
    if (elapsed) t.mock.timers.setTime(march(7 + elapsed, 0, 1));
    state().hydrateDay();
    state().openUnit(dynamics);
    assert.deepEqual(state().journey.days, ["2026-03-07"]);
    assert.equal(state().journey.firstReturn, undefined);
    finish(dynamics);
    const today = localDayKey();
    assert.equal(state().journey.firstReturn, elapsed === 1 || elapsed === 7 ? elapsed : undefined);
    assert.deepEqual(state().journey.days, elapsed ? ["2026-03-07", today] : [today]);
    if (elapsed === 1) {
      t.mock.timers.setTime(march(10));
      finish(pitch, { review: true });
      assert.equal(state().journey.firstReturn, 1);
    }
  }
});

it("a fresh daily transfer counts once without changing the lesson, due date, mastery or grade", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: march(7) });
  finish(pitch);
  t.mock.timers.setTime(march(9));
  const before = state();
  const d = planDaily(before)!;
  before.saveDaily(d);
  assert.deepEqual(state().journey.days, ["2026-03-07"]);
  const recall = { ...d, recall: recallToday(d).answer };
  before.saveDaily(recall);
  assert.equal(state().journey.firstReturn, undefined);
  const answer = { ...recall, transfer: transferToday(d).answer, assisted: false };
  before.saveDaily(answer, true);
  before.saveDaily(answer, true);
  before.saveDaily({ ...answer, finished: true });
  before.saveDaily({ ...answer, finished: true }, true);
  const after = state();
  assert.equal(after.journey.firstReturn, 2);
  assert.deepEqual(after.journey.delayedPitch, { day: 2, mode: "audio", correct: true });
  assert.equal(after.journey.transferAttempts, 1);
  assert.equal(after.journey.transferCorrect, 1);
  assert.equal(after.journey.sessions, 1);
  assert.equal(after.journey.reviews, 0);
  assert.deepEqual(after.journey.days, ["2026-03-07", "2026-03-09"]);
  for (const key of [
    "unitProgress",
    "practicalReviews",
    "conceptPractice",
    "mastery",
    "harmonyPoints",
    "gradeLevel",
  ] as const)
    assert.deepEqual(after[key], before[key]);
  assert.deepEqual(
    readProgressBackup(makeProgressBackup()).data.journey,
    JSON.parse(JSON.stringify(after.journey)),
  );
  t.mock.timers.setTime(march(10));
  const fresh = planDaily(state())!;
  before.saveDaily(fresh);
  before.saveDaily(answer, true);
  assert.deepEqual(state().journey.daily, fresh);
  const q = transferToday(fresh);
  before.saveDaily({ ...fresh, transfer: q.options.find((o) => o !== q.answer) }, false);
  assert.equal(state().journey.transferAttempts, 2);
  assert.equal(state().journey.transferCorrect, 1);
});

it("prioritises a missed check only when due and counts independently recalled reviews separately", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: march(9) });
  finish(pitch);
  t.mock.timers.setTime(march(10));
  finish(dynamics, { miss: true });
  const due = () => prioritisedReviews(state()).map((u) => u.id);
  assert.equal(needsPractice(state(), pitch), false);
  assert.equal(needsPractice(state(), dynamics), true);
  assert.deepEqual(due(), [pitch]);
  t.mock.timers.setTime(march(11));
  assert.deepEqual(due(), [dynamics, pitch]);
  assert.equal(planDaily(state())?.unitId, dynamics);
  finish(dynamics, { review: true });
  assert.equal(needsPractice(state(), dynamics), false);
  assert.deepEqual(due(), [pitch]);
  assert.equal(state().unitProgress[dynamics]?.intervalDays, 3);
  state().patchSettings({ muted: true });
  finish(pitch, { review: true });
  assert.equal(state().unitProgress[pitch]?.intervalDays, 1);
  assert.deepEqual(due(), []);
  assert.equal(state().journey.reviews, 2);
  assert.equal(state().journey.recalled, 1);
});

it("keeps silent and guided listening out of independent evidence, even if a caller reports success", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: march(9) });
  for (const settings of [{ muted: true }, { masterVolume: 0 }]) {
    state().resetProgress();
    state().patchSettings(settings);
    finish(pitch);
    const { journey, conceptPractice } = state();
    const n = activityForUnit(pitch)!.tasks.length;
    assert.equal(journey.quiet, n);
    assert.equal(journey.guided, n);
    assert.equal(journey.heard, 0);
    assert.equal(journey.heardCorrect, 0);
    assert.equal(conceptPractice[pitch]?.independent, 0);
    assert.equal(state().unitProgress[pitch]?.assisted, true);
    const d = planDaily(state())!;
    state().saveDaily({ ...d, transfer: transferToday(d).answer }, true);
    assert.equal(state().journey.transferAttempts, 0);
    assert.equal(state().journey.transferCorrect, 0);
  }
  state().resetProgress();
  finish(pitch);
  assert.ok(state().journey.heardCorrect > 0);
  const d = planDaily(state())!;
  state().saveDaily({ ...d, assisted: true, transfer: transferToday(d).answer }, true);
  assert.equal(state().journey.transferAttempts, 0);
  assert.equal(state().journey.transferCorrect, 0);
});

it("checks staff and chord answers against their notes, even while audio is muted", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: march(1) });
  finish(pitch);
  state().patchSettings({ muted: true });
  const treble = new Map([
    [64, "E"],
    [65, "F"],
    [67, "G"],
    [69, "A"],
    [71, "B"],
  ]);
  const major = { C: "CEG", F: "FAC", G: "GBD" };
  for (const goal of ["read", "write"] as const) {
    state().chooseGoal(goal);
    const seen = new Set<string>();
    for (let i = 0; i < 31; i++) {
      t.mock.timers.setTime(march((goal === "read" ? 1 : 32) + i));
      const d = planDaily(state())!;
      const q = transferToday(d);
      if (goal === "read") {
        assert.equal(q.kind, "staff");
        assert.equal(q.answer, treble.get(q.notes[0]!));
      } else {
        assert.equal(q.kind, "chord");
        const melody = q.prompt.match(/note ([A-G])/)![1]!;
        const contains = Object.entries(major).filter(([, chord]) => chord.includes(melody));
        assert.deepEqual(
          contains.map(([name]) => name),
          [q.answer],
        );
      }
      assert.ok(q.options.includes(q.answer));
      seen.add(q.answer);
      state().saveDaily(
        { ...d, recall: recallToday(d).answer, transfer: q.answer, finished: true },
        true,
      );
    }
    assert.deepEqual(seen, new Set(goal === "read" ? treble.values() : Object.keys(major)));
  }
  assert.equal(state().journey.transferAttempts, 62);
  assert.equal(state().journey.transferCorrect, 62);
  assert.equal(state().journey.heardCorrect, activityForUnit(pitch)!.tasks.length);
});
