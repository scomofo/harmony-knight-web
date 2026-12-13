/** Preserve native keyboard activation, focused inputs, shortcuts and key repeat. */
export function ignoreGameKey(event: KeyboardEvent, { allowButtons = false } = {}): boolean {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return true;
  const target = event.target;
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest("input, textarea, select, a, [contenteditable='true'], [role='slider']") ||
      (!allowButtons && target.closest("button")),
  );
}
