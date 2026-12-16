import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  PcbError,
  importInputSchema,
  importOutputSchema,
  irdropInputSchema,
  irdropOutputSchema,
  refInputSchema,
  refOutputSchema,
  type PcbMcpContract,
} from "../contract.js";

export function toolError(cause: unknown) {
  const error =
    cause instanceof PcbError
      ? { code: cause.code, message: cause.message }
      : { code: "INTERNAL_ERROR", message: "PCB tool failed unexpectedly." };
  const result = { error };
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: JSON.stringify(result) }],
    structuredContent: result,
  };
}
async function guard<T extends Record<string, unknown>>(work: () => Promise<T>) {
  try {
    const result = await work();
    return {
      content: [{ type: "text" as const, text: JSON.stringify(result) }],
      structuredContent: result,
    };
  } catch (cause) {
    // SDK 1.29 会校验错误 structuredContent；失败只用 MCP text JSON，避免被成功输出 schema 拒绝。
    const failure = toolError(cause);
    return { isError: true as const, content: failure.content };
  }
}
export function createPcbServer(service: PcbMcpContract): McpServer {
  const server = new McpServer({ name: "ezrail-pcb-mcp", version: "0.1.0" });
  server.registerTool(
    "import",
    {
      title: "Import explicit PCB rail JSON (read only)",
      description:
        "Read netlist-json within the configured workspace, normalize explicit rail data, and replace the in-memory project. No file writes. Native EPRJ3 unsupported. Missing data produces warnings/INCOMPLETE; never guess geometry. Bound to 2 MiB input. Cancellation clears prior state.",
      inputSchema: importInputSchema,
      outputSchema: importOutputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    (args, extra) =>
      guard(async () => importOutputSchema.parse(await service.importProject(args, extra.signal))),
  );
  server.registerTool(
    "irdrop",
    {
      title: "Analyze series copper DC voltage drop",
      description:
        "Analyze the last successful import, optionally selecting one rail. Pure deterministic kernel, no writes/network. Ignores vias/planes/source resistance/current capacity. requiredWidthMm is uniform width for the full series path. Cancellation is observed before analysis.",
      inputSchema: irdropInputSchema,
      outputSchema: irdropOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    (args, extra) =>
      guard(async () => irdropOutputSchema.parse(await service.irdrop(args, extra.signal))),
  );
  server.registerTool(
    "ref-search",
    {
      title: "Search the offline PCB reference catalog",
      description:
        "Search a small built-in index of official/public reference URLs. No live web search, no network, no writes. mode=offline-catalog and searchedSources=local-catalog. No license inferred. Up to 10 results. Cancellation observed before lookup.",
      inputSchema: refInputSchema,
      outputSchema: refOutputSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    (args, extra) =>
      guard(async () => refOutputSchema.parse(await service.refSearch(args, extra.signal))),
  );
  return server;
}
