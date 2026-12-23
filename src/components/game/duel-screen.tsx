import { useEffect, useMemo, useRef, useState } from "react";
import {
  playChord,
  playLevelUp,
  playMidi,
  playProgression,
  playSuccess,
  stopTones,
} from "@/lib/game/audio";
import {
  generateCantusFirmus,
  harmonyMeterDelta,
  plainMoveMessage,
  safePitches,
  suggestGhostResolution,
  validateMove,
  violationLabel,
  type DuelNote,
  type GhostResolution,
  type TurnResult,
} from "@/lib/game/duel";
import { noteName } from "@/lib/game/music";
import { sessionRng } from "@/lib/game/study-session";
import { useGameStore } from "@/lib/game/store";
import { Button } from "@/components/ui/button";
import { HarmonyMeter } from "./harmony-meter";
import { MiniPiano } from "./piano";
import { SessionSummary } from "./session-summary";
import { GameShell } from "./shell";
import { Staff } from "./staff";

export function DuelScreen() {
  const store = useGameStore();
  const [sessionGrade, setSessionGrade] = useState(store.gradeLevel);
  const beginner = sessionGrade <= 1;
  const firstDuel = store.duelWins === 0;
  const [cues, setCues] = useState(beginner);
  const [usedCue, setUsedCue] = useState(beginner);
  const [guided, setGuided] = useState(false);
  const silent = store.settings.muted || store.settings.masterVolume <= 0;
  const fromMidi = 60;
  const toMidi = beginner ? 76 : 79;
  const startMeter = beginner ? 0.4 : 0.2;
  const winAt = beginner ? 0.5 : 0.7;

  const duelIndexRef = useRef(0);
  const [cantus, setCantus] = useState(() =>
    generateCantusFirmus(store.gradeLevel, { firstDuel, rng: sessionRng("duel", 0) }),
  );
  const [user, setUser] = useState<DuelNote[]>([]);
  const [history, setHistory] = useState<TurnResult[]>([]);
  const [meter, setMeter] = useState(startMeter);
  const [ghost, setGhost] = useState<GhostResolution | null>(null);
  const [message, setMessage] = useState(
    beginner
      ? "The Sentinel sings the lower note. Answer with a glowing key above it."
      : "Place a tone above the cantus. Thirds and sixths are favored.",
  );
  const [complete, setComplete] = useState(false);
  const [sessionPoints, setSessionPoints] = useState(0);
  const [validCount, setValidCount] = useState(0);
  const [attemptCount, setAttemptCount] = useState(0);
  const [highlight, setHighlight] = useState<number | null>(null);
  const [leveled, setLeveled] = useState<number | null>(null);
  const attemptedTurn = useRef(-1);
  const closed = useRef(false);

  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      stopTones();
    };
  }, []);

  const turn = user.length;
  const current = cantus[turn] ?? null;
  const prevC = turn > 0 ? cantus[turn - 1] : null;
  const prevU = turn > 0 ? user[turn - 1] : null;

  const safe = useMemo(
    () =>
      current
        ? safePitches({
            cantusNote: current,
            previousCantusNote: prevC,
            previousUserNote: prevU,
            fromMidi,
            toMidi,
          }).filter((midi) => midi > current.midi)
        : [],
    [current, prevC, prevU, fromMidi, toMidi],
  );

  const hint = useMemo(
    () =>
      current
        ? suggestGhostResolution({
            cantusNote: current,
            previousCantusNote: prevC,
            previousUserNote: prevU,
          })
        : null,
    [current, prevC, prevU],
  );

  const start = (rematch = false) => {
    stopTones();
    closed.current = false;
    setSessionGrade(store.gradeLevel);
    const nextBeginner = store.gradeLevel <= 1;
    const showCues = nextBeginner && !rematch;
    setCues(showCues);
    setUsedCue(showCues);
    setGuided(false);
    const next = rematch
      ? cantus
      : generateCantusFirmus(store.gradeLevel, {
          firstDuel: store.duelWins === 0,
          rng: sessionRng("duel", (duelIndexRef.current += 1)),
        });
    setCantus(next);
    setUser([]);
    setHistory([]);
    setMeter(nextBeginner ? 0.4 : 0.2);
    setGhost(null);
    setComplete(false);
    setSessionPoints(0);
    setValidCount(0);
    setAttemptCount(0);
    setHighlight(null);
    setLeveled(null);
    attemptedTurn.current = -1;
    setMessage(
      rematch
        ? "Same phrase. Try the line without highlighted answers."
        : showCues
          ? "New phrase. Stay above them. Glowing keys blend."
          : "A new cantus. Stay above it. Prefer thirds and sixths.",
    );
    playMidi(next[0]!.midi, 0.5);
  };

  const playMove = (midi: number) => {
    if (!current || closed.current) return;
    stopTones();
    setHighlight(midi);
    const candidate = { midi };
    const result = validateMove({
      cantusNote: current,
      userNote: candidate,
      previousCantusNote: prevC,
      previousUserNote: prevU,
    });
    const firstAttempt = attemptedTurn.current !== turn;
    attemptedTurn.current = turn;
    if (firstAttempt) setAttemptCount((n) => n + 1);
    playChord([current.midi, midi], 0.7);

    if (!result.isValid || midi === current.midi) {
      setGuided(true);
      const g = suggestGhostResolution({
        cantusNote: current,
        previousCantusNote: prevC,
        previousUserNote: prevU,
      });
      setGhost(g);
      const why =
        midi === current.midi
          ? "That is a unison. Choose a higher key for this exercise."
          : result.violations.length > 0
            ? result.violations.map(violationLabel).join(" · ")
            : "That clashes. Try the suggested third above their note.";
      setMessage(why);
      if (firstAttempt) store.recordDuel(false, 0, usedCue);
      return;
    }

    if (usedCue) setGuided(true);
    setUsedCue(cues);
    const acceptedGhost = Boolean(ghost && midi === ghost.suggestedNote.midi);
    const delta = harmonyMeterDelta(result, acceptedGhost);
    const nextMeter = Math.max(0, Math.min(1, meter + delta));
    const pts = firstAttempt
      ? Math.round(
          (result.quality === "imperfectConsonance" ? 16 : 12) * (acceptedGhost ? 1.15 : 1),
        )
      : 0;
    const nextUser = [...user, candidate];
    const nextHistory: TurnResult[] = [
      ...history,
      {
        cantusNote: current,
        userNote: candidate,
        quality: result.quality,
        wasDissonanceResolved: acceptedGhost,
      },
    ];
    setUser(nextUser);
    setHistory(nextHistory);
    setMeter(nextMeter);
    setGhost(null);
    setValidCount((n) => n + Number(firstAttempt));
    setSessionPoints((p) => p + pts);
    const judged = firstAttempt ? store.recordDuel(true, pts, usedCue) : null;
    if (judged?.leveledUp) {
      playLevelUp();
      setLeveled(judged.newGrade);
    }
    setMessage(
      `${plainMoveMessage(midi - current.midi, result.quality)}${
        acceptedGhost ? " Ghost accepted." : ""
      }`,
    );

    if (nextUser.length >= cantus.length) {
      closed.current = true;
      setComplete(true);
      if (nextMeter >= winAt) {
        store.winDuel();
        setSessionPoints((p) => p + 40);
        playSuccess();
        setMessage("The Sentinel yields. Harmony holds.");
      } else {
        setMessage("Phrase complete. Blend a few more next time and the meter will fill.");
      }
    }
  };

  const acceptGhost = () => {
    if (ghost) playMove(ghost.suggestedNote.midi);
  };

  const phrase = useMemo(
    () =>
      cantus.map((n, i) => ({
        cantus: n.midi,
        user: user[i]?.midi,
      })),
    [cantus, user],
  );

  return (
    <GameShell title="Counterpoint Duel">
      <div className="flex flex-col gap-5">
        {!store.duelIntroSeen ? (
          <div className="rounded-[var(--radius-xl)] border border-[var(--color-border-strong)] bg-[var(--color-ink-2)] p-5">
            <p className="text-xs uppercase tracking-[0.16em] text-[var(--color-harmony)]">
              First duel
            </p>
            <h2 className="mt-1 font-[var(--font-display)] text-2xl tracking-[-0.03em]">
              Answer above the Sentinel
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-[var(--color-muted)]">
              <li>They sing the lower note. You pick a higher key that blends.</li>
              <li>Show safe keys for help, or try a third or a sixth on your own.</li>
              <li>No clock. If you clash, a ghost will show a good choice. Tap it.</li>
            </ul>
            <Button className="mt-4" onClick={() => store.markDuelIntroSeen()}>
              I’m ready
            </Button>
          </div>
        ) : (
          <p className="text-sm text-[var(--color-muted)] text-pretty">
            Stay above their note. Practise one note against each bass note, with no clock.
          </p>
        )}
        <HarmonyMeter value={meter} />
        <div className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-ink-2)] p-4">
          <p className="text-xs uppercase tracking-[0.14em] text-[var(--color-muted)]">
            Turn {Math.min(turn + 1, cantus.length)} / {cantus.length}
            {current ? ` · they sing ${noteName(current.midi)}` : ""}
          </p>
          {current ? (
            <Staff
              midi={current.midi}
              confidence={0.55}
              revealName
              ghost={Boolean(ghost)}
              silent={silent}
            />
          ) : (
            <p className="py-8 text-center text-sm text-[var(--color-muted)]">Phrase complete.</p>
          )}
          <p role="status" className="mt-2 text-sm text-[var(--color-parchment)]">
            {message}
          </p>
          {ghost ? (
            <div className="mt-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-ink-3)] p-3">
              <p className="text-sm text-[var(--color-harmony)]">
                Ghost · {noteName(ghost.suggestedNote.midi)}
              </p>
              <p className="mt-1 text-sm text-[var(--color-muted)]">{ghost.reason}</p>
              <Button size="sm" className="mt-3" onClick={acceptGhost}>
                Place {noteName(ghost.suggestedNote.midi)}
              </Button>
            </div>
          ) : cues && hint && current ? (
            <p className="mt-2 text-sm text-[var(--color-muted)]">
              Hint: {noteName(hint.suggestedNote.midi)} glows strongest.
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {phrase.map((p, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                stopTones();
                playChord(p.user != null ? [p.cantus, p.user] : [p.cantus], 0.7);
              }}
              className="rounded-full border border-[var(--color-border)] px-2 py-1 font-mono text-xs tabular-nums text-[var(--color-muted)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-parchment)]"
            >
              {noteName(p.cantus)}
              {p.user != null ? ` / ${noteName(p.user)}` : ""}
            </button>
          ))}
        </div>
        <MiniPiano
          fromMidi={fromMidi}
          toMidi={toMidi}
          onPlay={playMove}
          highlighted={highlight}
          disabled={complete}
          safeMidis={cues ? safe : []}
          hintMidi={ghost?.suggestedNote.midi ?? (cues ? hint?.suggestedNote.midi : null) ?? null}
          dimUnsafe={cues}
        />
        <p className="text-sm text-[var(--color-muted)]">
          Only first tries without highlighted answers count toward the grade. Guided practice still
          earns points. Corrections help finish the phrase.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              if (!cues) setUsedCue(true);
              setCues(!cues);
            }}
          >
            {cues ? "Hide safe keys" : "Show safe keys"}
          </Button>
          <Button variant="secondary" onClick={() => start()}>
            New phrase
          </Button>
          {current ? (
            <Button
              variant="ghost"
              onClick={() => {
                stopTones();
                playMidi(current.midi);
              }}
            >
              Hear them
            </Button>
          ) : null}
          <Button variant="ghost" onClick={stopTones}>
            Stop sound
          </Button>
          <Button
            variant="outline"
            disabled={complete}
            onClick={() => {
              closed.current = true;
              stopTones();
              setComplete(true);
            }}
          >
            End phrase
          </Button>
        </div>
      </div>
      {complete ? (
        <SessionSummary
          title={
            user.length < cantus.length
              ? "Duel ended"
              : guided
                ? "Completed with guidance"
                : meter >= winAt
                  ? "Duel won"
                  : "Phrase complete"
          }
          correct={validCount}
          total={attemptCount}
          accuracyLabel="First try"
          points={sessionPoints}
          streak={store.currentStreak}
          leveledUp={leveled != null}
          newGrade={leveled ?? undefined}
          details={
            user.length === cantus.length ? (
              <>
                <p>
                  {meter >= winAt ? "Phrase bonus +40 included." : "Phrase complete."}{" "}
                  {guided
                    ? "Try the same bass line without highlighted answers."
                    : "You chose every upper note independently."}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    disabled={silent}
                    onClick={() => {
                      stopTones();
                      playProgression(
                        history.map((pair) => [pair.cantusNote.midi, pair.userNote.midi]),
                        0.75,
                        0.7,
                      );
                    }}
                  >
                    Hear both voices
                  </Button>
                  <Button variant="ghost" onClick={stopTones}>
                    Stop sound
                  </Button>
                  <Button variant="outline" onClick={() => start(true)}>
                    Rematch without hints
                  </Button>
                </div>
              </>
            ) : null
          }
          onAgain={() => start()}
        />
      ) : null}
    </GameShell>
  );
}
