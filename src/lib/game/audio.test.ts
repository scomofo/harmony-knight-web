import { it } from "node:test";
import assert from "node:assert/strict";
import { lessonFor } from "./lessons.ts";
import { examplePlan } from "./teaching-playback.ts";
import { unitById } from "./course.ts";

it("separates the pitch comparison, cancels scheduled audio, and holds a suspension's prepared note", async () => {
  const gainPoints: number[][] = [];
  const param = () => ({
    value: 0,
    setValueAtTime(value: number, when: number) {
      gainPoints.push([value, when]);
    },
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
  });
  const node = () => ({ connect() {}, disconnect() {} });
  const oscillators: {
    startAt: number;
    stops: number[];
    frequency: { value: number };
    type: string;
  }[] = [];
  class AudioContextStub extends EventTarget {
    currentTime = 10;
    state = "running";
    destination = node();
    createGain() {
      return { ...node(), gain: param() };
    }
    createBiquadFilter() {
      return { ...node(), frequency: param(), Q: param(), type: "lowpass" };
    }
    createOscillator() {
      const osc = {
        ...node(),
        frequency: param(),
        detune: param(),
        type: "sine",
        startAt: -1,
        stops: [] as number[],
        start(when: number) {
          this.startAt = when;
        },
        stop(when = 0) {
          this.stops.push(when);
        },
        onended: null,
      };
      oscillators.push(osc);
      return osc;
    }
  }
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { AudioContext: AudioContextStub, addEventListener() {} },
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: { addEventListener() {} },
  });
  try {
    const {
      playMidiSequence,
      playTeachingPlan,
      playRhythmPattern,
      playClick,
      playOnsetGrid,
      playVoicePhrase,
      unlockAudio,
      setMasterGain,
      stopTones,
    } = await import("./audio.ts");
    const pitch = lessonFor(0).sections[0]!.example!;
    playMidiSequence(
      pitch.notes as number[],
      pitch.sequence?.gap,
      pitch.sequence?.duration,
      pitch.volumes,
    );
    const fundamentals = oscillators.filter((osc) => osc.type === "triangle");
    assert.equal(fundamentals.length, 2, "both pitches are scheduled");
    assert.ok(Math.abs(fundamentals[0]!.frequency.value - 261.625565) < 0.001);
    assert.ok(Math.abs(fundamentals[1]!.frequency.value - 523.251131) < 0.001);
    assert.ok(
      fundamentals[1]!.startAt - fundamentals[0]!.stops[0]! >= 0.25,
      "the lower note ends with a clear silent gap before the higher note",
    );
    stopTones();
    assert.ok(oscillators.every((osc) => osc.stops.at(-1) === 0));
    oscillators.length = 0;

    const slowed = playTeachingPlan(
      {
        events: [
          { at: 0, duration: 0.75, notes: [60] },
          { at: 1.05, duration: 0.75, notes: [72] },
        ],
        steps: [],
        duration: 1.83,
      },
      0.5,
    );
    const slowNotes = oscillators.filter((osc) => osc.type === "triangle");
    assert.ok(
      Math.abs(slowNotes[1]!.startAt - slowNotes[0]!.startAt - 2.1) < 0.001,
      "half speed doubles spacing without shifting pitch",
    );
    assert.ok(Math.abs(slowNotes[0]!.frequency.value - 261.625565) < 0.001);
    slowed.stop();
    assert.ok(
      oscillators.every((osc) => osc.stops.at(-1) === 0),
      "the teaching player cancels future notes",
    );
    oscillators.length = 0;

    playRhythmPattern([1, 1, 1]);
    playClick(true);
    assert.ok(oscillators.some((osc) => osc.startAt > 10));
    stopTones();
    assert.ok(
      oscillators.every((osc) => osc.stops.at(-1) === 0),
      "including square-wave clicks scheduled in the future",
    );
    const calls = oscillators.map((osc) => osc.stops.length);
    stopTones();
    assert.deepEqual(
      oscillators.map((osc) => osc.stops.length),
      calls,
      "Stop is idempotent",
    );

    oscillators.length = 0;
    playOnsetGrid(
      [
        [0, 2, 4],
        [0, 3],
      ],
      6,
      1 / 3,
    );
    assert.equal(oscillators.length, 15, "five attacks, with three harmonics each");
    stopTones();
    assert.ok(oscillators.every((osc) => osc.stops.at(-1) === 0));

    oscillators.length = 0;
    playVoicePhrase([53, 55, 55], [60, 60, 59], 0.75, true);
    const prepared = oscillators.filter(
      (osc) => osc.type === "triangle" && Math.abs(osc.frequency.value - 261.625565) < 0.001,
    );
    assert.equal(prepared.length, 1, "the upper C is not rearticulated over the bass change");
    assert.equal(prepared[0]!.startAt, 10);
    assert.ok(prepared[0]!.stops[0]! > 11.4, "the preparation lasts through the suspension");
    stopTones();

    const ctx = unlockAudio().ctx as unknown as AudioContextStub;
    const tied = examplePlan(unitById("9-suspensions")!.example!);
    gainPoints.length = 0;
    playTeachingPlan(tied);
    assert.ok(
      gainPoints.some(
        ([value, when]) => Math.abs(value! - 0.16 * 0.8 * 0.55) < 1e-6 && when! > 11.6,
      ),
      "the upper note's fundamental stays audible across the bass change",
    );

    const play = () => playTeachingPlan(examplePlan(pitch));
    const complete = play();
    assert.equal(complete.canConfirm(), false, "still playing");
    ctx.currentTime += 2;
    assert.equal(complete.canConfirm(), true, "clock reached the end");
    complete.stop();
    assert.equal(complete.canConfirm(), false);

    const cancelled = play();
    stopTones();
    ctx.currentTime += 2;
    assert.equal(cancelled.canConfirm(), false, "a global stop invalidates the pending playback");
    const interrupted = play();
    ctx.state = "suspended";
    ctx.dispatchEvent(new Event("statechange"));
    ctx.currentTime += 2;
    assert.equal(interrupted.canConfirm(), false);
    ctx.state = "running";
    assert.equal(interrupted.canConfirm(), false, "resume does not credit an interrupted clip");
    const quiet = play();
    setMasterGain(0);
    const muted = play();
    setMasterGain(0.8);
    ctx.currentTime += 2;
    assert.equal(quiet.canConfirm(), false);
    assert.equal(muted.canConfirm(), false);
    const recovered = play();
    ctx.currentTime += 2;
    assert.equal(recovered.canConfirm(), true, "a fresh uninterrupted replay counts");
    stopTones();
  } finally {
    Reflect.deleteProperty(globalThis, "window");
    Reflect.deleteProperty(globalThis, "document");
  }
});
