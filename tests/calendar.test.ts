import { describe, expect, it } from "vitest";
import { addDays, addMonths, isDay, longDay, shortDay, weeksOf } from "@/lib/calendar";

describe("the calendar", () => {
  it("steps over the ends of months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2026-12-31", -12)).toBe("2025-12-31");
    expect(addMonths("2026-01-15", -1)).toBe("2025-12-15");
  });
  it("shows whole weeks from Sunday, with every day of the month once", () => {
    for (let month = "2026-01-01"; month < "2029-01-01"; month = addMonths(month, 1)) {
      const days = weeksOf(month).flat();
      expect(days.length % 7).toBe(0);
      expect(longDay(days[0]!)).toMatch(/^Sunday/);
      expect(new Set(days).size).toBe(days.length);
      expect(days.filter((d) => d.startsWith(month.slice(0, 7)))).toHaveLength(Number(addDays(addMonths(month, 1), -1).slice(8)));
    }
  });
  it("writes days in words and knows what is not a day", () => {
    expect(shortDay("2026-12-05")).toBe("5 Dec 2026");
    expect(longDay("2026-12-31")).toBe("Thursday, 31 December 2026");
    expect(["2026-12-31", "2026-02-30", "", "31-12-2026"].map(isDay)).toEqual([true, false, false, false]);
  });
});
