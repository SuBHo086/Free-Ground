import { describe, expect, it } from "vitest";
import { dockLabel } from "./dockStore";

describe("action button text", () => {
  it("names the job, and adds the count only for several files", () => {
    expect(dockLabel("Compress PDF", true, 0)).toBe("Compress PDF");
    expect(dockLabel("Compress PDF", true, 1)).toBe("Compress PDF");
    expect(dockLabel("Merge PDF", true, 3)).toBe("Merge PDF · 3 files");
    expect(dockLabel("Rotate PDF", false, 1)).toBe("Rotate PDF");
  });
});
