import type { Candidate, EvidenceFact, SourceType } from "../types.js";
import { licenseClassOf } from "../score/evidence.js";
import { isNoiseCandidate } from "./paths.js";
import type { CollectResult, CollectorContext } from "./types.js";

interface HfSearchItem {
  id?: string;
  modelId?: string;
  likes?: number;
  downloads?: number;
  lastModified?: string;
  tags?: string[];
  pipeline_tag?: string;
}

interface HfDetail extends HfSearchItem {
  siblings?: Array<{ rfilename: string }>;
  cardData?: { license?: string | string[]; short_description?: string; tags?: string[] };
  config?: { model_type?: string };
}

const MODEL_WEIGHT_PATTERN = /(?:\.safetensors|\.bin|\.onnx|\.gguf|pytorch_model|config\.json)$/i;

function licenseFrom(item: HfDetail): string | undefined {
  const raw = item.cardData?.license;
  if (Array.isArray(raw)) return raw[0];
  if (raw) return raw;
  const tag = (item.tags ?? []).find((value) => value.startsWith("license:"));
  return tag?.slice("license:".length);
}

export async function collectHuggingFace(ctx: CollectorContext): Promise<CollectResult> {
  const started = Date.now();
  const { http, idea, limit, inspectLimit } = ctx;
  const queries = [
    idea.keywords.slice(0, 2).join(" "),
    idea.keywords[0],
    idea.raw,
  ].filter((value, index, all): value is string => Boolean(value) && all.indexOf(value) === index);
  const headers = { accept: "application/json" };

  try {
    const fetchHub = async (kind: "models" | "datasets" | "spaces", query: string): Promise<HfSearchItem[]> => {
      const response = await http.get(
        `https://huggingface.co/api/${kind}?search=${encodeURIComponent(query)}&limit=${limit}`,
        { headers, cacheTtlMs: 6 * 60 * 60 * 1000 }
      );
      return JSON.parse(response.body) as HfSearchItem[];
    };

    const [modelLists, datasetLists, spaceLists] = await Promise.all([
      Promise.all(queries.map((query) => fetchHub("models", query))),
      Promise.all(queries.map((query) => fetchHub("datasets", query))),
      Promise.all(queries.map((query) => fetchHub("spaces", query))),
    ]);

    const mergeHub = (lists: HfSearchItem[]): HfSearchItem[] => {
      const seen = new Set<string>();
      const merged: HfSearchItem[] = [];
      for (const item of lists) {
        const id = item.id ?? item.modelId;
        if (!id || seen.has(id)) continue;
        seen.add(id);
        merged.push(item);
      }
      return merged;
    };

    const hasAdoption = (item: HfSearchItem): boolean =>
      (item.downloads ?? 0) > 0 || (item.likes ?? 0) > 0;
    const models = mergeHub(modelLists.flat()).filter(hasAdoption);
    const datasets = mergeHub(datasetLists.flat()).filter(hasAdoption);
    const spaces = mergeHub(spaceLists.flat()).filter(hasAdoption);
    const query = queries.join(" | ");

    const mapItem = (item: HfSearchItem, sourceType: SourceType): Candidate => {
      const id = item.id ?? item.modelId ?? "unknown";
      const base =
        sourceType === "model"
          ? `https://huggingface.co/${id}`
          : sourceType === "dataset"
            ? `https://huggingface.co/datasets/${id}`
            : `https://huggingface.co/spaces/${id}`;
      const description = item.pipeline_tag ?? "";
      const facts: EvidenceFact[] = [
        { kind: "asset", detail: `Hugging Face ${sourceType} ${id}.` },
      ];
      if ((item.downloads ?? 0) > 0) facts.push({ kind: "adoption", detail: `${item.downloads} downloads.` });
      if ((item.likes ?? 0) > 0) facts.push({ kind: "adoption", detail: `${item.likes} likes.` });
      return {
        id: `huggingface:${id.toLowerCase()}`,
        platform: "huggingface",
        sourceType,
        name: id,
        url: base,
        description,
        license: undefined,
        licenseClass: "unknown",
        topics: item.tags ?? [],
        updatedAt: item.lastModified,
        latestReleaseAt: item.lastModified,
        metrics: { likes: item.likes ?? 0, downloadsLastMonth: item.downloads ?? 0 },
        manifestFiles: [],
        keyFiles: [],
        signals: {
          hasManifest: false,
          hasTests: false,
          hasCI: false,
          hasDocs: false,
          hasReleases: false,
          hasExamples: false,
          isMonorepo: false,
          isArchived: false,
          isNoise: isNoiseCandidate(id, description),
          publishedPackage: id,
          packageEcosystems: ["huggingface"],
        },
        facts,
      };
    };

    const baseModels = models.slice(0, limit).map((item) => mapItem(item, "model"));
    const baseDatasets = datasets.slice(0, limit).map((item) => mapItem(item, "dataset"));
    const baseSpaces = spaces.slice(0, limit).map((item) => mapItem(item, "space"));

    const detailedModels = await Promise.all(
      baseModels.slice(0, inspectLimit).map(async (candidate) => {
        try {
          const detailResponse = await http.get(
            `https://huggingface.co/api/models/${encodeURIComponent(candidate.name)}`,
            { headers, cacheTtlMs: 6 * 60 * 60 * 1000 }
          );
          const detail = JSON.parse(detailResponse.body) as HfDetail;
          const siblings = detail.siblings?.map((file) => file.rfilename) ?? [];
          const license = licenseFrom(detail);
          candidate.readmeExcerpt = detail.cardData?.short_description;
          candidate.signals.hasManifest = siblings.some((file) => MODEL_WEIGHT_PATTERN.test(file));
          candidate.signals.hasDocs = siblings.some((file) => /^readme/i.test(file));
          candidate.signals.treeFileCount = siblings.length;
          candidate.manifestFiles = siblings.filter((file) => MODEL_WEIGHT_PATTERN.test(file)).slice(0, 3);
          candidate.license = license;
          candidate.licenseClass = licenseClassOf(license);
          if (detail.pipeline_tag) candidate.description = detail.pipeline_tag;
          candidate.facts.push({
            kind: "structure",
            detail: `Model repo contains ${siblings.length} files; weight/config files: ${
              candidate.manifestFiles.join(", ") || "none"
            }.`,
          });
          return candidate;
        } catch {
          return candidate;
        }
      })
    );

    const candidates = [...detailedModels, ...baseModels.slice(detailedModels.length), ...baseDatasets, ...baseSpaces];
    return {
      platform: "huggingface",
      status: "ok",
      candidates,
      message: `query="${query}", models=${models.length}, datasets=${datasets.length}, spaces=${spaces.length}`,
      queries: [`huggingface search: ${query}`],
      durationMs: Date.now() - started,
    };
  } catch (error) {
    return {
      platform: "huggingface",
      status: "error",
      candidates: [],
      message: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - started,
    };
  }
}

