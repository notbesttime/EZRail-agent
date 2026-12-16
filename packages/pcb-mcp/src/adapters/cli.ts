#!/usr/bin/env node
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { PcbError } from "../contract.js";
import { PcbService } from "../application/service.js";
import { createFilePort } from "./files.js";
import { createPcbServer, toolError } from "./server.js";

const HELP =
  "EZRail PCB v0 (Node 24, TypeScript, no Python)\nCommands:\n  serve --workspace <root>\n  import <netlist.json> [--workspace <root>] [--format netlist-json]\n  irdrop <netlist.json> [--workspace <root>] [--rail <name>]\n  ref-search <query> [--max-results <1-10>]\nNo EDA writes. Native EPRJ3 unsupported. ref-search is offline.\n";
export async function main(argv = process.argv.slice(2)): Promise<void> {
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        workspace: { type: "string" },
        format: { type: "string" },
        rail: { type: "string" },
        "max-results": { type: "string" },
        help: { type: "boolean" },
      },
    });
  } catch {
    process.stderr.write(HELP);
    process.exitCode = 2;
    return;
  }
  const { values, positionals } = parsed;
  if (values.help || positionals.length === 0) {
    process.stdout.write(HELP);
    return;
  }
  const [command, argument] = positionals;
  const allowed: Record<string, string[]> = {
    serve: ["workspace"],
    import: ["workspace", "format"],
    irdrop: ["workspace", "format", "rail"],
    "ref-search": ["max-results", "workspace"],
  };
  if (
    !command ||
    !allowed[command] ||
    Object.keys(values).some((key) => !allowed[command]?.includes(key)) ||
    positionals.length !== (command === "serve" ? 1 : 2)
  ) {
    process.stderr.write(HELP);
    process.exitCode = 2;
    return;
  }
  const service = new PcbService(createFilePort(String(values.workspace ?? process.cwd())));
  try {
    if (command === "serve") {
      const server = createPcbServer(service);
      let closing = false;
      const close = () => {
        if (!closing) {
          closing = true;
          void server.close().catch(() => {
            process.exitCode = 1;
          });
        }
      };
      process.once("SIGINT", close);
      process.once("SIGTERM", close);
      process.stdin.once("end", close);
      await server.connect(new StdioServerTransport());
      return;
    }
    if (command === "ref-search") {
      const maxResults =
        values["max-results"] === undefined ? undefined : Number(values["max-results"]);
      process.stdout.write(
        JSON.stringify(await service.refSearch({ query: argument!, maxResults })) + "\n",
      );
      return;
    }
    if (values.format && values.format !== "netlist-json" && values.format !== "eprj3")
      throw new PcbError("INVALID_INPUT", "Unsupported format option.");
    const imported = await service.importProject({
      projectPath: argument!,
      format: values.format as "netlist-json" | "eprj3" | undefined,
    });
    const result =
      command === "import"
        ? imported
        : await service.irdrop({ rail: values.rail as string | undefined });
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (cause) {
    process.stderr.write(JSON.stringify(toolError(cause).structuredContent) + "\n");
    process.exitCode = 1;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  void main().catch((cause: unknown) => {
    process.stderr.write(JSON.stringify(toolError(cause).structuredContent) + "\n");
    process.exitCode = 1;
  });
}
