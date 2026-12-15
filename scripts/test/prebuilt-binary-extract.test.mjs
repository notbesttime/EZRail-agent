import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const extractorUrl = new URL("../prebuilt-binary-extract.mjs", import.meta.url).href;
const archive = join(
  root,
  "apps/zcode-cli/dependencies/native-search/ugrep-v7.8.4-1/ugrep-v7.8.4-1-x86_64-pc-windows-msvc.zip",
);

let temp;
let workDir;
let archivePath;
let extractDir;

beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), "ezrail-zip-"));
  workDir = join(temp, "space 中文 apostrophe's");
  const moduleDir = join(temp, "modules/Microsoft.PowerShell.Archive/99.0.0");
  mkdirSync(workDir, { recursive: true });
  mkdirSync(moduleDir, { recursive: true });
  writeFileSync(
    join(moduleDir, "Microsoft.PowerShell.Archive.psd1"),
    "@{ RootModule = 'Microsoft.PowerShell.Archive.psm1'; ModuleVersion = '99.0.0'; GUID = '810f6ef6-3acc-48f4-ad75-443a23283e67'; FunctionsToExport = @('Expand-Archive') }",
  );
  writeFileSync(
    join(moduleDir, "Microsoft.PowerShell.Archive.psm1"),
    "function Expand-Archive { throw 'incompatible PowerShell Archive module was loaded' }; Export-ModuleMember -Function Expand-Archive",
  );
  archivePath = join(workDir, "tools archive.zip");
  extractDir = join(workDir, "extracted tools");
  copyFileSync(archive, archivePath);
});

afterEach(() => {
  if (temp) rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

function extract(path = archivePath) {
  const options = { archivePath: path, archiveExt: "zip", extractDir, cwd: workDir };
  const command =
    "import { extractPrebuiltArchive } from " +
    JSON.stringify(extractorUrl) +
    "; extractPrebuiltArchive(" +
    JSON.stringify(options) +
    ");";
  return execFileSync(process.execPath, ["--input-type=module", "-e", command], {
    cwd: workDir,
    env: { ...process.env, PSModulePath: join(temp, "modules") },
    encoding: "utf8",
    stdio: "pipe",
  });
}

describe("Windows ZIP extraction", () => {
  it.skipIf(process.platform !== "win32")(
    "extracts the real bundled archive despite an incompatible PowerShell module path",
    () => {
      extract();
      const binaryPath = join(extractDir, "ugrep.exe");
      expect(readFileSync(binaryPath).subarray(0, 2).toString()).toBe("MZ");
      expect(execFileSync(binaryPath, ["--version"], { encoding: "utf8" })).toContain(
        "ugrep 7.8.4",
      );
    },
  );

  it.skipIf(process.platform !== "win32")("overwrites a previously extracted file", () => {
    const binaryPath = join(extractDir, "ugrep.exe");
    mkdirSync(dirname(binaryPath), { recursive: true });
    writeFileSync(binaryPath, "corrupted previous extraction");
    extract();
    expect(readFileSync(binaryPath).subarray(0, 2).toString()).toBe("MZ");
  });

  it.skipIf(process.platform !== "win32")("reports archive corruption immediately", () => {
    const invalidArchive = join(workDir, "invalid.zip");
    writeFileSync(invalidArchive, "not a zip archive");
    expect(() => extract(invalidArchive)).toThrow();
  });
});
