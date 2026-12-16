import {
  importOutputSchema,
  irdropInputSchema,
  irdropOutputSchema,
  PcbError,
  type ImportedProject,
  type IrdropReport,
  type Rail,
  type RailResult,
} from "../contract.js";

const RHO20_OHM_M = 1.72e-8;
const COPPER_TEMP_COEFFICIENT_PER_C = 0.00393;
const MIN_NORMAL_NUMBER = 2.2250738585072014e-308;

function numericRange(description: string): never {
  throw new PcbError("NUMERIC_RANGE", description + " is outside the supported numeric range.");
}

function assertFinite(value: number, description: string): number {
  if (!Number.isFinite(value)) numericRange(description);
  if (value !== 0 && Math.abs(value) < MIN_NORMAL_NUMBER) numericRange(description);
  return value;
}

function multiplyPositive(left: number, right: number, description: string): number {
  assertFinite(left, description);
  assertFinite(right, description);
  if (left <= 0 || right <= 0) {
    throw new PcbError("INVALID_INPUT", description + " requires positive operands.");
  }
  const result = left * right;
  if (result <= 0) numericRange(description);
  return assertFinite(result, description);
}

function dividePositive(numerator: number, denominator: number, description: string): number {
  assertFinite(numerator, description);
  assertFinite(denominator, description);
  if (numerator <= 0 || denominator <= 0) {
    throw new PcbError("INVALID_INPUT", description + " requires positive operands.");
  }
  const result = numerator / denominator;
  if (result <= 0) numericRange(description);
  return assertFinite(result, description);
}

function addNonnegative(left: number, right: number, description: string): number {
  assertFinite(left, description);
  assertFinite(right, description);
  if (left < 0 || right < 0) {
    throw new PcbError("INVALID_INPUT", description + " requires nonnegative operands.");
  }
  const result = assertFinite(left + right, description);
  if (left > 0 && right > 0 && (result === left || result === right)) numericRange(description);
  return result;
}

function roundForReport(value: number, decimals: number, description: string): number {
  assertFinite(value, description);
  const rounded = Number(value.toFixed(decimals));
  if (!Number.isFinite(rounded)) numericRange(description);
  return rounded;
}

function parseRail(value: unknown): Rail {
  const parsed = importOutputSchema.shape.rails.element.safeParse(value);
  if (!parsed.success) {
    throw new PcbError("INVALID_INPUT", "Rail does not satisfy the public contract.");
  }
  return parsed.data;
}

function validateUniqueNames(project: ImportedProject): void {
  const railNames = new Set<string>();
  for (const rail of project.rails) {
    if (railNames.has(rail.name)) {
      throw new PcbError("INVALID_INPUT", "Duplicate rail name: " + rail.name);
    }
    railNames.add(rail.name);

    const segmentNames = new Set<string>();
    for (const segment of rail.segments) {
      if (segmentNames.has(segment.name)) {
        throw new PcbError(
          "INVALID_INPUT",
          "Duplicate segment name in rail " + rail.name + ": " + segment.name,
        );
      }
      segmentNames.add(segment.name);
    }
  }
}

function parseProject(value: ImportedProject): ImportedProject {
  const parsed = importOutputSchema.safeParse(value);
  if (!parsed.success) {
    throw new PcbError("INVALID_INPUT", "Imported project does not satisfy the public contract.");
  }
  const project = parsed.data;
  if (project.complete && project.rails.length === 0) {
    throw new PcbError("INVALID_INPUT", "A complete project must contain at least one rail.");
  }
  validateUniqueNames(project);
  return project;
}

function parseRailSelection(railName?: string): string | undefined {
  const parsed = irdropInputSchema.safeParse(railName === undefined ? {} : { rail: railName });
  if (!parsed.success) {
    throw new PcbError("INVALID_INPUT", "Rail selection does not satisfy the public contract.");
  }
  return parsed.data.rail;
}

function copperResistivity(tempC: number): number {
  if (!Number.isFinite(tempC) || tempC < -50 || tempC > 200) {
    throw new PcbError("INVALID_INPUT", "Temperature must be finite and between -50 and 200 °C.");
  }
  const temperatureFactor = assertFinite(
    1 + COPPER_TEMP_COEFFICIENT_PER_C * (tempC - 20),
    "Temperature correction",
  );
  if (temperatureFactor <= 0) numericRange("Temperature correction");
  return multiplyPositive(
    RHO20_OHM_M,
    temperatureFactor,
    "Temperature-adjusted copper resistivity",
  );
}

/** Calculate one rectangular copper segment's resistance in ohms. */
export function resistanceOhm(
  lengthMm: number,
  widthMm: number,
  thicknessUm: number,
  tempC = 20,
): number {
  for (const [value, label] of [
    [lengthMm, "Length"],
    [widthMm, "Width"],
    [thicknessUm, "Copper thickness"],
  ] as const) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new PcbError("INVALID_INPUT", label + " must be finite and positive.");
    }
  }

  const rho = copperResistivity(tempC);
  const lengthM = dividePositive(lengthMm, 1000, "Length conversion to metres");
  const widthM = dividePositive(widthMm, 1000, "Width conversion to metres");
  const thicknessM = dividePositive(thicknessUm, 1_000_000, "Thickness conversion to metres");
  const numerator = multiplyPositive(rho, lengthM, "Resistance numerator");
  const crossSection = multiplyPositive(widthM, thicknessM, "Copper cross-section");
  return dividePositive(numerator, crossSection, "Segment resistance");
}

