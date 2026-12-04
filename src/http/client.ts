import type { Logger } from "../util/logger.js";
import { NrtwError } from "../util/errors.js";
import { HttpCache, cacheKey } from "./cache.js";

export interface HttpRequestOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  retries?: number;
  cacheTtlMs?: number;
  acceptStatuses?: number[];
}

export interface HttpResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
  fromCache: boolean;
  stale: boolean;
}

export interface HttpClientOptions {
  cacheDir: string;
  cacheTtlMs: number;
  noCache?: boolean;
  userAgent: string;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  logger?: Logger;
  timeoutMs?: number;
}

const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const DEFAULT_TIMEOUT_MS = 20_000;

function lowerCaseHeaders(headers: Record<string, string> | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers ?? {})) {
    result[key.toLowerCase()] = value;
  }
  return result;
}

function headersToObject(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => {
    result[key.toLowerCase()] = value;
  });
  return result;
}

function retryAfterMs(headers: Record<string, string>): number | undefined {
  const value = headers["retry-after"];
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = new Date(value).getTime();
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return undefined;
}

export class HttpClient {
  private readonly cache: HttpCache;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly userAgent: string;
  private readonly logger?: Logger;
  private readonly timeoutMs: number;

  constructor(options: HttpClientOptions) {
    this.cache = new HttpCache(options.cacheDir, options.cacheTtlMs, !options.noCache);
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.userAgent = options.userAgent;
    this.logger = options.logger;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async get(url: string, options: HttpRequestOptions = {}): Promise<HttpResponse> {
    const headers = lowerCaseHeaders({
      accept: "*/*",
      ...options.headers,
      "user-agent": this.userAgent,
    });
    const key = cacheKey(url, headers);
    const ttl = options.cacheTtlMs;

    const cached = ttl === 0 ? undefined : await this.cache.get(key);
    if (cached) {
      return { ...cached, fromCache: true, stale: false };
    }

    const maxRetries = options.retries ?? 3;
    const accepted = new Set(options.acceptStatuses ?? []);
    let lastError: Error | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const response = await this.fetchImpl(url, {
          method: "GET",
          headers,
          signal: AbortSignal.timeout(options.timeoutMs ?? this.timeoutMs),
        });
        const body = await response.text();
        const responseHeaders = headersToObject(response.headers);

        if (!response.ok && !accepted.has(response.status)) {
          const rateLimited =
            (response.status === 403 || response.status === 429) &&
            responseHeaders["x-ratelimit-remaining"] === "0";
          if (rateLimited) {
            const reset = responseHeaders["x-ratelimit-reset"];
            const resetText = reset ? ` Reset at ${new Date(Number(reset) * 1000).toISOString()}.` : "";
            throw new NrtwError("RATE_LIMITED", `GitHub rate limit exhausted for ${url}.${resetText}`, {
              status: response.status,
              url,
              reset,
            });
          }
          if (RETRYABLE.has(response.status) && attempt < maxRetries) {
            const delay = retryAfterMs(responseHeaders) ?? 400 * 2 ** attempt + Math.random() * 150;
            this.logger?.warn(`HTTP ${response.status} for ${url}; retrying in ${Math.round(delay)}ms`);
            await this.sleep(delay);
            continue;
          }
          throw new NrtwError(
            "HTTP_ERROR",
            `HTTP ${response.status} for ${url}: ${body.slice(0, 300).replace(/\s+/g, " ")}`,
            { status: response.status, url }
          );
        }

        const entry = {
          url,
          status: response.status,
          headers: responseHeaders,
          body,
          fetchedAt: new Date().toISOString(),
        };
        await this.cache.set(key, entry);
        return { ...entry, fromCache: false, stale: false };
      } catch (error) {
        if (error instanceof NrtwError && error.code === "RATE_LIMITED") throw error;
        lastError = error instanceof Error ? error : new Error(String(error));
        if (attempt < maxRetries) {
          const delay = 400 * 2 ** attempt + Math.random() * 150;
          await this.sleep(delay);
          continue;
        }
      }
    }

    const stale = await this.cache.getStale(key);
    if (stale) {
      this.logger?.warn(`Network failed for ${url}; serving stale cached response from ${stale.fetchedAt}.`);
      return { ...stale, fromCache: true, stale: true };
    }

    if (lastError?.name === "TimeoutError" || lastError?.name === "AbortError") {
      throw new NrtwError("TIMEOUT", `Request timed out: ${url}`, { url });
    }
    throw new NrtwError("HTTP_ERROR", `Request failed for ${url}: ${lastError?.message ?? "unknown error"}`, {
      url,
    });
  }

  async getJson<T>(url: string, options: HttpRequestOptions = {}): Promise<T> {
    const response = await this.get(url, options);
    try {
      return JSON.parse(response.body) as T;
    } catch {
      throw new NrtwError("HTTP_ERROR", `Expected JSON from ${url} but received: ${response.body.slice(0, 120)}`, {
        url,
        status: response.status,
      });
    }
  }
}
