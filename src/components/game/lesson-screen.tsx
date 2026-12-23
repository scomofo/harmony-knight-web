import { LanternComposer } from "./my-music";
import { studyForLesson } from "@/lib/game/mixed-session";
import { SharedPhrase } from "@/components/shared-phrase";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Check, Home, RotateCcw, Volume2, Square } from "lucide-react";
import { playSuccess, stopTones } from "@/lib/game/audio";
import { examplePlan } from "@/lib/game/teaching-playback";
import { PlaybackOptions } from "./teaching-player";
import { useTeachingPlayer } from "./use-teaching-player";
import { levelFor } from "@/lib/game/curriculum";
import { unitById, unitsForLevel, type CourseUnit } from "@/lib/game/course";
import { freshUnitProgress, nextUnit, servedChecks } from "@/lib/game/learning";
import { activityForUnit } from "@/lib/game/activity-catalog";
import { reviewActivity } from "@/lib/game/practical-review";
import { activityComplete } from "@/lib/game/activities";
import { type LessonExample } from "@/lib/game/lessons";
import { repertoireForUnit } from "@/lib/game/repertoire";
import { useGameStore } from "@/lib/game/store";
import { Button } from "@/components/ui/button";
import { GameShell } from "./shell";
import { LessonActivityPanel } from "./lesson-activity";
import { LessonFigure } from "./lesson-visual";
import { cn } from "@/lib/utils";

export function LessonScreen({ level, unitId }: { level: number; unitId?: string }) {
  const units = unitsForLevel(level);
  const progress = useGameStore((s) => s.unitProgress);
  const [fallbackId] = useState(
    () => (units.find((u) => !progress[u.id]?.completedAt) ?? units[0])?.id,
  );
  const unit = units.find((u) => u.id === (unitId ?? fallbackId)) ?? units[0];
  if (!unit)
    return (
      <GameShell title="Lesson not found">
        <p>Choose a chapter from the learning path.</p>
        <Button asChild className="mt-4">
          <Link to="/curriculum">Learning path</Link>
        </Button>
      </GameShell>
    );
  return <FocusedLesson key={unit.id} unit={unit} />;
}

