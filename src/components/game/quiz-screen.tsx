import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { BookOpen, Volume2 } from "lucide-react";
import {
  playChord,
  playHit,
  playLevelUp,
  playMidi,
  playMidiSequence,
  playProgression,
  playRhythmPattern,
  playTimbre,
  stopTones,
  unlockAudio,
  type Timbre,
} from "@/lib/game/audio";
import { isStudyUnlocked } from "@/lib/game/curriculum";
import type { StudyRoute } from "@/lib/game/mixed-session";
import type { Exercise } from "@/lib/game/exercises";
import { ignoreGameKey } from "@/lib/game/input";
import { RHYTHM_BPM } from "@/lib/game/rhythm";
import { sessionRng, todayKey } from "@/lib/game/study-session";
import { gradeProgress, useGameStore } from "@/lib/game/store";
import { Button } from "@/components/ui/button";
import { GameShell } from "./shell";
import { SessionSummary } from "./session-summary";
import { cn } from "@/lib/utils";

const DEFAULT_QUIZ_GOAL = 12;

/** Play an exercise the way its generator asked for. */
function playExercise(ex: Exercise): number {
  const mode =
    ex.playback ?? (ex.notes.length > 2 ? "chord" : ex.notes.length === 2 ? "sequence" : "single");
  if (mode === "silent") return 0;
  if (mode === "rhythm") {
    const beats = ex.metadata?.beats as number[] | undefined;
    return beats ? playRhythmPattern(beats, RHYTHM_BPM) : 0;
  }
  if (mode === "progression") {
    const chords = ex.metadata?.chords as number[][] | undefined;
    if (chords) playProgression(chords, 0.8, 0.75);
    else playChord(ex.notes);
    return chords ? 0.8 * (chords.length - 1) + 0.75 : 0.9;
  }
  if (mode === "chord") {
    playChord(ex.notes);
    return 0.9;
  }
  if (mode === "sequence") {
    const gap = ex.notes.length > 4 ? 0.24 : 0.65;
    const duration = ex.notes.length > 4 ? 0.22 : 0.45;
    playMidiSequence(ex.notes, gap, duration, ex.metadata?.volumes as number[] | undefined);
    return gap * (ex.notes.length - 1) + duration;
  }
  const first = ex.notes[0];
  if (first == null) return 0;
  const timbre = ex.metadata?.timbre as Timbre | undefined;
  if (timbre) {
    playTimbre(first, timbre, 0.9);
    return 0.9;
  }
  const vol = typeof ex.metadata?.volume === "number" ? ex.metadata.volume : 1;
  playMidi(first, 0.7, vol);
  return 0.7;
}

