import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile, symlink } from "node:fs/promises";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { PcbService } from "../dist/index.js";
import { resolve, join, isAbsolute, parse } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const flagAt = process.argv.indexOf("--out");
if (flagAt < 0 || !process.argv[flagAt + 1])
  throw new Error("Usage: pnpm hweval --out <absolute D-drive artifacts directory>");
const requestedOutput = process.argv[flagAt + 1];
assert.ok(isAbsolute(requestedOutput), "Artifacts need an absolute path.");
if (process.platform === "win32")
  assert.equal(
    parse(requestedOutput).root.slice(0, 2).toUpperCase(),
    "D:",
    "Keep all acceptance artifacts on D:.",
  );
const outputRoot = resolve(requestedOutput);
await mkdir(outputRoot, { recursive: true });
const packageRoot = resolve(import.meta.dirname, "..");
const workspace = await mkdtemp(join(outputRoot, "workspace-"));
const fixture = JSON.parse(
  await readFile(resolve(packageRoot, "fixtures/demo-board/netlist.json"), "utf8"),
);
const goldenPath = join(workspace, "golden.json");
await writeFile(goldenPath, JSON.stringify(fixture, null, 2) + "\n");
const evidence = { startedAt: new Date().toISOString(), outputRoot, scenarios: [] };
let stderr = "";
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [resolve(packageRoot, "dist/adapters/cli.js"), "serve", "--workspace", workspace],
  cwd: workspace,
  stderr: "pipe",
});
transport.stderr?.on("data", (chunk) => {
  stderr += String(chunk);
});
const client = new Client({ name: "ezrail-hweval", version: "0.1.0" });
async function call(name, args, expectError = false) {
  const result = await client.callTool({ name, arguments: args });
  if (expectError) {
    assert.equal(result.isError, true, name + " should fail");
    if (result.structuredContent) return result.structuredContent;
    const text = result.content.find((item) => item.type === "text")?.text ?? "";
    // SDK 参数校验发生在回调之前，返回普通文本；业务错误才是契约 JSON。
    try {
      return JSON.parse(text);
    } catch {
      return { protocolError: text };
    }
  }
  assert.equal(result.isError, undefined, name + " returned an MCP error");
  return result.structuredContent;
}
function record(name, result) {
  evidence.scenarios.push({ name, result });
}
try {
  await client.connect(transport);
  const tools = await client.listTools();
  assert.deepEqual(tools.tools.map((tool) => tool.name).sort(), ["import", "irdrop", "ref-search"]);
  const imported = await call("import", { projectPath: "golden.json", format: "netlist-json" });
  assert.equal(imported.complete, true);
  assert.equal(imported.rails.length, 2);
  const golden = await call("irdrop", {});
  assert.equal(golden.complete, true);
  assert.equal(golden.verdict, "FAIL:3V3");
  const rail33 = golden.rails.find((rail) => rail.name === "3V3");
  const rail5 = golden.rails.find((rail) => rail.name === "5V");
  assert.equal(rail33.pass, false);
  assert.equal(rail5.pass, true);
  assert.equal(rail33.source, "kernel");
  assert.ok(Math.abs(rail33.totalROhm - 0.125271) < 0.0001);
  assert.ok(Math.abs(rail33.dropMv - 250.543) < 0.1);
  assert.ok(Math.abs(rail33.marginMv - 165) < 0.001);
  assert.ok(Math.abs(rail33.requiredWidthMm - 0.3037) < 0.001);
  assert.ok(Math.abs(rail5.totalROhm - 0.030065) < 0.0001);
  assert.ok(Math.abs(rail5.dropMv - 9.02) < 0.02);
  for (let run = 0; run < 2; run++)
    assert.equal(JSON.stringify(await call("irdrop", {})), JSON.stringify(golden));
  record("golden-series-rails", {
    project: imported.project,
    verdict: golden.verdict,
    rails: golden.rails,
    repeatRuns: 3,
  });

  const repaired = structuredClone(fixture);
  repaired.rails[0].segments[0].width_mm = 0.4;
  await writeFile(join(workspace, "repaired.json"), JSON.stringify(repaired));
  await call("import", { projectPath: "repaired.json" });
  const repairedReport = await call("irdrop", { rail: "3V3" });
  assert.equal(repairedReport.verdict, "PASS");
  const series = structuredClone(fixture);
  series.rails = [
    {
      name: "SERIES",
      voltage_v: 5,
      current_a: 3,
      margin_pct: 5,
      temp_c: 25,
      segments: [
        { name: "A", length_mm: 10, width_mm: 0.1, thickness_um: 35, layer: "top" },
        { name: "B", length_mm: 20, width_mm: 0.1, thickness_um: 70, layer: "bottom" },
      ],
    },
  ];
  await writeFile(join(workspace, "series.json"), JSON.stringify(series));
  await call("import", { projectPath: "series.json" });
  const seriesReport = await call("irdrop", {});
  const seriesRail = seriesReport.rails[0];
  const rho = 1.72e-8 * (1 + 0.00393 * (25 - 20));
  const expectedR = series.rails[0].segments.reduce(
    (sum, seg) =>
      sum + (rho * (seg.length_mm / 1000)) / ((seg.width_mm / 1000) * (seg.thickness_um / 1e6)),
    0,
  );
  const expectedWidth =
    (series.rails[0].current_a *
      rho *
      1e9 *
      series.rails[0].segments.reduce((sum, seg) => sum + seg.length_mm / seg.thickness_um, 0)) /
    (((series.rails[0].voltage_v * series.rails[0].margin_pct) / 100) * 1000);
  assert.ok(Math.abs(seriesRail.totalROhm - expectedR) < 0.000001);
  assert.ok(Math.abs(seriesRail.requiredWidthMm - expectedWidth) < 0.0001);
  record("repair-and-multi-segment", { repaired: repairedReport, multiSegment: seriesReport });

  const incomplete = structuredClone(fixture);
  delete incomplete.rails[0].segments[0].thickness_um;
  await writeFile(join(workspace, "incomplete.json"), JSON.stringify(incomplete));
  const incompleteImport = await call("import", { projectPath: "incomplete.json" });
  assert.equal(incompleteImport.complete, false);
  const incompleteReport = await call("irdrop", {});
  assert.equal(incompleteReport.verdict.startsWith("INCOMPLETE"), true);
  assert.equal(
    (await call("import", { projectPath: "missing.json" }, true)).error.code,
    "READ_FAILED",
  );
  assert.equal((await call("irdrop", {}, true)).error.code, "NO_PROJECT");
  assert.equal(
    (await call("import", { projectPath: "golden.json", format: "eprj3" }, true)).error.code,
    "UNSUPPORTED_FORMAT",
  );
  await call("irdrop", { unknown: true }, true);
  await writeFile(join(outputRoot, "outside.json"), JSON.stringify(fixture));
  assert.equal(
    (await call("import", { projectPath: "../outside.json" }, true)).error.code,
    "PATH_OUTSIDE_WORKSPACE",
  );
  const refs = await call("ref-search", { query: "EasyEDA EPRJ3", maxResults: 5 });
  assert.equal(refs.mode, "offline-catalog");
  assert.deepEqual(refs.searchedSources, ["local-catalog"]);
  assert.ok(refs.results.some((item) => item.url.includes("easyeda-eprj3-format")));
  record("incomplete-input-safety-and-references", {
    incompleteImport,
    incompleteReport,
    outsidePathRejected: true,
    failedImportClearedState: true,
    references: refs,
  });

  const cases = [];
  await writeFile(join(workspace, "bad.json"), "{invalid");
  assert.equal(
    (await call("import", { projectPath: "bad.json" }, true)).error.code,
    "INVALID_JSON",
  );
  await writeFile(join(workspace, "huge.json"), " ".repeat(2 * 1024 * 1024 + 1));
  assert.equal(
    (await call("import", { projectPath: "huge.json" }, true)).error.code,
    "FILE_TOO_LARGE",
  );
  await writeFile(join(workspace, "utf8.json"), Buffer.from([0xff, 0xfe]));
  assert.equal(
    (await call("import", { projectPath: "utf8.json" }, true)).error.code,
    "INVALID_JSON",
  );
  const outsideDir = join(outputRoot, "outside-project");
  await mkdir(outsideDir, { recursive: true });
  await writeFile(join(outsideDir, "netlist.json"), JSON.stringify(fixture));
  await symlink(
    outsideDir,
    join(workspace, "escape"),
    process.platform === "win32" ? "junction" : "dir",
  );
  assert.equal(
    (await call("import", { projectPath: "escape" }, true)).error.code,
    "PATH_OUTSIDE_WORKSPACE",
  );
  for (const kind of [
    "empty",
    "duplicate-rail",
    "duplicate-segment",
    "numeric-string",
    "alias-conflict",
    "source-forgery",
  ]) {
    const data = structuredClone(fixture);
    if (kind === "empty") data.rails = [];
    if (kind === "duplicate-rail") data.rails.push(structuredClone(data.rails[0]));
    if (kind === "duplicate-segment")
      data.rails[0].segments.push(structuredClone(data.rails[0].segments[0]));
    if (kind === "numeric-string") data.rails[0].current_a = "2";
    if (kind === "alias-conflict") data.rails[0].currentA = 2;
    if (kind === "source-forgery") data.rails[0].source = "kernel";
    await writeFile(join(workspace, kind + ".json"), JSON.stringify(data));
    const importedCase = await call("import", { projectPath: kind + ".json" });
    const reportCase = await call("irdrop", {});
    assert.equal(importedCase.complete, false, kind);
    assert.equal(reportCase.verdict, "INCOMPLETE", kind);
    cases.push({
      kind,
      skippedRails: data.rails.length - importedCase.rails.length,
      verdict: reportCase.verdict,
    });
  }
  await call("import", { projectPath: "golden.json" });
  assert.equal((await call("irdrop", { rail: "unknown" }, true)).error.code, "RAIL_NOT_FOUND");
  const overflow = structuredClone(fixture);
  overflow.rails[0].current_a = 1e308;
  await writeFile(join(workspace, "overflow.json"), JSON.stringify(overflow));
  await call("import", { projectPath: "overflow.json" });
  assert.equal((await call("irdrop", {}, true)).error.code, "NUMERIC_RANGE");
  assert.deepEqual((await call("ref-search", { query: "no-match-unique-48319" })).results, []);
  await call("not-a-tool", {}, true);
  record("strict-input-and-filesystem-boundaries", {
    cases,
    codes: [
      "INVALID_JSON",
      "FILE_TOO_LARGE",
      "PATH_OUTSIDE_WORKSPACE",
      "RAIL_NOT_FOUND",
      "NUMERIC_RANGE",
    ],
    symlinkEscapeRejected: true,
  });

  // 公共服务端口验收：受控挂起 I/O，验证取消后不能发布工程，队列没有旧状态旁路。
  const owner = new PcbService({ readJson: async () => structuredClone(fixture) });
  await owner.importProject({ projectPath: "golden.json" });
  const aborter = new AbortController();
  aborter.abort();
  await assert.rejects(owner.importProject({ projectPath: "cancelled.json" }, aborter.signal), {
    code: "CANCELLED",
  });
  await assert.rejects(owner.irdrop({}), { code: "NO_PROJECT" });
  let release;
  const pending = new Promise((done) => {
    release = done;
  });
  const during = new PcbService({
    readJson: async () => {
      await pending;
      return structuredClone(fixture);
    },
  });
  const duringAborter = new AbortController();
  const loading = during.importProject({ projectPath: "waiting.json" }, duringAborter.signal);
  const queuedAnalysis = during.irdrop({});
  duringAborter.abort();
  release();
  await assert.rejects(loading, { code: "CANCELLED" });
  await assert.rejects(queuedAnalysis, { code: "NO_PROJECT" });
  record("cancellation-and-admission", {
    preCancelledClearsState: true,
    midImportCancelledDoesNotPublish: true,
    queuedAnalysisHasNoStaleProject: true,
  });

  const exec = promisify(execFile);
  const cli = resolve(packageRoot, "dist/adapters/cli.js");
  const hashBefore = createHash("sha256")
    .update(await readFile(goldenPath))
    .digest("hex");
  const cliReport = JSON.parse(
    (
      await exec(process.execPath, [cli, "irdrop", "golden.json", "--workspace", workspace], {
        cwd: workspace,
        timeout: 15000,
        maxBuffer: 65536,
      })
    ).stdout,
  );
  assert.equal(cliReport.verdict, "FAIL:3V3");
  await assert.rejects(
    exec(process.execPath, [cli, "irdrop", "golden.json", "--apply"], {
      cwd: workspace,
      timeout: 15000,
    }),
    { code: 2 },
  );
  assert.equal(
    createHash("sha256")
      .update(await readFile(goldenPath))
      .digest("hex"),
    hashBefore,
  );
  const shutdown = spawn(process.execPath, [cli, "serve", "--workspace", workspace], {
    cwd: workspace,
    stdio: ["pipe", "pipe", "pipe"],
  });
  await new Promise((done, fail) => {
    const timer = setTimeout(() => {
      shutdown.kill();
      fail(new Error("MCP did not exit on stdin EOF."));
    }, 10000);
    shutdown.once("error", (cause) => {
      clearTimeout(timer);
      fail(cause);
    });
    shutdown.once("exit", (code) => {
      clearTimeout(timer);
      code === 0 ? done() : fail(new Error("Unexpected EOF exit " + code));
    });
    shutdown.stdin.end();
  });
  record("standalone-cli-and-clean-shutdown", {
    verdict: cliReport.verdict,
    rejectedApplyExitCode: 2,
    inputSha256: hashBefore,
    exitedOnStdinEof: true,
  });
  evidence.passed = evidence.scenarios.length;
  evidence.status = "passed";
} catch (cause) {
  evidence.status = "failed";
  evidence.error = cause instanceof Error ? cause.stack : String(cause);
  throw cause;
} finally {
  await client.close().catch(() => undefined);
  await transport.close().catch(() => undefined);
  evidence.stderr = stderr.slice(-4000);
  evidence.finishedAt = new Date().toISOString();
  await mkdir(outputRoot, { recursive: true });
  await writeFile(
    join(outputRoot, "hweval-evidence.json"),
    JSON.stringify(evidence, null, 2) + "\n",
  );
}
process.stdout.write(
  JSON.stringify(
    {
      passed: evidence.passed ?? 0,
      scenarios: evidence.scenarios.map((item) => item.name),
      evidence: join(outputRoot, "hweval-evidence.json"),
    },
    null,
    2,
  ) + "\n",
);
