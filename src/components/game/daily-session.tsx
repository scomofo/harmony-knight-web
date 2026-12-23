import { useState } from "react";
import { ArrowRight, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGameStore } from "@/lib/game/store";
import { needsPractice, recallToday, transferToday } from "@/lib/game/daily";
import { goals, type Daily } from "@/lib/game/journey";
import { unitById } from "@/lib/game/course";
import { noteName } from "@/lib/game/music";
import { examplePlan } from "@/lib/game/teaching-playback";
import { LessonFigure } from "./lesson-visual";
import { LanternComposer } from "./my-music";
import { useTeachingPlayer } from "./use-teaching-player";

const action = {
  course: "Tap four even beats. Hum a note on each one, then change only the ending.",
  read: "Trace each pitch with your hand. Find the first and last notes on your instrument.",
  ear: "Hum the tune back without looking, then play it again to check the ending.",
  write: "Sing a four-note answer. Try finishing on the first note of the call.",
};

export function DailySession({ daily: d }: { daily: Daily }) {
  const store = useGameStore();
  const active = store.journey.daily?.day === d.day;
  const [paused, setPaused] = useState(false);
  const [next, setNext] = useState(false);
  const save = store.saveDaily;
  const first = recallToday(d);
  const second = transferToday(d);
  const step = d.transfer ? 3 : d.recall ? 2 : 1;
  const unit = unitById(d.unitId)!;
  const trouble = needsPractice(store, d.unitId);
  return (
    <section
      aria-label="Today's session"
      className="rounded-[var(--radius-xl)] border border-[var(--color-harmony)] bg-[var(--color-ink-2)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap justify-between gap-1 text-sm text-[var(--color-harmony)]">
        <span>{d.finished ? "Today’s session complete" : "Today’s session · about 3 min"}</span>
        {active ? <span>{goals[d.goal]}</span> : null}
      </div>
      {d.finished ? (
        <div role="status">
          <h2 className="mt-2 font-[var(--font-display)] text-2xl">Take the tune with you.</h2>
          <p className="mt-2">{action[d.goal]}</p>
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Your next short session will be here tomorrow.
          </p>
        </div>
      ) : !active || paused ? (
        <>
          <h2 className="mt-2 break-words font-[var(--font-display)] text-3xl leading-tight">
            {active
              ? "Continue from step " + step
              : d.notes
                ? "Find your ending in “" + d.title + "”"
                : unit.title}
          </h2>
          <p className="mt-2 text-[var(--color-muted)]">
            {d.notes
              ? "Compare two versions of your tune."
              : trouble
                ? "Try an idea that needed another look."
                : "Recall a familiar idea."}{" "}
            {d.goal === "write"
              ? "Fit a chord to a note."
              : d.goal === "read"
                ? "Read a new note."
                : store.settings.muted || store.settings.masterVolume === 0
                  ? "Trace a new pair."
                  : "Hear a new pair."}{" "}
            Make an ending your own.
          </p>
          <div className="mt-4 flex items-center justify-between gap-4">
            <Button
              onClick={() => {
                save(d);
                setPaused(false);
              }}
            >
              {active ? "Resume session" : "Start today’s session"}
              <ArrowRight />
            </Button>
            <svg
              className="w-24 min-w-0 text-[var(--color-harmony)]"
              viewBox="0 0 112 50"
              aria-hidden="true"
            >
              {[12, 19, 26, 33, 40].map((y) => (
                <path key={y} d={"M0 " + y + "h112"} stroke="currentColor" opacity=".45" />
              ))}
              {[36.5, 29.5, 26, 19].map((y, i) => (
                <g key={i} transform={"translate(" + (16 + i * 26) + " " + y + ")"}>
                  <ellipse rx="5" ry="3.5" transform="rotate(-20)" fill="currentColor" />
                  <path d="M4 -1v-17" stroke="currentColor" strokeWidth="1.6" />
                </g>
              ))}
            </svg>
          </div>
        </>
      ) : (
        <>
          <div className="my-4 grid grid-cols-3 gap-2 text-sm">
            {["Recall", "Try it", "Make music"].map((s, i) => (
              <span
                key={s}
                aria-current={step === i + 1 ? "step" : undefined}
                className={
                  "border-b-2 pb-2 " +
                  (step > i ? "border-[var(--color-harmony)]" : "border-[var(--color-border)]")
                }
              >
                {i + 1}. {s}
              </span>
            ))}
          </div>
          {step === 1 ? (
            <DailyQuestion
              key="recall"
              title={d.title ?? unit.title}
              question={first}
              clips={first.clips}
              visual={d.visual}
              showNotes={() => save({ ...d, visual: true })}
              onAnswer={(recall, guided) =>
                save({ ...d, recall, recallGuided: guided, visual: undefined })
              }
            />
          ) : null}
          {step === 2 ? (
            <>
              <Result
                answer={d.recall!}
                correct={first.answer}
                why={first.why}
                guided={d.recallGuided}
              />
              <DailyQuestion
                key="transfer"
                title="A new example"
                question={second}
                clips={second.kind === "ear" ? [second.notes] : []}
                visual={d.visual}
                showNotes={() => save({ ...d, visual: true })}
                onAnswer={(transfer, assisted) =>
                  save(
                    { ...d, transfer, assisted },
                    assisted ? undefined : transfer === second.answer,
                  )
                }
              >
                {second.kind === "staff" ? (
                  <LessonFigure
                    visual={{
                      kind: "staff",
                      clef: "treble",
                      notes: second.notes,
                      neutral: true,
                      labels: ["?"],
                      alt: second.position!,
                      caption: second.position!,
                    }}
                  />
                ) : null}
              </DailyQuestion>
            </>
          ) : null}
          {step === 3 ? (
            <>
              <Result
                answer={d.transfer!}
                correct={second.answer}
                why={second.why}
                guided={d.assisted}
              />
              <p className="mt-3">{action[d.goal]}</p>
              {next ? (
                <p role="status">Saved in My music.</p>
              ) : (
                <LanternComposer source={d.notes} onSave={() => setNext(true)} />
              )}
              <Button onClick={() => save({ ...d, finished: true })}>
                {next ? "Finish session" : "Finish without saving a piece"}
              </Button>
            </>
          ) : null}
          <Button variant="ghost" onClick={() => setPaused(true)}>
            Pause session
          </Button>
        </>
      )}
    </section>
  );
}

