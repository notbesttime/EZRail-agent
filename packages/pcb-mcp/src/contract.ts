import { z } from "zod";

export const LIMITS = {
  rails: 32,
  segments: 128,
  devices: 256,
  text: 256,
  fileBytes: 2 * 1024 * 1024,
} as const;
const text = z.string().trim().min(1).max(LIMITS.text);
const positive = z.number().finite().positive();
export const segmentSchema = z
  .object({ name: text, lengthMm: positive, widthMm: positive, thicknessUm: positive, layer: text })
  .strict();
export const railSchema = z
  .object({
    name: text,
    voltageV: positive,
    currentA: z.number().finite().nonnegative(),
    marginPct: positive.max(100),
    tempC: z.number().finite().min(-50).max(200),
    segments: z.array(segmentSchema).min(1).max(LIMITS.segments),
  })
  .strict();
export const importInputSchema = z
  .object({ projectPath: text, format: z.enum(["netlist-json", "eprj3"]).optional() })
  .strict();
export const importOutputSchema = z
  .object({
    project: text,
    rails: z.array(railSchema).max(LIMITS.rails),
    devices: z.array(z.object({ ref: text, value: text }).strict()).max(LIMITS.devices),
    source: z.literal("user-file"),
    warnings: z.array(z.string().max(LIMITS.text)).max(1024),
    complete: z.boolean(),
  })
  .strict();
export const irdropInputSchema = z.object({ rail: text.optional() }).strict();
export const railResultSchema = z
  .object({
    name: text,
    voltageV: positive,
    currentA: z.number().finite().nonnegative(),
    totalROhm: z.number().finite().nonnegative(),
    dropMv: z.number().finite().nonnegative(),
    marginMv: z.number().finite().nonnegative(),
    pass: z.boolean(),
    worstSegment: text,
    requiredWidthMm: z.number().finite().nonnegative(),
    source: z.literal("kernel"),
  })
  .strict();
export const irdropOutputSchema = z
  .object({
    project: text,
    rails: z.array(railResultSchema).max(LIMITS.rails),
    verdict: z.string().max(5 + LIMITS.rails * LIMITS.text + LIMITS.rails - 1),
    warnings: z.array(z.string().max(LIMITS.text)).max(1024),
    complete: z.boolean(),
  })
  .strict();
export const refInputSchema = z
  .object({ query: text, maxResults: z.number().int().min(1).max(10).optional() })
  .strict();
export const refOutputSchema = z
  .object({
    results: z
      .array(
        z
          .object({
            title: text,
            url: z.url(),
            license: text.optional(),
            note: z.string().max(1024),
          })
          .strict(),
      )
      .max(10),
    searchedSources: z.array(z.string()),
    mode: z.literal("offline-catalog"),
  })
  .strict();
export type Segment = z.infer<typeof segmentSchema>;
export type Rail = z.infer<typeof railSchema>;
export type ImportedProject = z.infer<typeof importOutputSchema>;
export type RailResult = z.infer<typeof railResultSchema>;
export type IrdropReport = z.infer<typeof irdropOutputSchema>;
export type ReferenceResult = z.infer<typeof refOutputSchema>;
export type ErrorCode =
  | "INVALID_INPUT"
  | "NO_PROJECT"
  | "RAIL_NOT_FOUND"
  | "PATH_OUTSIDE_WORKSPACE"
  | "FILE_TOO_LARGE"
  | "READ_FAILED"
  | "INVALID_JSON"
  | "UNSUPPORTED_FORMAT"
  | "NUMERIC_RANGE"
  | "CANCELLED";
export class PcbError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "PcbError";
    this.code = code;
  }
}
export interface FilePort {
  readJson(projectPath: string, signal?: AbortSignal): Promise<unknown>;
}
export interface PcbMcpContract {
  /** Serialized, workspace-scoped read. Clears prior state even if the new import fails. No disk writes. */
  importProject(
    input: z.infer<typeof importInputSchema>,
    signal?: AbortSignal,
  ): Promise<ImportedProject>;
  /** Uses the last completed import; finite deterministic numbers only. No persistent state mutation. */
  irdrop(input: z.infer<typeof irdropInputSchema>, signal?: AbortSignal): Promise<IrdropReport>;
  /** Searches only the built-in local source catalog; no network or user data access. */
  refSearch(input: z.infer<typeof refInputSchema>, signal?: AbortSignal): Promise<ReferenceResult>;
}
