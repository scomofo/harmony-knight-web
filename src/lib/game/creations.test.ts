import { it } from "node:test";
import assert from "node:assert/strict";
import {
  carryForward,
  CREATION_CHORDS,
  CHAPTER_CREATIONS,
  freshCreation,
  validCreation,
  creationPlan,
} from "./creations.ts";
import { useGameStore } from "./store.ts";

it("provides an editable, sounding and replayable creation in every chapter", () => {
  assert.equal(CHAPTER_CREATIONS.length, 11);
  CHAPTER_CREATIONS.forEach((_, chapter) => {
    const draft = freshCreation(chapter);
    assert.equal(validCreation(chapter, draft), true, String(chapter));
    const plan = creationPlan(chapter, draft);
    assert.ok(plan.events.some((e) => e.notes.length > 0));
    assert.ok(
      plan.events.every((e) => e.at >= 0 && e.duration > 0 && e.at + e.duration <= plan.duration),
    );
    assert.deepEqual(creationPlan(chapter, JSON.parse(JSON.stringify(draft))), plan);
  });
});
it("saves and updates named pieces without points, and rejects invalid notes and empty grooves", () => {
  useGameStore.getState().resetProgress();
  const s = useGameStore.getState();
  s.editCreation(0, { title: "My call", notes: [60, 67, 72, 64] });
  assert.equal(s.saveCreation(0), true);
  s.editCreation(0, { notes: [60, 64, 67, 60] });
  assert.equal(s.saveCreation(0), true);
  assert.equal(useGameStore.getState().creations.length, 1);
  s.newCreation(0);
  s.loadCreation(useGameStore.getState().creations[0]!.id);
  assert.deepEqual(useGameStore.getState().creationDrafts[0]!.notes, [60, 64, 67, 60]);
  s.editCreation(0, { notes: [999] });
  assert.deepEqual(useGameStore.getState().creationDrafts[0]!.notes, [60, 64, 67, 60]);
  s.editCreation(2, { rhythm: [[], []] });
  assert.equal(s.saveCreation(2), false);
  assert.equal(useGameStore.getState().harmonyPoints, 0);
  assert.deepEqual(useGameStore.getState().conceptPractice, {});
});

it("plays four full bars of seventh chords while preserving a legacy one-bar groove", () => {
  const d = freshCreation(8);
  assert.deepEqual(d.chords, ["Cmaj7", "Am7", "Fmaj7", "G7"]);
  const plan = creationPlan(8, d);
  assert.equal(plan.steps.length, 32);
  assert.deepEqual(
    plan.events.filter((e) => e.notes.length === 4).map((e) => e.notes),
    d.chords.map((chord) => CREATION_CHORDS[chord]),
  );
  const previous = { ...d, chords: ["Am7"] };
  assert.ok(validCreation(8, previous));
  assert.equal(creationPlan(8, previous).duration * 4, plan.duration);
  assert.equal(validCreation(8, { ...d, chords: ["Cmaj7", "Fmaj7"] }), false);
});

it("extends saved motives, chord loops, grooves and upper voices without editing the original", () => {
  for (const [source, dest] of [
    [1, 3],
    [1, 5],
    [1, 10],
    [4, 5],
    [4, 7],
    [4, 8],
    [6, 9],
    [2, 8],
  ] as const) {
    const piece = {
      ...freshCreation(source),
      chapter: source,
      id: "original",
      updatedAt: new Date().toISOString(),
    };
    const original = structuredClone(piece);
    const draft = { ...freshCreation(dest), savedId: "existing" };
    const carried = carryForward(piece, dest, draft)!;
    assert.ok(validCreation(dest, carried));
    assert.equal(carried.savedId, undefined);
    if (source === 1 || source === 6) assert.deepEqual(carried.notes.slice(0, 4), piece.notes);
    assert.deepEqual(piece, original);
  }
  assert.deepEqual(freshCreation(4).chords, ["C", "Am", "F", "G"]);
  const closing = creationPlan(5, freshCreation(5)).events.slice(-2);
  assert.deepEqual(
    closing.map((e) => Math.min(...e.notes)),
    [55, 48],
  );
});
