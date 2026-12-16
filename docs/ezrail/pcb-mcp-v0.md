# EZRail PCB MCP v0 — 实施规格

状态：实施中；2026-12-16。独立 Node 24 + TypeScript 包 `@ezrail/pcb-mcp`，不修改宿主 Agent Loop，不依赖 Python。

## 范围及来源

依据工作区 PCB-TOOL-CONTRACT v1 的铜直流串联模型与 demo-board 黄金向量。复用 MCP SDK 标准 stdio transport、Zod schema 与宿主 MCP 配置，不自行实现协议。

- 支持显式工程数据 JSON（camelCase 和旧 snake_case）；它不是通用 EDA 网表格式。目录可读取明确名为 netlist.json 的导出文件。
- 原生 EPRJ3 的铜几何、负载电流和预算尚无经验证的适配器。format=eprj3 返回 UNSUPPORTED_FORMAT，不能把同名 JSON 当原生解析成功。
- ref-search v0 为内置可追溯参考索引的离线检索，不抓取、不假装联网。返回 searchedSources=[local-catalog]、mode=offline-catalog；许可未知不推断。在线检索后续以 adapter 接入。
- 只读，不提供 apply 或 EDA 写入；未知工具、未知输入字段、--apply 一律拒绝。

## 所有者与时序

stdio → SDK schema → PcbService 串行 admission → 文件 adapter / 纯 domain → 输出 schema。

PcbService 独占当前导入状态，一进程一工作区。通过 SDK 参数校验的每次 import 在队列中先清空上次导入，读取并验证成功后原子发布新状态；业务失败或取消后不保留旧工程。SDK 在 admission 前拒绝的非法请求不算已接受 import，不改变已有状态。irdrop 使用最近完成的 import；没有导入报 NO_PROJECT。调用顺序由 Promise 队列确定，不用超时猜测同步。无持久化、跨进程恢复或后台任务。取消后不得发布新状态。

文件 adapter 只读取 --workspace 指定根（默认 cwd）内 realpath 后的普通文件，拒绝目录外路径和符号链接逃逸；UTF-8 JSON 最大 2 MiB，使用有界读取；无缓存、临时文件、命令、网络或写入。异步读取传递取消信号。输入读取前确认普通文件，打开前后的 inode/dev/size/mtime/ctime 与 canonical path 有变化则拒绝；这不是对恶意并发改写者的操作系统级沙箱，工作区目录必须受信任。

## 数据与数值

入口运行时校验，禁止字符串数字强制转换、默认负载/铜厚/温度。必需字段缺失或无效：整轨跳过并写 warnings，不能只漏掉一段铜继续分析。空轨、重名轨/段不当可计算工程。complete=false 时分析 verdict=INCOMPLETE，绝不输出全板 PASS。指定单轨仍保留 incomplete 标识。

几何量为正、currentA>=0、voltageV>0、0<marginPct<=100、-50<=tempC<=200；所有数字有限。20℃铜电阻率 1.72e-8 Ωm，温度系数 .00393/℃；毫米和微米显式转换。判定使用未舍入值；展示 totalROhm 六位、dropMv/marginMv 三位、requiredWidthMm 四位。计算溢出报 NUMERIC_RANGE，不把 Infinity 序列化成 null。

requiredWidthMm 在失败轨上为整条串联路径采用同一宽度、各段厚度保持输入时所需线宽，用 sum(L_i/t_i) 反解整条路径预算，不沿用旧原型只反解最长段的误导算法；通过轨为 0。不包括过孔、焊盘、平面、电源内阻、温升、电流承载和电磁场仿真。计算 source=kernel；原始输入 source=user-file；外部 source/pass/计算结果字段不能覆盖内核。

## 工具契约

| 名称       | 输入                      | 输出                                                | 副作用                         |
| ---------- | ------------------------- | --------------------------------------------------- | ------------------------------ |
| import     | projectPath, format?      | project, rails, devices, source, warnings, complete | workspace 只读；更换进程内状态 |
| irdrop     | rail?                     | project, rails, verdict, warnings, complete         | 只读、幂等                     |
| ref-search | query, maxResults? (1–10) | results, searchedSources, mode                      | 离线只读、无网络               |

错误为 {error:{code,message}}，MCP isError=true，错误 JSON 放在 text content；structuredContent 仅用于匹配成功 outputSchema 的数据（兼容 SDK 1.29 客户端校验）。CLI 错误退出 1，非法命令退出 2。stdout 仅协议/JSON，诊断仅 stderr。最多 32 轨、每轨 128 段、256 器件、字符串 256 字符；输出有界。CLI import/irdrop 每次显式给工程路径，不依赖跨进程状态。

## 验收（进程级，不新增 App 业务单测）

1. HWEval golden：实际 stdio initialize/listTools/import/irdrop；3V3 FAIL、5V PASS、数值/建议宽度/来源；同输入三次字节一致。
2. HWEval repair：加宽 3V3 到 .4mm 后 PASS；双段串联、不同铜厚与精度边界用独立公式复核。
3. HWEval safety：缺字段/空轨/非有限量/重名不假 PASS；坏 JSON、超大输入、越界路径、未知轨/工具/参数被拒绝；失败 import 清除旧状态。
4. HWEval references：离线 query 返回原始 URL；mode 与 searchedSources 不虚报联网；无结果为空列表。
5. 无模型 CLI 与真实 MCP 子进程往返；样板和输出保存在 D 盘，不启动 Python。

## 调研记录

官方 EPRJ3 格式：https://github.com/easyeda/easyeda-eprj3-format 。本地没有原生工程样本，网络受限，未验证 native parser。已有 lceda-connect（https://unpkg.com/lceda-connect@0.6.0/package.json）为 GPL-3.0-only，不复制代码或引入当前 Apache-2.0 fork。仓库 Sites/Office MCP 使用 SDK 1.29.0，复用 lifecycle 结构，不修改宿主 transport。
