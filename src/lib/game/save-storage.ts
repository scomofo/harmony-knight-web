import { create } from "zustand";
import type { PersistStorage, StorageValue } from "zustand/middleware";
import type { GameSave } from "./store.ts";

export const SAVE_KEY = "harmony-knight-save";
export const useSaveNotice = create<string>(() => "");
/** Exact browser text for manual recovery. A tab-only backup cannot recover these bytes. */
export const useProtectedSave = create<string | null>(() => null);

let sessionSave: StorageValue<GameSave> | null = null;
let protectOriginal = false;
let lastStored: string | null = null;

/** Called after explicit replacement or reset of the browser's original save. */
export function resumeProgressSaving() {
  protectOriginal = false;
}

export function createProgressStorage(
  validate: (data: unknown) => GameSave,
): PersistStorage<GameSave> {
  return {
    getItem(name) {
      if (typeof window === "undefined") return null;
      let raw: string | null = null;
      try {
        raw = window.localStorage.getItem(name);
        // A quota error must not roll back this tab's progress when it regains focus.
        if (!protectOriginal && raw === lastStored) return sessionSave;
        const saved = raw === null ? null : JSON.parse(raw);
        if (
          raw !== null &&
          (!saved?.state ||
            typeof saved.state !== "object" ||
            Array.isArray(saved.state) ||
            (saved.version !== undefined && saved.version !== 0))
        ) {
          throw new Error("Unrecognized save format");
        }
        sessionSave = saved
          ? { ...saved, state: validate(saved.state) }
          : protectOriginal
            ? sessionSave
            : null;
        lastStored = raw;
        protectOriginal = false;
        useProtectedSave.setState(null);
        useSaveNotice.setState("");
      } catch {
        protectOriginal = true;
        if (raw !== null) useProtectedSave.setState(raw);
        useSaveNotice.setState(
          "Your browser save could not be read. Progress stays in this tab. Export this session or restore a backup in Settings.",
        );
      }
      return sessionSave;
    },
    setItem(name, value) {
      if (typeof window === "undefined") return;
      sessionSave = value;
      if (protectOriginal) return;
      try {
        const raw = JSON.stringify(value);
        window.localStorage.setItem(name, raw);
        lastStored = raw;
        useProtectedSave.setState(null);
        useSaveNotice.setState("");
      } catch {
        useSaveNotice.setState(
          "Your browser could not save these changes. Export your progress in Settings before closing this tab.",
        );
      }
    },
    removeItem(name) {
      if (typeof window === "undefined") return;
      window.localStorage.removeItem(name);
      sessionSave = null;
      lastStored = null;
      protectOriginal = false;
      useProtectedSave.setState(null);
      useSaveNotice.setState("");
    },
  };
}
