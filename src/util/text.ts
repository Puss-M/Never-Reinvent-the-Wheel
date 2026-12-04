const STOPWORDS = new Set([
  "a", "an", "the", "for", "with", "and", "or", "of", "to", "in", "on", "at", "by", "from",
  "into", "over", "under", "about", "as", "but", "not", "no", "so", "if", "then", "than",
  "too", "very", "can", "could", "should", "would", "will", "may", "might", "must",
  "i", "we", "you", "they", "he", "she", "it", "my", "our", "your", "their", "its",
  "this", "that", "these", "those", "there", "here", "who", "which", "what", "when", "where",
  "is", "are", "was", "were", "be", "been", "being", "have", "has", "had", "do", "does", "did",
  "build", "builds", "building", "create", "creates", "creating", "make", "makes", "making",
  "develop", "develops", "developing", "implement", "implements", "implementing",
  "write", "writes", "writing", "add", "adds", "adding", "need", "needs", "want", "wants",
  "own", "based", "using", "use", "uses", "like", "such", "via", "per", "also", "just",
  "simple", "small", "new", "custom", "internal", "bespoke", "minimal", "basic",
  "tool", "tools", "app", "apps", "application", "applications", "system", "systems",
  "service", "services", "platform", "platforms", "project", "projects", "product", "products",
  "solution", "solutions", "software", "thing", "things", "stuff", "something",
  "support", "supports", "supporting", "supportive",
  "full", "fully", "easy", "fast", "lightweight", "modern", "robust", "scalable",
  "self", "hosted", "ready", "production", "grade", "high", "low", "level",
  "from", "scratch", "without", "avoid", "avoiding", "excluding", "instead",
  "me", "us", "them", "one", "two", "three", "some", "any", "all", "each", "every",
  "how", "why", "whether", "while", "during", "after", "before", "between", "through",
]);

