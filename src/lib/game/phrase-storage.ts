const PREFIX = "shared-phrase-v1:";

export function phraseStorageKey(instrument: string): string {
  return PREFIX + instrument;
}

export function clearPhraseProgress(storage: Storage): void {
  for (let index = storage.length - 1; index >= 0; index--) {
    const key = storage.key(index);
    if (key?.startsWith(PREFIX)) storage.removeItem(key);
  }
}
