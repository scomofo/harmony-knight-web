import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CADENCES,
  CIRCLE_OF_FIFTHS,
  KEYS,
  TONIC_MIDI,
  closelyRelatedKeys,
  diatonicTriad,
  keySignatureAccidentals,
  staffStepsFromC4,
  voiceNear,
  BASS_CLEF_STEP_OFFSET,
} from "./music.ts";
import {
  cadenceExercise,
  intervalExercise,
  intervalExerciseForGrade,
  keySignatureExercise,
  relatedKeyExercise,
  rhythmExercise,
  rhythmPatternsForGrade,
  romanNumeralExercise,
  scaleExercise,
  sensoryExercise,
  triadExercise,
} from "./exercises.ts";
import { onsetsMs, scoreTaps } from "./rhythm.ts";
import {
  CURRICULUM,
  GRADE_THRESHOLDS,
  isStudyUnlocked,
  studiesFor,
  topicCountsForGrade,
} from "./curriculum.ts";
import { LESSONS, lessonFor, RHYTHM_BEATS } from "./lessons.ts";
import { buildNotePool, PracticeQuestionEngine } from "./practice.ts";
import { noteReviewPlan, recordNoteAttempt, weakNotesFor } from "./review.ts";
import { newSRItem, type SRItem } from "./sr.ts";
import { gradeProgress, useGameStore } from "./store.ts";
import { playMidiSequence, setMasterGain, stopTones, unlockAudio } from "./audio.ts";
import { activityForUnit } from "./activity-catalog.ts";
import { reviewActivity } from "./practical-review.ts";
import { COURSE_UNITS, unitById, unitsForLevel } from "./course.ts";
import { REPERTOIRE } from "./repertoire.ts";
import {
  advanceUnit,
  answerUnit,
  courseComplete,
  dueUnits,
  freshUnitProgress,
  localDayKey,
  nextUnit,
  servedChecks,
  weekDays,
} from "./learning.ts";