export function QuizScreen({
  title,
  topicId,
  make,
  studyRoute,
  onRestart,
  intro,
  visual,
  goal = DEFAULT_QUIZ_GOAL,
  lessonLevel,
  onExit,
  seedKey,
  endless = false,
}: {
  title: string;
  /** Fixed topic, or the topic of each exercise (mixed sessions). */
  topicId: string | ((ex: Exercise) => string);
  /** Deal the next exercise, drawing from the session's rng stream. */
  make: (rng: () => number) => Exercise;
  studyRoute?: StudyRoute;
  onRestart?: () => void;
  /** One line of framing above the question. */
  intro?: string;
  /** Optional picture for the question — a key signature, a staff. */
  visual?: (ex: Exercise, revealed: boolean) => ReactNode;
  /** Questions per session. The summary appears when reached. */
  goal?: number;
  /** Curriculum level whose lesson explains this drill. */
  lessonLevel?: number;
  onExit?: () => void;
  /**
   * When set, the session's questions are dealt from a seeded stream —
   * seed = (day, seedKey, session index) — so the day's first session on
   * this screen is reproducible and "Train again" deals a fresh one.
   * Without it, questions deal from Math.random as before.
   */
  seedKey?: string;
  /** No finish line: the session runs until the learner ends it. */
  endless?: boolean;
}) {
  const store = useGameStore();
  const [sessionIndex, setSessionIndex] = useState(0);
  const [guidedCount, setGuidedCount] = useState(0);
  const [unrankedCount, setUnrankedCount] = useState(0);
  const [help, setHelp] = useState(false);
  const [error, setError] = useState(false);
  const [guidedAnswer, setGuidedAnswer] = useState(false);
  const playbackComplete = useRef<(() => boolean) | null>(null);
  const heard = useRef(false);
  const dayRef = useRef(todayKey());
  const streamFor = (index: number) =>
    seedKey ? sessionRng(seedKey, index, dayRef.current) : Math.random;
  const streamRef = useRef<(() => number) | null>(null);
  if (streamRef.current === null) streamRef.current = streamFor(0);
  const [ex, setEx] = useState<Exercise>(() => make(streamRef.current!));
  const [picked, setPicked] = useState<string | null>(null);
  const [session, setSession] = useState({ total: 0, correct: 0, points: 0, streak: 0 });
  const [summary, setSummary] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const pausedAt = useRef(0);
  const answered = useRef(false);
  const closed = useRef(false);
  const [leveled, setLeveled] = useState<number | null>(null);
  const askedAt = useRef(Date.now());
  const progress = gradeProgress(store);

  const unranked = studyRoute
    ? !isStudyUnlocked(studyRoute, store.gradeLevel)
    : Boolean(ex.metadata?.unranked);
  const written = ex.playback === "silent" || Boolean(ex.metadata?.written);
  const silent = store.settings.muted || store.settings.masterVolume <= 0;
  const stopExample = () => {
    if (playbackComplete.current?.()) heard.current = true;
    playbackComplete.current = null;
    stopTones();
  };
  const hear = () => {
    if (closed.current || pausedRef.current || silent || ex.playback === "silent") return;
    stopExample();
    try {
      const { ctx } = unlockAudio();
      const duration = playExercise(ex);
      const end = ctx.currentTime + duration;
      playbackComplete.current = () =>
        duration > 0 && ctx.state === "running" && ctx.currentTime >= end;
      setError(false);
    } catch {
      setError(true);
      stopTones();
    }
  };
  const hearScaleChoice = (choice: string) => {
    stopExample();
    const degree = Number(ex.metadata?.degree);
    const alter = (spelling: string) =>
      spelling.endsWith("b") ? -1 : spelling.endsWith("#") ? 1 : 0;
    const change = alter(choice) - alter(ex.correctAnswer);
    try {
      playMidiSequence(
        ex.notes.map((m, i) => (i === degree ? m + change : m)),
        0.24,
        0.22,
      );
    } catch {
      setError(true);
    }
  };
  const resetEvidence = () => {
    playbackComplete.current = null;
    heard.current = false;
    setHelp(false);
    setGuidedAnswer(false);
    setError(false);
  };

  useEffect(() => {
    askedAt.current = Date.now();
  }, [ex]);
  useEffect(() => {
    if (silent) {
      playbackComplete.current = null;
      heard.current = false;
      stopTones();
    }
  }, [silent]);

  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === "hidden") {
        if (!pausedRef.current) pausedAt.current = Date.now();
        pausedRef.current = true;
        setPaused(true);
        stopExample();
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stopTones();
    };
  }, []);

  const finish = () => {
    closed.current = true;
    stopTones();
    setSummary(true);
  };

  const choose = (option: string) => {
    if (answered.current || closed.current || pausedRef.current) return;
    answered.current = true;
    const correct = option === ex.correctAnswer;
    setPicked(option);
    stopExample();
    const guided = !written && (help || silent || !heard.current);
    setGuidedAnswer(guided);
    if (ex.type === "scale" && ex.metadata?.written) {
      const degree = Number(ex.metadata.degree);
      const tonic = String(ex.metadata.tonic);
      if (!correct) store.recordScaleMiss({ degree, tonic });
      else if (store.journey.scaleMiss?.degree === degree) store.recordScaleMiss(undefined);
    }
    if (guided) setGuidedCount((n) => n + 1);
    if (unranked) {
      store.recordUnrankedPractice();
      setUnrankedCount((n) => n + 1);
    }
    if (!silent && !error) {
      try {
        playHit(correct ? "correct" : "wrong");
      } catch {
        setError(true);
      }
    }
    const outcome = unranked
      ? { points: 0, leveledUp: false, newGrade: store.gradeLevel }
      : store.recordPractice({
          guided,
          evidence: ex.type === "rhythm" ? "rhythm-naming" : undefined,
          midi: ex.notes[0] ?? 60,
          correct,
          responseMs: Date.now() - askedAt.current,
          topicId: typeof topicId === "function" ? topicId(ex) : topicId,
          trackHeat: false,
        });
    if (outcome.leveledUp) {
      playLevelUp();
      setLeveled(outcome.newGrade);
    }
    const next = {
      total: session.total + 1,
      correct: session.correct + (correct ? 1 : 0),
      points: session.points + outcome.points,
      streak: correct ? session.streak + 1 : 0,
    };
    setSession(next);
  };

  const continueQuestion = () => {
    if (!answered.current || closed.current || pausedRef.current) return;
    stopTones();
    if (!endless && session.total >= goal) return finish();
    answered.current = false;
    setPicked(null);
    resetEvidence();
    setEx(make(streamRef.current!));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (closed.current || pausedRef.current || ignoreGameKey(e)) return;
      if (e.code === "Space") {
        e.preventDefault();
        hear();
        return;
      }
      const idx = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(e.code);
      if (idx >= 0 && ex.options[idx] != null) choose(ex.options[idx]!);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const again = () => {
    stopTones();
    closed.current = false;
    answered.current = false;
    pausedRef.current = false;
    setSummary(false);
    setPaused(false);
    setLeveled(null);
    setGuidedCount(0);
    setUnrankedCount(0);
    resetEvidence();
    setSession({ total: 0, correct: 0, points: 0, streak: 0 });
    setPicked(null);
    // A restarted session is the day's next session on this screen:
    // reseed so it deals fresh questions, reproducibly.
    const nextIndex = sessionIndex + 1;
    setSessionIndex(nextIndex);
    streamRef.current = streamFor(nextIndex);
    setEx(make(streamRef.current));
  };

  const revealed = picked != null;
  const wasRight = revealed && picked === ex.correctAnswer;

  return (
    <GameShell title={title}>
      <div className="flex flex-col gap-5">
        {intro ? (
          <p className="text-sm text-[var(--color-muted)] text-pretty">
            {intro}
            {lessonLevel != null ? (
              <>
                {" "}
                <Link
                  to="/lesson/$level"
                  params={{ level: String(lessonLevel) }}
                  className="inline-flex items-center gap-1 text-[var(--color-parchment)] underline-offset-2 hover:underline"
                >
                  <BookOpen className="size-3.5" />
                  Read the lesson
                </Link>
              </>
            ) : null}
          </p>
        ) : null}

        <div className="flex items-center justify-between text-xs text-[var(--color-muted)]">
          <span className="font-mono tabular-nums">
            {session.correct}/{session.total} · question{" "}
            {endless
              ? session.total + (revealed ? 0 : 1)
              : `${Math.min(session.total + (revealed ? 0 : 1), goal)} of ${goal}`}
          </span>
          {unranked ? (
            <span>Unranked practice</span>
          ) : session.streak >= 3 ? (
            <span className="text-[var(--color-ember)]">Streak {session.streak}</span>
          ) : !progress.maxed ? (
            <span className="font-mono tabular-nums">
              Grade trial {progress.answered}/{progress.needed}
            </span>
          ) : null}
        </div>
        <Button
          variant="secondary"
          disabled={summary}
          onClick={() => {
            stopExample();
            if (pausedRef.current) askedAt.current += Date.now() - pausedAt.current;
            else pausedAt.current = Date.now();
            pausedRef.current = !pausedRef.current;
            setPaused(pausedRef.current);
          }}
        >
          {paused ? "Resume" : "Pause"}
        </Button>
        {paused ? (
          <p role="status">Paused. Your question and feedback are saved for this session.</p>
        ) : null}
        {endless ? null : (
          <div className="h-1 overflow-hidden rounded-full bg-[var(--color-ink-3)]">
            <div
              className="h-full rounded-full bg-[var(--color-harmony)] transition-[width] duration-[var(--motion-fast)]"
              style={{ width: `${(session.total / goal) * 100}%` }}
            />
          </div>
        )}

        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-ink-2)] p-6">
          <p className="text-xs uppercase tracking-[0.16em] text-[var(--color-muted)]">
            {written ? "Read" : "Listen"}
          </p>
          <h2 className="mt-2 font-[var(--font-display)] text-2xl tracking-[-0.03em] text-balance">
            {ex.prompt}
          </h2>
          {visual ? <div className="mt-4 flex justify-center">{visual(ex, revealed)}</div> : null}
          {revealed ? (
            <div
              role="status"
              className={cn(
                "mt-4 rounded-[var(--radius-md)] border p-3 text-sm",
                wasRight
                  ? "border-[var(--color-harmony)] text-[var(--color-parchment)]"
                  : "border-[var(--color-ember)] text-[var(--color-parchment)]",
              )}
            >
              <p className={wasRight ? "text-[var(--color-harmony)]" : "text-[var(--color-ember)]"}>
                {wasRight ? "True." : `It was ${ex.correctAnswer}.`}
              </p>
              {guidedAnswer ? (
                <p>Guided practice. No independent listening credit for this question.</p>
              ) : null}
              {ex.explain ? <p className="mt-1 text-[var(--color-muted)]">{ex.explain}</p> : null}
              {picked && !wasRight && ex.type === "scale" && ex.metadata?.written === true ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  disabled={paused || summary || silent}
                  onClick={() => hearScaleChoice(picked)}
                >
                  Hear my version with {picked}
                </Button>
              ) : null}
            </div>
          ) : ex.hint ? (
            <p className="mt-3 text-sm text-[var(--color-muted)]">{ex.hint}</p>
          ) : null}
          {ex.playback !== "silent" ? (
            <Button
              variant="ghost"
              size="sm"
              className="mt-4"
              disabled={paused || summary || silent}
              onClick={() => hear()}
            >
              <Volume2 className="size-4" />
              {revealed && !wasRight && ex.type === "scale" && ex.metadata?.written === true
                ? `Hear correction with ${ex.correctAnswer}`
                : "Hear example"}
            </Button>
          ) : null}
          {ex.playback !== "silent" ? (
            <Button variant="ghost" size="sm" onClick={stopExample}>
              Stop sound
            </Button>
          ) : null}
          {!written && !revealed ? (
            <div className="mt-2 text-sm text-[var(--color-muted)]">
              <p>
                {silent || error
                  ? "Audio is off or unavailable. You can use written support."
                  : "Play the full example before answering for independent listening credit."}
              </p>
              {help ? (
                <p className="mt-2">
                  Guided example · {ex.correctAnswer}. {ex.explain}
                </p>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-2"
                  disabled={paused || summary}
                  onClick={() => {
                    stopExample();
                    setHelp(true);
                  }}
                >
                  Use written support
                </Button>
              )}
            </div>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ex.options.map((opt, i) => {
            const state = !revealed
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
                disabled={revealed || paused || summary}
                onClick={() => choose(opt)}
                className={cn(
                  "flex min-h-14 items-center gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-left text-sm transition-colors",
                  state === "right" &&
                    "border-[var(--color-harmony)] bg-[color-mix(in_oklab,var(--color-harmony)_18%,transparent)]",
                  state === "wrong" &&
                    "border-[var(--color-ember)] bg-[color-mix(in_oklab,var(--color-ember)_16%,transparent)]",
                  state === "idle" &&
                    "border-[var(--color-border)] bg-[var(--color-ink-2)] hover:border-[var(--color-border-strong)]",
                  revealed && state === "idle" && "opacity-50",
                )}
              >
                <span className="font-mono text-xs text-[var(--color-subtle)]">{i + 1}</span>
                {opt}
              </button>
            );
          })}
        </div>
        <p className="text-center text-xs text-[var(--color-subtle)]">
          Keys 1–{ex.options.length} answer
          {ex.playback !== "silent" && !silent ? " · Space hears it again." : ""}
        </p>
        {revealed ? (
          <Button onClick={continueQuestion} disabled={paused || summary}>
            {!endless && session.total >= goal ? "Finish session" : "Continue"}
          </Button>
        ) : null}
        <Button
          variant="outline"
          onClick={() => {
            if (session.total === 0 && onExit) onExit();
            else finish();
          }}
        >
          End session
        </Button>
      </div>
      {summary ? (
        <SessionSummary
          title={`${title} complete`}
          correct={session.correct}
          total={session.total}
          points={session.points}
          streak={store.currentStreak}
          leveledUp={leveled != null}
          newGrade={leveled ?? undefined}
          details={
            guidedCount || unrankedCount ? (
              <p>
                {guidedCount} guided listening answers · {unrankedCount} unranked answers.
              </p>
            ) : null
          }
          unranked={session.total > 0 ? session.total === unrankedCount : unranked}
          onAgain={onRestart ?? again}
        />
      ) : null}
    </GameShell>
  );
}
