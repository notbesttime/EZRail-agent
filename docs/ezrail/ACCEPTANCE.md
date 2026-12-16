# EZRail 目标验收表 v0

状态：2026-12-16 实测。所有数值来自本机真实 MCP stdio 子进程与 CLI 进程，不是内存单元测试的期望值。

## 一键复跑

```bash
# 1) 构建独立能力包（Node 24，无 Python）
pnpm --dir packages/pcb-mcp build

# 2) 跑全部进程级验收，证据写绝对路径（Windows 强制 D 盘）
pnpm --dir packages/pcb-mcp hweval --out D:/ezrail-hweval

# 3) 把证据渲染成可回放页面（可选）
node packages/pcb-mcp/scripts/render-evidence.mjs \
  --in D:/ezrail-hweval/hweval-evidence.json \
  --out D:/ezrail-hweval/report.html
```

## 验收表

| #   | 场景                | 断言（真实进程）                                                                                                                                                         | 实测结果                                                                                                                                                                                                            | 状态 |
| --- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| 1   | 黄金向量            | `import` 后 `irdrop` 的全板判定、单轨数值、建议宽度、来源标记；同输入跑 3 次逐字节一致                                                                                   | `FAIL:3V3`；3V3 = 0.125271 Ω / 250.543 mV / 预算 165 mV / REQUIRED 0.3037 mm；5V = 0.030065 Ω / 9.020 mV / 预算 250 mV / PASS；重复 3 次完全一致                                                                    | ✅   |
| 2   | 修复与串联反解      | 把 3V3 首段加宽到 0.4 mm 后转 PASS；双段不同铜厚按整条路径反解宽度，并用独立公式复核                                                                                     | 3V3 修复后 0.062636 Ω / 125.271 mV / PASS；串联轨 5 V 3 A：0.100217 Ω / 300.651 mV / FAIL，`requiredWidthMm` = 0.1203，与独立公式一致                                                                               | ✅   |
| 3   | 缺失输入与引用      | 缺铜厚的整轨被丢弃、必须 INCOMPLETE、失败导入清除旧工程；离线引用返回真实 URL 且不虚报联网                                                                               | 缺 `thickness_um` → `complete=false`、`verdict=INCOMPLETE`、该轨不出现在结果里；缺失后再 `irdrop` 报 `NO_PROJECT`；`ref-search` 返回 `mode=offline-catalog`、`searchedSources=["local-catalog"]`，无命中返回空数组  | ✅   |
| 4   | 边界与拒绝          | 坏 JSON / 非 UTF-8 / 超 2 MiB / `../` 越界 / junction 逃逸 / 空轨 / 重名轨与段 / 字符串数字 / 别名冲突 / 伪造成 `source=kernel` / 未知轨 / 数值溢出全部被拒，不得假 PASS | 依次得到 `INVALID_JSON`、`INVALID_JSON`、`FILE_TOO_LARGE`、`PATH_OUTSIDE_WORKSPACE`、`PATH_OUTSIDE_WORKSPACE`；6 类坏输入均 `complete=false` 且 `verdict=INCOMPLETE`；未知轨 `RAIL_NOT_FOUND`；溢出 `NUMERIC_RANGE` | ✅   |
| 5   | 取消与串行状态      | 已接受的 import 取消后不得发布工程；排队中的分析不得读到旧状态；取消前已 abort 的清空也要生效                                                                            | 预取消 → `CANCELLED` 且随后 `irdrop` 报 `NO_PROJECT`；读取中途取消 → import `CANCELLED`，并发排队的 `irdrop` 也是 `NO_PROJECT`                                                                                      | ✅   |
| 6   | 独立 CLI 与生命周期 | 无模型 CLI 与 MCP 同数值；拒绝 `--apply` 且退出码 2；运行前后输入文件哈希不变；stdin EOF 后子进程正常退出                                                                | CLI `irdrop` 判定同为 `FAIL:3V3`；`--apply` 退出码 2；输入 sha256 前后一致；`serve` 在 stdin EOF 后退出码 0                                                                                                         | ✅   |

证据：`hweval-evidence.json`（`status=passed`、`passed=6`）· 回放视频 [ezrail-hweval-demo.mp4](media/ezrail-hweval-demo.mp4)（41.15 s，45 帧，1920×1066）· 静态回放页 [ezrail-hweval-report.html](media/ezrail-hweval-report.html)。

## 仓库门禁（本机实测）

| 检查         | 命令                                                                         | 结果                                          |
| ------------ | ---------------------------------------------------------------------------- | --------------------------------------------- |
| 类型检查     | `pnpm typecheck`                                                             | 通过（含 `@ezrail/pcb-mcp`）                  |
| Lint         | `pnpm lint`                                                                  | 通过；输出中的 React Hooks 提示为上游既有基线 |
| 架构         | `pnpm architecture:check --changed`                                          | `violations: 0`，新模块 `pcb-mcp` 合规        |
| 桌面身份回归 | `pnpm test:engineering packages/desktop/test/desktopProductIdentity.test.ts` | 10 项通过                                     |
| 锁文件一致性 | `pnpm install --lockfile-only --frozen-lockfile`                             | 通过（离线、未联网）                          |

## Windows 品牌产物核对（run 49753377648）

| 项       | 实测值                                                                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CI 运行  | `completed / success`（`checks` 与 `windows` 两个作业均绿）                                                                                                                        |
| Artifact | `ezrail-windows-x64`，478,310,428 B，已下载并解压到 D 盘                                                                                                                           |
| 安装包   | `EZRail Preview-4.0.0-win-x64_TEST.exe`（202,342,553 B）；CI 默认 test 后端，故为 Preview 身份加 `_TEST` 后缀                                                                      |
| 主程序   | `win-unpacked/EZRail Preview.exe`（246,302,208 B）                                                                                                                                 |
| 版本资源 | 主程序 `ProductName=EZRail Preview`、`FileDescription=EZRail Preview`；安装包 `FileDescription=EZRail Desktop — based on ZCode`；`CompanyName=notbesttime`；`ProductVersion=4.0.0` |
| 图标资源 | `resources/icon.png`、`icon_windows.png`、`tray_icon.ico` 与生成源 SHA-256 完全一致（原创 E 电源轨标）                                                                             |
| 隔离启动 | 窗口标题 `EZRail`；常驻内存 266 MB；5 个子进程；数据写入 D 盘隔离目录（13 个文件 / 9.2 MB）；结束后无遗留进程                                                                      |

**仍未验证**：交互式安装/升级/卸载、开始菜单与桌面快捷方式、AUMID 与 Explorer 右键菜单注册、Add/Remove Programs 条目、真实云端模型对话。需要正式身份时应以 `ZCODE_ENV=production` 构建（当前 CI 产物是 test 后端的 Preview 包）。

## 尚未验证（不得当作已完成）

- **原生 EPRJ3**：无经验证解析器与样本，一律 `UNSUPPORTED_FORMAT`；本版本只读显式电源轨 JSON。
- **真实云端模型**：桌面冒烟只用本地 mock Provider 验证了请求/响应用例，未声称接入真实供应商。
- **Windows 安装包全链路**：元数据、图标与隔离启动已核对（见上一节），但安装/升级/卸载、快捷方式 AUMID 与协议注册仍需单独冒烟。
- **macOS / Linux 发布**：本轮只做 Windows 身份与图标，`icon.icns` 未替换。
- **物理正确性**：模型不含过孔、焊盘、平面、电源内阻、温升、电流承载与电磁场，不能替代 EDA 或 SPICE 结论。