describe("focused curriculum and saved learning", () => {
  const unit = COURSE_UNITS[0]!;
  const now = new Date("2026-09-05T12:00:00Z");
  function finish(correct = true) {
    let p = freshUnitProgress();
    p = advanceUnit(unit, p, now);
    p = advanceUnit(unit, p, now);
    for (const q of unit.checks) {
      p = answerUnit(unit, p, correct ? q.answer : q.options.find((a) => a !== q.answer)!);
      p = advanceUnit(unit, p, now);
    }
    return p;
  }

  it("provides 45 complete lessons with 90 unambiguous checks across all 11 chapters", () => {
    assert.equal(COURSE_UNITS.length, 45);
    assert.equal(new Set(COURSE_UNITS.map((u) => u.id)).size, 45);
    assert.equal(COURSE_UNITS.flatMap((u) => u.checks).length, 90);
    // Four units per chapter, plus the standalone extensions unit in chapter 8.
    for (const level of CURRICULUM)
      assert.equal(unitsForLevel(level.level).length, level.level === 8 ? 5 : 4);
    for (const u of COURSE_UNITS) {
      assert.ok(u.body.length > 120 && u.tryIt.length > 70 && u.goal.length > 10, u.id);
      assert.ok(u.musicianConnection.length > 60, `${u.id} needs a useful musician connection`);
      if (u.runway) {
        assert.ok(u.runway.note.length > 60, `${u.id} runway needs useful guidance`);
        assert.ok(u.runway.unitIds.length > 0, `${u.id} runway needs at least one refresher`);
        for (const id of u.runway.unitIds) {
          const refresher = unitById(id);
          assert.ok(refresher, `${u.id} points to missing refresher ${id}`);
          assert.ok(refresher!.level < u.level, `${u.id} runway should point backward`);
        }
      }
      for (const q of u.checks) {
        assert.equal(q.options.filter((a) => a === q.answer).length, 1, q.prompt);
        assert.equal(new Set(q.options).size, q.options.length, q.prompt);
        assert.ok(q.why.length > 20, q.prompt);
      }
      if (u.example) {
        const notes = u.example.notes.flat();
        assert.ok(
          notes.every((n) => Number.isInteger(n) && n >= 0 && n <= 127),
          u.id,
        );
        if (u.example.volumes) assert.equal(u.example.volumes.length, notes.length);
      }
    }
  });

  it("draws a picture for every unit, faithful to the audio and well-formed", () => {
    for (const u of COURSE_UNITS) {
      const v = u.visual;
      // Chapter 1 trains the ear before the eye: no pictures there by design.
      if (u.level === 0) {
        assert.equal(v, undefined, u.id);
        continue;
      }
      assert.ok(v, u.id);
      assert.ok(v.caption.length > 40 && v.alt.length > 40, u.id);
      if (v.kind === "staff") {
        const columns = v.notes.map((n) => (Array.isArray(n) ? n : [n]));
        const flat = columns.flat();
        assert.ok(flat.length > 0, u.id);
        assert.ok(
          flat.every((n) => Number.isInteger(n) && n >= 0 && n <= 127),
          u.id,
        );
        if (v.labels) assert.equal(v.labels.length, columns.length, u.id);
        if (v.gaps) assert.equal(v.gaps.length, columns.length - 1, u.id);
        if (v.clef === "treble")
          assert.ok(
            flat.every((n) => n >= 55),
            u.id,
          );
        if (v.clef === "bass")
          assert.ok(
            flat.every((n) => n <= 64),
            u.id,
          );
        // A picture of a melody shows the same notes the audio plays, in order.
        if (u.example?.mode === "sequence" && v.notes.every((n) => !Array.isArray(n))) {
          const heard = u.example.notes.flat();
          assert.deepEqual(v.notes, heard.slice(0, v.notes.length), u.id);
        }
      } else if (v.kind === "keyboard") {
        assert.ok(v.to - v.from >= 12, u.id);
        assert.ok(
          v.highlight.every((n) => n >= v.from && n <= v.to),
          u.id,
        );
      } else if (v.kind === "key-signature") {
        assert.ok(
          KEYS.some((k) => k.tonic === v.tonic && k.isMajor),
          u.id,
        );
      } else if (v.kind === "measures") {
        for (const bar of v.bars) {
          assert.ok(bar.events.length > 0, u.id);
          if (bar.meter) {
            // The events fill the bar exactly: 4/4 holds four quarter-note beats, 6/8 six eighths.
            const [top, bottom] = bar.meter.split("/").map(Number) as [number, number];
            const beats = bar.events.reduce((sum, e) => sum + RHYTHM_BEATS[e.value], 0);
            assert.equal(beats, (top * 4) / bottom, `${u.id} ${bar.meter}`);
          }
          assert.ok(!bar.events.at(-1)!.tie, u.id);
        }
      } else if (v.kind === "grid") {
        assert.ok(v.rows.length >= 2, u.id);
        for (const row of v.rows)
          assert.ok(
            row.hits.every((h) => h >= 1 && h <= v.columns),
            u.id,
          );
      } else if (v.kind === "circle") {
        assert.ok(
          v.highlight.every((k) => CIRCLE_OF_FIFTHS.includes(k)),
          u.id,
        );
      } else {
        assert.ok(v.values.length >= 2, u.id);
      }
    }
    // The three landmarks sit on a grand staff: bass F below middle C, treble G above.
    const landmarks = unitById("1-landmarks")!.visual!;
    assert.equal(landmarks.kind, "staff");
    assert.equal(landmarks.clef, "grand");
    assert.deepEqual(landmarks.notes, [53, 60, 67]);
  });

  it("keeps half-step and seventh-chord audio faithful to their teaching", () => {
    assert.deepEqual(unitById("1-steps")!.example!.notes, [60, 61, 60, 62]);
    assert.deepEqual(unitById("8-sevenths")!.example!.notes, [
      [60, 64, 67, 71],
      [60, 64, 67, 70],
      [60, 63, 67, 70],
      [60, 63, 66, 70],
    ]);
    const dynamics = unitById("0-dynamics")!.example!;
    assert.deepEqual(dynamics.notes, [64, 64]);
    assert.ok(dynamics.volumes![0]! < dynamics.volumes![1]!);
  });

  it("requires both answered checks and preserves the original answer after a reveal", () => {
    let p = freshUnitProgress();
    assert.equal(answerUnit(unit, p, unit.checks[0]!.answer), p);
    p = advanceUnit(unit, advanceUnit(unit, p, now), now);
    assert.equal(advanceUnit(unit, p, now), p);
    assert.equal(answerUnit(unit, p, "invented answer"), p);
    const wrong = unit.checks[0]!.options.find((a) => a !== unit.checks[0]!.answer)!;
    p = answerUnit(unit, p, wrong);
    assert.equal(answerUnit(unit, p, unit.checks[0]!.answer).answers[0], wrong);
    p = advanceUnit(unit, p, now);
    assert.equal(p.completedAt, null);
    assert.equal(advanceUnit(unit, p, now), p);
    assert.equal(finish(false).step, 4, "Corrections are learning, not a permanent lock");
  });

  it("schedules only learned lessons and advances due independent recall from 1 to 3 to 7 days", () => {
    let p = finish();
    const progress = { [unit.id]: p };
    assert.equal(dueUnits(progress, now).length, 0);
    assert.equal(dueUnits(progress, new Date(p.nextReviewAt!))[0]?.id, unit.id);
    for (const expected of [3, 7]) {
      const reviewAt = new Date(p.nextReviewAt!);
      p = { ...p, step: 2, answers: {}, reviewing: true };
      for (const q of servedChecks(unit, p)) {
        p = answerUnit(unit, p, q.answer);
        p = advanceUnit(unit, p, reviewAt);
      }
      assert.equal(p.intervalDays, expected);
    }
    assert.equal(p.reviewCount, 2);
  });

  it("shortens due assisted reviews and gives no extra scheduling credit for early repeats", () => {
    const completed = finish();
    // Due reviews serve the generated pair, so the review answers it.
    const served = servedChecks(unit, { ...completed, reviewing: true });
    const repeat = {
      ...completed,
      step: 3,
      answers: { 0: served[0]!.answer, 1: served[1]!.answer },
      reviewing: true,
    };
    const early = advanceUnit(unit, repeat, now);
    assert.equal(early.nextReviewAt, completed.nextReviewAt);
    assert.equal(early.reviewCount, 0);
    const assisted = advanceUnit(
      unit,
      { ...repeat, intervalDays: 7, assisted: true },
      new Date(completed.nextReviewAt!),
    );
    assert.equal(assisted.intervalDays, 1);
    const wrong = advanceUnit(
      unit,
      {
        ...repeat,
        intervalDays: 7,
        answers: {
          ...repeat.answers,
          1: served[1]!.options.find((a) => a !== served[1]!.answer)!,
        },
      },
      new Date(completed.nextReviewAt!),
    );
    assert.equal(wrong.intervalDays, 1);
  });

  it("resumes an unfinished advanced lesson and handles completion of the entire path", () => {
    const advanced = COURSE_UNITS.at(-1)!;
    assert.equal(nextUnit({ [advanced.id]: freshUnitProgress() }, advanced.id)?.id, advanced.id);
    assert.equal(nextUnit({}, "removed-id")?.id, unit.id);
    const fugue = unitById("10-fugue")!;
    assert.equal(nextUnit({ [fugue.id]: finish() }, fugue.id)?.id, "10-development");
    const completed = Object.fromEntries(COURSE_UNITS.map((u) => [u.id, finish()]));
    assert.equal(nextUnit(completed), undefined);
  });

  it("derives course completion only when every unit has completed", () => {
    assert.equal(courseComplete({}), false);
    const almost = Object.fromEntries(COURSE_UNITS.slice(0, -1).map((u) => [u.id, finish()]));
    assert.equal(courseComplete(almost), false);
    const all = Object.fromEntries(COURSE_UNITS.map((u) => [u.id, finish()]));
    assert.equal(courseComplete(all), true);
  });

  it("awards completion once, preserves checkpoints, and keeps learning separate from grade trials", () => {
    useGameStore.getState().resetProgress();
    useGameStore.setState({ gradeLevel: 7, lessonsRead: [1, 2], recentAtGrade: [true, false] });
    const s = useGameStore.getState();
    s.openUnit(unit.id);
    s.advanceLearningUnit(unit.id);
    for (const task of activityForUnit(unit.id)!.tasks) {
      s.updateLearningActivity(unit.id, { type: "edit", draft: task.solution });
      s.updateLearningActivity(unit.id, { type: "check" });
      s.updateLearningActivity(unit.id, { type: "next" });
    }
    s.advanceLearningUnit(unit.id);
    s.answerLearningUnit(unit.id, unit.checks[0]!.answer);
    s.openUnit(unit.id);
    assert.equal(useGameStore.getState().unitProgress[unit.id]!.answers[0], unit.checks[0]!.answer);
    s.advanceLearningUnit(unit.id);
    s.answerLearningUnit(unit.id, unit.checks[1]!.answer);
    s.advanceLearningUnit(unit.id);
    s.advanceLearningUnit(unit.id);
    assert.equal(useGameStore.getState().harmonyPoints, 25);
    s.revisitUnit(unit.id, true);
    s.updateLearningActivity(unit.id, {
      type: "edit",
      draft: reviewActivity(unit.id, 0)!.tasks[0]!.solution,
    });
    s.updateLearningActivity(unit.id, { type: "check" });
    s.advanceLearningUnit(unit.id);
    for (const q of unit.checks) {
      s.answerLearningUnit(unit.id, q.answer);
      s.advanceLearningUnit(unit.id);
    }
    const saved = useGameStore.getState();
    assert.equal(saved.harmonyPoints, 25);
    assert.equal(saved.gradeLevel, 7);
    assert.deepEqual(saved.recentAtGrade, [true, false]);
    assert.deepEqual(saved.lessonsRead, [1, 2]);
    assert.equal(saved.learningDays.length, 1);
  });

  it("merges old saves without losing existing grades, history or settings", () => {
    useGameStore.getState().resetProgress();
    const current = useGameStore.getState();
    const merge = useGameStore.persist.getOptions().merge!;
    const legacy = {
      gradeLevel: 8,
      harmonyPoints: 321,
      lessonsRead: [0, 1],
      settings: { muted: true, sessionMinutes: 12 },
      heatmap: { 60: { attempts: 5, correct: 4 } },
    };
    const merged = merge(JSON.parse(JSON.stringify(legacy)), current);
    assert.equal(merged.gradeLevel, 8);
    assert.equal(merged.harmonyPoints, 321);
    assert.deepEqual(merged.lessonsRead, [0, 1]);
    assert.equal(merged.settings.muted, true);
    assert.equal(merged.settings.sessionMinutes, 12);
    assert.equal(merged.settings.focusMode, true);
    assert.equal(merged.heatmap[60]!.correct, 4);
    assert.deepEqual(merged.unitProgress, {});
    assert.equal(typeof merged.openUnit, "function");
    const modern = merge(
      JSON.parse(
        JSON.stringify({
          unitProgress: {
            [unit.id]: { ...freshUnitProgress(), step: 2, answers: { 0: unit.checks[0]!.answer } },
          },
          activeUnitId: unit.id,
        }),
      ),
      current,
    );
    assert.equal(modern.unitProgress[unit.id]!.step, 2);
    assert.equal(modern.unitProgress[unit.id]!.answers[0], unit.checks[0]!.answer);
    assert.equal(modern.activeUnitId, unit.id);
  });

  it("welcomes returning learners without a recovery debt or changed earned progress", () => {
    useGameStore.getState().resetProgress();
    useGameStore.setState({
      currentStreak: 12,
      harmonyPoints: 90,
      lastActiveAt: "2020-01-01T00:00:00Z",
      inBrokenBladeRecovery: true,
    });
    useGameStore.getState().hydrateDay();
    assert.equal(useGameStore.getState().inBrokenBladeRecovery, false);
    assert.equal(useGameStore.getState().currentStreak, 12);
    assert.equal(useGameStore.getState().harmonyPoints, 90);
  });

  it("uses local calendar days and a Monday-based week across month boundaries", () => {
    const sunday = new Date(2026, 2, 1, 12);
    assert.equal(localDayKey(sunday), "2026-03-01");
    assert.deepEqual(
      weekDays(sunday).map((d) => d.key),
      [
        "2026-02-23",
        "2026-02-24",
        "2026-02-25",
        "2026-02-26",
        "2026-02-27",
        "2026-02-28",
        "2026-03-01",
      ],
    );
  });
});

