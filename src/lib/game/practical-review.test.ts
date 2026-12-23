import { it } from "node:test";
import assert from "node:assert/strict";
import { LESSON_ACTIVITIES, activityForUnit } from "./activity-catalog.ts";
import { evaluateActivity, taskNoteName } from "./activities.ts";
import { activityPlan } from "./teaching-playback.ts";
import { reviewActivity, conceptStatus } from "./practical-review.ts";
import { useGameStore } from "./store.ts";
import { unitById } from "./course.ts";
import { freshUnitProgress, servedChecks } from "./learning.ts";

it("authors valid fresh practical reviews for every interactive concept and keeps rounds stable", () => {
  for (const id of Object.keys(LESSON_ACTIVITIES))
    for (let round = 0; round < 8; round++) {
      const activity = reviewActivity(id, round)!;
      const task = activity.tasks[0]!;
      assert.equal(evaluateActivity(task, task.solution).correct, true, `${id}/${round}`);
      assert.deepEqual(reviewActivity(id, round), activity);
      assert.notDeepEqual(reviewActivity(id, round + 1), activity, `${id}: fresh next round`);
    }
});
it("keeps practical review evidence separate, resumes partial work, and never earns repeat XP", () => {
  useGameStore.getState().resetProgress();
  const id = "4-triads",
    s = useGameStore.getState();
  useGameStore.setState({
    unitProgress: {
      [id]: {
        ...freshUnitProgress(),
        step: 4,
        completedAt: "2026-01-01T00:00:00Z",
        nextReviewAt: "2026-01-02T00:00:00Z",
        intervalDays: 3,
      },
    },
  });
  s.revisitUnit(id, true);
  assert.equal(useGameStore.getState().unitProgress[id]!.step, 1);
  const a = reviewActivity(id, 0)!;
  s.updateLearningActivity(id, { type: "check" });
  s.revisitUnit(id, true);
  assert.equal(useGameStore.getState().practicalReviews[id]!.round, 0);
  s.updateLearningActivity(id, { type: "edit", draft: a.tasks[0]!.solution });
  s.updateLearningActivity(id, { type: "check" });
  assert.equal(useGameStore.getState().conceptPractice[id]!.attempts, 1);
  assert.equal(
    conceptStatus(useGameStore.getState().conceptPractice[id]),
    "Worth another practice",
  );
  s.advanceLearningUnit(id);
  for (const q of servedChecks(unitById(id)!, useGameStore.getState().unitProgress[id]!)) {
    s.answerLearningUnit(id, q.answer);
    s.advanceLearningUnit(id);
  }
  assert.equal(
    useGameStore.getState().unitProgress[id]!.intervalDays,
    1,
    "a corrected practical review stays due soon",
  );
  assert.equal(useGameStore.getState().harmonyPoints, 0);
  assert.deepEqual(
    useGameStore.getState().activityProgress,
    {},
    "original activities are untouched",
  );
  assert.ok(useGameStore.getState().practicalReviews[id]!.completedAt);
  s.revisitUnit(id, true);
  assert.equal(useGameStore.getState().practicalReviews[id]!.round, 1);
});

it("provides a valid bounded activity for every course unit", async () => {
  const { COURSE_UNITS } = await import("./course.ts");
  for (const unit of COURSE_UNITS) {
    const activity = activityForUnit(unit.id);
    assert.ok(activity, unit.id);
    for (const task of activity.tasks)
      assert.ok(evaluateActivity(task, task.solution).correct, unit.id);
  }
});
it("requires both intervals and triads without removing study access", () => {
  useGameStore.getState().resetProgress();
  useGameStore.setState({ gradeLevel: 4 });
  const answer = (topicId: string) =>
    useGameStore
      .getState()
      .recordPractice({ midi: 60, correct: true, responseMs: 500, topicId, trackHeat: false });
  for (let i = 0; i < 20; i++) answer("intervals");
  assert.equal(useGameStore.getState().gradeLevel, 4);
  for (let i = 0; i < 3; i++) answer("triads");
  assert.equal(useGameStore.getState().gradeLevel, 5);
});

