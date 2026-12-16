import { open, realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { LIMITS, PcbError, type FilePort } from "../contract.js";

function inside(root: string, target: string): boolean {
  const path = relative(root, target);
  return path !== ".." && !path.startsWith(".." + sep) && !isAbsolute(path);
}
function cancelled(signal?: AbortSignal): void {
  if (signal?.aborted) throw new PcbError("CANCELLED", "File read cancelled.");
}
export function createFilePort(workspace: string): FilePort {
  const rootPath = resolve(workspace);
  return {
    async readJson(projectPath, signal) {
      cancelled(signal);
      if (projectPath.toLowerCase().endsWith(".eprj3"))
        throw new PcbError(
          "UNSUPPORTED_FORMAT",
          "Native EPRJ3 parsing is not implemented; export explicit rail JSON first.",
        );
      let handle: Awaited<ReturnType<typeof open>> | undefined;
      try {
        const root = await realpath(rootPath);
        let target = await realpath(resolve(root, projectPath));
        if (!inside(root, target))
          throw new PcbError(
            "PATH_OUTSIDE_WORKSPACE",
            "Input must remain inside the configured workspace.",
          );
        if ((await stat(target)).isDirectory())
          target = await realpath(resolve(target, "netlist.json"));
        if (!inside(root, target))
          throw new PcbError(
            "PATH_OUTSIDE_WORKSPACE",
            "Exported JSON must remain inside the configured workspace.",
          );
        const before = await stat(target);
        if (!before.isFile()) throw new PcbError("READ_FAILED", "Input must be a regular file.");
        handle = await open(target, "r");
        const info = await handle.stat();
        const sameFile = (other: typeof info) =>
          other.isFile() &&
          ["dev", "ino", "size", "mtimeMs", "ctimeMs"].every(
            (key) => other[key as keyof typeof info] === info[key as keyof typeof info],
          );
        // 先拒绝常规的 FIFO/设备输入，再核对打开的文件与 stat 快照，避免普通路径替换读到另一文件。
        if (!sameFile(before)) throw new PcbError("READ_FAILED", "Input changed before opening.");
        if (info.size > LIMITS.fileBytes)
          throw new PcbError("FILE_TOO_LARGE", "Input exceeds the 2 MiB limit.");
        // 有界读取，不依赖 stat 的旧大小；文件在读取期间变大也不能突破内存上限。
        const buffer = Buffer.alloc(LIMITS.fileBytes + 1);
        let length = 0;
        while (length < buffer.length) {
          cancelled(signal);
          const result = await handle.read(buffer, length, buffer.length - length, null);
          if (!result.bytesRead) break;
          length += result.bytesRead;
        }
        cancelled(signal);
        if (length > LIMITS.fileBytes)
          throw new PcbError("FILE_TOO_LARGE", "Input exceeds the 2 MiB limit.");
        if (
          (await realpath(target)) !== target ||
          !sameFile(await stat(target)) ||
          !sameFile(await handle.stat())
        )
          throw new PcbError("READ_FAILED", "Input changed during reading.");
        let text: string;
        try {
          text = new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, length));
        } catch (cause) {
          throw new PcbError("INVALID_JSON", "Input is not valid UTF-8.", { cause });
        }
        try {
          return JSON.parse(text.replace(/^\uFEFF/, "")) as unknown;
        } catch (cause) {
          throw new PcbError("INVALID_JSON", "Input is not valid JSON.", { cause });
        }
      } catch (cause) {
        if (cause instanceof PcbError) throw cause;
        throw new PcbError("READ_FAILED", "Cannot read the workspace JSON input.", { cause });
      } finally {
        await handle?.close();
      }
    },
  };
}
