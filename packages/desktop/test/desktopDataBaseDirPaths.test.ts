import { describe, expect, it } from "vitest";
import { join } from "node:path";
import {
  extractBootstrapDataBaseDir,
  resolveBootstrapSettingsFile,
  resolveDesktopProfileDirForDataBaseDir,
  resolveDesktopSessionDataDirForDataBaseDir,
} from "../src/main/desktopDataBaseDirPaths.js";

describe("desktop data directory paths", () => {
  it("bootstrap 设置文件固定在默认用户目录，不随 dataBaseDir 改变", () => {
    expect(resolveBootstrapSettingsFile("/home/u")).toBe(
      join("/home/u", ".zcode", "v2", "setting.json"),
    );
  });

  it("只接受非空字符串作为 dataBaseDir", () => {
    expect(extractBootstrapDataBaseDir({ dataBaseDir: "  D:\\EZRailData  " })).toBe(
      "D:\\EZRailData",
    );
    expect(extractBootstrapDataBaseDir({ dataBaseDir: "" })).toBeNull();
    expect(extractBootstrapDataBaseDir({ dataBaseDir: 1 })).toBeNull();
    expect(extractBootstrapDataBaseDir(null)).toBeNull();
  });

  it("profile 与 session 路径位于 .zcode/v2 之外", () => {
    const base = join("D:\\EZRailData");
    expect(resolveDesktopProfileDirForDataBaseDir(base)).toBe(
      join(base, ".zcode", "desktop-profile"),
    );
    expect(resolveDesktopSessionDataDirForDataBaseDir(base)).toBe(
      join(base, ".zcode", "desktop-profile", "session"),
    );
  });
});
