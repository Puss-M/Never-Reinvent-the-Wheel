import { z } from "zod";
import { auditReportSchema, auditSnapshotSchema } from "./types.js";

export function reportJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(auditReportSchema, { target: "draft-7" }) as Record<string, unknown>;
}

export function snapshotJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(auditSnapshotSchema, { target: "draft-7" }) as Record<string, unknown>;
}
