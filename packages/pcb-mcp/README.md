## @ezrail/pcb-mcp v0

Independent Node 24 / TypeScript stdio MCP and CLI for read-only series copper DC IR-Drop analysis. No Python runtime, no EDA writes, no live network. See repository spec: docs/ezrail/pcb-mcp-v0.md.

Native EPRJ3 is currently reported as unsupported. This version reads explicit netlist.json rail measurements (not arbitrary EDA netlists); unknown or missing electrical measurements are never guessed. ref-search searches an offline URL catalog and labels it as offline.

Build/typecheck from repo root: pnpm --dir packages/pcb-mcp build, pnpm --dir packages/pcb-mcp typecheck. Process acceptance: pnpm --dir packages/pcb-mcp hweval --out D:/temp-dsh-bases/ezrail-hweval.
