import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { BookOpen, Volume2 } from "lucide-react";
import { playClick, playHit, playLevelUp, playRhythmPattern, stopTones } from "@/lib/game/audio";
import { rhythmExercise, RHYTHMS, type Exercise } from "@/lib/game/exercises";
import { sessionRng, todayKey } from "@/lib/game/study-session";
import {
  BEAT_MS,
  RHYTHM_BPM,
  TAP_TOLERANCE,
  noteValueName,
  scoreTaps,
  type TapScore,
} from "@/lib/game/rhythm";
import { gradeProgress, useGameStore } from "@/lib/game/store";
import { Button } from "@/components/ui/button";
import { GameShell } from "./shell";
import { SessionSummary } from "./session-summary";
import { cn } from "@/lib/utils";
import { ignoreGameKey } from "@/lib/game/input";

const BPM = RHYTHM_BPM;
const GOAL = 10;
const emptySession = {
  total: 0,
  correct: 0,
  points: 0,
  names: 0,
  namesCorrect: 0,
  taps: 0,
  tapsCorrect: 0,
};

type TapPhase = "idle" | "countin" | "tapping" | "scored";

export function RhythmScreen() {
  const store = useGameStore();
  const grade = store.gradeLevel;
  const unranked = grade < 2;
  // Seeded session stream (day + "rhythm" + session index): the day's
  // first rhythm session is reproducible; each restart deals a fresh one.
  const dayRef = useRef(todayKey());
  const sessionIndexRef = useRef(0);
  const streamRef = useRef<(() => number) | null>(null);
  if (streamRef.current === null) streamRef.current = sessionRng("rhythm", 0, dayRef.current);
  const [ex, setEx] = useState<Exercise>(() => rhythmExercise(grade, streamRef.current!));
  const [picked, setPicked] = useState<string | null>(null);
  const [phase, setPhase] = useState<TapPhase>("idle");
  const [count, setCount] = useState(0);
  const [taps, setTaps] = useState<number[]>([]);
  const [tapScore, setTapScore] = useState<TapScore | null>(null);
  const origin = useRef(0);
  const timers = useRef<number[]>([]);
  const [session, setSession] = useState(emptySession);
  const [showPattern, setShowPattern] = useState(false);
  const silent = store.settings.muted || store.settings.masterVolume <= 0;
  const [barNumber, setBarNumber] = useState(1);
  const [summary, setSummary] = useState(false);
  const [leveled, setLeveled] = useState<number | null>(null);
  const beats = (ex.metadata?.beats as number[] | undefined) ?? [1, 1, 1, 1];
  const meter = (ex.metadata?.meter as string | undefined) ?? "4/4";
  const totalBeats = beats.reduce((a, b) => a + b, 0);
  const progress = gradeProgress(store);

  const [paused, setPaused] = useState(false);
  const closed = useRef(false);
  const pausedRef = useRef(false);
  const phaseRef = useRef<TapPhase>("idle");
  const nameRecorded = useRef(false);
  const tapRecorded = useRef(false);
  const tapsRef = useRef<number[]>([]);
  const askedAt = useRef(Date.now());
  const pausedAt = useRef(0);

  const transition = (next: TapPhase) => {
    phaseRef.current = next;
    setPhase(next);
  };
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    stopTones();
  };
  const cancelTap = () => {
    clearTimers();
    if (phaseRef.current === "countin" || phaseRef.current === "tapping") {
      transition("idle");
      tapsRef.current = [];
      setTaps([]);
    }
  };
  const finish = () => {
    closed.current = true;
    cancelTap();
    setSummary(true);
  };
  const pause = () => {
    if (!pausedRef.current) pausedAt.current = Date.now();
    pausedRef.current = true;
    setPaused(true);
    cancelTap();
  };

  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      clearTimers();
    };
  }, []);
  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === "hidden") pause();
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  });

  const record = (
    correct: boolean,
    responseMs: number,
    evidence: "rhythm-naming" | "rhythm-tapping",
  ) => {
    if (closed.current || pausedRef.current) return;
    if (unranked) store.recordUnrankedPractice();
    const outcome = unranked
      ? { points: 0, leveledUp: false, newGrade: grade }
      : useGameStore.getState().recordPractice({
          midi: 60,
          correct,
          responseMs,
          topicId: "rhythm",
          evidence,
          trackHeat: false,
        });
    if (outcome.leveledUp) {
      playLevelUp();
      setLeveled(outcome.newGrade);
    }
    setSession((s) => ({
      total: s.total + 1,
      correct: s.correct + Number(correct),
      points: s.points + outcome.points,
      names: s.names + Number(evidence === "rhythm-naming"),
      namesCorrect: s.namesCorrect + Number(evidence === "rhythm-naming" && correct),
      taps: s.taps + Number(evidence === "rhythm-tapping"),
      tapsCorrect: s.tapsCorrect + Number(evidence === "rhythm-tapping" && correct),
    }));
  };

  const nextExercise = () => {
    clearTimers();
    nameRecorded.current = false;
    tapRecorded.current = false;
    tapsRef.current = [];
    askedAt.current = Date.now();
    setPicked(null);
    setShowPattern(false);
    setTaps([]);
    setTapScore(null);
    transition("idle");
    setEx(rhythmExercise(useGameStore.getState().gradeLevel, streamRef.current!));
  };

  const choose = (option: string) => {
    if (
      nameRecorded.current ||
      closed.current ||
      pausedRef.current ||
      phaseRef.current === "countin" ||
      phaseRef.current === "tapping"
    )
      return;
    nameRecorded.current = true;
    const correct = option === ex.correctAnswer;
    setPicked(option);
    playHit(correct ? "correct" : "wrong");
    record(correct, Date.now() - askedAt.current, "rhythm-naming");
  };

  const startTapBack = () => {
    if (
      closed.current ||
      pausedRef.current ||
      phaseRef.current === "countin" ||
      phaseRef.current === "tapping"
    )
      return;
    clearTimers();
    tapsRef.current = [];
    setTaps([]);
    setTapScore(null);
    transition("countin");
    const beatsIn = Number.parseInt(meter, 10);
    // Establish the same downbeat for early taps, late taps and the scorer.
    origin.current = performance.now() + beatsIn * BEAT_MS;
    setCount(beatsIn);
    for (let i = 0; i < beatsIn; i++) {
      timers.current.push(
        window.setTimeout(() => {
          if (closed.current || pausedRef.current) return;
          playClick(i === 0);
          setCount(beatsIn - i);
        }, i * BEAT_MS),
      );
    }
    timers.current.push(
      window.setTimeout(() => {
        if (closed.current || pausedRef.current) return;
        transition("tapping");
        setCount(0);
        playClick(true);
        timers.current.push(
          window.setTimeout(
            () => {
              if (closed.current || pausedRef.current || phaseRef.current !== "tapping") return;
              const score = scoreTaps(beats, tapsRef.current);
              setTapScore(score);
              transition("scored");
              playHit(score.passed ? "correct" : "wrong");
              if (!tapRecorded.current) {
                tapRecorded.current = true;
                record(score.passed, performance.now() - origin.current, "rhythm-tapping");
              }
            },
            (totalBeats + 1) * BEAT_MS,
          ),
        );
      }, beatsIn * BEAT_MS),
    );
  };

  const onTap = () => {
    if (closed.current || pausedRef.current) return;
    const offset = performance.now() - origin.current;
    if (
      phaseRef.current !== "tapping" &&
      !(phaseRef.current === "countin" && offset >= -TAP_TOLERANCE * BEAT_MS)
    )
      return;
    playClick(tapsRef.current.length === 0);
    tapsRef.current = [...tapsRef.current, offset];
    setTaps([...tapsRef.current]);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (closed.current || pausedRef.current || ignoreGameKey(e)) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (phaseRef.current === "tapping" || phaseRef.current === "countin") onTap();
        else if (!silent) {
          stopTones();
          playRhythmPattern(beats, BPM);
        }
        return;
      }
      const idx = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(e.code);
      if (idx >= 0 && ex.options[idx] != null) choose(ex.options[idx]!);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const stepDone = picked != null;
  const tapDone = phase === "scored";
  const bothDone = stepDone && tapDone;

  return (
    <GameShell title="Rhythm">
      <div className="flex flex-col gap-5">
        <Button
          variant="secondary"
          disabled={summary}
          onClick={() => {
            if (!paused) pause();
            else {
              pausedRef.current = false;
              setPaused(false);
              askedAt.current += Date.now() - pausedAt.current;
            }
          }}
        >
          {paused ? "Resume" : "Pause"}
        </Button>
        {paused ? (
          <p role="status">
            Paused. An interrupted tap run is not scored. Resume, then start a fresh count-in.
          </p>
        ) : null}
        <p className="text-sm text-[var(--color-muted)] text-pretty">
          Hear or read one bar. Name the rhythm, then tap its attacks after the count-in.{" "}
          <Link
            to="/lesson/$level"
            params={{ level: "2" }}
            className="inline-flex items-center gap-1 text-[var(--color-parchment)] underline-offset-2 hover:underline"
          >
            <BookOpen className="size-3.5" />
            Read the lesson
          </Link>
        </p>

        <div className="flex items-center justify-between text-xs text-[var(--color-muted)]">
          <span className="font-mono tabular-nums">
            {session.correct}/{session.total} first tries · bar {barNumber} · goal {GOAL} answers
          </span>
          {unranked ? (
            <span>Unranked practice</span>
          ) : !progress.maxed ? (
            <span className="font-mono tabular-nums">
              Grade trial {progress.answered}/{progress.needed}
            </span>
          ) : null}
        </div>

        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-ink-2)] p-5">
          <div className="flex items-baseline justify-between">
            <p className="text-xs uppercase tracking-[0.16em] text-[var(--color-muted)]">
              One bar · {meter} · {BPM} bpm
            </p>
            <p className="font-mono text-xs tabular-nums text-[var(--color-subtle)]">
              {totalBeats} beats
            </p>
          </div>
          {silent || showPattern || stepDone || phase !== "idle" ? (
            <div
              className="mt-3 flex h-20 items-end gap-1"
              role="img"
              aria-label={`Rhythm in beats: ${beats.join(" + ")}`}
            >
              {beats.map((b, i) => (
                <div
                  key={i}
                  className="flex flex-col items-center justify-end gap-1"
                  style={{ flexGrow: b, flexBasis: 0 }}
                >
                  <div
                    className={cn(
                      "w-full rounded-sm bg-[var(--color-harmony)]",
                      phase === "scored" && tapScore && "opacity-90",
                    )}
                    style={{ height: `${18 + b * 10}px`, opacity: stepDone ? 0.9 : 0.55 }}
                  />
                  {stepDone ? (
                    <span className="text-[10px] text-[var(--color-subtle)]">
                      {noteValueName(b)}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <Button
              className="mt-3"
              variant="outline"
              disabled={paused || summary}
              onClick={() => setShowPattern(true)}
            >
              Show rhythm diagram
            </Button>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={silent || paused || summary || phase === "countin" || phase === "tapping"}
              onClick={() => {
                stopTones();
                playRhythmPattern(beats, BPM);
              }}
            >
              <Volume2 className="size-4" />
              Hear the bar
            </Button>
            <Button
              variant={stepDone && !tapDone ? "default" : "outline"}
              size="sm"
              disabled={paused || summary || phase === "countin" || phase === "tapping"}
              onClick={startTapBack}
            >
              {tapDone ? "Tap again" : "Tap it back"}
            </Button>
          </div>
        </div>

        {phase === "countin" || phase === "tapping" ? (
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              onTap();
            }}
            onClick={(e) => {
              if (e.detail === 0) onTap();
            }}
            className={cn(
              "flex min-h-32 select-none flex-col items-center justify-center rounded-[var(--radius-xl)] border text-center transition-colors",
              phase === "tapping"
                ? "border-[var(--color-harmony)] bg-[color-mix(in_oklab,var(--color-harmony)_14%,var(--color-ink-3))]"
                : "border-[var(--color-border-strong)] bg-[var(--color-ink-3)]",
            )}
          >
            {phase === "countin" ? (
              <>
                <span className="font-[var(--font-display)] text-4xl tabular-nums">{count}</span>
                <span className="mt-1 text-xs uppercase tracking-[0.14em] text-[var(--color-muted)]">
                  Count-in
                </span>
              </>
            ) : (
              <>
                <span className="font-[var(--font-display)] text-2xl">Tap the pattern</span>
                <span className="mt-1 font-mono text-xs tabular-nums text-[var(--color-muted)]">
                  {taps.length}/{beats.length} · Space works too
                </span>
              </>
            )}
          </button>
        ) : null}

        <p className="text-sm text-[var(--color-muted)]">
          Recognition {session.namesCorrect}/{session.names} · Timing {session.tapsCorrect}/
          {session.taps}. Each counts once per bar. Tap again freely to practise.
          {grade === 2 ? " The trial needs three correct names and three successful tap runs." : ""}
        </p>
        <Button variant="ghost" onClick={stopTones}>
          Stop sound
        </Button>

        {tapScore ? (
          <div
            role="status"
            className={cn(
              "rounded-[var(--radius-md)] border p-3 text-sm",
              tapScore.passed ? "border-[var(--color-harmony)]" : "border-[var(--color-ember)]",
            )}
          >
            <p
              className={
                tapScore.passed ? "text-[var(--color-harmony)]" : "text-[var(--color-ember)]"
              }
            >
              {tapScore.passed ? "In time." : "Not quite in time."} {tapScore.hits}/
              {tapScore.expected} onsets landed
              {tapScore.hits ? ` · ${Math.round(tapScore.meanErrorMs)} ms off on average` : ""}.
            </p>
            <p className="mt-1 text-[var(--color-muted)]">
              {tapScore.passed
                ? "Your body knows this bar. Steady pulse, then subdivide."
                : "Listen once more and count the pulse aloud before you tap."}
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ex.options.map((opt, i) => {
            const pattern = RHYTHMS.find((r) => r.name === opt);
            const state = !stepDone
              ? "idle"
              : opt === ex.correctAnswer
                ? "right"
                : opt === picked
                  ? "wrong"
                  : "idle";
            return (
              <button
                key={opt}
                type="button"
                disabled={
                  stepDone || paused || summary || phase === "countin" || phase === "tapping"
                }
                onClick={() => choose(opt)}
                className={cn(
                  "min-h-14 rounded-[var(--radius-md)] border px-4 py-2 text-left text-sm transition-colors",
                  state === "right" &&
                    "border-[var(--color-harmony)] bg-[color-mix(in_oklab,var(--color-harmony)_18%,transparent)]",
                  state === "wrong" &&
                    "border-[var(--color-ember)] bg-[color-mix(in_oklab,var(--color-ember)_16%,transparent)]",
                  state === "idle" && "border-[var(--color-border)] bg-[var(--color-ink-2)]",
                  stepDone && state === "idle" && "opacity-50",
                )}
              >
                <span className="mr-2 font-mono text-xs text-[var(--color-subtle)]">{i + 1}</span>
                {opt}
                <span className="mt-1 block text-[11px] text-[var(--color-subtle)]">
                  {pattern?.meter} · {pattern?.beats.join(" + ")}
                </span>
              </button>
            );
          })}
        </div>

        {stepDone && ex.explain ? (
          <p className="text-sm text-[var(--color-muted)]">
            {picked === ex.correctAnswer ? "True. " : `It was ${ex.correctAnswer}. `}
            {ex.explain}
          </p>
        ) : null}

        <div className="flex gap-2">
          <Button
            className="flex-1"
            onClick={() => {
              if (session.total >= GOAL) finish();
              else {
                setBarNumber((n) => n + 1);
                nextExercise();
              }
            }}
            disabled={!stepDone || paused || summary || phase === "countin" || phase === "tapping"}
          >
            {session.total >= GOAL
              ? "Finish session"
              : bothDone
                ? "Next bar"
                : stepDone
                  ? "Skip tapping · next bar"
                  : "Name it first"}
          </Button>
          <Button variant="outline" onClick={finish}>
            End
          </Button>
        </div>
      </div>
      {summary ? (
        <SessionSummary
          title="Rhythm complete"
          unranked={unranked}
          correct={session.correct}
          total={session.total}
          points={session.points}
          accuracyLabel="First try"
          details={
            <p>
              Rhythm recognition {session.namesCorrect}/{session.names} ·{" "}
              {session.taps ? `Timing ${session.tapsCorrect}/${session.taps}` : "Timing not tried"}
            </p>
          }
          streak={store.currentStreak}
          leveledUp={leveled != null}
          newGrade={leveled ?? undefined}
          onAgain={() => {
            sessionIndexRef.current += 1;
            streamRef.current = sessionRng("rhythm", sessionIndexRef.current, dayRef.current);
            closed.current = false;
            pausedRef.current = false;
            setPaused(false);
            setSummary(false);
            setLeveled(null);
            setSession(emptySession);
            setBarNumber(1);
            nextExercise();
          }}
        />
      ) : null}
    </GameShell>
  );
}
