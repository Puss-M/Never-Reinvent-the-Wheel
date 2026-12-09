import type { IdeaSpec } from "../types.js";

const LIBRARY = /\b(?:sdk|library|package|module|component)\b/i;
const NEGATED_LIBRARY = /\b(?:without|no|avoid(?:ing)?|excluding|not(?: using)?)\s+(?:(?:a|an|the)\s+)?(?:sdk|library|package|module|component)\b/i;
// Inspect a self-description, not a README describing dependencies, examples or competitors.
const ONLY_GUI = /^(?:an?\s+)?(?:gui[- ]only|ui[- ]only|desktop[- ]only)\s+(?:[\w-]+\s+){0,3}(?:app(?:lication)?|editor|tool|viewer)\b/i;
const NO_INTERFACE = /(?:^|[.;!]\s*)(?:no programmatic interface|no programmatic api)(?:[.!;]|$)/i;

export function interactiveOnlyConflict(idea: IdeaSpec, description: string): boolean {
  // An inferred software domain or a missing package is not a negative signal.
  if (idea.kind !== "library" || !LIBRARY.test(idea.raw) || NEGATED_LIBRARY.test(idea.raw)) return false;
  const d = description.trim();
  // If the short description also advertises a reusable artifact, defer; the
  // metadata cannot establish which interface covers the requested capability.
  if (LIBRARY.test(d)) return false;
  return ONLY_GUI.test(d) || NO_INTERFACE.test(d);
}