const repeat = (n: number, fn: () => void) => {
  for (let i = 0; i < n; i++) fn();
};

describe("teaching audio", () => {
  it("honours mute before the first tone, varies example dynamics, and cancels queued notes", () => {
    const oscillators: { stops: (number | undefined)[]; startAt: number }[] = [];
    const envelopes: number[][] = [];
    const param = () => ({
      value: 0,
      setValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime(value: number) {
        this.value = value;
      },
    });
    class TestAudioContext {
      state = "running";
      currentTime = 0;
      destination = {};
      createGain() {
        const ramps: number[] = [];
        envelopes.push(ramps);
        return {
          gain: {
            ...param(),
            exponentialRampToValueAtTime(value: number) {
              ramps.push(value);
            },
          },
          connect() {},
          disconnect() {},
        };
      }
      createOscillator() {
        const record = { stops: [] as (number | undefined)[], startAt: 0 };
        oscillators.push(record);
        return {
          frequency: param(),
          connect() {},
          disconnect() {},
          type: "triangle",
          onended: null,
          start(time: number) {
            record.startAt = time;
          },
          stop(time?: number) {
            record.stops.push(time);
          },
        };
      }
      createBiquadFilter() {
        return { frequency: param(), connect() {}, disconnect() {}, type: "lowpass" };
      }
    }
    const original = Object.getOwnPropertyDescriptor(globalThis, "window");
    Object.defineProperty(globalThis, "window", {
      value: { AudioContext: TestAudioContext },
      configurable: true,
    });
    try {
      setMasterGain(0);
      const bus = unlockAudio();
      assert.equal(bus.master.gain.value, 0);
      setMasterGain(0.5);
      assert.equal(bus.master.gain.value, 0.25);
      playMidiSequence([64, 64], 0.42, 0.5, [0.25, 0.85]);
      // Three master buses, then three layered oscillators per note.
      assert.ok(envelopes[3]![0]! < envelopes[6]![0]!, "Second note must have the larger envelope");
      assert.ok(oscillators.some((o) => o.startAt > 0));
      stopTones();
      assert.ok(
        oscillators.every((o) => o.stops.at(-1) === undefined),
        "All queued tones should stop immediately",
      );
      const stopped = oscillators.map((o) => o.stops.length);
      stopTones();
      assert.deepEqual(
        oscillators.map((o) => o.stops.length),
        stopped,
        "Stopping is idempotent",
      );
    } finally {
      if (original) Object.defineProperty(globalThis, "window", original);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });
});

describe("music theory helpers", () => {
  it("places sharps on their natural note's staff step", () => {
    for (const natural of [60, 62, 65, 67, 69]) {
      assert.equal(staffStepsFromC4(natural + 1), staffStepsFromC4(natural));
    }
  });
  it("writes key signatures in the conventional order", () => {
    const d = KEYS.find((k) => k.name === "D Major")!;
    assert.deepEqual(keySignatureAccidentals(d), ["F#", "C#"]);
    const eb = KEYS.find((k) => k.name === "Eb Major")!;
    assert.deepEqual(keySignatureAccidentals(eb), ["Bb", "Eb", "Ab"]);
    assert.deepEqual(keySignatureAccidentals(KEYS[0]!), []);
  });

  it("finds the full closely related family Level 7 teaches", () => {
    // The lesson's own enumeration from C major, in the lesson's order.
    assert.deepEqual(closelyRelatedKeys("C"), [
      "G major",
      "F major",
      "A minor",
      "E minor",
      "D minor",
    ]);
    // Flat side: F's family spans Bb major down to G minor.
    assert.deepEqual(closelyRelatedKeys("F").sort(), [
      "A minor",
      "Bb major",
      "C major",
      "D minor",
      "G minor",
    ]);
    // Sharp side: spellings come from the key table (C#, G#, F# minors).
    assert.deepEqual(closelyRelatedKeys("E"), [
      "B major",
      "A major",
      "C# minor",
      "G# minor",
      "F# minor",
    ]);
  });

  it("gives every major key five distinct close relatives, itself excluded", () => {
    for (const k of KEYS) {
      const family = closelyRelatedKeys(k.tonic);
      assert.equal(family.length, 5, k.name);
      assert.equal(new Set(family).size, 5, k.name);
      assert.ok(!family.includes(`${k.tonic} major`), k.name);
    }
  });

  it("places every relative minor inside its major's family", () => {
    // The minor side of the family: a minor key is always closely related
    // to its relative major, so minor tonics are covered through them.
    for (const k of KEYS) {
      const minorName = k.relative.replace(/ Minor$/, " minor");
      assert.ok(
        closelyRelatedKeys(k.tonic).includes(minorName),
        `${minorName} missing from ${k.name}'s family`,
      );
    }
  });

  it("keeps distant keys out of the family", () => {
    // The lesson's own check question: E major is NOT closely related to C.
    assert.ok(!closelyRelatedKeys("C").includes("E major"));
    // The parallel minor sits three flats away — outside the family too.
    assert.ok(!closelyRelatedKeys("C").includes("C minor"));
  });

  it("builds diatonic triads with the right qualities in C major", () => {
    assert.deepEqual(diatonicTriad(60, 0), [60, 64, 67]); // I major
    assert.deepEqual(diatonicTriad(60, 1), [62, 65, 69]); // ii minor
    assert.deepEqual(diatonicTriad(60, 4), [67, 71, 74]); // V major
    assert.deepEqual(diatonicTriad(60, 6), [71, 74, 77]); // vii° diminished
  });

  it("keeps voiced chords within a fifth of the centre", () => {
    for (const midi of voiceNear([67, 71, 74], 65)) {
      assert.ok(Math.abs(midi - 65) <= 7, `${midi} too far from centre`);
    }
  });

  it("places bass-clef notes on the same lines as treble once offset", () => {
    // G2 is the bottom line of the bass staff, E4 the bottom line of treble.
    assert.equal(staffStepsFromC4(43) + BASS_CLEF_STEP_OFFSET, staffStepsFromC4(64));
    // F3 (Bass F) is the fourth line: same as D5 on the treble staff.
    assert.equal(staffStepsFromC4(53) + BASS_CLEF_STEP_OFFSET, staffStepsFromC4(74));
  });
});

describe("exercise generators", () => {
  it("always includes the correct answer among the options", () => {
    const makers = [
      () => sensoryExercise(),
      () => intervalExercise(),
      () => intervalExerciseForGrade(3),
      () => intervalExerciseForGrade(8),
      () => triadExercise(4),
      () => triadExercise(6),
      () => rhythmExercise(2),
      () => rhythmExercise(8),
      () => keySignatureExercise(4),
      () => scaleExercise(3),
      () => scaleExercise(6),
      () => romanNumeralExercise(5),
      () => romanNumeralExercise(8),
      () => cadenceExercise(),
      () => relatedKeyExercise(),
    ];
    for (const make of makers) {
      repeat(40, () => {
        const ex = make();
        assert.ok(ex.options.includes(ex.correctAnswer), `${ex.type}: ${ex.correctAnswer} missing`);
        assert.equal(new Set(ex.options).size, ex.options.length, `${ex.type}: duplicate options`);
        assert.ok(ex.options.length >= 2 && ex.options.length <= 4);
        assert.ok(ex.explain && ex.explain.length > 10, `${ex.type}: no explanation`);
      });
    }
  });

  it("plays the complete scale while testing an inner degree, with the written key spelling", () => {
    for (const grade of [3, 4]) {
      repeat(60, () => {
        const ex = scaleExercise(grade);
        const key = KEYS.find((k) => k.tonic === ex.metadata?.tonic)!;
        const degree = Number(ex.metadata?.degree);
        assert.ok(degree >= 1 && degree <= 6);
        assert.equal(ex.notes[0], TONIC_MIDI[key.tonic]);
        assert.equal(ex.notes.length, 8);
        const pcs = "C D EF G A B";
        const pc =
          pcs.indexOf(ex.correctAnswer[0]!) +
          (ex.correctAnswer.endsWith("#") ? 1 : ex.correctAnswer.endsWith("b") ? -1 : 0);
        assert.equal(ex.notes[degree]! % 12, pc);
        assert.ok(ex.options.every((option) => option[0] === ex.correctAnswer[0]));
        assert.ok(!ex.options.includes(key.name));
        assert.ok(!ex.prompt.includes("starting note"));
      });
    }
    const bb = scaleExercise(3, () => 0.65);
    assert.match(bb.prompt, /Bb major/);
    assert.ok(!bb.explain?.includes("A#"));
  });

  it("asks about the same scale degree in another key after a miss", () => {
    const retry = scaleExercise(7, () => 0, { tonic: "C", degree: 3 });
    assert.equal(retry.metadata?.degree, 3);
    assert.notEqual(retry.metadata?.tonic, "C");
    assert.equal(retry.correctAnswer, "C");
  });
  it("uses the one-flat signature and correct written neighbours at the enharmonic seam", () => {
    const oneFlat = keySignatureExercise(4, () => 0.99);
    assert.equal(oneFlat.correctAnswer, "F Major");
    assert.match(oneFlat.explain!, /B♭.*F major and D minor/);
    assert.deepEqual(closelyRelatedKeys("F#"), [
      "C# major",
      "B major",
      "D# minor",
      "A# minor",
      "G# minor",
    ]);
    assert.deepEqual(closelyRelatedKeys("Db"), [
      "Ab major",
      "Gb major",
      "Bb minor",
      "F minor",
      "Eb minor",
    ]);
  });

  it("plays the interval it names, in the direction it says", () => {
    repeat(60, () => {
      const ex = intervalExerciseForGrade(9);
      const [a, b] = ex.notes as [number, number];
      const semis = ex.metadata?.semitones as number;
      assert.equal(Math.abs(b - a), semis);
      if (ex.metadata?.direction === "descending") assert.ok(a > b);
      if (ex.metadata?.direction === "ascending") assert.ok(a < b);
    });
  });

  it("restricts early interval drills to the beginner set", () => {
    repeat(40, () => {
      const semis = intervalExerciseForGrade(2).metadata?.semitones as number;
      assert.ok([2, 4, 5, 7, 12].includes(semis));
    });
  });

  it("builds cadences from the degrees it names", () => {
    repeat(20, () => {
      const ex = cadenceExercise();
      const cadence = CADENCES.find((c) => c.name === ex.correctAnswer)!;
      const chords = ex.metadata?.chords as number[][];
      // I for orientation, then the two cadence chords.
      assert.equal(chords.length, 3);
      const last = [...new Set(chords[2]!.map((m) => m % 12))].sort();
      assert.equal(chords[1]![0]! % 12, diatonicTriad(60, cadence.degrees[0])[0]! % 12);
      assert.equal(chords[2]![0]! % 12, diatonicTriad(60, cadence.degrees[1])[0]! % 12);
      if (cadence.name === "Perfect (V–I)") assert.equal(chords[2]!.at(-1), 72);
      if (cadence.name === "Deceptive (V–vi)")
        assert.deepEqual([chords[1]![0], chords[2]![0]], [55, 57]);
      const expected = diatonicTriad(60, cadence.degrees[1])
        .map((m) => m % 12)
        .sort();
      assert.deepEqual(last, expected);
    });
  });

  it("keeps triads to major and minor until grade 5", () => {
    repeat(40, () => assert.ok(["Major", "Minor"].includes(triadExercise(4).correctAnswer)));
  });

  it("grows the rhythm pool with grade", () => {
    assert.ok(rhythmPatternsForGrade(2).every((r) => r.meter === "4/4"));
    assert.ok(rhythmPatternsForGrade(8).some((r) => r.meter === "3/4"));
    assert.ok(rhythmPatternsForGrade(8).length > rhythmPatternsForGrade(2).length);
  });

  it("names a key's real neighbour", () => {
    repeat(20, () => {
      const ex = relatedKeyExercise();
      const home = ex.metadata?.tonic as string;
      assert.ok(closelyRelatedKeys(home).includes(ex.correctAnswer));
    });
  });

  it("drills the whole family, relative minors included", () => {
    const seenForC = new Set<string>();
    let sawMinorAnswer = false;
    repeat(2000, () => {
      const ex = relatedKeyExercise();
      const home = ex.metadata?.tonic as string;
      const family = closelyRelatedKeys(home);
      assert.ok(
        family.includes(ex.correctAnswer),
        `${ex.correctAnswer} is not closely related to ${home}`,
      );
      // Distractors are never family members and never the home key itself.
      for (const opt of ex.options) {
        assert.ok(
          opt === ex.correctAnswer || (!family.includes(opt) && opt !== `${home} major`),
          `${opt} should not be a distractor for ${home}`,
        );
      }
      if (ex.correctAnswer.endsWith(" minor")) sawMinorAnswer = true;
      if (home === "C") seenForC.add(ex.correctAnswer);
    });
    // Minor keys really do come up as answers now…
    assert.ok(sawMinorAnswer);
    // …and for C major every one of the five taught relatives gets drilled.
    assert.deepEqual([...seenForC].sort(), closelyRelatedKeys("C").sort());
  });
});

describe("rhythm tap scoring", () => {
  const beats = [1, 1, 1, 1];
  it("scores a perfect performance", () => {
    const s = scoreTaps(beats, onsetsMs(beats));
    assert.equal(s.hits, 4);
    assert.ok(s.passed);
    assert.equal(s.meanErrorMs, 0);
  });
  it("tolerates small timing errors and reports them", () => {
    const s = scoreTaps(
      beats,
      onsetsMs(beats).map((t, i) => t + (i % 2 ? 60 : -60)),
    );
    assert.equal(s.hits, 4);
    assert.ok(s.passed);
    assert.ok(Math.abs(s.meanErrorMs - 60) < 1e-6);
  });
  it("fails when the pulse is too fast", () => {
    const s = scoreTaps(beats, onsetsMs(beats, 400));
    assert.ok(!s.passed);
  });
  it("penalises extra taps", () => {
    const s = scoreTaps(beats, [...onsetsMs(beats), 100, 200, 300]);
    assert.equal(s.hits, 1);
    assert.ok(!s.passed);
  });
  it("passes three of four", () => {
    const s = scoreTaps(beats, onsetsMs(beats).slice(0, 3));
    assert.equal(s.hits, 3);
    assert.ok(s.passed);
  });
  it("handles dotted rhythms", () => {
    const dotted = [1.5, 0.5, 1.5, 0.5];
    assert.ok(scoreTaps(dotted, onsetsMs(dotted)).passed);
  });
});

describe("recurring house repertoire", () => {
  it("reuses original material across chapters without dangling lesson references", () => {
    const names = Object.values(REPERTOIRE).map((moment) => moment.name);
    assert.ok(new Set(names).size >= 3);
    for (const [id, moment] of Object.entries(REPERTOIRE)) {
      assert.ok(unitById(id), id);
      assert.ok(moment.note.length > 80, `${id}: repertoire note`);
      const notes = moment.example.notes.flat();
      assert.ok(notes.length > 0, id);
      assert.ok(
        notes.every((n) => Number.isInteger(n) && n >= 0 && n <= 127),
        id,
      );
    }
    const lanternLevels = Object.keys(REPERTOIRE)
      .filter((id) => REPERTOIRE[id]!.name === "Lantern Call")
      .map((id) => unitById(id)!.level);
    const homewardLevels = Object.keys(REPERTOIRE)
      .filter((id) => REPERTOIRE[id]!.name === "Homeward Loop")
      .map((id) => unitById(id)!.level);
    assert.ok(new Set(lanternLevels).size >= 4, "Lantern Call should mature across the course");
    assert.ok(new Set(homewardLevels).size >= 4, "Homeward Loop should mature across the course");
    assert.ok(names.filter((name) => name === "Crossing Lines").length >= 3);
  });
});

describe("curriculum", () => {
  it("has a lesson, drill and threshold for every level", () => {
    for (const level of CURRICULUM) {
      const lesson = lessonFor(level.level);
      assert.equal(lesson.level, level.level);
      assert.ok(lesson.sections.length >= 2);
      assert.equal(lesson.check.length, 3);
      for (const q of lesson.check) {
        assert.ok(q.options.includes(q.answer), `${level.level}: ${q.prompt}`);
      }
      assert.ok(level.topics.length > 0);
      assert.ok(level.title.length > 8, `${level.level}: chapter title`);
      assert.ok(level.subtitle.length > 12, `${level.level}: chapter subtitle`);
      assert.ok(level.chapterIntro.length > 120, `${level.level}: chapter intro`);
      if (level.level < CURRICULUM.length - 1) {
        assert.ok(GRADE_THRESHOLDS[level.level]);
        assert.ok(level.nextBridge && level.nextBridge.length > 100, `${level.level}: next bridge`);
      } else {
        assert.equal(level.nextBridge, undefined);
      }
    }
    assert.equal(LESSONS.length, CURRICULUM.length);
  });

  it("gates grade progress on each level's own topics", () => {
    assert.ok(topicCountsForGrade("sensory", 0));
    assert.ok(topicCountsForGrade("note-reading-c4-b4", 1));
    assert.ok(!topicCountsForGrade("note-reading-c4-b4", 2));
    assert.ok(topicCountsForGrade("rhythm", 2));
    assert.ok(topicCountsForGrade("harmony", 5));
    assert.ok(topicCountsForGrade("duel", 9));
  });

  it("unlocks studies in curriculum order", () => {
    assert.ok(!isStudyUnlocked("/rhythm", 1));
    assert.ok(isStudyUnlocked("/rhythm", 2));
    assert.ok(!isStudyUnlocked("/cadence", 4));
    assert.ok(isStudyUnlocked("/cadence", 5));
    assert.deepEqual(
      studiesFor(4).map((s) => s.to),
      ["/sensory", "/rhythm", "/scale", "/circle", "/interval", "/triad"],
    );
  });

  it("adds landmarks and the bass staff to the reading pool", () => {
    assert.deepEqual(
      buildNotePool(0).map((n) => n.midi),
      [60, 64, 67],
    );
    assert.ok(
      buildNotePool(1).some((n) => n.midi === 53),
      "Bass F at level 1",
    );
    assert.ok(buildNotePool(3).filter((n) => n.midi < 60).length >= 4);
  });
});

describe("grade trial in the store", () => {
  const reset = () => useGameStore.getState().resetProgress();

  it("advances from level 0 after ten good listening answers", () => {
    reset();
    let leveled = false;
    for (let i = 0; i < 10; i++) {
      const out = useGameStore.getState().recordPractice({
        midi: 60,
        correct: true,
        responseMs: 500,
        topicId: "sensory",
        trackHeat: false,
      });
      leveled ||= out.leveledUp;
    }
    assert.ok(leveled);
    assert.equal(useGameStore.getState().gradeLevel, 1);
    assert.deepEqual(useGameStore.getState().recentAtGrade, []);
  });

  it("ignores answers on topics outside the current level", () => {
    reset();
    for (let i = 0; i < 30; i++) {
      useGameStore.getState().recordPractice({
        midi: 60,
        correct: true,
        responseMs: 500,
        topicId: "intervals",
        trackHeat: false,
      });
    }
    assert.equal(useGameStore.getState().gradeLevel, 0);
    assert.equal(gradeProgress(useGameStore.getState()).answered, 0);
  });

  it("judges a rolling window so a rough start is recoverable", () => {
    reset();
    const answer = (correct: boolean) =>
      useGameStore.getState().recordPractice({
        midi: 60,
        correct,
        responseMs: 500,
        topicId: "sensory",
        trackHeat: false,
      });
    for (let i = 0; i < 6; i++) answer(false);
    for (let i = 0; i < 9; i++) answer(true);
    // Window of 10: 1 wrong + 9 right = 90% ≥ 80%.
    assert.equal(useGameStore.getState().gradeLevel, 1);
  });

  it("checks grade-one note coverage and keeps rhythm naming separate from performance", () => {
    reset();
    useGameStore.setState({ gradeLevel: 1 });
    const read = (midi: number) =>
      useGameStore.getState().recordPractice({
        topicId: "note-reading-c4-b4",
        midi,
        correct: true,
        responseMs: 500,
      });
    for (let i = 0; i < 20; i++) read(60);
    assert.equal(useGameStore.getState().gradeLevel, 1);
    read(62);
    read(65);
    read(69);
    assert.equal(useGameStore.getState().gradeLevel, 1);
    read(53);
    assert.equal(useGameStore.getState().gradeLevel, 2);
    for (let i = 0; i < 23; i++) {
      assert.equal(useGameStore.getState().gradeLevel, 2);
      useGameStore.getState().recordPractice({
        topicId: "rhythm",
        evidence: i < 20 ? "rhythm-naming" : "rhythm-tapping",
        correct: true,
        responseMs: 500,
        midi: 60,
      });
    }
    assert.equal(useGameStore.getState().gradeLevel, 3);
  });

  it("counts duel moves toward the counterpoint grades", () => {
    reset();
    useGameStore.setState({ gradeLevel: 9, recentAtGrade: [] });
    let out = { leveledUp: false, newGrade: 9 };
    for (let i = 0; i < 40; i++) out = useGameStore.getState().recordDuel(true, 10);
    assert.ok(out.leveledUp);
    assert.equal(useGameStore.getState().gradeLevel, 10);
    assert.ok(gradeProgress(useGameStore.getState()).maxed);
  });

  it("does not colour the heatmap from theory quizzes", () => {
    reset();
    useGameStore.getState().recordPractice({
      midi: 64,
      correct: true,
      responseMs: 500,
      topicId: "intervals",
      trackHeat: false,
    });
    assert.equal(useGameStore.getState().heatmap[64], undefined);
    useGameStore.getState().recordPractice({
      midi: 64,
      correct: true,
      responseMs: 500,
      topicId: "note-reading-c4-b4",
    });
    assert.equal(useGameStore.getState().heatmap[64]?.attempts, 1);
  });
});

// Regressions for saved review history and first-attempt practice scoring.
describe("personal note review", () => {
  it("adds a fresh mistake and clears it after consistent independent success", () => {
    let history = recordNoteAttempt(undefined, false);
    assert.deepEqual(weakNotesFor({ 60: history }), [60]);
    for (let i = 0; i < 3; i++) history = recordNoteAttempt(history, true);
    assert.deepEqual(weakNotesFor({ 60: history }), [60]);
    history = recordNoteAttempt(history, true);
    assert.deepEqual(weakNotesFor({ 60: history }), []);
    for (let i = 0; i < 20; i++) history = recordNoteAttempt(history, true);
    assert.equal(history.recentCorrect?.length, 10);
    assert.equal(history.attempts, 25);
    assert.equal(history.correct, 24);
  });

  it("uses existing heatmap saves and rebuilds weak notes on hydration", () => {
    useGameStore.getState().resetProgress();
    useGameStore.setState({
      heatmap: JSON.parse(
        JSON.stringify({ 60: { attempts: 5, correct: 2 }, 64: { attempts: 10, correct: 9 } }),
      ),
      weakNotesMidi: [99],
    });
    useGameStore.getState().hydrateDay();
    assert.deepEqual(useGameStore.getState().weakNotesMidi, [60]);
    assert.equal(useGameStore.getState().heatmap[60]?.attempts, 5);
  });

  it("persists per-note recent results while excluding study answers", () => {
    useGameStore.getState().resetProgress();
    const state = useGameStore.getState();
    state.recordPractice({
      midi: 60,
      correct: false,
      responseMs: 300,
      topicId: "note-reading-c4-b4",
    });
    state.recordPractice({ midi: 60, correct: true, responseMs: 300, topicId: "intervals" });
    const saved = JSON.parse(JSON.stringify(useGameStore.getState().heatmap));
    assert.deepEqual(saved[60], { attempts: 1, correct: 0, recentCorrect: [false] });
    assert.deepEqual(weakNotesFor(saved), [60]);
    state.resetProgress();
    assert.deepEqual(useGameStore.getState().heatmap, {});
    assert.deepEqual(useGameStore.getState().weakNotesMidi, []);
  });

  it("separates due, new, and future notes and limits review to the unlocked pool", () => {
    const now = new Date("2026-09-05T12:00:00Z");
    const reviewed = (midi: number, next: string, repetitions = 1): SRItem => ({
      ...newSRItem(`note_${midi}`, "note-reading", 0),
      repetitions,
      lastReviewedAt: "2026-09-04T12:00:00Z",
      nextReviewAt: next,
    });
    const items = {
      note_60: reviewed(60, now.toISOString(), 0), // A failed review is due, not new.
      note_64: reviewed(64, "2026-09-06T12:00:00Z"),
      note_67: newSRItem("note_67", "note-reading", 0),
      note_53: reviewed(53, "2026-09-01T12:00:00Z"),
    };
    const plan = noteReviewPlan(
      0,
      { 60: recordNoteAttempt(undefined, false), 53: recordNoteAttempt(undefined, false) },
      items,
      now,
    );
    assert.deepEqual(plan.due, [60]);
    assert.deepEqual(plan.unseen, [67]);
    assert.deepEqual(plan.weak, [60]);
    assert.deepEqual(
      noteReviewPlan(
        0,
        {},
        { note_60: items.note_64, note_64: items.note_64, note_67: items.note_64 },
        now,
      ).due,
      [],
    );
  });
});

describe("practice corrections", () => {
  function focusedEngine(item = newSRItem("note_60", "note-reading", 1)) {
    const engine = new PracticeQuestionEngine();
    engine.notePool = buildNotePool(1);
    engine.rebuildQueue([item], true);
    assert.ok(engine.generateQuestion());
    return engine;
  }

  it("keeps real distractors when only one weak note is targeted", () => {
    const engine = focusedEngine();
    assert.equal(engine.targetNote?.midi, 60);
    assert.equal(engine.answerOptions.length, 4);
    assert.equal(new Set(engine.answerOptions.map((n) => n.midi)).size, 4);
  });

  it("keeps mistake penalties and treats retries as assisted", () => {
    const engine = focusedEngine({
      ...newSRItem("note_60", "note-reading", 1),
      repetitions: 4,
      intervalDays: 30,
    });
    const options = engine.answerOptions;
    const missed = engine.recordAnswer({ midi: 64 });
    assert.equal(missed.firstAttempt, true);
    assert.equal(missed.updatedSRItem?.repetitions, 0);
    assert.equal(missed.updatedSRItem?.easeFactor, 2.3);
    assert.ok(engine.generateQuestion());
    assert.equal(engine.questionHadError, true);
    assert.deepEqual(engine.answerOptions, options);
    const repeatedMiss = engine.recordAnswer({ midi: 64 });
    assert.equal(repeatedMiss.firstAttempt, false);
    assert.equal(repeatedMiss.updatedSRItem?.easeFactor, 2.3);
    engine.generateQuestion();
    const correction = engine.recordAnswer({ midi: 60 });
    assert.equal(correction.isCorrect, true);
    assert.equal(correction.firstAttempt, false);
    assert.equal(correction.updatedSRItem?.intervalDays, 1);
    assert.equal(correction.updatedSRItem?.repetitions, 1);
    assert.ok((correction.updatedSRItem?.easeFactor ?? 3) < 2.3);
    assert.equal(engine.isQueueExhausted, true);
    assert.equal(engine.generateQuestion(), false);
    assert.equal(engine.recordAnswer({ midi: 60 }).updatedSRItem, null);
  });

  it("counts a new independent attempt without extending an early review", () => {
    const engine = focusedEngine();
    engine.recordAnswer({ midi: 64 });
    engine.generateQuestion();
    const corrected = engine.recordAnswer({ midi: 60 }).updatedSRItem!;
    engine.rebuildQueue([corrected], true);
    engine.generateQuestion();
    assert.equal(engine.questionHadError, false);
    const fresh = engine.recordAnswer({ midi: 60 });
    assert.equal(fresh.firstAttempt, true);
    assert.deepEqual(fresh.updatedSRItem, corrected);
  });

  it("does not generate a question for an empty review list", () => {
    const engine = new PracticeQuestionEngine();
    engine.notePool = buildNotePool(0);
    engine.rebuildQueue([], true);
    assert.equal(engine.generateQuestion(), false);
  });
});
