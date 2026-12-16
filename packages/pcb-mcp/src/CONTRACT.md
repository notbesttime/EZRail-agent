# pcb-mcp

Independent read-only TypeScript PCB analysis. Public service interface and runtime schemas are in contract.ts; domain functions have no I/O. The MCP SDK is the sole protocol implementation.

- PcbService is the single owner of the imported project. It serializes calls; imports clear prior state before reading. Failed/cancelled imports cannot expose stale data. No persistence or write API exists.
- Missing geometry invalidates the whole rail, emits warnings, and makes the report INCOMPLETE, never a false PASS. Numbers are validated, never coerced or guessed. Only the deterministic copper kernel emits computed results with source=kernel.
- Workspace adapter resolves root and target real paths and reads a bounded regular JSON file. Ref-search is an explicitly offline source catalog, not a live web search.
- Integration is via standard stdio MCP or the exported service factory. No dependency on ZCode host internals. Native EPRJ3 parsing and EDA writes are not implemented.

Detailed behavior and acceptance: ../../../docs/ezrail/pcb-mcp-v0.md.
