const SAVE = "harmony-knight-save";
const RECOVERY = "harmony-knight-unreadable-save";

export function createGameStorage(getStorage: () => Storage) {
  let unreadable: string | null = null;
  let memoryOnly = false;
  const memory = new Map<string, string>();
  return {
    getItem(key: string) {
      if (memoryOnly) return memory.get(key) ?? null;
      let raw: string | null;
      try { raw = getStorage().getItem(key); }
      catch { memoryOnly = true; return null; }
      if (raw === null || key !== SAVE) return raw;
      try { JSON.parse(raw); return raw; }
      catch {
        unreadable = raw;
        // Keep the only copy intact if a quota or permissions error prevents archiving.
        try { getStorage().setItem(RECOVERY, raw); }
        catch { memoryOnly = true; }
        return null;
      }
    },
    setItem(key: string, value: string) {
      if (memoryOnly) { memory.set(key, value); return; }
      // Keep quota errors visible to callers importing a backup.
      getStorage().setItem(key, value);
    },
    removeItem(key: string) {
      if (memoryOnly) memory.delete(key);
      else getStorage().removeItem(key);
    },
    recovery(): string | null {
      try { return unreadable ?? getStorage().getItem(RECOVERY); }
      catch { return unreadable; }
    },
    usingMemory: () => memoryOnly,
  };
}

export const gameStorage = createGameStorage(() => localStorage);
