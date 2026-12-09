import { describe, expect, it } from "vitest";
import { matchLabel } from "../src/benchmark/identity.js";
import { rankHits, starsOrder } from "../src/benchmark/comparison.js";
import { makeCandidate } from "./helpers.js";

describe("paired ranking evaluation", () => {
  it("requires the right owner when a label supplies one", () => {
    expect(matchLabel("fork/cas", "apereo/cas")).toBe(false);
    expect(matchLabel("APEREO/CAS", "cas")).toBe(true);
    expect(matchLabel("someone/cas-tools", "cas")).toBe(false);
  });
  it("does not penalize unlabelled build cases or count a fourth-place hit", () => {
    expect(rankHits(["a"], [])).toBeNull();
    expect(rankHits(["b", "c", "d", "a"], ["a"])).toEqual([false, false]);
    expect(rankHits(["b", "a"], ["a"])).toEqual([false, true]);
  });
  it("breaks ties deterministically and puts missing counts after real zero", () => {
    const row = (name: string, stars?: number) => ({ ...makeCandidate(), name, metrics: { stars } });
    const inputs = [row("z", 2), row("missing"), row("a", 2), row("zero", 0)];
    expect(starsOrder(inputs)).toEqual(["a", "z", "zero", "missing"]);
    expect(inputs[0]?.name).toBe("z");
  });
});
