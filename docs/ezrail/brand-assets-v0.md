# EZRail Windows 视觉资源 v0

状态：实施；2026-12-16。已有上游商标和许可证不移除；EZRail Windows 发布包使用原创电源轨 E 字标。

## 所有者与规则

- 唯一生成源为 desktop/scripts/generate-ezrail-icons.mjs：只用 Node 内置 zlib 生成 PNG 与多尺寸 PNG-in-ICO，不下载字体、不运行 Python、不复制第三方 Logo。
- 海军蓝圆角方底，薄荷绿三条电源轨构成 E，橙色端点代表故障诊断。尺寸 16/24/32/48/64/128/256/512/1024；Windows executable、window、tray、NSIS 指向相同原创资源，输出路径名与现有 runtime resource 名字保持兼容。
- 生成器直接覆盖上游约定的资源文件名（icon.png / icon_windows.png / icon_installer.png / icon.ico / icon_installer.ico），因此 Windows exe、窗口、托盘与 NSIS 引用点不需要分叉。
- `icon.icns` / `icon_installer.icns` 本轮未重新生成：macOS 安装包仍会显示上游图标，不得声称 mac 已换标。
- 此生成器不触碰工作区以外文件，不安装依赖。额外的发布元数据指向 fork GitHub；不虚构作者邮箱。

## 验收

1. Node 24 运行生成脚本；PNG magic/IHDR 与 ICO entry 数值检查。
2. `read_image` 检查 1024px 输出可辨认为 E 电源轨，不保留上游 Z 字标（已实测：海军蓝底 + 薄荷绿三条电源轨 + 橙色端点）。
3. Windows 构建检查 PE ProductName/FileDescription、独立 window/tray/installer resource 来源，并在隔离 D 盘 profile 启动截图。未构建前不得声称新发布包已通过。
