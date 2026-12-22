/**
 * Keyboard rules for the clip editor, kept apart from React so they can be tested: which page-wide shortcuts stand aside for
 * the control that has focus, and where the arrow keys go inside a radio group.
 */
export interface KeyPress {
  key: string;
  altKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
}

/** The part of an element the shortcut rule looks at. */
export interface FocusedElement {
  isContentEditable?: boolean;
  closest(selector: string): unknown;
}

const withModifier = (e: KeyPress) => !!(e.altKey || e.ctrlKey || e.metaKey);

/** These take every key themselves: typing, or (closed dropdowns) jumping to an option by its first letter. */
const TAKES_ALL = "input, textarea, select, [role=slider], [role=combobox], [role=listbox], [role=menu]";
/** These move between their own options with the arrow keys. */
const TAKES_ARROWS = "[role=radio], [role=tab]";
/** Space presses these. */
const TAKES_SPACE = "button, a, summary, [role=button], [role=radio], [role=tab], [role=checkbox], [role=switch]";

/** Whether the focused element needs this key itself, so the page's shortcut must not run. */
export function shortcutBlocked(e: KeyPress, focused: FocusedElement): boolean {
  if (withModifier(e) || focused.isContentEditable || focused.closest(TAKES_ALL)) return true;
  if (e.key === " ") return !!focused.closest(TAKES_SPACE);
  if (e.key.startsWith("Arrow")) return !!focused.closest(TAKES_ARROWS);
  return false;
}

/**
 * Which option of a radio group a key moves focus to, or null when the key is not for the group. It only moves focus: choosing
 * is left to Space or Enter, so passing over an option never saves it. Alt, Ctrl and Cmd combinations belong to the browser
 * (Alt+Left is Back).
 */
export function radioFocusTarget(e: KeyPress, index: number, count: number): number | null {
  if (withModifier(e) || count < 1) return null;
  if (e.key === "ArrowRight" || e.key === "ArrowDown") return (index + 1) % count;
  if (e.key === "ArrowLeft" || e.key === "ArrowUp") return (index - 1 + count) % count;
  if (e.key === "Home") return 0;
  if (e.key === "End") return count - 1;
  return null;
}
