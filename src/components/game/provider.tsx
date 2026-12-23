import { useEffect, useState, type ReactNode } from "react";
import { resumeAudio, setMasterGain } from "@/lib/game/audio";
import { useGameStore } from "@/lib/game/store";
import { SAVE_KEY, useSaveNotice } from "@/lib/game/save-storage";
import { KnightCrest } from "./crest";
import { OriginalSaveDownload } from "./progress-backup";

export function GameProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const notice = useSaveNotice();

  useEffect(() => {
    const persistApi = useGameStore.persist;
    const refresh = (startDay: boolean) => {
      // Browser storage is synchronous. Read the latest snapshot before any action writes.
      void persistApi.rehydrate();
      if (startDay) useGameStore.getState().hydrateDay();
      const { settings } = useGameStore.getState();
      setMasterGain(settings.muted ? 0 : settings.masterVolume);
      setReady(true);
    };
    refresh(true);
    const onVis = () => {
      if (document.visibilityState === "visible") {
        refresh(true);
        resumeAudio();
      }
    };
    const onStorage = (event: StorageEvent) => {
      if ((event.key === SAVE_KEY || event.key === null) && document.visibilityState === "visible")
        refresh(false);
    };
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-[var(--color-ink)] text-[var(--color-parchment)]">
        <KnightCrest size={96} />
        <p className="font-[var(--font-display)] text-2xl tracking-[-0.03em]">Harmony Knight</p>
        <p className="text-sm text-[var(--color-muted)]">Opening the hall…</p>
      </div>
    );
  }

  return (
    <>
      {notice && (
        <div className="border-b p-3 text-sm">
          <p role="status">{notice}</p>
          <OriginalSaveDownload />
        </div>
      )}
      {children}
    </>
  );
}