function Result({
  answer,
  correct,
  why,
  guided,
}: {
  answer: string;
  correct: string;
  why: string;
  guided?: boolean;
}) {
  return (
    <p
      role="status"
      className="my-3 rounded-[var(--radius-md)] bg-[var(--color-ink-3)] p-3 text-sm leading-relaxed"
    >
      <strong>
        {guided ? "Visual practice · " : ""}
        {answer === correct
          ? "Correct."
          : "You chose " + answer + ". The answer is " + correct + "."}
      </strong>{" "}
      {why}
    </p>
  );
}

function DailyQuestion({
  title,
  question,
  clips,
  onAnswer,
  children,
  visual,
  showNotes,
}: {
  visual?: boolean;
  showNotes: () => void;
  title: string;
  question: { prompt: string; options: string[] };
  clips: number[][];
  onAnswer: (option: string, guided: boolean) => void;
  children?: React.ReactNode;
}) {
  const player = useTeachingPlayer();
  const [heard, setHeard] = useState<number[]>([]);

  const silent = Boolean(visual);
  const ready = silent || clips.every((_, i) => heard.includes(i));
  return (
    <div className="my-3 space-y-3">
      <p className="break-words text-sm text-[var(--color-muted)]">{title}</p>
      <h2 className="font-[var(--font-display)] text-2xl">{question.prompt}</h2>
      {children}
      {clips.length ? (
        <>
          <div className="flex flex-wrap gap-2">
            {clips.map((notes, i) => {
              const label = clips.length === 1 ? "new pair" : i ? "B" : "A";
              return (
                <Button
                  key={i}
                  variant="secondary"
                  disabled={player.muted}
                  onClick={() =>
                    player.play(examplePlan({ label, mode: "sequence", notes }), label, () =>
                      setHeard((prev) => (prev.includes(i) ? prev : [...prev, i])),
                    )
                  }
                >
                  <Volume2 />
                  Play {label}
                  {heard.includes(i) ? <span aria-label="played">✓</span> : null}
                </Button>
              );
            })}
            {player.state ? (
              <Button variant="outline" onClick={player.stop}>
                Stop
              </Button>
            ) : null}
          </div>
          {silent ? (
            <div className="text-sm">
              <p>Visual practice</p>
              {clips.map((notes, i) => (
                <p key={i}>
                  {clips.length === 2 ? (i ? "B · " : "A · ") : ""}
                  {notes.map((n) => noteName(n)).join(" → ")}
                </p>
              ))}
            </div>
          ) : (
            <Button
              variant="ghost"
              onClick={() => {
                player.stop();
                showNotes();
              }}
            >
              {player.muted ? "Continue with written notes" : "Use written notes"}
            </Button>
          )}
          {!ready ? (
            <p className="text-sm text-[var(--color-muted)]">
              {player.muted || player.error
                ? "Sound is unavailable. Choose written notes to continue."
                : "Play each clip through or choose written notes."}
            </p>
          ) : null}
        </>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {question.options.map((option) => (
          <Button
            key={option}
            disabled={!ready}
            variant="outline"
            className="h-auto min-h-11 whitespace-normal py-2 text-left"
            onClick={() => onAnswer(option, Boolean(clips.length && silent))}
          >
            {option}
          </Button>
        ))}
      </div>
    </div>
  );
}