it("keeps named keys and minor-third spelling intact without printing the solution", () => {
  const thirds = ["Eb4", "F4", "G4", "Ab4", "Bb4", "C5", "D5"];
  const keys = [
    ["C", 60],
    ["G", 67],
    ["F", 65],
    ["D", 62],
    ["Bb", 70],
  ] as const;
  for (let round = 0; round < 10; round++) {
    const interval = reviewActivity("4-intervals", round)!.tasks[0]!;
    assert.equal(interval.kind, "voice");
    const upper = thirds[round % thirds.length]!;
    assert.equal(taskNoteName(interval, interval.solution[0]![1]!), upper);
    assert.equal(interval.instruction.includes(upper), false);
    assert.equal(interval.solution[0]![1]! - interval.solution[0]![0]!, 3);
    const major = reviewActivity("3-major", round)!.tasks[0]!;
    const [key, tonic] = keys[Math.floor(round / 2)]!;
    assert.equal(major.title, `Build ${key} major`);
    const scale = [0, 2, 4, 5, 7, 9, 11, 12].map((n) => tonic + n);
    assert.deepEqual(major.solution[0], round % 2 ? scale.reverse() : scale);
  }
});
it("reads absolute landmarks in all six orders with the same real staff pitches", () => {
  const patterns = new Set<string>();
  for (let i = 0; i < 6; i++) {
    const t = reviewActivity("1-landmarks", i)!.tasks[0]!;
    assert.equal(t.kind, "voice");
    assert.deepEqual(t.staffTargets, t.solution[0]);
    assert.deepEqual([...t.staffTargets!].sort(), [53, 60, 67]);
    assert.ok([53, 60, 67].every((n) => t.choices.some((c) => c.midi === n)));
    patterns.add(JSON.stringify(t.staffTargets));
  }
  assert.equal(patterns.size, 6);
});
it("carries chord names and voicings through transposition, audio and alternative answers", () => {
  const cases: [number, string][] = [
    [2, "D–Bm–G–A–D"],
    [5, "F–Dm–Bb–C–F"],
    [-2, "Bb–Gm–Eb–F–Bb"],
    [7, "G–Em–C–D–G"],
  ];
  for (const [round, [shift, names]] of cases.entries()) {
    const t = reviewActivity("5-melody", round)!.tasks[0]!;
    assert.equal(t.kind, "voice");
    assert.deepEqual(t.positions, names.split("–"));
    assert.ok(t.title.endsWith(names));
    const valid = [67, 64, 69, 67, 67].map((n) => n + shift);
    assert.equal(evaluateActivity(t, [valid]).correct, true);
    assert.equal(evaluateActivity(t, [[62 + shift, ...valid.slice(1)]]).correct, false);
    const played = activityPlan(t, [valid], "bass").events;
    assert.deepEqual(
      played.map((e) => e.notes[0]),
      [48, 45, 41, 43, 48].map((n) => n + shift),
    );
    assert.deepEqual(
      played.map((e) => taskNoteName(t, e.notes[0]!).slice(0, -1)),
      t.positions.map((p) => p.replace(/m$/, "")),
    );
  }
});
it("keeps previously saved review answers valid without coupling new qualities to a fixed key", () => {
  assert.deepEqual(reviewActivity("1-landmarks", 0, 1)!.tasks[0]!.solution, [[72, 79, 65]]);
  assert.deepEqual(reviewActivity("4-triads", 1, 1)!.tasks[0]!.solution, [[65, 68, 72]]);
  assert.deepEqual(reviewActivity("4-triads", 0, 2)!.tasks[0]!.solution, [[62, 66, 69]]);
  assert.deepEqual(reviewActivity("4-triads", 1, 2)!.tasks[0]!.solution, [[62, 65, 69]]);
  const minor = reviewActivity("4-triads", 5, 2)!.tasks[0]!;
  assert.match(minor.instruction, /C4 · Eb4 · G4/);
  assert.equal(activityPlan(minor, minor.solution).steps[0]!.label, "F4 · Ab4 · C5");
  const initial = reviewActivity("10-modes", 1)!.tasks[0]!;
  assert.equal(initial.kind, "voice");
  assert.equal(taskNoteName(initial, 70), "Bb4");
});
it("varies listening answers across cycles without separating the clue from the sound", () => {
  for (const id of ["0-pitch", "0-dynamics", "0-timbre"]) {
    const count = LESSON_ACTIVITIES[id]!.tasks.length;
    const answers: number[] = [];
    for (let round = 0; round < count * 8; round++) {
      const task = reviewActivity(id, round)!.tasks[0]!;
      assert.equal(task.kind, "listening");
      const [a, b] = task.sounds;
      const answer = task.solution[0]![0]!;
      answers.push(answer);
      const compare = (x: number, y: number) => (y > x ? 0 : y < x ? 1 : 2);
      if (task.skill === "pitch") assert.equal(answer, compare(a!.midi, b!.midi));
      else if (task.skill === "dynamics") {
        assert.equal(a!.midi, b!.midi);
        assert.equal(answer, compare(a!.volume!, b!.volume!));
      } else assert.deepEqual(task.references![answer]!.sound, a);
      assert.ok(task.writtenClue.toLowerCase().includes(task.options[answer]!.toLowerCase()));
      if ((round + 1) % count === 0) assert.equal(new Set(answers.slice(-count)).size, count);
    }
    assert.notDeepEqual(answers.slice(0, count), answers.slice(count, count * 2));
  }
});
it("varies every review beyond four rounds and keeps first responses meaningful", () => {
  for (const id of Object.keys(LESSON_ACTIVITIES)) {
    const seen = new Set<string>();
    for (let round = 0; round < 24; round++) {
      const t = reviewActivity(id, round)!.tasks[0]!;
      assert.equal(evaluateActivity(t, t.initial).correct, false, id);
      assert.equal(evaluateActivity(t, t.solution).correct, true, id);
      if (t.kind === "voice" && t.rule === "exact" && !t.transformation)
        assert.equal(
          t.instruction.includes(t.solution[0]!.map((n) => taskNoteName(t, n)).join(" · ")),
          false,
          id,
        );
      seen.add(JSON.stringify({ ...t, id: undefined }));
    }
    assert.ok(seen.size > 4, id);
  }
});

