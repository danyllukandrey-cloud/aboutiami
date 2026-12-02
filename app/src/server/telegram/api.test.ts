import { describe, expect, it } from "vitest";
import { splitMessage } from "./api";

describe("splitMessage", () => {
  it("keeps a short message whole", () => {
    expect(splitMessage("  Привіт  ")).toEqual(["Привіт"]);
  });

  it("cuts a long message at paragraph breaks, within the limit", () => {
    const paragraph = "слово ".repeat(60).trim();
    const parts = splitMessage([paragraph, paragraph, paragraph].join("\n\n"), 800);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 800)).toBe(true);
    expect(parts.join(" ").replace(/\s+/g, " ")).toBe([paragraph, paragraph, paragraph].join(" "));
  });

  it("cuts text without any breaks by length", () => {
    const parts = splitMessage("a".repeat(2500), 1000);
    expect(parts.map((p) => p.length)).toEqual([1000, 1000, 500]);
  });
});