const SYNONYMS: Record<string, string[]> = {
  auth: ["authentication", "authorization", "oauth", "sso", "login", "identity", "rbac", "session"],
  authentication: ["auth", "oauth", "sso", "login", "identity", "rbac"],
  authorization: ["auth", "rbac", "policy", "permission"],
  oauth: ["auth", "oidc", "sso", "login"],
  sso: ["auth", "saml", "oidc", "login"],
  login: ["auth", "authentication", "signin", "session"],
  identity: ["auth", "user", "account", "profile"],
  rbac: ["auth", "role", "permission", "policy", "authorization", "abac", "acl"],
  permission: ["auth", "rbac", "policy", "role"],
  queue: ["job", "worker", "broker", "task", "scheduler", "background"],
  job: ["queue", "worker", "task", "cron", "background"],
  worker: ["queue", "job", "consumer", "background"],
  scheduler: ["cron", "job", "queue", "schedule", "scheduling"],
  scheduling: ["schedule", "scheduler", "cron", "job"],
  retry: ["retries", "backoff", "resilience"],
  cron: ["schedule", "scheduler", "job", "timer"],
  collaborative: ["collaboration", "realtime", "crdt", "cursors", "presence"],
  markdown: ["md", "richtext", "wysiwyg", "editor"],
  search: ["fulltext", "index", "retrieval", "query", "elasticsearch", "meilisearch"],
  fulltext: ["search", "index", "retrieval"],
  index: ["search", "fulltext", "vector"],
  payment: ["billing", "checkout", "subscription", "invoice", "stripe"],
  billing: ["payment", "subscription", "invoice", "usage"],
  subscription: ["billing", "payment", "plan", "recurring"],
  upload: ["file", "storage", "s3", "multipart", "attachment"],
  storage: ["file", "upload", "s3", "blob", "object"],
  file: ["upload", "storage", "attachment", "document"],
  editor: ["wysiwyg", "markdown", "richtext", "text"],
  parser: ["parse", "parsing", "extraction", "extract", "tokenizer", "grammar"],
  parse: ["parser", "parsing", "extraction", "extract"],
  parsing: ["parser", "parse", "extraction"],
  extraction: ["extract", "parser", "ocr", "document"],
  extract: ["extraction", "parser", "document"],
  ocr: ["document", "extraction", "vision", "text"],
  document: ["pdf", "ocr", "extraction", "docx", "parser"],
  rag: ["retrieval", "embedding", "vector", "knowledge", "llm", "context"],
  retrieval: ["rag", "search", "vector", "embedding"],
  embedding: ["vector", "rag", "retrieval", "semantic"],
  vector: ["embedding", "similarity", "rag", "database"],
  chat: ["llm", "conversation", "assistant", "chatbot", "agent"],
  chatbot: ["chat", "llm", "assistant", "agent"],
  agent: ["llm", "tool", "workflow", "autonomous", "chat"],
  llm: ["language", "model", "chat", "agent", "generation"],
  monitoring: ["observability", "metrics", "tracing", "logs", "telemetry"],
  observability: ["monitoring", "metrics", "tracing", "logs"],
  metrics: ["monitoring", "observability", "telemetry"],
  tracing: ["monitoring", "observability", "telemetry"],
  logs: ["logging", "monitoring", "observability"],
  notification: ["email", "push", "sms", "alert", "message"],
  email: ["notification", "smtp", "mail", "template"],
  cms: ["content", "headless", "blog", "editor"],
  blog: ["cms", "content", "markdown", "static"],
  dashboard: ["admin", "analytics", "chart", "visualization"],
  analytics: ["dashboard", "metrics", "tracking", "events"],
  feature: ["flag", "toggle", "rollout", "experiment"],
  flag: ["feature", "toggle", "rollout"],
  toggle: ["feature", "flag", "rollout"],
  experiment: ["abtest", "feature", "flag", "rollout"],
  video: ["media", "stream", "transcode", "ffmpeg"],
  image: ["vision", "photo", "picture", "segmentation", "detection"],
  segmentation: ["vision", "image", "mask", "sam", "segment"],
  detection: ["vision", "object", "image", "yolo"],
  promptable: ["prompt", "prompting", "sam"],
  mask: ["masking", "masks", "segment", "sam"],
  speech: ["audio", "voice", "asr", "tts", "transcription"],
  transcription: ["speech", "asr", "audio", "whisper", "transcribe"],
  audio: ["speech", "voice", "transcription", "music"],
  voice: ["speech", "audio", "tts", "transcription"],
  workflow: ["orchestration", "pipeline", "dag", "automation", "task"],
  orchestration: ["workflow", "pipeline", "dag", "scheduler"],
  pipeline: ["workflow", "orchestration", "dag", "etl"],
  automation: ["workflow", "trigger", "rule", "rpa"],
  crud: ["admin", "rest", "api", "resource"],
  admin: ["dashboard", "crud", "backoffice", "panel"],
  api: ["rest", "graphql", "server", "endpoint"],
  realtime: ["websocket", "collaboration", "sync", "live"],
  collaboration: ["realtime", "crdt", "sync", "presence"],
  sync: ["realtime", "collaboration", "crdt", "offline"],
  cache: ["caching", "redis", "memoization", "kv"],
  caching: ["cache", "redis", "memoization"],
  database: ["db", "sql", "storage", "query"],
  sql: ["database", "query", "postgres", "sqlite"],
  deploy: ["deployment", "hosting", "ci", "cd", "infrastructure"],
  deployment: ["deploy", "hosting", "infrastructure"],
  container: ["docker", "kubernetes", "orchestration"],
  authz: ["authorization", "rbac", "policy"],
  secret: ["vault", "credential", "key", "encryption"],
  encryption: ["crypto", "secret", "security"],
  security: ["auth", "encryption", "vulnerability", "scan"],
  testing: ["test", "qa", "assertion", "mock"],
  test: ["testing", "qa", "assertion"],
  docs: ["documentation", "wiki", "knowledge"],
  documentation: ["docs", "wiki", "reference"],
  wiki: ["docs", "documentation", "knowledge"],
  translation: ["i18n", "localization", "language"],
  i18n: ["translation", "localization"],
  localization: ["i18n", "translation"],
  form: ["validation", "input", "schema"],
  validation: ["form", "schema", "check"],
  schema: ["validation", "types", "contract"],
  graphql: ["api", "schema", "query"],
  rest: ["api", "http", "endpoint"],
  websocket: ["realtime", "socket", "live"],
  socket: ["websocket", "realtime", "network"],
  pdf: ["document", "extraction", "parse"],
  docx: ["document", "word", "parse"],
  spreadsheet: ["excel", "xlsx", "csv", "table"],
  excel: ["spreadsheet", "xlsx", "csv"],
  csv: ["spreadsheet", "table", "import"],
  calendar: ["schedule", "event", "booking"],
  booking: ["calendar", "reservation", "schedule"],
  ecommerce: ["shop", "cart", "checkout", "product"],
  cart: ["ecommerce", "checkout", "shop"],
  checkout: ["payment", "cart", "billing"],
  inventory: ["stock", "warehouse", "product"],
  map: ["geo", "gis", "location", "spatial"],
  geo: ["map", "gis", "location"],
  location: ["geo", "map", "gps"],
  iot: ["device", "sensor", "mqtt", "embedded"],
  mqtt: ["iot", "broker", "device"],
  game: ["gamedev", "engine", "physics"],
  physics: ["simulation", "engine", "game"],
  simulation: ["physics", "model", "engine"],
  cli: ["command", "terminal", "shell"],
  terminal: ["cli", "shell", "command"],
  sdk: ["library", "client", "api"],
  library: ["sdk", "package", "module"],
  plugin: ["extension", "addon", "integration"],
  extension: ["plugin", "addon", "browser"],
  browser: ["extension", "web", "chrome"],
  mobile: ["ios", "android", "app"],
  android: ["mobile", "kotlin", "app"],
  ios: ["mobile", "swift", "app"],
  desktop: ["electron", "app", "native"],
  pwa: ["web", "app", "offline"],
};

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function round(value: number, digits = 0): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

