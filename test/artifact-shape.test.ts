import { expect, it } from "vitest";
import { parseIdea } from "../src/core/idea.js";
import { assessFit } from "../src/score/fit.js";
import { makeCandidate } from "./helpers.js";

const cases = [
  ["waveform editing SDK", "GUI-only waveform editor", true],
  ["map tiling library", "Map tiling tool. No programmatic interface.", true],
  ["image tagging library", "Desktop-only annotation app for image tagging.", true],
  ["waveform editing SDK", "Waveform editor with a GUI and a reusable SDK.", false],
  ["waveform editing SDK", "Create waveform plots and edit audio.", false],
  ["map tiling library", "Map tiling library for GUI-only applications.", false],
  ["waveform editing app", "GUI-only waveform editor", false],
  ["waveform editing", "GUI-only waveform editor", false],
  ["map tiling app without an SDK", "Map tiling tool. No programmatic interface.", false],
  ["map tiling library", "Cross-platform desktop app for map tiling.", false],
] as const;

it.each(cases)("shape contract: %s | %s", (query, description, expected) => {
  const idea = parseIdea(query, { type: "software" });
  const c = makeCandidate({ name: "fixture/example", description, readmeExcerpt: "",
    topics: [], keyFiles: [], manifestFiles: [] });
  const fit = assessFit(c, idea);
  expect(fit.penalties.some(p => p.includes("interactive-only"))).toBe(expected);
});
