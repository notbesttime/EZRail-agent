# 修改说明（MODIFICATIONS）

本项目基于 [ZCode](https://github.com/zai-org/ZCode)（Apache-2.0）修改，用于嘉立创 PCB 电源/PDN 场景。

上游基线提交：`a4b4445141eb7d3b3e99eada9292775383bfc44e`

## 相对上游的改动

| 文件/目录                                            | 改动                                                                                                                           | 日期       |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| `.github/workflows/build-windows.yml`                | 新增：Windows x64 云端打包流水线（上游无 .github）                                                                             | 2026-12-05 |
| `MODIFICATIONS.md`                                   | 新增：本文件，按 Apache-2.0 要求标注修改                                                                                       | 2026-12-05 |
| `scripts/prebuilt-binary-extract.mjs`                | Windows ZIP 显式从当前 `$PSHOME` 加载 Archive 模块，隔离 PowerShell 5.1/7 模块冲突                                             | 2026-12-16 |
| `scripts/test/prebuilt-binary-extract.test.mjs`      | 新增真实 ZIP、模块污染、特殊路径、覆盖与损坏归档回归验证                                                                       | 2026-12-16 |
| `docs/runtime-tools/embedded-search-native-build.md` | 同步 Windows ZIP 解压契约和工程验证入口                                                                                        | 2026-12-16 |
| `.github/workflows/build-windows.yml`                | 固定 VS2022 runner；新增解压回归和独立类型/Lint/架构检查；产物名改为 ezrail-windows-x64                                        | 2026-12-16 |
| `packages/pcb-mcp/`                                  | 新增：独立 TypeScript MCP/CLI（import / irdrop / ref-search）、确定性内核、HWEval 与插件规格                                   | 2026-12-16 |
| `docs/ezrail/`、`README.md`                          | 新增：EZRail 中文产品说明、目标验收表、PCB/品牌/视觉/演示规格与证据                                                            | 2026-12-16 |
| `packages/desktop/`（身份、图标、关于、右键菜单）    | 产品标识改为 EZRail / EZRail Preview / EZRail Dev，原创图标覆盖 Window/Tray/NSIS；保留 `zcode://` 协议与 `.zcode` 数据路径兼容 | 2026-12-16 |
| `packages/desktop/scripts/generate-ezrail-icons.mjs` | 新增：仅依赖 Node 内置 zlib 的原创 PNG/ICO 生成器                                                                              | 2026-12-16 |
| `packages/ui/src/i18n/locales/*`、`package.json`     | 产品名文案替换；根 `typecheck`/`lint` 纳入 `@ezrail/pcb-mcp`，锁文件登记新 workspace 包                                        | 2026-12-16 |

## 许可证与声明

- 保留上游 `LICENSE`（Apache-2.0）与 `NOTICE.md` 原文，未做删改。
- 不使用上游商标（ZCode 名称/图标）作为本项目品牌；对外名称与图标另行替换。
- 本文件随代码一起分发；任何后续改动须继续在此登记。