export async function collectRoboflow(ctx: CollectorContext): Promise<CollectResult> {
  const started = Date.now();
  if (!ctx.roboflowKey) {
    return {
      platform: "roboflow",
      status: "skipped",
      candidates: [],
      message: "ROBOFLOW_API_KEY is not set.",
      durationMs: Date.now() - started,
    };
  }
  try {
    const url = new URL("https://api.roboflow.com/universe/search");
    url.searchParams.set("q", ctx.idea.keywords.slice(0, 6).join(" ") || ctx.idea.raw);
    url.searchParams.set("api_key", ctx.roboflowKey);
    url.searchParams.set("page", "1");
    const response = await ctx.http.get(url.toString(), { cacheTtlMs: 6 * 60 * 60 * 1000 });
    const data = JSON.parse(response.body) as {
      results?: Array<Record<string, unknown>>;
      datasets?: Array<Record<string, unknown>>;
    };
    const raw = data.results ?? data.datasets ?? [];
    const candidates: Candidate[] = raw.slice(0, ctx.limit).map((item, index) => {
      const slug = typeof item.slug === "string" ? item.slug : undefined;
      const owner = typeof item.owner === "string" ? item.owner : undefined;
      const name = typeof item.name === "string" ? item.name : slug ?? `dataset-${index + 1}`;
      const url = slug && owner ? `https://universe.roboflow.com/${owner}/${slug}` : undefined;
      return {
        id: `roboflow:${name.toLowerCase()}`,
        platform: "roboflow",
        sourceType: "dataset",
        name,
        url: url ?? "https://universe.roboflow.com",
        description: typeof item.project_type === "string" ? item.project_type : "Roboflow Universe dataset",
        licenseClass: "unknown",
        topics: [],
        metrics: {
          images: typeof item.images === "number" ? item.images : undefined,
          likes: typeof item.stars === "number" ? item.stars : undefined,
        },
        manifestFiles: [],
        keyFiles: [],
        signals: {
          hasManifest: false,
          hasTests: false,
          hasCI: false,
          hasDocs: false,
          hasReleases: false,
          hasExamples: false,
          isMonorepo: false,
          isArchived: false,
          isNoise: false,
          publishedPackage: name,
          packageEcosystems: ["roboflow"],
        },
        facts: [{ kind: "asset", detail: `Roboflow Universe dataset ${name}.` }],
      };
    });
    return {
      platform: "roboflow",
      status: "ok",
      candidates,
      message: `datasets=${candidates.length} (experimental)`,
      queries: [`roboflow search: ${ctx.idea.keywords.slice(0, 6).join(" ")}`],
      durationMs: Date.now() - started,
    };
  } catch (error) {
    return {
      platform: "roboflow",
      status: "error",
      candidates: [],
      message: error instanceof Error ? error.message : String(error),
      durationMs: Date.now() - started,
    };
  }
}
