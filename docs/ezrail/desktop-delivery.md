# EZRail 桌面产品身份与 Windows 交付规格

2026-12-16。Windows 产品名称 EZRail / EZRail Preview，应用 ID dev.ezrail.agent / dev.ezrail.agent.preview；运行时名称、窗口标题、About、安装器与任务栏图标一致。保留上游代码包名、IPC、环境变量、.zcode 数据路径和 zcode:// 兼容协议；共享 HKCU 注册需验收前快照、验收后恢复，不声称与上游完全隔离。

品牌图形为三条电源轨组成的 E 与闪电。PNG/ICO 由本仓库纯 Node 脚本可重复生成，不安装 Python 或图像依赖。保留上游许可证与版权归属；About 明示基于 ZCode。此阶段仅发布 Windows，macOS 资产另行验证。

不使用上游自动升级通道覆盖本 fork；沿用现有 disabled-product-flavor 边界关闭自动更新，升级从本仓库发行物手动完成。

状态所有者保持原设计：build identity helper 决定包名/appId；desktopRuntimeEnv 决定 Electron appName/userData。环境覆盖优先级不变。

验收：identity helper 的正式/预览映射；图标生成后 PNG/ICO 有效；必跑 root typecheck/lint、architecture changed、相关工程 smoke；Windows 新构建落 D 盘，隔离 HOME/TEMP/data/userData 运行，真实标题与 custom-provider 请求有截图/日志证据；MCP 三工具真实 stdio 验收、中文说明、可复现演示。云服务 mock 与真实上游验证区分记录。