const SINGULAR_S_WORDS = new Set([
  "kubernetes", "analytics", "serverless", "redis", "ios", "macos", "https", "aws", "k8s",
  "dns", "cms", "js", "ts", "css", "sass", "less", "express", "nextjs", "nodejs",
  "postgres", "postgresql", "mysql", "graphql", "rails", "pandas", "numpy", "datas",
  "devops", "ops", "status", "business", "canvas", "chaos", "kafka", "sass",
]);

export function normalizeToken(token: string): string {
  let value = token.toLowerCase().replace(/^[^a-z0-9+#]+|[^a-z0-9+#]+$/g, "");
  if (SINGULAR_S_WORDS.has(value)) return value;
  if (value.length > 4 && value.endsWith("ies")) {
    value = `${value.slice(0, -3)}y`;
  } else if (value.length > 3 && value.endsWith("s") && !value.endsWith("ss") && !value.endsWith("us")) {
    value = value.slice(0, -1);
  }
  return value;
}

export function tokenize(text: string): string[] {
  const raw = text.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").split(/\s+/);
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const piece of raw) {
    if (!piece) continue;
    const token = normalizeToken(piece);
    if (!token || seen.has(token)) continue;
    seen.add(token);
    tokens.push(token);
  }
  return tokens;
}

export function contentTokens(text: string): string[] {
  return tokenize(text).filter((token) => !STOPWORDS.has(token) && token.length >= 2);
}

export function isStopword(token: string): boolean {
  return STOPWORDS.has(normalizeToken(token));
}

const GENERIC_TERMS = new Set([
  "file", "json", "schema", "csv", "internal", "fixed", "converter", "convert",
  "format", "data", "generic", "basic", "simple",
]);

export function isGenericTerm(token: string): boolean {
  return GENERIC_TERMS.has(normalizeToken(token));
}

export function synonymsFor(token: string): string[] {
  return SYNONYMS[token] ?? [];
}

// Strong signals only. Many legitimate repositories mention "examples" in
// their description, so weak words are handled by the name-only pattern below.
const NOISE_PATTERN =
  /(?:^|[\s/_-])(awesome|curated list|tutorial|course|book|cheatsheet|cheat sheet|boilerplate|interview|leetcode|homework|assignment|internal-testing)(?:$|[\s/_-])/i;

export function isNoiseText(text: string): boolean {
  return NOISE_PATTERN.test(text);
}

export function looksLikeNoiseName(name: string): boolean {
  return /(?:^|[\s/_.-])(awesome|tutorial|course|book|cheatsheet|boilerplate|template|starter|examples?|demos?|samples?|playground|interview|leetcode|homework|tests?|mock)(?:$|[\s/_.-])/i.test(
    name
  );
}

export function matchesTerm(tokens: Set<string>, term: string): boolean {
  if (tokens.has(term)) return true;
  if (term.length < 3) return false;
  for (const token of tokens) {
    if (token.length < term.length) continue;
    // Only allow the candidate token to extend the query term. The reverse
    // direction makes "authorization" match "auth" and bleeds between concepts.
    if (!token.startsWith(term)) continue;
    // Short terms only match numbered variants such as sam2/sam3, not "sample".
    if (term.length < 4 && !/^\d+$/.test(token.slice(term.length))) continue;
    return true;
  }
  return false;
}

export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, Math.max(0, maxLength - 1))}…`;
}

export function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "audit"
  );
}

export function formatCompactNumber(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return "—";
  if (value >= 1_000_000_000) return `${round(value / 1_000_000_000, 1)}B`;
  if (value >= 1_000_000) return `${round(value / 1_000_000, 1)}M`;
  if (value >= 1_000) return `${round(value / 1_000, 1)}k`;
  return String(Math.round(value));
}

export function escapeMarkdownCell(text: string): string {
  return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function uniqueSorted(values: string[]): string[] {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

export function splitCapabilityBlocks(raw: string): string[] {
  const parts = raw
    .split(/\s*(?:;|\+|,?\s+and\s+|\s+plus\s+|\s+including\s+|\s+that\s+|\s+which\s+)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [raw];
}
