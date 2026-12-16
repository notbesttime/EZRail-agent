import { chmod, mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { build } from "esbuild";
const root = resolve(import.meta.dirname, "..");
const outdir = resolve(root, "dist");
await mkdir(resolve(outdir, "adapters"), { recursive: true });
await build({
  entryPoints: [resolve(root, "src/adapters/cli.ts")],
  bundle: true,
  platform: "node",
  target: "node24",
  format: "esm",
  outfile: resolve(outdir, "adapters", "cli.js"),
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);",
  },
  legalComments: "none",
});
await chmod(resolve(outdir, "adapters", "cli.js"), 0o755);
