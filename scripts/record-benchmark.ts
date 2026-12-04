import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { IdeaType } from "../src/types.js";
import { runAudit } from "../src/audit.js";
import { Logger } from "../src/util/logger.js";

interface PlannedCase {
  id: string;
  idea: string;
  type: IdeaType;
  expectedVerdict: "adopt" | "fork_compose" | "build";
  acceptableCandidates: string[];
  notes: string;
}

const CASES: PlannedCase[] = [
  {
    id: "auth",
    idea: "self-hosted authentication with OAuth, SSO and RBAC",
    type: "software",
    expectedVerdict: "adopt",
    acceptableCandidates: [
      "authentik", "authelia", "keycloak", "logto", "casdoor", "zitadel",
      "ory/hydra", "better-auth", "apereo/cas", "smart-sso",
    ],
    notes: "Identity platforms. Many valid upstreams, so the benchmark uses an acceptable set.",
  },
  {
    id: "feature-flags",
    idea: "feature flag platform with gradual rollout and A/B testing",
    type: "software",
    expectedVerdict: "adopt",
    acceptableCandidates: [
      "unleash", "growthbook", "flagsmith", "bucketeer", "featbit",
      "featurevisor", "flipper", "go-feature-flag", "flagr", "posthog",
    ],
    notes: "Feature management systems.",
  },
  {
    id: "job-queue",
    idea: "background job queue with retries and scheduling",
    type: "software",
    expectedVerdict: "adopt",
    acceptableCandidates: ["bullmq", "temporal", "celery", "sidekiq", "hatchet", "pg-boss", "asynq", "river", "dramatiq", "rq"],
    notes: "Durable job queues and workflow engines.",
  },
  {
    id: "fulltext-search",
    idea: "full-text search with typo tolerance and faceting",
    type: "software",
    expectedVerdict: "adopt",
    acceptableCandidates: ["meilisearch", "typesense", "quickwit", "elasticsearch", "opensearch", "sonic", "tantivy", "zincsearch"],
    notes: "Search engines and libraries.",
  },
  {
    id: "billing",
    idea: "self-hosted subscription billing with usage metering",
    type: "software",
    expectedVerdict: "adopt",
    acceptableCandidates: ["hyperswitch", "killbill", "lago", "openmeter", "medusa", "saleor", "invoice-ninja"],
    notes: "Billing and metering systems.",
  },
  {
    id: "markdown-editor",
    idea: "markdown editor with a rich toolbar and collaborative cursors",
    type: "software",
    expectedVerdict: "fork_compose",
    acceptableCandidates: ["tiptap", "prosemirror", "milkdown", "lexical", "codemirror", "editor-js", "quill", "remirror", "yjs", "wysiwyg-editor", "blocksuite", "dante"],
    notes: "A collaborative rich markdown editor is normally composed from an editor framework and a CRDT; the top WYSIWYG product has an unknown license.",
  },
  {
    id: "vector-db",
    idea: "vector database with hybrid search and local deployment",
    type: "software",
    expectedVerdict: "adopt",
    acceptableCandidates: ["qdrant", "milvus", "chroma", "weaviate", "pgvector", "faiss", "lancedb", "vespa"],
    notes: "Vector stores.",
  },
  {
    id: "rate-limiter",
    idea: "rate limiting middleware with distributed counters",
    type: "software",
    expectedVerdict: "adopt",
    acceptableCandidates: ["bucket4j", "node-rate-limiter-flexible", "redis_rate", "slowapi", "flask-limiter", "express-rate-limit", "ratelimit"],
    notes: "Rate limiting libraries and services.",
  },
  {
    id: "doc-extraction",
    idea: "document extraction with OCR for PDF invoices",
    type: "ai",
    expectedVerdict: "adopt",
    acceptableCandidates: ["docling", "unstructured", "marker", "paddleocr", "pdfplumber", "pdf-inspector", "donut", "trocr", "mineru", "olmocr"],
    notes: "Document AI and OCR.",
  },
  {
    id: "segmentation",
    idea: "image segmentation with promptable masks",
    type: "ai",
    expectedVerdict: "adopt",
    acceptableCandidates: ["segment-anything", "sam2", "ultralytics", "detectron2", "mmsegmentation", "sam-hq", "opencv"],
    notes: "Segmentation models and toolkits.",
  },
  {
    id: "speech-to-text",
    idea: "speech to text transcription with timestamps",
    type: "ai",
    expectedVerdict: "adopt",
    acceptableCandidates: ["whisper.cpp", "faster-whisper", "whisper", "whisperx", "vosk", "speechbrain", "wav2vec2"],
    notes: "Speech recognition.",
  },
  {
    id: "screenshot-renamer",
    idea: "a CLI that renames my screenshots using my personal naming convention",
    type: "software",
    expectedVerdict: "build",
    acceptableCandidates: [],
    notes: "Bespoke one-off. A generic renamer does not encode a personal convention.",
  },
  {
    id: "instrument-converter",
    idea: "a converter for our proprietary lab instrument files into a fixed internal JSON schema",
    type: "software",
    expectedVerdict: "build",
    acceptableCandidates: [],
    notes: "Private format and schema. Reuse pressure is low.",
  },
];

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const only = args.filter((arg) => !arg.startsWith("--"));
  const noCache = args.includes("--no-cache");
  const root = process.cwd();
  const logger = new Logger({ quiet: true });

  await mkdir(path.join(root, "benchmark", "snapshots"), { recursive: true });
  await mkdir(path.join(root, "benchmark", "cases"), { recursive: true });

  for (const planned of CASES) {
    if (only.length > 0 && !only.includes(planned.id)) continue;
    process.stderr.write(`Recording ${planned.id}: ${planned.idea}\n`);
    const started = Date.now();
    const { snapshot } = await runAudit({
      idea: planned.idea,
      type: planned.type,
      options: {
        limit: 10,
        inspectLimit: 10,
        minStars: 50,
        maxAgeDays: 730,
        pypiPackages: [],
        roboflow: false,
      },
      noCache,
      logger,
    });
    await writeFile(
      path.join(root, "benchmark", "snapshots", `${planned.id}.json`),
      `${JSON.stringify(snapshot, null, 2)}\n`,
      "utf8"
    );
    await writeFile(
      path.join(root, "benchmark", "cases", `${planned.id}.json`),
      `${JSON.stringify(
        {
          id: planned.id,
          idea: planned.idea,
          type: planned.type,
          snapshot: `../snapshots/${planned.id}.json`,
          expectedVerdict: planned.expectedVerdict,
          acceptableCandidates: planned.acceptableCandidates,
          notes: planned.notes,
        },
        null,
        2
      )}\n`,
      "utf8"
    );
    process.stderr.write(`  done in ${((Date.now() - started) / 1000).toFixed(1)}s\n`);
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
});