function FocusedLesson({ unit }: { unit: CourseUnit }) {
  const saved = useGameStore((s) => s.unitProgress[unit.id]);
  const allProgress = useGameStore((s) => s.unitProgress);
  const learningActivityProgress = useGameStore((s) => s.activityProgress[unit.id]);
  const review = useGameStore((s) => s.practicalReviews[unit.id]);
  const p = saved ?? freshUnitProgress();
  const reviewEpisode =
    p.reviewing ||
    p.legacyReviewUncertain ||
    (p.step === 4 && p.completedReviewRound !== undefined);
  const practicalProgress = reviewEpisode && review ? review.progress : learningActivityProgress;
  const activity =
    reviewEpisode && review
      ? reviewActivity(unit.id, review.round, review.version ?? 1)
      : activityForUnit(unit.id);
  const open = useGameStore((s) => s.openUnit);
  const answer = useGameStore((s) => s.answerLearningUnit);
  const advance = useGameStore((s) => s.advanceLearningUnit);
  const revisit = useGameStore((s) => s.revisitUnit);
  const markHintUsed = useGameStore((s) => s.useLearningHint);
  const updateActivity = useGameStore((s) => s.updateLearningActivity);
  const checks = servedChecks(unit, p);
  const heading = useRef<HTMLHeadingElement>(null);
  const units = unitsForLevel(unit.level);
  const position = units.findIndex((u) => u.id === unit.id) + 1;
  const questionIndex = p.step - 2;
  const question = checks[questionIndex];
  const picked = p.answers[questionIndex];
  const next = nextUnit(allProgress, unit.id);
  const done = p.step === 4;
  const correct = checks.filter((q, i) => p.answers[i] === q.answer).length;
  const practicalCorrect = activity?.tasks.filter(
    (task) => practicalProgress?.tasks[task.id]?.firstCorrect === true,
  ).length;
  const repertoire = repertoireForUnit(unit.id);

  useEffect(() => {
    open(unit.id);
  }, [open, unit.id]);
  useEffect(() => {
    heading.current?.focus();
    stopTones();
    if (p.step === 4) {
      playSuccess();
    }
  }, [p.step]);
  useEffect(() => () => stopTones(), []);

  return (
    <GameShell title="Your learning session" backTo="/" wide>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start">
        <article className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-[var(--color-muted)]">
            <Link to="/curriculum" className="inline-flex min-h-11 items-center gap-2">
              <BookOpen className="size-4" />
              Chapter {unit.level + 1} · lesson {position} of {units.length}
            </Link>
            <span>{p.reviewing ? "Recall practice" : `About ${unit.minutes} min`} · untimed</span>
          </div>
          <div>
            <ol className="flex justify-between gap-2 text-sm" aria-label="Lesson steps">
              {["Learn", "Try it", "Recall", "Done"].map((label, i) => {
                const current = done ? 3 : p.step >= 2 ? 2 : p.step;
                return (
                  <li
                    key={label}
                    aria-current={i === current ? "step" : undefined}
                    className={cn(
                      "border-b-2 pb-2 flex-1",
                      i <= current
                        ? "border-[var(--color-harmony)] text-[var(--color-parchment)]"
                        : "border-[var(--color-border)] text-[var(--color-muted)]",
                    )}
                  >
                    <span className="mr-1.5 text-xs opacity-70" aria-hidden="true">
                      {i + 1}
                    </span>
                    {label}
                  </li>
                );
              })}
            </ol>
            <p className="mt-3 text-sm text-[var(--color-muted)]">
              Your place is saved on this device. You can stop at any step.
            </p>
          </div>
          <header>
            <p className="text-sm text-[var(--color-harmony)]">{levelFor(unit.level).subtitle}</p>
            <h2
              ref={heading}
              tabIndex={-1}
              className="mt-2 font-[var(--font-display)] text-3xl leading-tight tracking-[-0.03em] outline-none"
            >
              {done
                ? "A good place to pause."
                : p.step === 1
                  ? p.reviewing
                    ? "Try a fresh example"
                    : "Make it musical"
                  : p.step >= 2
                    ? `Recall ${questionIndex + 1} of ${checks.length}`
                    : unit.title}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--color-muted)]">
              {p.step === 0
                ? unit.goal
                : p.step === 1
                  ? p.reviewing
                    ? "Use what you remember on a new example. Help is here whenever you need it."
                    : "Try the idea, check your answer, then use the feedback to adjust it."
                  : !done
                    ? "Recall first, then read the explanation. A mistake is a useful next practice."
                    : "You have a saved stopping point and a next step when you want one."}
            </p>
          </header>

          {unit.id === "0-pulse" && (p.step === 0 || done) ? <SharedPhrase /> : null}

          {p.step === 0 && unit.runway ? (
            <aside className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-ink-2)] p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-harmony)]">
                Before you start
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
                {unit.runway.note}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {unit.runway.unitIds.map((id) => {
                  const refresher = unitById(id);
                  if (!refresher) return null;
                  return (
                    <Button key={id} asChild variant="outline" size="sm">
                      <Link
                        to="/lesson/$level"
                        params={{ level: String(refresher.level) }}
                        search={{ unit: refresher.id }}
                      >
                        Refresh: {refresher.title}
                      </Link>
                    </Button>
                  );
                })}
              </div>
            </aside>
          ) : null}

          {p.step === 0 ? (
            <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-ink-2)] p-5 sm:p-6">
              {unit.example ? <ExampleAudio example={unit.example} /> : null}
              <p className="mt-4 text-base leading-8">{unit.body}</p>
              {unit.reference ? (
                <details className="mt-4 text-sm">
                  <summary className="min-h-11 cursor-pointer">
                    Definitions and worked detail
                  </summary>
                  <p className="mt-2 leading-relaxed">{unit.reference}</p>
                </details>
              ) : null}
              <aside className="mt-5 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-ink-3)] p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-harmony)]">
                  Why musicians care
                </p>
                <p className="mt-2 text-base leading-relaxed text-[var(--color-muted)]">
                  {unit.musicianConnection}
                </p>
              </aside>
              {repertoire ? (
                <aside className="mt-5 rounded-[var(--radius-md)] border border-[var(--color-harmony)]/50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-harmony)]">
                    House repertoire · {repertoire.name}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
                    {repertoire.note}
                  </p>
                  <ExampleAudio example={repertoire.example} />
                </aside>
              ) : null}
              {unit.visual ? <LessonFigure visual={unit.visual} /> : null}
              <Button className="mt-6 w-full sm:w-auto" onClick={() => advance(unit.id)}>
                Try this idea <ArrowRight className="size-4" />
              </Button>
            </section>
          ) : null}

          {p.step === 1 ? (
            <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-ink-2)] p-5 sm:p-6">
              {activity ? (
                <LessonActivityPanel
                  key={practicalProgress?.index ?? 0}
                  unitId={unit.id}
                  activity={activity}
                />
              ) : (
                <>
                  <p className="text-base leading-8">{unit.tryIt}</p>
                  {unit.visual ? <LessonFigure visual={unit.visual} /> : null}
                  {unit.example ? <ExampleAudio example={unit.example} /> : null}
                  <p className="mt-4 text-sm text-[var(--color-muted)]">
                    Try it aloud, on paper, or in your head. This listening or reflection activity
                    is self-guided.
                  </p>
                </>
              )}
              <Button
                disabled={Boolean(activity && !activityComplete(activity, practicalProgress))}
                className="mt-6 w-full sm:w-auto"
                onClick={() => advance(unit.id)}
              >
                Ready for two quick checks <ArrowRight className="size-4" />
              </Button>
            </section>
          ) : null}

          {question ? (
            <section className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-ink-2)] p-5 sm:p-6">
              <h3 className="text-lg font-medium leading-relaxed">{question.prompt}</h3>
              <div className="mt-4 grid gap-3">
                {question.options.map((option) => (
                  <button
                    key={option}
                    type="button"
                    disabled={picked !== undefined}
                    onClick={() => answer(unit.id, option)}
                    className={cn(
                      "min-h-12 rounded-[var(--radius-md)] border p-3 text-left text-base leading-relaxed",
                      picked !== undefined && option === question.answer
                        ? "border-[var(--color-harmony)] bg-[var(--color-ink-3)]"
                        : "border-[var(--color-border-strong)]",
                      picked === option &&
                        picked !== question.answer &&
                        "border-[var(--color-ember)]",
                      picked === undefined && "hover:bg-[var(--color-ink-3)]",
                    )}
                  >
                    {option}
                    {picked !== undefined && option === question.answer ? (
                      <span className="ml-2 text-sm text-[var(--color-harmony)]">
                        ✓ Correct answer
                      </span>
                    ) : picked === option ? (
                      <span className="ml-2 text-sm text-[var(--color-ember)]">Your answer</span>
                    ) : null}
                  </button>
                ))}
              </div>
              {picked !== undefined ? (
                <div role="status" className="mt-5 space-y-3">
                  <p className="font-medium">
                    {picked === question.answer ? "You’ve got it." : "Here’s the connection."}
                  </p>
                  <p className="text-base leading-relaxed text-[var(--color-muted)]">
                    {question.why}
                  </p>
                  <Button className="w-full sm:w-auto" onClick={() => advance(unit.id)}>
                    {questionIndex === checks.length - 1 ? "Save and finish" : "Next check"}
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              ) : (
                <p className="mt-4 text-sm text-[var(--color-muted)]">
                  Take your time. Each answer comes with an explanation.
                </p>
              )}
            </section>
          ) : null}

          {done ? (
            <section className="rounded-[var(--radius-xl)] border border-[var(--color-harmony)] bg-[var(--color-ink-2)] p-5 sm:p-6">
              <div className="flex items-center gap-2 text-[var(--color-harmony)]">
                <Check className="size-5" />
                <span>Lesson completed · {unit.title}</span>
              </div>
              {p.legacyReviewUncertain ? (
                <p className="mt-4">
                  Earlier review saved. The original questions are unavailable, so there is no score
                  for this review.
                </p>
              ) : (
                <>
                  <p className="mt-4 text-base leading-relaxed">
                    {p.assisted
                      ? "This session included support or corrections. Use the next review to try the idea independently."
                      : correct === checks.length
                        ? "Both ideas recalled correctly."
                        : `${correct} of ${checks.length} recalled before the explanation. You worked through the corrections; that counts as learning.`}
                  </p>
                  <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                    {activity ? (
                      <div className="rounded-[var(--radius-md)] bg-[var(--color-ink-3)] p-4">
                        <dt className="text-sm text-[var(--color-muted)]">Applied practice</dt>
                        <dd className="mt-1 font-medium">
                          {practicalCorrect} of {activity.tasks.length} first checks without help
                        </dd>
                      </div>
                    ) : null}
                    <div className="rounded-[var(--radius-md)] bg-[var(--color-ink-3)] p-4">
                      <dt className="text-sm text-[var(--color-muted)]">Written recall</dt>
                      <dd className="mt-1 font-medium">
                        {correct} of {checks.length} before explanations
                      </dd>
                    </div>
                  </dl>
                  {Object.values(practicalProgress?.tasks ?? {}).some(
                    (t) => t.listeningMode === "silent",
                  ) ? (
                    <p className="mt-2 text-sm">
                      Silent checks count as guided practice. Try a fresh example with sound to
                      check listening.
                    </p>
                  ) : null}
                </>
              )}
              {correct < checks.length ? (
                <details className="mt-4 rounded-[var(--radius-md)] border border-[var(--color-border)] p-4">
                  <summary className="cursor-pointer text-sm">Ideas to revisit</summary>
                  <ul className="mt-3 space-y-4">
                    {checks
                      .filter((q, i) => p.answers[i] !== q.answer)
                      .map((q) => (
                        <li key={q.prompt}>
                          <p className="text-sm font-medium">{q.prompt}</p>
                          <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted)]">
                            {q.why}
                          </p>
                        </li>
                      ))}
                  </ul>
                </details>
              ) : null}
              <p className="mt-3 text-base leading-relaxed text-[var(--color-muted)]">
                {p.nextReviewAt
                  ? `A short recall will be ready ${new Date(p.nextReviewAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.`
                  : "You can revisit this lesson whenever you like."}{" "}
                Saved on this device.
              </p>
              {unit.id === "0-pitch" || unit.id === "1-staff" ? <LanternComposer /> : null}
              <p className="mt-4 font-medium text-[var(--color-harmony)]">Take it into music</p>
              <p className="mt-2 leading-relaxed">{unit.tryIt}</p>
              {studyForLesson(unit.id) ? (
                <Button asChild variant="outline" className="mt-4 mr-2">
                  <Link to={studyForLesson(unit.id)!}>Practise this skill</Link>
                </Button>
              ) : null}
              {units.every((u) => allProgress[u.id]?.completedAt) ? (
                <Button
                  asChild
                  variant="outline"
                  className="mt-4 h-auto min-h-11 whitespace-normal py-3"
                >
                  <Link to="/create/$chapter" params={{ chapter: String(unit.level) }}>
                    Make something with this chapter
                  </Link>
                </Button>
              ) : null}
              <Button asChild className="mt-6 w-full">
                <Link to="/">
                  <Home className="size-4" />
                  Finish for now
                </Link>
              </Button>
              {next ? (
                <Button
                  asChild
                  variant="secondary"
                  className="mt-3 h-auto min-h-11 w-full whitespace-normal py-3 text-left"
                >
                  <Link
                    to="/lesson/$level"
                    params={{ level: String(next.level) }}
                    search={{ unit: next.id }}
                  >
                    Another idea: {next.title}
                    <ArrowRight className="size-4 shrink-0" />
                  </Link>
                </Button>
              ) : (
                <p className="mt-4">
                  You have explored every lesson. Revisit the practical tasks, and use the drills to
                  keep building fluency.
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="ghost" onClick={() => revisit(unit.id)}>
                  <BookOpen className="size-4" />
                  Read again
                </Button>
                <Button variant="ghost" onClick={() => revisit(unit.id, true)}>
                  <RotateCcw className="size-4" />
                  Try recall again
                </Button>
              </div>
            </section>
          ) : null}

          {!done ? (
            <Button variant="ghost" asChild>
              <Link to="/">
                <Home className="size-4" />
                Save my place and leave
              </Link>
            </Button>
          ) : null}
        </article>
        <aside
          aria-label="Lesson guide"
          className="space-y-5 rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-ink-2)] p-5 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--color-harmony)]">
              The idea you’re working on
            </p>
            <p className="mt-3 font-[var(--font-display)] text-xl">{unit.title}</p>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">{unit.goal}</p>
          </div>
          <div className="border-t border-[var(--color-border)] pt-4">
            <p className="text-sm font-medium">{done ? "Next time" : "Your next move"}</p>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
              {done
                ? "Return for a fresh example. Try it from memory before opening a clue."
                : p.step === 0
                  ? "Explore the explanation and example, then choose Try this idea. You control the pace and sound."
                  : p.step === 1
                    ? "Work on one task at a time. Check your answer, read the feedback, then make a change or move on."
                    : "Choose one answer. Read why it works before moving to the next check."}
            </p>
          </div>
          {p.step > 0 && !done ? (
            <LessonRefresher
              key={`${p.step}-${practicalProgress?.index ?? 0}`}
              unit={unit}
              onUse={() => {
                markHintUsed(unit.id);
                if (p.step === 1) updateActivity(unit.id, { type: "support" });
              }}
            />
          ) : null}
          <Link
            to="/curriculum"
            className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--color-harmony)]"
          >
            <BookOpen className="size-4" /> Explore the learning path
          </Link>
        </aside>
      </div>
    </GameShell>
  );
}

