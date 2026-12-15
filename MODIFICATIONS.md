# 修改说明（MODIFICATIONS）

本项目基于 [ZCode](https://github.com/zai-org/ZCode)（Apache-2.0）修改，用于嘉立创 PCB 电源/PDN 场景。

上游基线提交：`a4b4445141eb7d3b3e99eada9292775383bfc44e`

## 相对上游的改动

| 文件/目录                                            | 改动                                                                                    | 日期       |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------- |
| `.github/workflows/build-windows.yml`                | 新增：Windows x64 云端打包流水线（上游无 .github）                                      | 2026-12-05 |
| `MODIFICATIONS.md`                                   | 新增：本文件，按 Apache-2.0 要求标注修改                                                | 2026-12-05 |
| `scripts/prebuilt-binary-extract.mjs`                | Windows ZIP 显式从当前 `$PSHOME` 加载 Archive 模块，隔离 PowerShell 5.1/7 模块冲突      | 2026-12-16 |
| `scripts/test/prebuilt-binary-extract.test.mjs`      | 新增真实 ZIP、模块污染、特殊路径、覆盖与损坏归档回归验证                                | 2026-12-16 |
| `docs/runtime-tools/embedded-search-native-build.md` | 同步 Windows ZIP 解压契约和工程验证入口                                                 | 2026-12-16 |
| `.github/workflows/build-windows.yml`                | 固定 VS2022 runner；新增解压回归和独立类型/Lint/架构检查；产物名改为 ezrail-windows-x64 | 2026-12-16 |

## 许可证与声明

- 保留上游 `LICENSE`（Apache-2.0）与 `NOTICE.md` 原文，未做删改。
- 不使用上游商标（ZCode 名称/图标）作为本项目品牌；对外名称与图标另行替换。
- 本文件随代码一起分发；任何后续改动须继续在此登记。
