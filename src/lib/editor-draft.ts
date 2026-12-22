/**
 * The clip editor works on a local draft that saves itself. When the server's copy changes for another reason (a style is
 * applied, Auto-polish runs or is undone, a note is followed), the draft takes over just the fields that changed there.
 */
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/**
 * `synced` is the server copy the draft last saw and `next` the one that just arrived. Fields with an edit still on its way to
 * the server (`unsaved`) keep the owner's value. Returns the same `draft` object when nothing has to change.
 */
export function mergeServerDraft<T extends object>(draft: T, synced: T, next: T, unsaved: Partial<T>): T {
  const changed = (Object.keys(synced) as (keyof T)[]).filter((k) => !(k in unsaved) && !same(synced[k], next[k]) && !same(draft[k], next[k]));
  if (!changed.length) return draft;
  return { ...draft, ...(Object.fromEntries(changed.map((k) => [k, next[k]])) as Partial<T>) };
}

/**
 * The new baseline after one of the draft's own saves came back: only the fields that were sent count as seen. Anything else that
 * differs in `saved` was changed on the server meanwhile, and stays different so the next `mergeServerDraft` brings it in.
 */
export function acknowledgeSave<T extends object>(synced: T, saved: T, sent: Partial<T>): T {
  const keys = Object.keys(sent) as (keyof T)[];
  return { ...synced, ...(Object.fromEntries(keys.map((k) => [k, saved[k]])) as Partial<T>) };
}