it("teaches the transformation graded by each post-tonal review", () => {
  for (let round = 0; round < 4; round++) {
    const task = reviewActivity("10-post-tonal", round)!.tasks[0]!;
    assert.equal(task.kind, "voice");
    if (task.kind !== "voice") throw new Error("voice expected");
    const transpose = task.bass.map((midi) => midi + 2);
    const retrograde = [...task.bass].reverse();
    const isTranspose = round % 2 === 0;
    assert.match(task.instruction, isTranspose ? /up 2 semitones/ : /retrograde.*reverse order/i);
    assert.equal(evaluateActivity(task, [isTranspose ? transpose : retrograde]).correct, true);
    assert.equal(evaluateActivity(task, [isTranspose ? retrograde : transpose]).correct, false);
  }
});

it("retains the written chord names in the audio for harmony-listening reviews", () => {
  for (const [unitId, activity] of Object.entries(LESSON_ACTIVITIES)) {
    for (let round = 0; round < activity.tasks.length * 4; round++) {
      const original = activity.tasks[round % activity.tasks.length]!;
      if (original.kind !== "harmony-listening") continue;
      const task = reviewActivity(unitId, round)!.tasks[0]!;
      if (task.kind !== "harmony-listening") throw new Error("harmony-listening expected");
      const swapped = task.solution[0]![0] !== original.solution[0]![0];
      const pitchClasses = (chords: number[][]) => chords.map((chord) => chord.map((n) => n % 12));
      for (const [i, clip] of task.clips.entries()) {
        assert.equal(clip.label, original.clips[i]!.label);
        assert.deepEqual(
          pitchClasses(clip.chords),
          pitchClasses(original.clips[swapped ? 1 - i : i]!.chords),
        );
      }
      const correctLabel = task.options[task.solution[0]![0]!]!;
      assert.ok(task.explanation.includes(correctLabel), task.explanation);
    }
  }
});
