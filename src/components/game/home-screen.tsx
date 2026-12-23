import { useEffect, useState, type ReactNode } from "react";
import { planDaily, prioritisedReviews } from "@/lib/game/daily";
import { goals, type Goal } from "@/lib/game/journey";
import { courseStudies, mixedStudiesFor } from "@/lib/game/mixed-session";
import { DailySession } from "./daily-session";
import { MyMusic } from "./my-music";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  Check,
  Crosshair,
  Headphones,
  Map,
  Music2,
  Settings,
  Swords,
} from "lucide-react";
import { playSuccess } from "@/lib/game/audio";
import { levelFor, studiesFor, type AppRoute } from "@/lib/game/curriculum";
import { COURSE_UNITS, unitsForLevel } from "@/lib/game/course";

import { courseComplete, nextUnit, weekDays } from "@/lib/game/learning";
import { gradeProgress, questRoute, useGameStore } from "@/lib/game/store";
import { Button } from "@/components/ui/button";
import { KnightBadges } from "./badges";
import { ConfidenceSlider } from "./confidence-slider";
import { KnightCrest } from "./crest";
import { NoteReviewCard } from "./note-review-card";
import { cn } from "@/lib/utils";

export function HomeScreen() {
  const progress = useGameStore();
  const [now, setNow] = useState(() => new Date());
  const [choice, setChoice] = useState("");
  useEffect(() => {
    const tick = () => setNow(new Date());
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);
  const j = progress.journey;
  const lessons = progress.unitProgress;
  const unfinished = COURSE_UNITS.find((u) => lessons[u.id] && lessons[u.id]!.step < 4);
  const active =
    progress.activeUnitId && lessons[progress.activeUnitId]?.step !== 4
      ? progress.activeUnitId
      : (unfinished?.id ?? progress.activeUnitId);
  const next = nextUnit(lessons, active);
  const daily = planDaily(progress, now);
  const due = prioritisedReviews(progress, now);
  const review = due.find((u) => u.id === choice) ?? due[0];
  const ready = Object.values(lessons)
    .flatMap((u) => (u.nextReviewAt && u.step === 4 ? [u.nextReviewAt] : []))
    .sort()[0];
  const mixed =
    mixedStudiesFor({ grade: progress.gradeLevel, completedStudies: courseStudies(lessons) })
      .length >= 2;
  const courseDone = courseComplete(progress.unitProgress);

  const completed = COURSE_UNITS.filter((u) => progress.unitProgress[u.id]?.completedAt).length;
  const days = weekDays(now);
  const weekCount = days.filter((d) => progress.learningDays.includes(d.key)).length;
  const trial = gradeProgress(progress);
  const grade = levelFor(progress.gradeLevel);
  const focus = progress.settings.focusMode;
  const resume =
    next &&
    progress.unitProgress[next.id]?.step !== undefined &&
    progress.unitProgress[next.id]!.step < 4;
  const returning = Date.now() - new Date(progress.lastActiveAt).getTime() >= 48 * 36e5;
  const chapter = next ? unitsForLevel(next.level) : [];

  const lessonCard = next ? (
    <section
      aria-label="Your next lesson"
      className={cn(
        "rounded-[var(--radius-xl)] p-5 sm:p-6",
        resume || !daily
          ? "bg-[var(--color-parchment)] text-[var(--color-ink)]"
          : "border border-[var(--color-border)]",
      )}
    >
      <p className="text-sm">
        {resume ? "Continue where you paused" : "Your next small step"} · about {next.minutes} min
      </p>
      <h2 className="mt-2 font-[var(--font-display)] text-3xl leading-tight tracking-[-0.03em]">
        {next.title}
      </h2>
      <p className="mt-3 text-base leading-relaxed">{next.goal}</p>
      <p className="mt-3 text-sm opacity-75">
        Chapter {next.level + 1} · {levelFor(next.level).subtitle}
        {resume
          ? ` · ${["Learn", "Try it", "Recall 1 of 2", "Recall 2 of 2"][progress.unitProgress[next.id]!.step]}`
          : ""}
      </p>

      <Button
        asChild
        size="lg"
        className={cn(
          "mt-4 w-full sm:w-auto",
          (resume || !daily) && "bg-[var(--color-ink)] text-[var(--color-parchment)]",
        )}
      >
        <Link to="/lesson/$level" params={{ level: String(next.level) }} search={{ unit: next.id }}>
          {resume
            ? lessons[next.id]?.reviewing
              ? "Continue recall"
              : "Continue lesson"
            : completed === 0
              ? "Start my first lesson"
              : "Start this lesson"}
          <ArrowRight className="size-4" />
        </Link>
      </Button>
    </section>
  ) : courseDone ? (
    <section
      aria-label="Course complete"
      className="rounded-[var(--radius-xl)] border border-[var(--color-harmony)] bg-[var(--color-ink-2)] p-5 sm:p-6"
    >
      <p className="text-sm text-[var(--color-harmony)]">
        All {COURSE_UNITS.length} lessons complete
      </p>
      <h2 className="mt-2 font-[var(--font-display)] text-3xl leading-tight tracking-[-0.03em]">
        You finished the learning path.
      </h2>
      <p className="mt-3 text-base leading-relaxed text-[var(--color-muted)]">
        Mix the skills you learned, or turn a saved tune into a new variation.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link to="/practice" search={{ mode: undefined }}>
            Practise your notes
            <ArrowRight className="size-4" />
          </Link>
        </Button>
        <Button asChild size="lg" variant="secondary">
          <Link to="/curriculum">Revisit the learning path</Link>
        </Button>
        {mixed ? (
          <Button asChild size="lg" variant="secondary">
            <Link to="/mixed">Mixed practice session</Link>
          </Button>
        ) : null}
      </div>
    </section>
  ) : (
    <section className="rounded-[var(--radius-xl)] border border-[var(--color-harmony)] bg-[var(--color-ink-2)] p-5">
      <h2 className="font-[var(--font-display)] text-2xl">Every lesson explored.</h2>
      <p className="mt-2 text-base text-[var(--color-muted)]">
        Revisit a practical task, refresh an idea, or develop your own musical sketch.
      </p>
      <Button asChild className="mt-4">
        <Link to="/curriculum">Explore the learning path</Link>
      </Button>
    </section>
  );
  return (
    <div
      className={cn(
        "min-h-dvh bg-[var(--color-ink)] text-[var(--color-parchment)]",
        progress.settings.highContrast && "high-contrast",
        progress.settings.reducedMotion && "reduce-motion",
      )}
    >
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-4 pb-16">
        <header className="flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3">
            <KnightCrest size={40} />
            <span className="font-[var(--font-display)] text-xl">Harmony Knight</span>
          </Link>
          <Link
            to="/settings"
            aria-label="Settings"
            className="inline-flex size-11 items-center justify-center rounded-full border border-[var(--color-border)]"
          >
            <Settings className="size-5" />
          </Link>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-[var(--font-display)] text-3xl">
            {returning ? "Welcome back" : "Today"}
          </h1>
          <label className="text-sm">
            {daily && j.daily?.day === daily.day ? "Next goal" : "Goal"}{" "}
            <select
              aria-label="Practice goal"
              className="min-h-11 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-ink-2)] px-2"
              value={j.goal}
              onChange={(e) => progress.chooseGoal(e.target.value as Goal)}
            >
              {Object.entries(goals).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {resume ? lessonCard : null}
        {daily ? <DailySession key={daily.day} daily={daily} /> : null}
        {review ? (
          <section
            aria-label="Ready to revisit"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] p-4"
          >
            <div className="min-w-0">
              <p className="text-sm text-[var(--color-harmony)]">
                Ready to revisit · practical task and two questions
              </p>
              <h2 className="mt-1 text-lg">{review.title}</h2>
              {due.length > 1 ? (
                <label className="block text-sm">
                  Choose another
                  <select
                    className="block min-h-11 w-full max-w-60 rounded border border-[var(--color-border)] bg-[var(--color-ink-2)] p-2"
                    value={review.id}
                    onChange={(e) => setChoice(e.target.value)}
                  >
                    {due.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.title}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            <Button asChild variant="secondary">
              <Link
                to="/lesson/$level"
                params={{ level: String(review.level) }}
                search={{ unit: review.id }}
                onClick={() => progress.revisitUnit(review.id, true)}
              >
                Recall this idea <ArrowRight />
              </Link>
            </Button>
          </section>
        ) : ready ? (
          <p className="text-sm text-[var(--color-muted)]">
            Next full review ·{" "}
            {new Date(ready).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </p>
        ) : null}
        {!daily && !resume ? lessonCard : null}
        <nav aria-label="Shortcuts" className="flex flex-wrap gap-2 max-sm:*:px-2">
          <Button asChild variant="outline">
            <Link to="/curriculum">
              <Map className="hidden sm:block" />
              Learning path
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/practice" search={{ mode: undefined }}>
              Read notes
            </Link>
          </Button>
          {next && !resume && daily ? (
            <Button asChild variant="outline">
              <Link
                to="/lesson/$level"
                params={{ level: String(next.level) }}
                search={{ unit: next.id }}
              >
                Next lesson
              </Link>
            </Button>
          ) : j.goal === "write" ? (
            <Button variant="outline" asChild>
              <Link to="/create/$chapter" params={{ chapter: "1" }}>
                Write a tune
              </Link>
            </Button>
          ) : mixed ? (
            <Button variant="outline" asChild>
              <Link to="/mixed">Mix skills</Link>
            </Button>
          ) : (
            <Button variant="outline" asChild>
              <Link to="/sensory">Listen</Link>
            </Button>
          )}
        </nav>
        <MyMusic />
        {daily && !resume ? lessonCard : null}
        <section
          aria-labelledby="progress-title"
          className="rounded-[var(--radius-xl)] border border-[var(--color-border)] p-5"
        >
          <div className="flex flex-wrap justify-between gap-3">
            <h2 id="progress-title" className="font-medium">
              Small sessions add up
            </h2>
            <span className="text-sm text-[var(--color-muted)]">
              {completed} of {COURSE_UNITS.length} lessons completed
            </span>
          </div>
          <progress
            aria-label="Lessons completed"
            value={completed}
            max={COURSE_UNITS.length}
            className="lesson-progress mt-4 h-2 w-full"
          />
          <div className="mt-4 grid grid-cols-7 gap-2" aria-label="Learning days this week">
            {days.map((d) => {
              const learned = progress.learningDays.includes(d.key);
              return (
                <div
                  key={d.key}
                  aria-label={`${d.label}: ${learned ? "learned" : "no completed lesson"}`}
                  className="flex flex-col items-center gap-2 text-sm text-[var(--color-muted)]"
                >
                  <span
                    className={cn(
                      "flex size-8 items-center justify-center rounded-full border",
                      learned
                        ? "border-[var(--color-harmony)] bg-[var(--color-harmony)] text-[var(--color-ink)]"
                        : "border-[var(--color-border)]",
                    )}
                  >
                    {learned ? <Check className="size-4" /> : <span aria-hidden="true">·</span>}
                  </span>
                  {d.label}
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-sm" aria-label="Practice days this week">
            Practice days ·{" "}
            {days
              .filter((day) => j.days.includes(day.key))
              .map((day) => day.label)
              .join(" · ") || "Try a check or save a piece"}
          </p>
          <p className="mt-4 text-sm text-[var(--color-muted)]">
            {weekCount
              ? `${weekCount} learning ${weekCount === 1 ? "day" : "days"} this week.`
              : "Your first completed lesson will appear here."}{" "}
            There is no streak to lose.
          </p>
        </section>

        <section>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-[var(--font-display)] text-2xl">
                {next ? levelFor(next.level).title : "Keep exploring"}
              </h2>
              {next ? (
                <p className="mt-1 text-sm text-[var(--color-muted)]">
                  {levelFor(next.level).subtitle}
                </p>
              ) : null}
            </div>
            <Link
              to="/curriculum"
              className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--color-harmony)]"
            >
              <Map className="size-4" />
              Full learning path
            </Link>
          </div>
          {next ? (
            <>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">
                {levelFor(next.level).chapterIntro}
              </p>
              <ol className="mt-3 divide-y divide-[var(--color-border)]">
                {chapter.map((u, i) => (
                  <li key={u.id}>
                    <Link
                      to="/lesson/$level"
                      params={{ level: String(u.level) }}
                      search={{ unit: u.id }}
                      className="flex min-h-14 items-center gap-3 py-3"
                    >
                      <span className="w-7 shrink-0 text-sm text-[var(--color-harmony)]">
                        {progress.unitProgress[u.id]?.completedAt ? (
                          <Check aria-label="Completed" className="size-4" />
                        ) : (
                          String(i + 1).padStart(2, "0")
                        )}
                      </span>
                      <span className="flex-1 text-base">{u.title}</span>
                      <span className="shrink-0 text-sm text-[var(--color-muted)]">
                        {u.minutes} min
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
              {levelFor(next.level).nextBridge ? (
                <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">
                  <span className="font-medium text-[var(--color-parchment)]">Next horizon: </span>
                  {levelFor(next.level).nextBridge}
                </p>
              ) : null}
            </>
          ) : null}
        </section>

        <nav aria-label="Practice and progress" className="grid gap-3 sm:grid-cols-2">
          <HallCard
            to="/practice"
            icon={<Music2 className="size-5" />}
            title="Play a few notes"
            copy="Staff reading and your personal note reviews."
          />
          <HallCard
            to="/heatmap"
            icon={<BookOpen className="size-5" />}
            title="Note progress"
            copy="See familiar notes and choose what to practise."
          />
        </nav>

        <button
          type="button"
          aria-pressed={focus}
          onClick={() => progress.patchSettings({ focusMode: !focus })}
          className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--color-border-strong)] px-4 text-sm"
        >
          <Headphones className="size-4" />
          Focus mode {focus ? "on" : "off"}
        </button>
        <details
          key={"skills" + focus}
          open={!focus}
          className="space-y-4 rounded-[var(--radius-xl)] border border-[var(--color-border)] p-5"
        >
          <summary className="cursor-pointer">Practice insights and achievements</summary>
          <p className="text-sm text-[var(--color-muted)]">
            Stored on this device since this feature was added. Playback can confirm that a clip
            finished. It cannot tell whether you heard it.
          </p>
          <ul className="space-y-2 text-sm">
            <li>
              {j.heardCorrect} of {j.heard} independent listening checks correct on the first try
            </li>
            <li>
              {j.quiet} listening checks without full playback · {j.guided} guided attempts across
              activities and drills
            </li>
            <li>
              {j.recalled} of {j.reviews} scheduled reviews recalled without help
            </li>
            <li>
              {j.sessions} short sessions finished · {j.transferCorrect} of {j.transferAttempts}{" "}
              independent new examples correct
            </li>
            <li>
              Pitch direction · {j.earCorrect} of {j.earExamples} new sound pairs correct ·{" "}
              {j.visualExamples} visual attempts
            </li>
            {j.delayedPitch ? (
              <li>
                First return pair · day +{j.delayedPitch.day} ·{" "}
                {j.delayedPitch.mode === "visual"
                  ? "visual practice"
                  : j.delayedPitch.correct
                    ? "correct by ear"
                    : "try another pair"}
              </li>
            ) : null}
            {j.firstReturn ? (
              <li>First new check after starting Pitch · day +{j.firstReturn}</li>
            ) : null}
          </ul>
          {j.earCorrect >= 3 || j.recalled > 0 || progress.creations.length > 0 ? (
            <div className="space-y-1 text-sm text-[var(--color-harmony)]">
              {j.earCorrect >= 3 ? (
                <p>✓ You identified the direction of three new sound pairs by ear.</p>
              ) : null}
              {j.recalled > 0 ? (
                <p>✓ You recalled a lesson after a break without using help.</p>
              ) : null}
              {progress.creations.length > 0 ? (
                <p>✓ You saved music you can replay and change.</p>
              ) : null}
            </div>
          ) : null}
          <KnightBadges />
        </details>

        <details
          key={String(focus)}
          open={!focus}
          className="rounded-[var(--radius-xl)] border border-[var(--color-border)] p-5"
        >
          <summary className="cursor-pointer text-base font-medium">
            Training hall, game challenges and learning supports
          </summary>
          <div className="mt-5 space-y-6">
            <p className="text-sm text-[var(--color-muted)]">
              Complete lessons to try related drills. Game grades advance separately through skill
              trials.
            </p>
            <NoteReviewCard />
            <div className="grid gap-3 sm:grid-cols-2">
              <HallCard
                to="/realtime"
                icon={<Crosshair className="size-5" />}
                title="Strike"
                copy="A timed note-reading challenge."
              />
              <HallCard
                to="/duel"
                icon={<Swords className="size-5" />}
                title="Duel"
                copy="Build consonant pairs in wait mode."
              />
            </div>
            <div>
              <h3 className="font-medium">
                Grade {grade.level}: {grade.title}
              </h3>
              <p className="mt-2 text-sm text-[var(--color-muted)]">
                {trial.maxed
                  ? "All game grades unlocked."
                  : `${trial.answered}/${trial.needed} recent answers · ${Math.round(trial.neededAccuracy * 100)}% accuracy to advance.`}
              </p>
              {trial.missingTopics.length ? (
                <p className="mt-2 text-sm">
                  Still to practise ·{" "}
                  {trial.missingTopics
                    .map(
                      (id) =>
                        ({
                          "new-notes": "new staff notes",
                          "bass-f": "bass F",
                          "rhythm-naming": "rhythm names",
                          "rhythm-tapping": "beat tapping",
                        })[id] ?? id,
                    )
                    .join(", ")}
                </p>
              ) : null}
              <Link
                to={grade.route}
                className="inline-flex min-h-11 items-center text-[var(--color-harmony)]"
              >
                Practise {grade.drillLabel.toLowerCase()} →
              </Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {studiesFor(progress.gradeLevel).map((s) => (
                <Button key={s.to} variant="outline" asChild>
                  <Link to={s.to}>{s.label}</Link>
                </Button>
              ))}
              {mixed ? (
                <Button variant="outline" asChild>
                  <Link to="/mixed">Mixed practice</Link>
                </Button>
              ) : null}
            </div>
            <div>
              <h3 className="font-medium">Optional daily challenges</h3>
              <ul className="mt-3 space-y-3">
                {progress.quests.map((q) => (
                  <li
                    key={q.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <Link to={questRoute(q.mode, progress.gradeLevel)} className="py-2">
                      {q.title} · {q.progressCount}/{q.targetCount}
                    </Link>
                    {q.progressCount >= q.targetCount && !q.claimed ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          progress.claimQuest(q.id);
                          playSuccess();
                        }}
                      >
                        Claim {q.rewardHarmonyPoints}
                      </Button>
                    ) : q.claimed ? (
                      <span>Claimed</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-[var(--color-muted)]">
                {progress.harmonyPoints} harmony points · {progress.currentStreak} correct-answer
                combo
              </p>
            </div>
            <ConfidenceSlider />
          </div>
        </details>
      </main>
    </div>
  );
}

function HallCard({
  to,
  title,
  copy,
  icon,
}: {
  to: AppRoute;
  title: string;
  copy: string;
  icon: ReactNode;
}) {
  return (
    <Link
      to={to}
      className="rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-[var(--color-ink-2)] p-4 hover:border-[var(--color-border-strong)]"
    >
      <span className="text-[var(--color-harmony)]">{icon}</span>
      <h3 className="mt-3 font-[var(--font-display)] text-xl">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">{copy}</p>
    </Link>
  );
}
