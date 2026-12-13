import { z } from "zod";
import { COURSE_UNITS } from "./course.ts";
import { useGameStore, type GameSave } from "./store.ts";
import { resumeProgressSaving, SAVE_KEY } from "./save-storage.ts";
import { safeKeys, saveDate, validateData } from "./save-schema.ts";

export const MAX_BACKUP_BYTES = 2_000_000;
export type ProgressBackup = {
  format: "harmony-knight-progress";
  version: 1;
  exportedAt: string;
  data: GameSave;
};
export function makeProgressBackup(state: unknown = useGameStore.getState()): string {
  const backup: ProgressBackup = {
    format: "harmony-knight-progress",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: validateData(state),
  };
  return JSON.stringify(backup, null, 2);
}
export function readProgressBackup(text: string): ProgressBackup {
  if (new TextEncoder().encode(text).length > MAX_BACKUP_BYTES)
    throw new Error("Choose a Harmony Knight backup smaller than 2 MB.");
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("This file is not valid JSON. Choose an exported Harmony Knight backup.");
  }
  safeKeys(value);
  const parsed = z
    .object({
      format: z.literal("harmony-knight-progress"),
      version: z.literal(1),
      exportedAt: saveDate,
      data: z.unknown(),
    })
    .strict()
    .safeParse(value);
  if (!parsed.success) throw new Error("This is not a supported Harmony Knight progress backup.");
  return { ...parsed.data, data: validateData(parsed.data.data) };
}
export function backupSummary(backup: ProgressBackup) {
  return {
    lessons: COURSE_UNITS.filter((u) => backup.data.unitProgress[u.id]?.completedAt).length,
    pieces: backup.data.creations.length,
    points: backup.data.harmonyPoints,
  };
}
/** Write successfully before changing the in-memory store; quota errors leave the current session intact. */
export function restoreProgressBackup(
  backup: ProgressBackup,
  storage: Pick<Storage, "setItem"> = localStorage,
) {
  const data = validateData(backup.data);
  storage.setItem(SAVE_KEY, JSON.stringify({ state: data, version: 0 }));
  resumeProgressSaving();
  useGameStore.setState({ ...data, hydrated: true });
}
