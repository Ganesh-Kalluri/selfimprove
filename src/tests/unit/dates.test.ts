import { describe, expect, it } from "vitest";
import { addLocalDays, toLocalDateKey } from "../../common/dates";

describe("local date helpers", () => {
  it("formats local date keys without using UTC slicing", () => {
    expect(toLocalDateKey(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });

  it("adds calendar days in local time", () => {
    expect(toLocalDateKey(addLocalDays(new Date(2026, 0, 1), 6))).toBe("2026-01-07");
  });
});