/** Calculate uniform width for the full series path, preserving each segment thickness. */
export function requiredWidthMm(input: Rail): number {
  const rail = parseRail(input);
  const segmentNames = new Set<string>();
  for (const segment of rail.segments) {
    if (segmentNames.has(segment.name)) {
      throw new PcbError(
        "INVALID_INPUT",
        "Duplicate segment name in rail " + rail.name + ": " + segment.name,
      );
    }
    segmentNames.add(segment.name);
  }
  if (rail.currentA === 0) return 0;

  const marginFraction = dividePositive(rail.marginPct, 100, "Rail margin fraction");
  const allowedDropV = multiplyPositive(rail.voltageV, marginFraction, "Allowed voltage drop");
  const resistanceBudgetOhm = dividePositive(allowedDropV, rail.currentA, "Rail resistance budget");
  let pathLengthOverThickness = 0;
  for (const segment of rail.segments) {
    const ratio = dividePositive(segment.lengthMm, segment.thicknessUm, "Series path geometry");
    pathLengthOverThickness = addNonnegative(
      pathLengthOverThickness,
      ratio,
      "Series path geometry",
    );
  }

  const rho = copperResistivity(rail.tempC);
  const numerator = multiplyPositive(
    multiplyPositive(rho, pathLengthOverThickness, "Required width numerator"),
    1_000_000,
    "Required width numerator unit conversion",
  );
  return dividePositive(numerator, resistanceBudgetOhm, "Required uniform width");
}

function analyzeRail(rail: Rail): RailResult {
  let totalResistanceOhm = 0;
  let worstResistanceOhm = -1;
  let worstSegment = "";

  for (const segment of rail.segments) {
    const resistance = resistanceOhm(
      segment.lengthMm,
      segment.widthMm,
      segment.thicknessUm,
      rail.tempC,
    );
    totalResistanceOhm = addNonnegative(totalResistanceOhm, resistance, "Total rail resistance");
    if (resistance > worstResistanceOhm) {
      worstResistanceOhm = resistance;
      worstSegment = segment.name;
    }
  }

  const dropMv =
    rail.currentA === 0
      ? 0
      : multiplyPositive(
          multiplyPositive(rail.currentA, totalResistanceOhm, "Total voltage drop"),
          1000,
          "Total millivolt drop",
        );
  const marginFraction = dividePositive(rail.marginPct, 100, "Rail margin fraction");
  const allowedDropMv = multiplyPositive(
    multiplyPositive(rail.voltageV, marginFraction, "Allowed voltage drop"),
    1000,
    "Allowed millivolt drop",
  );
  const pass = dropMv <= allowedDropMv;
  const requiredWidth = pass ? 0 : requiredWidthMm(rail);

  return {
    name: rail.name,
    voltageV: rail.voltageV,
    currentA: rail.currentA,
    totalROhm: roundForReport(totalResistanceOhm, 6, "Total resistance"),
    dropMv: roundForReport(dropMv, 3, "Voltage drop"),
    marginMv: roundForReport(allowedDropMv, 3, "Allowed voltage drop"),
    pass,
    worstSegment,
    requiredWidthMm: roundForReport(requiredWidth, 4, "Required width"),
    source: "kernel",
  };
}

/** Analyze imported copper rails with a deterministic series-resistance model. */
export function analyzeProject(project: ImportedProject, railName?: string): IrdropReport {
  const normalizedProject = parseProject(project);
  const selectedName = parseRailSelection(railName);
  const selected =
    selectedName === undefined
      ? undefined
      : normalizedProject.rails.find((rail) => rail.name === selectedName);
  if (selectedName !== undefined && selected === undefined) {
    throw new PcbError("RAIL_NOT_FOUND", "Unknown rail: " + selectedName);
  }

  const sourceRails = selected === undefined ? normalizedProject.rails : [selected];
  const rails = sourceRails.map(analyzeRail);
  const failingRails = rails.filter((rail) => !rail.pass).map((rail) => rail.name);
  const verdict = !normalizedProject.complete
    ? "INCOMPLETE"
    : failingRails.length > 0
      ? "FAIL:" + failingRails.join(",")
      : "PASS";
  const parsedReport = irdropOutputSchema.safeParse({
    project: normalizedProject.project,
    rails,
    verdict,
    warnings: normalizedProject.warnings,
    complete: normalizedProject.complete,
  });
  if (!parsedReport.success) {
    throw new PcbError("INVALID_INPUT", "Analysis report does not satisfy the public contract.");
  }
  return parsedReport.data;
}
