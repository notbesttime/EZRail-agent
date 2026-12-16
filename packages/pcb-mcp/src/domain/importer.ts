import { z } from "zod";
import {
  LIMITS,
  PcbError,
  importOutputSchema,
  railSchema,
  type ImportedProject,
} from "../contract.js";

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new PcbError("INVALID_INPUT", "Expected a JSON object.");
  return value as Record<string, unknown>;
}
const railAliases: Record<string, string> = {
  voltage_v: "voltageV",
  current_a: "currentA",
  margin_pct: "marginPct",
  temp_c: "tempC",
};
const segmentAliases: Record<string, string> = {
  length_mm: "lengthMm",
  width_mm: "widthMm",
  thickness_um: "thicknessUm",
};
function normalizeObject(
  value: unknown,
  aliases: Record<string, string>,
  keys: readonly string[],
): Record<string, unknown> {
  const input = record(value);
  const result: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(input)) {
    const canonical = aliases[key] ?? key;
    if (!keys.includes(canonical)) throw new PcbError("INVALID_INPUT", "Unknown data field.");
    if (Object.hasOwn(result, canonical))
      throw new PcbError("INVALID_INPUT", "Conflicting canonical and legacy fields.");
    result[canonical] = field;
  }
  return result;
}
function normalizeRail(value: unknown) {
  const rail = normalizeObject(value, railAliases, [
    "name",
    "voltageV",
    "currentA",
    "marginPct",
    "tempC",
    "segments",
  ]);
  if (
    !Array.isArray(rail.segments) ||
    rail.segments.length === 0 ||
    rail.segments.length > LIMITS.segments
  )
    throw new PcbError("INVALID_INPUT", "A rail needs 1–128 explicit copper segments.");
  rail.segments = rail.segments.map((segment) =>
    normalizeObject(segment, segmentAliases, [
      "name",
      "lengthMm",
      "widthMm",
      "thicknessUm",
      "layer",
    ]),
  );
  const parsed = railSchema.safeParse(rail);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path.join(".").slice(0, 150) || "rail";
    throw new PcbError("INVALID_INPUT", "Missing or invalid " + field + ".");
  }
  const names = parsed.data.segments.map((segment) => segment.name);
  if (new Set(names).size !== names.length)
    throw new PcbError("INVALID_INPUT", "Duplicate segment names.");
  return parsed.data;
}

/** Pure import boundary: aliases are explicit; invalid geometry drops its entire rail. */
export function normalizeProject(value: unknown): ImportedProject {
  const input = record(value);
  if (Object.keys(input).some((key) => !["project", "rails", "devices"].includes(key)))
    throw new PcbError(
      "INVALID_INPUT",
      "Unknown project field; computed data cannot override kernel output.",
    );
  const project = z.string().trim().min(1).max(LIMITS.text).safeParse(input.project);
  if (!project.success)
    throw new PcbError(
      "INVALID_INPUT",
      "project must be a nonempty string of at most 256 characters.",
    );
  if (!Array.isArray(input.rails) || input.rails.length > LIMITS.rails)
    throw new PcbError("INVALID_INPUT", "rails must be an array of at most 32 entries.");
  if (
    input.devices !== undefined &&
    (!Array.isArray(input.devices) || input.devices.length > LIMITS.devices)
  )
    throw new PcbError("INVALID_INPUT", "devices must be an array of at most 256 entries.");
  const warnings: string[] = [];
  const rails: ImportedProject["rails"] = [];
  let complete = input.rails.length > 0;
  const counts = new Map<string, number>();
  for (const item of input.rails) {
    if (item && typeof item === "object" && !Array.isArray(item) && typeof item.name === "string") {
      const name = item.name.trim();
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  input.rails.forEach((item, index) => {
    try {
      const rail = normalizeRail(item);
      if ((counts.get(rail.name) ?? 0) > 1)
        throw new PcbError("INVALID_INPUT", "Duplicate rail names.");
      rails.push(rail);
    } catch (cause) {
      complete = false;
      const detail = cause instanceof PcbError ? cause.message : "Invalid rail object.";
      warnings.push("rails[" + index + "] skipped: " + detail);
    }
  });
  if (input.rails.length === 0)
    warnings.push("No rails supplied; no whole-board PASS can be produced.");
  const devices: ImportedProject["devices"] = [];
  if (input.devices === undefined)
    warnings.push(
      "No device metadata supplied; electrical completeness is based on rail measurements only.",
    );
  else
    (input.devices as unknown[]).forEach((device, index) => {
      const parsed = importOutputSchema.shape.devices.element.safeParse(device);
      if (parsed.success) devices.push(parsed.data);
      else warnings.push("devices[" + index + "] skipped: invalid metadata.");
    });
  return importOutputSchema.parse({
    project: project.data,
    rails,
    devices,
    source: "user-file",
    warnings,
    complete: complete && rails.length > 0,
  });
}
