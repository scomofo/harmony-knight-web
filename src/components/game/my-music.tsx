import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Music2, Play, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGameStore } from "@/lib/game/store";
import { creationPlan, freshCreation, CHAPTER_CREATIONS } from "@/lib/game/creations";
import { noteName } from "@/lib/game/music";
import { useTeachingPlayer } from "./use-teaching-player";
import { cn } from "@/lib/utils";

export function LanternComposer({ source, onSave }: { source?: number[]; onSave?: () => void }) {
  const save = useGameStore((s) => s.saveVariation);
  const [title, setTitle] = useState(source ? "Lantern Call · variation" : "My Lantern Call");
  const [ending, setEnding] = useState(source?.[3] === 62 ? 62 : 60);
  const [message, setMessage] = useState("");
  const player = useTeachingPlayer();
  const notes = [...(source ?? [60, 62, 64]).slice(0, 3), ending];
  const draft = { ...freshCreation(1), notes, title, tempo: 120 };
  return (
    <section
      aria-label="Lantern Call"
      className="my-4 space-y-3 rounded-[var(--radius-md)] border border-[var(--color-border-strong)] bg-[var(--color-ink)] p-4 text-[var(--color-parchment)]"
    >
      <h3 className="font-[var(--font-display)] text-xl">How should Lantern Call end?</h3>
      <p className="text-sm text-[var(--color-muted)]">
        Hum or trace the shape. Try both endings. Which feels more settled?
      </p>
      <div className="grid h-24 grid-cols-4 items-center gap-2" aria-label="Melodic contour">
        {notes.map((n, i) => (
          <span
            key={i}
            style={{
              transform:
                "translateY(" + (Math.max(...notes) + Math.min(...notes) - 2 * n) * 2 + "px)",
            }}
            className={cn(
              "rounded-full border py-2 text-center text-sm font-semibold",
              i === 3 ? "border-[var(--color-harmony)]" : "border-[var(--color-border-strong)]",
              player.state?.index === i
                ? "bg-[var(--color-harmony)] text-[var(--color-ink)]"
                : "bg-[var(--color-ink-3)]",
            )}
          >
            {noteName(n)}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {[60, 62].map((n) => (
          <Button
            key={n}
            aria-pressed={ending === n}
            variant={ending === n ? "default" : "outline"}
            onClick={() => {
              setEnding(n);
              setMessage("");
              if (!player.muted)
                player.play(
                  creationPlan(1, { ...draft, notes: [...notes.slice(0, 3), n] }),
                  "Ending",
                );
            }}
          >
            {!player.muted ? <Play className="size-4" /> : null}End on {n === 60 ? "C" : "D"}
          </Button>
        ))}
        {player.state ? (
          <Button variant="ghost" onClick={player.stop}>
            <Square />
            Stop
          </Button>
        ) : null}
      </div>
      {player.error ? <p role="status">Sound unavailable. Follow the four notes above.</p> : null}
      <label className="block text-sm">
        Piece name
        <input
          className="mt-1 min-h-11 w-full rounded border border-[var(--color-border-strong)] bg-[var(--color-ink-2)] px-3 text-base"
          value={title}
          maxLength={80}
          onChange={(e) => {
            setTitle(e.target.value);
            setMessage("");
          }}
        />
      </label>
      <Button
        onClick={() => {
          if (!save(1, draft)) {
            setMessage("Collection full. Edit a saved piece to keep a change.");
            return;
          }
          setMessage("Saved in My music. Find your ending on another day.");
          onSave?.();
        }}
        disabled={message.startsWith("Saved")}
      >
        Keep my ending
      </Button>
      {message ? (
        <p role="status" className="text-sm text-[var(--color-harmony)]">
          {message}
        </p>
      ) : null}
    </section>
  );
}

export function MyMusic() {
  const pieces = useGameStore((s) => s.creations);
  const load = useGameStore((s) => s.loadCreation);
  const latest = pieces.at(-1);
  const player = useTeachingPlayer();
  const [warning, setWarning] = useState(false);
  return (
    <section
      aria-label="My music"
      className="rounded-[var(--radius-xl)] border border-[var(--color-border)] bg-[var(--color-ink-2)] p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-harmony)]">
          <Music2 className="size-4" />
          My music
        </h2>
        <Link
          to="/create/$chapter"
          hash={latest ? "collection" : undefined}
          params={{ chapter: String(latest?.chapter ?? 1) }}
          className="inline-flex min-h-11 items-center text-sm underline"
        >
          {pieces.length ? "All saved music (" + pieces.length + ")" : "Open the editor"}
        </Link>
      </div>
      {latest ? (
        <>
          <h3 className="break-words font-[var(--font-display)] text-2xl">{latest.title}</h3>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {CHAPTER_CREATIONS[latest.chapter]!.title} · {latest.tempo} BPM
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="secondary"
              disabled={player.muted}
              onClick={() =>
                player.state
                  ? player.stop()
                  : player.play(creationPlan(latest.chapter, latest), latest.title)
              }
            >
              {player.state ? (
                <>
                  <Square />
                  Stop
                </>
              ) : (
                <>
                  <Play />
                  {player.muted ? "Muted" : "Play"}
                </>
              )}
            </Button>
            <Button variant="outline" asChild>
              <Link
                to="/create/$chapter"
                params={{ chapter: String(latest.chapter) }}
                onClick={(e) => {
                  if (!load(latest.id)) {
                    e.preventDefault();
                    setWarning(true);
                  }
                }}
              >
                Edit piece
              </Link>
            </Button>
          </div>
          {warning ? (
            <p role="status">Save your draft in the editor before switching pieces.</p>
          ) : null}
          {player.error ? (
            <p role="status">Sound unavailable. Open the editor to see your music.</p>
          ) : null}
        </>
      ) : (
        <details>
          <summary className="cursor-pointer py-2 font-[var(--font-display)] text-xl">
            Make your first four-note tune
          </summary>
          <LanternComposer />
        </details>
      )}
    </section>
  );
}
