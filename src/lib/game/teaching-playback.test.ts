import { it } from "node:test";
import assert from "node:assert/strict";
import { activityForUnit } from "./activity-catalog.ts";
import { activityPlan, activeTeachingStep, examplePlan } from "./teaching-playback.ts";
import { lessonFor } from "./lessons.ts";
import { unitById } from "./course.ts";

it("makes the audible lengths of the four printed note values halve at each step", () => {
  const p = examplePlan(unitById("2-duration")!.example!);
  assert.deepEqual(
    p.events.map((e) => e.at),
    [0, 2, 3, 3.5],
  );
  assert.deepEqual(
    p.events.map((e) => e.duration),
    [2, 1, 0.5, 0.25],
  );
  assert.deepEqual(
    p.steps.map((s) => s.label),
    ["whole", "half", "quarter", "eighth"],
  );
  assert.equal(activeTeachingStep(p, 1.9), 0);
  assert.equal(activeTeachingStep(p, 3.55), 3);
});

it("ties middle C in Learn, with a separate rearticulated comparison", () => {
  const example = unitById("9-suspensions")!.example!;
  const p = examplePlan(example);
  const middleC = p.events.filter((e) => e.notes.includes(60));
  assert.equal(middleC.length, 1);
  assert.ok(middleC[0]!.duration > p.steps[1]!.at);
  assert.deepEqual(
    p.steps.map((s) => s.notes),
    [
      [53, 60],
      [55, 60],
      [55, 59],
    ],
  );
  const comparison = examplePlan(example.comparison!);
  assert.equal(comparison.events.filter((e) => e.notes.includes(60)).length, 2);
  assert.equal(comparison.events.filter((e) => e.notes.includes(55)).length, 1);
});

it("teaches the printed cadence bass lines, and resolves the leading tone to tonic", () => {
  const perfect = unitById("5-cadences")!;
  const deceptive = unitById("5-open-endings")!;
  assert.deepEqual(
    perfect.example!.notes.map((n) => (n as number[])[0]),
    [55, 48],
  );
  assert.deepEqual(
    perfect.example!.notes.map((n) => (n as number[]).at(-1)),
    [71, 72],
  );
  assert.deepEqual(
    deceptive.example!.notes.map((n) => (n as number[])[0]),
    [55, 57],
  );
  assert.equal(deceptive.visual!.kind, "staff");
  assert.equal(perfect.visual!.kind, "staff");
  assert.deepEqual(perfect.visual!.notes.slice(0, 2), perfect.example!.notes);
  assert.deepEqual(deceptive.visual!.notes.slice(2), deceptive.example!.notes);
});

it("uses the indicated accidental spelling throughout teaching and answer playback", () => {
  const triads = examplePlan(unitById("4-triads")!.example!);
  assert.deepEqual(
    triads.steps.map((s) => s.label),
    ["C4 · E4 · G4", "C4 · Eb4 · G4", "C4 · Eb4 · Gb4", "C4 · E4 · G#4"],
  );
  const minor = activityForUnit("4-triads")!.tasks[1]!;
  assert.equal(activityPlan(minor, minor.solution).steps[0]!.label, "C4 · Eb4 · G4");
  assert.equal(
    examplePlan(unitById("8-sevenths")!.example!).steps[3]!.label,
    "C4 · Eb4 · Gb4 · Bb4",
  );
  assert.equal(examplePlan(unitById("8-borrowed")!.example!).steps[1]!.label, "F3 · Ab3 · C4");
});

it("keeps a silent gap and separate visual cues between the pitch comparison notes", () => {
  const p = examplePlan(lessonFor(0).sections[0]!.example!);
  assert.equal(activeTeachingStep(p, 0.2), 0);
  assert.equal(activeTeachingStep(p, 0.9), -1);
  assert.equal(activeTeachingStep(p, 1.1), 1);
  assert.deepEqual(
    p.events.map((e) => e.notes),
    [[60], [72]],
  );
});
it("holds the suspension through the bass change and isolates either part", () => {
  const task = activityForUnit("9-suspensions")!.tasks[0]!;
  const p = activityPlan(task, task.solution);
  assert.equal(p.events.filter((e) => e.notes[0] === 60).length, 1);
  assert.ok(p.events.find((e) => e.notes[0] === 60)!.duration > 1.4);
  assert.deepEqual(
    activityPlan(task, task.solution, "upper").events.map((e) => e.notes),
    [[60], [59]],
  );
  assert.deepEqual(
    activityPlan(task, task.solution, "bass").events.map((e) => e.notes),
    [[53], [55]],
  );
});
it("aligns both polyrhythm rows to the same subdivision clock, including silent cells", () => {
  const task = activityForUnit("8-polyrhythm")!.tasks[0]!;
  const p = activityPlan(task, task.solution);
  assert.equal(p.events.length, 5);
  assert.equal(p.steps.length, 6);
  assert.equal(p.events.filter((e) => e.at === 0).length, 2);
  assert.equal(activeTeachingStep(p, p.steps[3]!.at + 0.001), 3);
});
