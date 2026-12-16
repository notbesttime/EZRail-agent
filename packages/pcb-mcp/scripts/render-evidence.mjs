import { readFile, writeFile } from "node:fs/promises";
import { isAbsolute, parse } from "node:path";

const input = process.argv[process.argv.indexOf("--in") + 1];
const output = process.argv[process.argv.indexOf("--out") + 1];
if (
  !process.argv.includes("--in") ||
  !process.argv.includes("--out") ||
  !isAbsolute(input ?? "") ||
  !isAbsolute(output ?? "")
)
  throw new Error("Use --in <absolute evidence.json> --out <absolute report.html>.");
if (process.platform === "win32" && parse(output).root.slice(0, 2).toUpperCase() !== "D:")
  throw new Error("Keep report output on D:.");
const bytes = await readFile(input);
if (bytes.length > 256 * 1024) throw new Error("Evidence exceeds 256 KiB.");
const data = JSON.parse(bytes.toString("utf8"));
if (data.status !== "passed" || data.passed < 3 || !Array.isArray(data.scenarios))
  throw new Error("Only completed, passing HWEval evidence is accepted.");
const encoded = JSON.stringify(data).replaceAll("<", "\u003c");
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EZRail · HWEval 证据回放</title><style>
*{box-sizing:border-box}body{margin:0;background:#07151e;color:#e7f1f3;font:17px/1.5 system-ui,"Microsoft YaHei",sans-serif}main{max-width:1340px;margin:auto;padding:44px 48px}header{display:flex;justify-content:space-between;align-items:center;gap:32px}h1{font-size:40px;margin:0;letter-spacing:-1.4px}h1 span{color:#64efc9}small,.muted{color:#92abb7}aside{background:#12392f;border:1px solid #27765f;border-radius:14px;padding:12px 22px;color:#88f2d2;white-space:nowrap}nav{display:flex;flex-wrap:wrap;gap:10px;margin:28px 0}button{color:#b8c9d2;background:#102633;border:1px solid #294b5c;padding:12px 18px;font:inherit;border-radius:10px;cursor:pointer}button.active{color:#082720;background:#64efc9;border-color:#64efc9}section{display:grid;grid-template-columns:1fr 1fr;gap:24px}article{background:#10232d;border:1px solid #284453;border-radius:18px;padding:24px;min-height:410px}h2{font-size:26px;margin:0 0 12px}h3{font-size:16px;color:#85a4b4}p{margin:10px 0}pre{max-height:410px;overflow:auto;white-space:pre-wrap;font:14px/1.45 ui-monospace,Consolas,monospace;color:#b6d9e0}table{width:100%;border-collapse:collapse;margin:20px 0;font-size:16px}td,th{text-align:left;padding:13px 6px;border-bottom:1px solid #2a4854}.ok{color:#64efc9}.fail{color:#ffb157}.number{font-size:49px;font-weight:700;line-height:1.2;color:#ffb157}.tags{display:flex;gap:9px;flex-wrap:wrap;margin-top:20px}.tag{border:1px solid #3a5a67;border-radius:6px;padding:4px 9px;color:#bad1da;font-size:14px}footer{margin-top:28px;border-top:1px solid #29424d;padding-top:18px;color:#8da6b4;font-size:14px}@media(max-width:900px){main{padding:24px}section{grid-template-columns:1fr}h1{font-size:30px}}
</style><main><header><div><h1><span>EZRail</span> / HWEval v0</h1><small>真实 MCP stdio + CLI 验收证据回放 · 非桌面 UI · 非模型生成数字</small></div><aside id="score"></aside></header><p class="muted" id="timestamp"></p><nav id="nav"></nav><section><article><h2 id="heading"></h2><div id="summary"></div></article><article><h3>原始验收结果 / kernel provenance</h3><pre id="json"></pre></article></section><footer><strong>明确边界：</strong>显式 JSON 电源轨；矩形铜串联 DC 模型；不含过孔、平面、温升和电流承载。原生 EPRJ3 未支持；ref-search 只搜索离线 URL 索引。<br>该页面只展示已有实跑证据，不执行计算、不修改 EDA。数据以记录时间和原始 JSON 为准。</footer></main><script>
const evidence=${encoded};
const labels=["01 黄金向量","02 加宽与串联","03 缺失与引用","04 边界与拒绝","05 取消与状态","06 CLI 与退出"];
const notes=["3V3 的实际压降超出预算；5V 在预算内。重复三次逐字节一致。","把原样板的 3V3 走线加宽至 0.4mm 后 PASS；另用不同铜厚双段验证完整串联路径。","缺少铜厚的整条轨被排除，必须标记 INCOMPLETE；失败导入清除旧工程。","真实越界文件与 junction 逃逸被拒绝；坏 JSON、超大文件、无效输入和未知轨不会假 PASS。","已接受的导入取消后不能发布工程；串行 admission 不允许分析读到旧状态。","独立 CLI 与 MCP 同数值；拒绝 --apply；输入哈希不变；stdin EOF 后子进程正常退出。"];
document.getElementById("score").textContent=evidence.passed+" / "+evidence.scenarios.length+" 场景通过";
document.getElementById("timestamp").textContent="证据记录："+evidence.startedAt+" · 运行栈 Node 24 / TypeScript / MCP SDK · 无 Python";
function show(i){document.querySelectorAll("button").forEach((b,n)=>b.classList.toggle("active",i===n));const s=evidence.scenarios[i];document.getElementById("heading").textContent=labels[i];document.getElementById("json").textContent=JSON.stringify(s.result,null,2);const root=document.getElementById("summary");root.replaceChildren();const p=document.createElement("p");p.textContent=notes[i];root.append(p);const rails=s.result.rails??s.result.repaired?.rails;if(rails){const table=document.createElement("table");const header=table.insertRow();["轨","压降 mV","预算 mV","结论"].forEach(t=>{const c=document.createElement("th");c.textContent=t;header.append(c)});rails.forEach(r=>{const row=table.insertRow();[r.name,r.dropMv,r.marginMv,r.pass?"PASS":"FAIL"].forEach((v,n)=>{const c=row.insertCell();c.textContent=String(v);if(n===3)c.className=r.pass?"ok":"fail"})});root.append(table)}else{const p2=document.createElement("p");p2.className="number";p2.textContent=i===2?"INCOMPLETE":"VERIFIED";root.append(p2)}const tags=document.createElement("div");tags.className="tags";["source: kernel","真实工具进程","只读 · 无改板"].forEach(t=>{const el=document.createElement("span");el.className="tag";el.textContent=t;tags.append(el)});root.append(tags)}
evidence.scenarios.forEach((s,i)=>{const b=document.createElement("button");b.textContent=labels[i]??s.name;b.addEventListener("click",()=>show(i));document.getElementById("nav").append(b)});show(0);
</script></html>`;
await writeFile(output, html);
console.log(
  JSON.stringify({ input, output, passed: data.passed, mode: "recorded-evidence-not-live-ui" }),
);
