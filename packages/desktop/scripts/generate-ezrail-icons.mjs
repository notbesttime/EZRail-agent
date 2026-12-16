import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { deflateSync } from "node:zlib";

// 原创像素资源只依赖 Node：不经 Python/字体/外部 Logo，生成结果可逐字节复现。
const output = resolve(import.meta.dirname, "../build");
const table = Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function chunk(type, bytes) {
  const name = Buffer.from(type);
  const all = Buffer.concat([name, bytes]);
  let crc = 0xffffffff;
  for (const b of all) crc = table[(crc ^ b) & 255] ^ (crc >>> 8);
  const head = Buffer.alloc(4);
  const tail = Buffer.alloc(4);
  head.writeUInt32BE(bytes.length);
  tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([head, all, tail]);
}
function distance(x, y, x1, y1, x2, y2) {
  const dx = x2 - x1,
    dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}
function pixel(x, y) {
  const corner = Math.hypot(
    Math.max(Math.abs(x - 0.5) - 0.29, 0),
    Math.max(Math.abs(y - 0.5) - 0.29, 0),
  );
  if (corner > 0.17) return [0, 0, 0, 0];
  const base = [12, 25 + Math.round((1 - y) * 12), 35 + Math.round((1 - y) * 15), 255];
  const rail = Math.min(
    distance(x, y, 0.31, 0.28, 0.31, 0.72),
    distance(x, y, 0.31, 0.28, 0.69, 0.28),
    distance(x, y, 0.31, 0.5, 0.58, 0.5),
    distance(x, y, 0.31, 0.72, 0.69, 0.72),
  );
  if (Math.hypot(x - 0.71, y - 0.72) < 0.066) return [255, 177, 87, 255];
  if (rail < 0.043 || Math.hypot(x - 0.7, y - 0.28) < 0.06 || Math.hypot(x - 0.59, y - 0.5) < 0.06)
    return [100, 239, 201, 255];
  return base;
}
function png(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const ss = 4;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0, 0];
      for (let sy = 0; sy < ss; sy++)
        for (let sx = 0; sx < ss; sx++) {
          const p = pixel((x + (sx + 0.5) / ss) / size, (y + (sy + 0.5) / ss) / size);
          for (let c = 0; c < 4; c++) sum[c] += p[c];
        }
      for (let c = 0; c < 4; c++)
        raw[y * (size * 4 + 1) + 1 + x * 4 + c] = Math.round(sum[c] / (ss * ss));
    }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
const sizes = [16, 24, 32, 48, 64, 128, 256];
const frames = sizes.map(png);
const ico = Buffer.alloc(6 + 16 * sizes.length);
ico.writeUInt16LE(1, 2);
ico.writeUInt16LE(sizes.length, 4);
let offset = ico.length;
for (let i = 0; i < sizes.length; i++) {
  const p = 6 + 16 * i;
  ico[p] = sizes[i] === 256 ? 0 : sizes[i];
  ico[p + 1] = ico[p];
  ico.writeUInt16LE(1, p + 4);
  ico.writeUInt16LE(32, p + 6);
  ico.writeUInt32LE(frames[i].length, p + 8);
  ico.writeUInt32LE(offset, p + 12);
  offset += frames[i].length;
}
await mkdir(output, { recursive: true });
const main = png(1024);
// 沿用上游资源文件名，Windows/mac/Linux 的引用点无需分叉；绘画内容全部为 EZRail 原创。
for (const name of ["icon.png", "icon_windows.png", "icon_installer.png"])
  await writeFile(resolve(output, name), main);
const icoBytes = Buffer.concat([ico, ...frames]);
for (const name of ["icon.ico", "icon_installer.ico"])
  await writeFile(resolve(output, name), icoBytes);
console.log(JSON.stringify({ output, png: 1024, ico: sizes, source: "original-node-raster" }));
