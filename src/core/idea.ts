import type { CapabilityBlock, IdeaKind, IdeaSpec, IdeaTerm, IdeaType } from "../types.js";
import {
  contentTokens,
  isGenericTerm,
  isStopword,
  isNoiseText,
  normalizeToken,
  synonymsFor,
  uniqueSorted,
} from "../util/text.js";

const AI_TERMS = new Set([
  "ai", "ml", "llm", "gpt", "neural", "deep", "learning", "vision", "ocr", "segmentation",
  "detection", "diffusion", "transformer", "embedding", "rag", "nlp", "speech", "transcription",
  "whisper", "classification", "recognition", "generative", "finetune", "inference", "dataset",
  "model", "agent", "chatbot", "multimodal", "vlm", "asr", "tts",
]);

const SOFTWARE_TERMS = new Set([
  "api", "server", "backend", "frontend", "web", "cli", "database", "queue", "auth", "billing",
  "upload", "cms", "dashboard", "workflow", "automation", "parser", "scraper", "crawler",
  "scheduler", "cache", "storage", "editor", "search", "notification", "monitoring", "deploy",
  "docker", "kubernetes", "graphql", "rest", "websocket", "crud", "admin", "form", "validation",
]);

export interface ParseIdeaOptions {
  type?: IdeaType | "auto";
}

function inferType(tokens: string[]): IdeaType {
  const aiHits = tokens.filter((token) => AI_TERMS.has(token)).length;
  const softwareHits = tokens.filter((token) => SOFTWARE_TERMS.has(token)).length;
  if (aiHits === 0) return "software";
  if (softwareHits >= 1 && aiHits >= 1) return "mixed";
  return "ai";
}

function inferKind(tokens: string[], raw: string): IdeaKind {
  if (tokens.some((token) => ["cli", "terminal", "shell"].includes(token))) return "cli";
  if (tokens.some((token) => ["library", "sdk", "package", "module", "component"].includes(token))) {
    return "library";
  }
  if (tokens.some((token) => ["app", "mobile", "ios", "android", "desktop", "pwa"].includes(token))) {
    return "app";
  }
  if (
    tokens.some((token) => ["service", "server", "backend", "api", "microservice", "platform"].includes(token)) ||
    /\b(self[- ]hosted|on[- ]prem|deployable|deploy)\b/i.test(raw)
  ) {
    return "service";
  }
  return "any";
}

function extractExclusions(raw: string): string[] {
  const exclusions: string[] = [];
  const pattern = /\b(?:without|no|avoid(?:ing)?|excluding|not using)\s+([a-z0-9][a-z0-9+#.-]*(?:\s+[a-z0-9][a-z0-9+#.-]*){0,2})/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(raw)) !== null) {
    const captured = match[1];
    if (!captured) continue;
    const tokens = contentTokens(captured).filter((token) => !isStopword(token));
    if (tokens.length > 0) exclusions.push(tokens[0] as string);
    if (exclusions.length >= 3) break;
  }
  return uniqueSorted(exclusions);
}

function buildCapabilities(raw: string, keywords: string[]): CapabilityBlock[] {
  const separators = /\s*(?:;|\+|,?\s+and\s+|\s+plus\s+|\s+including\s+)\s*/i;
  const parts = raw
    .split(separators)
    .map((part) => part.trim())
    .filter((part) => contentTokens(part).length > 0);

  const blocks: CapabilityBlock[] = [];
  for (const part of parts.slice(0, 5)) {
    const tokens = contentTokens(part);
    if (tokens.length === 0) continue;
    blocks.push({
      label: tokens.slice(0, 3).join(" "),
      terms: uniqueSorted(tokens),
    });
  }

  if (blocks.length === 0 && keywords.length > 0) {
    blocks.push({ label: keywords.slice(0, 3).join(" "), terms: [...keywords] });
  }
  return blocks;
}

function buildTerms(keywords: string[]): IdeaTerm[] {
  const weights = new Map<string, IdeaTerm>();
  for (const token of keywords) {
    weights.set(token, { token, weight: isGenericTerm(token) ? 1 : 3, source: "idea" });
  }
  for (const token of keywords) {
    for (const synonym of synonymsFor(token).slice(0, 6)) {
      const normalized = normalizeToken(synonym);
      if (!normalized || weights.has(normalized)) continue;
      weights.set(normalized, { token: normalized, weight: 1.5, source: "synonym" });
    }
  }
  return [...weights.values()].sort((a, b) => b.weight - a.weight);
}

function buildPhrases(raw: string): string[] {
  const tokens = contentTokens(raw);
  const phrases: string[] = [];
  for (let i = 0; i < tokens.length - 1 && phrases.length < 8; i += 1) {
    const left = tokens[i];
    const right = tokens[i + 1];
    if (!left || !right) continue;
    if (isNoiseText(`${left} ${right}`)) continue;
    phrases.push(`${left} ${right}`);
  }
  return uniqueSorted(phrases);
}

export function parseIdea(raw: string, options: ParseIdeaOptions = {}): IdeaSpec {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error("Idea text must not be empty.");
  }
  const normalized = trimmed.toLowerCase().replace(/\s+/g, " ");
  const keywords = contentTokens(trimmed).slice(0, 16);
  const inferredType = inferType(keywords);
  const type = options.type && options.type !== "auto" ? options.type : inferredType;
  const capabilities = buildCapabilities(trimmed, keywords);

  return {
    raw: trimmed,
    normalized,
    type,
    typeWasInferred: !options.type || options.type === "auto",
    kind: inferKind(keywords, trimmed),
    keywords,
    terms: buildTerms(keywords),
    capabilities,
    exclusions: extractExclusions(trimmed),
    phrases: buildPhrases(trimmed),
  };
}
