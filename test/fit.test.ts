import { describe, expect, it } from "vitest";
import { assessFit } from "../src/score/fit.js";
import { parseIdea } from "../src/core/idea.js";
import { makeCandidate } from "./helpers.js";

const idea = parseIdea("self-hosted authentication with OAuth, SSO and RBAC", { type: "software" });

describe("assessFit", () => {
  it("scores a full metadata match highly", () => {
    const fit = assessFit(makeCandidate(), idea);
    expect(fit.score).toBeGreaterThanOrEqual(80);
    expect(fit.matchedTerms).toContain("authentication");
    expect(fit.penalties).toHaveLength(0);
  });

  it("keeps unrelated candidates below the reuse bar", () => {
    const fit = assessFit(
      makeCandidate({
        name: "acme/invoice-tool",
        description: "Invoice PDF generator and bookkeeping helper.",
        topics: ["invoice", "pdf", "bookkeeping"],
        readmeExcerpt: "Generate invoices. Install with npm install.",
        keyFiles: [{ path: "src/invoice.ts", matchedTerms: [], excerpt: "" }],
      }),
      idea
    );
    expect(fit.score).toBeLessThan(30);
  });

  it("does not let one shared token satisfy every capability", () => {
    const fit = assessFit(
      makeCandidate({
        name: "acme/auth-sdk",
        description: "A small auth helper.",
        topics: ["auth"],
        readmeExcerpt: "Authentication helper.",
        keyFiles: [{ path: "src/index.ts", matchedTerms: ["auth"], excerpt: "" }],
      }),
      idea
    );
    expect(fit.score).toBeLessThan(65);
  });

  it("penalizes tutorial and list repositories", () => {
    const fit = assessFit(
      makeCandidate({
        name: "awesome/awesome-authentication",
        description: "A curated list of authentication tutorials and examples.",
        topics: ["authentication", "oauth", "sso", "rbac"],
      }),
      idea
    );
    expect(fit.penalties.join(" ")).toMatch(/tutorial|list/);
    expect(fit.score).toBeLessThan(80);
  });

  it("penalizes client libraries when the idea asks for a service", () => {
    const library = assessFit(
      makeCandidate({
        name: "acme/auth-client",
        description: "A client library for authentication providers.",
        topics: ["authentication", "oauth", "sso", "rbac"],
        keyFiles: [],
      }),
      idea
    );
    const service = assessFit(makeCandidate(), idea);
    expect(library.score).toBeLessThan(service.score);
    expect(library.penalties.join(" ")).toMatch(/client-shaped/);
  });

  it("rewards phrase matches and implementation files", () => {
    const candidate = makeCandidate();
    const fit = assessFit(candidate, idea);
    expect(fit.score).toBeGreaterThanOrEqual(85);
  });
});
