# EZRail desktop identity

The Windows fork displays EZRail / EZRail Preview and uses app IDs dev.ezrail.agent / dev.ezrail.agent.preview. The build identity helper owns packaged identity; runtime fallback names must agree. Preview/backend selection and \_TEST suffix keep existing semantics. Workspace/internal package names, environment keys, data format and upstream attribution retain compatibility. Shared zcode protocol and Explorer key require registry backup/restore during acceptance. No new migration of upstream user data.

Replace the Windows application, tray, installer and startup icon with the EZRail copper-rail mark. Update visible window/About/Explorer labels and product metadata; preserve attribution to ZCode. This release remains a fork with existing upstream services; do not claim independent updater/telemetry backends.

Acceptance: deterministic identity checks (production/preview override/AUMID), package build gates, inspect Windows PE identity, launch the rebuilt application with D-drive isolated paths, verify title and custom-provider reply, run PCB stdio HWEval and record its real outputs. Standalone PCB MCP is registered manually; do not claim automatic native EPRJ3 or live reference search.
