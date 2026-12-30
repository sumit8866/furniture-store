import { describe, expect, it } from "vitest";
import { connectionOf, countTry } from "@/server/limit";

const rule = { most: 3, minutes: 10 };

describe("tries of one visitor", () => {
  it("stops after the limit and starts again later", () => {
    const tries = new Map();
    const at = (minute: number) => countTry("code a", rule, minute * 60_000, tries);
    expect([at(0), at(1), at(2), at(3), at(9)]).toEqual([false, false, false, true, true]);
    expect(at(10)).toBe(false);
  });
  it("counts each visitor and each form alone", () => {
    const tries = new Map();
    for (let i = 0; i < 4; i++) countTry("code a", rule, 0, tries);
    expect(countTry("code b", rule, 0, tries)).toBe(false);
    expect(countTry("track a", rule, 0, tries)).toBe(false);
    expect(countTry("code a", rule, 0, tries)).toBe(true);
  });
  it("does not fill the memory", () => {
    const tries = new Map();
    for (let i = 0; i < 25_000; i++) countTry(`code ${i}`, rule, 0, tries);
    expect(tries.size).toBeLessThanOrEqual(20_000);
    expect(tries.has("code 24999")).toBe(true);
  });
  it("trusts only the address that our own server added", () => {
    expect(connectionOf("1.1.1.1, 2.2.2.2, 49.36.1.2")).toBe("49.36.1.2");
    expect(connectionOf("::ffff:127.0.0.1")).toBe("127.0.0.1");
    expect(connectionOf("2401:4900:1c2a:77f1:aaaa::1")).toBe(connectionOf("2401:4900:1c2a:77f1:bbbb::2"));
    expect(connectionOf("2401:db8::1")).toBe(connectionOf("2401:db8::beef:2"));
    expect(connectionOf(null)).toBe("unknown");
  });
});
