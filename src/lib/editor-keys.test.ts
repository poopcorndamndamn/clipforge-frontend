import { describe, expect, it } from "vitest";
import { radioFocusTarget, shortcutBlocked } from "./editor-keys";

/** An element that matches the given simple selectors, e.g. ["button", "[role=radio]"]. */
const el = (...is: string[]) => ({ closest: (selector: string) => (selector.split(",").some((s) => is.includes(s.trim())) ? {} : null) });
const press = (key: string, over = {}) => ({ key, ...over });

describe("shortcutBlocked", () => {
  it("keeps seek, in, out and loop working after a button was clicked, and leaves Space to the button", () => {
    for (const key of ["i", "o", "l", "ArrowLeft", "ArrowRight"]) expect(shortcutBlocked(press(key), el("button"))).toBe(false);
    expect(shortcutBlocked(press(" "), el("button"))).toBe(true);
    expect(shortcutBlocked(press(" "), el("a"))).toBe(true);
  });
  it("leaves the arrows to radios and tabs, but not the letters", () => {
    for (const role of ["[role=radio]", "[role=tab]"]) {
      expect(shortcutBlocked(press("ArrowRight"), el("button", role))).toBe(true);
      expect(shortcutBlocked(press("i"), el("button", role))).toBe(false);
    }
  });
  it("stays out of text fields, sliders and dropdowns completely", () => {
    for (const is of ["input", "textarea", "select", "[role=slider]", "[role=combobox]"]) {
      for (const key of [" ", "i", "ArrowLeft"]) expect(shortcutBlocked(press(key), el(is))).toBe(true);
    }
    expect(shortcutBlocked(press("i"), { ...el(), isContentEditable: true })).toBe(true);
  });
  it("runs with nothing focused, and never with a browser modifier", () => {
    for (const key of [" ", "i", "ArrowLeft"]) expect(shortcutBlocked(press(key), el())).toBe(false);
    for (const mod of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) expect(shortcutBlocked(press("ArrowLeft", mod), el())).toBe(true);
  });
});

describe("radioFocusTarget", () => {
  it("moves one option at a time and wraps at both ends", () => {
    expect(radioFocusTarget(press("ArrowRight"), 0, 4)).toBe(1);
    expect(radioFocusTarget(press("ArrowDown"), 3, 4)).toBe(0);
    expect(radioFocusTarget(press("ArrowLeft"), 0, 4)).toBe(3);
    expect(radioFocusTarget(press("ArrowUp"), 2, 4)).toBe(1);
    expect(radioFocusTarget(press("Home"), 2, 4)).toBe(0);
    expect(radioFocusTarget(press("End"), 1, 4)).toBe(3);
  });
  it("leaves Space and Enter to the button, which is what chooses the option", () => {
    expect(radioFocusTarget(press(" "), 1, 4)).toBeNull();
    expect(radioFocusTarget(press("Enter"), 1, 4)).toBeNull();
  });
  it("leaves browser shortcuts such as Alt+Left alone", () => {
    expect(radioFocusTarget(press("ArrowLeft", { altKey: true }), 1, 4)).toBeNull();
    expect(radioFocusTarget(press("ArrowRight", { ctrlKey: true }), 1, 4)).toBeNull();
    expect(radioFocusTarget(press("ArrowLeft", { metaKey: true }), 1, 4)).toBeNull();
  });
});
