import { z } from "zod";
import {
  PcbError,
  importInputSchema,
  irdropInputSchema,
  refInputSchema,
  type FilePort,
  type ImportedProject,
  type PcbMcpContract,
} from "../contract.js";
import { normalizeProject } from "../domain/importer.js";
import { analyzeProject } from "../domain/kernel.js";
import { searchReferences } from "../domain/references.js";

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new PcbError("INVALID_INPUT", "Tool arguments do not match the declared schema.");
  return result.data;
}
function check(signal?: AbortSignal) {
  if (signal?.aborted) throw new PcbError("CANCELLED", "Tool request cancelled.");
}
export class PcbService implements PcbMcpContract {
  private project: ImportedProject | undefined;
  private tail: Promise<unknown> = Promise.resolve();
  constructor(private readonly files: FilePort) {}
  private admit<T>(work: () => Promise<T> | T): Promise<T> {
    const task = this.tail.then(work);
    // 队列恢复只处理 admission 链；原始 task 仍将错误完整传给调用方。
    this.tail = task.catch(() => undefined);
    return task;
  }
  importProject(input: Parameters<PcbMcpContract["importProject"]>[0], signal?: AbortSignal) {
    return this.admit(async () => {
      this.project = undefined;
      check(signal);
      const args = parse(importInputSchema, input);
      if (args.format === "eprj3")
        throw new PcbError(
          "UNSUPPORTED_FORMAT",
          "Native EPRJ3 parsing is not implemented. Supply exported netlist-json instead.",
        );
      const imported = normalizeProject(await this.files.readJson(args.projectPath, signal));
      check(signal);
      this.project = imported;
      return structuredClone(imported);
    });
  }
  irdrop(input: Parameters<PcbMcpContract["irdrop"]>[0], signal?: AbortSignal) {
    return this.admit(() => {
      check(signal);
      const args = parse(irdropInputSchema, input);
      if (!this.project)
        throw new PcbError("NO_PROJECT", "Import an explicit rail JSON project first.");
      return analyzeProject(this.project, args.rail);
    });
  }
  refSearch(input: Parameters<PcbMcpContract["refSearch"]>[0], signal?: AbortSignal) {
    return this.admit(() => {
      check(signal);
      const args = parse(refInputSchema, input);
      return searchReferences(args.query, args.maxResults);
    });
  }
}
