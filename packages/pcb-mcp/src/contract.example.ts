import type { PcbMcpContract } from "./contract.js";

export async function examplePcbMcp(service: PcbMcpContract) {
  const imported = await service.importProject({
    projectPath: "netlist.json",
    format: "netlist-json",
  });
  const report = await service.irdrop({});
  const references = await service.refSearch({ query: "EPRJ3", maxResults: 3 });
  return { imported, report, references };
}
