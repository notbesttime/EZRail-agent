# 数据存储路径与缓存跟随 v0

状态：2026-12-16 实施。产品设置里已有“数据存储路径”（`dataBaseDir`，上游能力）：选文件夹 → 复制 `.zcode/v2` 数据 → 重启生效。本增量让 **Electron 桌面壳的浏览器数据（Cache / GPUCache / 登录态等）也跟随该路径**，用户不必再依赖启动器或环境变量。

## 现状与差异

| 数据                                       | 存放位置                        | 是否随“数据存储路径”迁移 |
| ------------------------------------------ | ------------------------------- | ------------------------ |
| `.zcode/v2`（设置、凭据、数据库等）        | `<dataBaseDir>/.zcode/v2`       | 是（保存时复制）         |
| Electron 浏览器数据（Cache/GPUCache/会话） | 默认 `%APPDATA%/EZRail Preview` | **否** → 本增量补齐      |

## 规则（所有者：Desktop Main 启动早期）

- 仅当 `setting.json` 里配置了 `dataBaseDir` 且**没有**显式环境覆盖（`ZCODE_DESKTOP_USER_DATA_DIR`、`ZCODE_DESKTOP_SESSION_DATA_DIR`、`ZCODE_DESKTOP_USE_ELECTRON_DEFAULT_USER_DATA=1` + `--user-data-dir`）时生效。优先级：显式环境/参数 > 设置里的数据存储路径 > 系统默认。
- 生效路径：`userData = <dataBaseDir>/.zcode/desktop-profile`，`sessionData = <dataBaseDir>/.zcode/desktop-profile/session`（缓存、cookies 在这里）。
- 放在 `.zcode/v2` 之外：数据路径迁移只复制 `.zcode/v2`，不复制 Chromium 正在写入/加锁的 profile，避免迁移失败或半拷贝损坏。
- 改路径后重启生效；**首次切换不会搬运旧浏览器 profile**（旧登录态/缓存留在原处，按需手动迁移或重新登录）；`.zcode/v2` 仍按原逻辑复制。
- 改回默认（清空 `dataBaseDir`）后回到系统默认 userData。
- 不改变 Web/远程模式；不新增设置字段、不改设置页布局，只更新说明文案。

## 验收

1. 纯路径函数工程测试：bootstrap 设置文件固定在默认用户目录；`extractBootstrapDataBaseDir` 仅接受非空字符串；profile/session 路径为 `<base>/.zcode/desktop-profile[/session]`。
2. 启动逻辑：设置 `dataBaseDir` 且无显式覆盖时 `app.setPath` 目标为上述路径；有显式覆盖时保持原行为。编译与类型检查通过。
3. 运行时（可选冒烟）：设置页把数据路径改到新目录 → 重启 → 新目录出现 `.zcode/desktop-profile` 且有 Cache 目录；默认 AppData 下不再产生新缓存。
