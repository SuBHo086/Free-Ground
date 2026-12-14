import { describe, expect, it } from "vitest";
import { uniqueName } from "../image";
import { run } from "./convert-image";

describe("convert-image", () => {
  it("names the new file after the old one, never twice the same", () => {
    const used = new Set<string>();
    expect(uniqueName("holiday.PNG", "webp", used)).toBe("holiday.webp");
    expect(uniqueName("holiday.jpg", "webp", used)).toBe("holiday (2).webp");
    expect(uniqueName("Holiday.svg", "webp", used)).toBe("Holiday (3).webp");
    expect(uniqueName(".png", "jpg", used)).toBe("picture.jpg");
  });
  it("says clearly when the browser cannot convert (Node has no picture tools)", async () => {
    await expect(run([{ name: "a.png", data: new Uint8Array(8) }], { to: "jpg" }, {})).rejects.toThrow(/cannot convert pictures/);
  });
});
