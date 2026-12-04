import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export interface CacheEntry {
  url: string;
  status: number;
  headers: Record<string, string>;
  body: string;
  fetchedAt: string;
}

export function cacheKey(url: string, headers: Record<string, string>): string {
  const material = `${url}\n${Object.entries(headers)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key.toLowerCase()}:${value}`)
    .join("\n")}`;
  return createHash("sha256").update(material).digest("hex");
}

export class HttpCache {
  private readonly dir: string;
  private readonly ttlMs: number;
  private readonly enabled: boolean;

  constructor(dir: string, ttlMs: number, enabled = true) {
    this.dir = dir;
    this.ttlMs = ttlMs;
    this.enabled = enabled;
  }

  private fileFor(key: string): string {
    return path.join(this.dir, `${key}.json`);
  }

  async get(key: string): Promise<CacheEntry | undefined> {
    if (!this.enabled) return undefined;
    try {
      const raw = await readFile(this.fileFor(key), "utf8");
      const entry = JSON.parse(raw) as CacheEntry;
      const age = Date.now() - new Date(entry.fetchedAt).getTime();
      if (!Number.isFinite(age) || age > this.ttlMs) return undefined;
      return entry;
    } catch {
      return undefined;
    }
  }

  async getStale(key: string): Promise<CacheEntry | undefined> {
    if (!this.enabled) return undefined;
    try {
      const raw = await readFile(this.fileFor(key), "utf8");
      return JSON.parse(raw) as CacheEntry;
    } catch {
      return undefined;
    }
  }

  async set(key: string, entry: CacheEntry): Promise<void> {
    if (!this.enabled) return;
    try {
      await mkdir(this.dir, { recursive: true });
      await writeFile(this.fileFor(key), JSON.stringify(entry), "utf8");
    } catch {
      // Cache writes are best-effort and must never fail an audit.
    }
  }
}
