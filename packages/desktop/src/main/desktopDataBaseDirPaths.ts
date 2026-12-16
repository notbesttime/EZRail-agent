import { homedir } from "node:os";
import { join } from "node:path";

/** 与 settings bootstrap 共用的纯路径计算（不加载 Electron/services，便于工程测试）。 */
export function resolveBootstrapSettingsFile(homePath: string = homedir()): string {
  return join(homePath, ".zcode", "v2", "setting.json");
}

export function extractBootstrapDataBaseDir(rawValue: unknown): string | null {
  if (!rawValue || typeof rawValue !== "object") {
    return null;
  }

  const dataBaseDir = (rawValue as { dataBaseDir?: unknown }).dataBaseDir;
  if (typeof dataBaseDir !== "string") {
    return null;
  }

  const trimmed = dataBaseDir.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * 自定义数据根目录时，桌面壳的浏览器数据（缓存/登录态）跟随同一根目录。
 * 放在 .zcode/v2 之外：数据目录迁移只复制 .zcode/v2，避免复制 Chromium 正在加锁的 profile。
 */
export function resolveDesktopProfileDirForDataBaseDir(dataBaseDir: string): string {
  return join(dataBaseDir, ".zcode", "desktop-profile");
}

export function resolveDesktopSessionDataDirForDataBaseDir(dataBaseDir: string): string {
  return join(resolveDesktopProfileDirForDataBaseDir(dataBaseDir), "session");
}
