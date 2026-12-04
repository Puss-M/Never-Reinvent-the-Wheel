import { isNoiseText, looksLikeNoiseName, matchesTerm, tokenize, truncate } from "../util/text.js";

const SOURCE_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".go", ".rs", ".java", ".kt",
  ".rb", ".php", ".cs", ".swift", ".c", ".cc", ".cpp", ".h",
]);

const ENTRYPOINT_PATTERN =
  /(?:^|\/)(index|main|cli|app|server|api|handler|handlers|routes|router|core)\.(?:ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|rb|php|cs|swift)$/i;

const EXCLUDED_PATH_PATTERN =
  /(?:^|\/)(node_modules|vendor|dist|build|coverage|\.next|\.nuxt|target|third_party|docs?|examples?|samples?|demo|tests?|__tests__|spec|fixtures?|\.github)\//i;

export function isTestPath(path: string): boolean {
  return /(?:^|\/)(tests?|__tests__|spec)\/|(?:\.|-|_)(test|spec)\.(?:ts|tsx|js|jsx|py|go|rs|java|kt)$|(?:^|\/)test_[^/]+\.py$|_test\.go$/i.test(
    path
  );
}

export function isCiPath(path: string): boolean {
  return (
    /^\.github\/workflows\/[^/]+\.ya?ml$/i.test(path) ||
    /^(?:\.gitlab-ci\.yml|\.travis\.yml|azure-pipelines\.yml|Jenkinsfile|circle\.yml|\.cirrus\.yml)$/i.test(path)
  );
}

export function isDocsPath(path: string): boolean {
  return /^(?:docs?|documentation)\//i.test(path);
}

export function extensionOf(path: string): string {
  const index = path.lastIndexOf(".");
  return index >= 0 ? path.slice(index).toLowerCase() : "";
}

export function isSourcePath(path: string): boolean {
  return SOURCE_EXTENSIONS.has(extensionOf(path)) && !EXCLUDED_PATH_PATTERN.test(path);
}

export function scoreKeyFile(path: string, terms: string[]): number {
  if (!isSourcePath(path)) return -1;
  const lower = path.toLowerCase();
  let score = 1;
  if (ENTRYPOINT_PATTERN.test(path)) score += 3;
  if (terms.some((term) => term.length >= 4 && lower.includes(term))) score += 4;
  if (path.split("/").length <= 3) score += 1;
  if (/(?:^|\/)__init__\.py$/i.test(path)) score += 1;
  return score;
}

export function pickKeyFiles(paths: string[], terms: string[], count = 3): string[] {
  const scored = paths
    .map((path) => ({ path, score: scoreKeyFile(path, terms) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path));

  const selected: string[] = [];
  const usedBasenames = new Set<string>();
  for (const entry of scored) {
    const basename = entry.path.split("/").pop() ?? entry.path;
    const key = `${basename}:${entry.path.split("/").slice(-2, -1)[0] ?? ""}`;
    if (usedBasenames.has(key)) continue;
    usedBasenames.add(key);
    selected.push(entry.path);
    if (selected.length >= count) break;
  }
  return selected;
}

export function matchedTermsInCode(content: string, terms: string[]): string[] {
  const tokens = new Set(tokenize(content.replace(/([a-z])([A-Z])/g, "$1 $2")));
  return terms.filter((term) => term.length >= 3 && matchesTerm(tokens, term));
}

export function excerptAround(content: string, terms: string[], radius = 160): string {
  const lower = content.toLowerCase();
  let index = -1;
  for (const term of terms) {
    const found = lower.indexOf(term.toLowerCase());
    if (found >= 0 && (index < 0 || found < index)) index = found;
  }
  if (index < 0) return truncate(content.trim(), 240);
  const start = Math.max(0, index - radius);
  const end = Math.min(content.length, index + radius);
  return `${start > 0 ? "…" : ""}${content.slice(start, end).replace(/\s+/g, " ").trim()}${end < content.length ? "…" : ""}`;
}

export function isNoiseCandidate(name: string, description: string): boolean {
  return isNoiseText(`${name} ${description}`) || looksLikeNoiseName(name);
}
