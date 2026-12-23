import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { topicPlainName, topicWeights } from "@/lib/game/adapt";
import {
  createMixedSession,
  courseStudies,
  mixedStudiesFor,
  selectBoost,
  type MixedBoost,
  type MixedSession,
} from "@/lib/game/mixed-session";
import { useGameStore } from "@/lib/game/store";
import { todayKey } from "@/lib/game/study-session";
import { Button } from "@/components/ui/button";
import { KeySignature } from "./key-signature";
import { QuizScreen } from "./quiz-screen";
import { GameShell } from "./shell";

/**
 * Capture eligible studies and mastery at the start of each round. A restart
 * uses the latest practice results, with a fresh deterministic draw index.
 */
export function MixedScreen() {
  const [round, setRound] = useState(0);
  return <MixedRound key={round} round={round} restart={() => setRound((r) => r + 1)} />;
}

function MixedRound({ round, restart }: { round: number; restart: () => void }) {
  const grade = useGameStore((s) => s.gradeLevel);
  const progress = useGameStore((s) => s.unitProgress);
  const mastery = useGameStore((s) => s.mastery);
  const setupRef = useRef<{ session: MixedSession | null; boost: MixedBoost | null } | undefined>(
    undefined,
  );
  if (setupRef.current === undefined) {
    const weights = topicWeights(mastery);
    const session = createMixedSession(
      {
        grade,
        weights,
        completedStudies: courseStudies(progress),
        scaleMiss: useGameStore.getState().journey.scaleMiss,
      },
      { day: todayKey(), sessionIndex: round },
    );
    setupRef.current = {
      session,
      boost: session ? selectBoost(session.studies, weights) : null,
    };
  }
  const session = setupRef.current.session;
  const boost = setupRef.current.boost;

  if (!session) {
    const unlocked = mixedStudiesFor({ grade });
    return (
      <GameShell title="Mixed practice">
        <div className="flex flex-col gap-5">
          <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-ink-2)] p-6">
            <h2 className="font-[var(--font-display)] text-2xl tracking-[-0.03em]">
              Not enough studies to mix — yet.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--color-muted)]">
              Mixed practice shuffles every study you have unlocked into one endless session.
              {unlocked.length === 1 ? (
                <>
                  {" "}
                  So far that is just <strong>{unlocked[0]!.label}</strong> — and one study is not a
                  mix. Complete a rhythm lesson for unranked practice or unlock another study by
                  raising your grade.
                </>
              ) : (
                <>
                  {" "}
                  Your next study unlocks as your grade rises, and this room opens the moment two
                  are yours.
                </>
              )}
            </p>
            <Button asChild className="mt-5" variant="secondary">
              <Link to="/curriculum">See the learning path</Link>
            </Button>
          </div>
        </div>
      </GameShell>
    );
  }

  return (
    <QuizScreen
      title="Mixed practice"
      topicId={(ex) => String(ex.metadata?.topicId ?? "sensory")}
      make={() => session.next().exercise}
      endless
      onRestart={restart}
      intro={
        "Your studies, shuffled into one session. Exercises above your grade are unranked. End whenever you are done." +
        (boost
          ? ` More ${topicPlainName(boost.topicId)} this session — they've been shaky lately.`
          : "")
      }
      visual={(ex) =>
        ex.type === "key" && ex.metadata?.showStaff ? (
          <KeySignature tonic={String(ex.metadata?.tonic ?? "C")} />
        ) : null
      }
    />
  );
}
