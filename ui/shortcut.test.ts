import { describe, expect, it } from "vitest";
import { checkShortcut, pretty } from "./shortcut";

const k = (code: string, m: string) => ({ code, ctrl: m.includes("c"), alt: m.includes("a"), shift: m.includes("s"), meta: m.includes("w") });

describe("quick menu shortcut rules", () => {
  it("accepts strong combinations", () => {
    expect(checkShortcut(k("KeyF", "ca"))).toEqual({ ok: true, shortcut: "ctrl+alt+f" });
    expect(checkShortcut(k("KeyG", "as"))).toEqual({ ok: true, shortcut: "alt+shift+g" });
    expect(checkShortcut(k("F9", "cas"))).toEqual({ ok: true, shortcut: "ctrl+alt+shift+f9" });
  });
  it("refuses everyday and taken keys", () => {
    expect(checkShortcut(k("KeyC", "c")).ok).toBe(false); // Ctrl+C
    expect(checkShortcut(k("KeyT", "cs")).ok).toBe(false); // Ctrl+Shift+T: browsers
    expect(checkShortcut(k("KeyE", "ca")).ok).toBe(false); // AltGr+E types €
    expect(checkShortcut(k("Delete", "ca")).ok).toBe(false);
    expect(checkShortcut(k("KeyF", "caw")).ok).toBe(false); // Windows key
    expect(checkShortcut(k("Space", "ca")).ok).toBe(false);
  });
  it("shows keys nicely", () => expect(pretty("ctrl+alt+f")).toBe("Ctrl + Alt + F"));
});
