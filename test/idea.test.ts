import { describe, expect, it } from "vitest";
import { parseIdea } from "../src/core/idea.js";

describe("parseIdea", () => {
  it("drops generic words and infers a deployable service", () => {
    const idea = parseIdea("self-hosted authentication with OAuth, SSO and RBAC");
    expect(idea.keywords).toEqual(["authentication", "oauth", "sso", "rbac"]);
    expect(idea.type).toBe("software");
    expect(idea.typeWasInferred).toBe(true);
    expect(idea.kind).toBe("service");
    expect(idea.capabilities.length).toBe(2);
    expect(idea.capabilities[0]?.terms).toContain("authentication");
    expect(idea.capabilities[1]?.terms).toContain("rbac");
  });

  it("extracts exclusions and CLI shape", () => {
    const idea = parseIdea("a CLI for syncing files without Kubernetes");
    expect(idea.kind).toBe("cli");
    expect(idea.exclusions).toContain("kubernetes");
  });

  it("infers AI and mixed ideas", () => {
    expect(parseIdea("PDF invoice OCR extraction").type).toBe("ai");
    expect(parseIdea("authentication API with LLM anomaly detection").type).toBe("mixed");
  });

  it("preserves explicit type overrides", () => {
    const idea = parseIdea("invoice OCR", { type: "software" });
    expect(idea.type).toBe("software");
    expect(idea.typeWasInferred).toBe(false);
  });

  it("builds phrases from adjacent content tokens", () => {
    const idea = parseIdea("feature flag platform");
    expect(idea.phrases).toContain("feature flag");
  });

  it("rejects empty input", () => {
    expect(() => parseIdea("   ")).toThrow(/must not be empty/);
  });
});