function LessonRefresher({ unit, onUse }: { unit: CourseUnit; onUse: () => void }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details
      onToggle={(e) => {
        const open = e.currentTarget.open;
        setExpanded(open);
        if (open) onUse();
      }}
      className="border-t border-[var(--color-border)] pt-4"
    >
      <summary className="min-h-11 cursor-pointer text-sm font-medium">
        Need the idea again?
      </summary>
      {expanded ? (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-[var(--color-muted)]">
            This is the original teaching example. Opening it records supported practice; your task
            and answers stay saved.
          </p>
          <p className="text-sm leading-7">{unit.body}</p>
          {unit.visual ? <LessonFigure visual={unit.visual} /> : null}
          {unit.example ? <ExampleAudio example={unit.example} /> : null}
        </div>
      ) : (
        <p className="text-sm leading-relaxed text-[var(--color-muted)]">
          Open the explanation and original example when you want support.
        </p>
      )}
    </details>
  );
}

function ExampleAudio({ example }: { example: LessonExample }) {
  const player = useTeachingPlayer();
  const play = (index?: number) => {
    const sample =
      index === undefined
        ? example
        : {
            ...example,
            notes: [(example.notes as number[])[index]!],
            volumes: [example.volumes?.[index] ?? 1],
          };
    player.play(
      examplePlan(sample),
      index === undefined
        ? example.label
        : `Hear ${example.sequence?.noteLabels?.[index] ?? "note"}`,
    );
  };
  return (
    <div className="mt-5 space-y-3">
      <Button
        variant="secondary"
        className="h-auto min-h-11 whitespace-normal py-3 text-left"
        onClick={player.state ? player.stop : () => play()}
        disabled={player.muted && !player.state}
      >
        {player.state ? (
          <Square className="size-4 shrink-0" />
        ) : (
          <Volume2 className="size-4 shrink-0" />
        )}
        {player.state ? "Stop example" : example.label}
      </Button>
      {example.comparison ? (
        <Button
          className="ml-1 h-auto min-h-11 whitespace-normal py-3 text-left"
          variant="outline"
          disabled={player.muted}
          onClick={() => player.play(examplePlan(example.comparison!), example.comparison!.label)}
        >
          <Volume2 className="size-4 shrink-0" />
          {example.comparison.label}
        </Button>
      ) : null}
      {example.mode === "sequence" && example.sequence?.noteLabels ? (
        <div className="flex flex-wrap gap-3" role="group" aria-label="Hear each note separately">
          {example.sequence.noteLabels.map((label, index) => (
            <Button
              key={`${label}-${index}`}
              variant="outline"
              disabled={player.muted}
              onClick={() => play(index)}
            >
              <Volume2 className="size-4 shrink-0" /> Hear {label}
            </Button>
          ))}
        </div>
      ) : null}
      <PlaybackOptions player={player} />
      {player.muted ? (
        <p className="text-sm text-[var(--color-muted)]">
          Sound is muted.{" "}
          <Link to="/settings" className="underline">
            Change sound settings
          </Link>
          , or use the written example.
        </p>
      ) : null}
    </div>
  );
}
