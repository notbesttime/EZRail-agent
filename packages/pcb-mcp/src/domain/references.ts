import { refOutputSchema, type ReferenceResult } from "../contract.js";

const CATALOG = [
  {
    title: "嘉立创 EDA 专业版：命令行客户端",
    url: "https://prodocs.easyeda.com/en/api/guide/cli.html",
    note: "官方 CLI、网表导出和工程同步文档。目录索引，不代表本次已联网读取。",
    terms: "嘉立创 立创 lceda easyeda cli API 网表 netlist",
  },
  {
    title: "EasyEDA EPRJ3 工程格式",
    url: "https://github.com/easyeda/easyeda-eprj3-format",
    note: "官方目录工程格式说明；本包尚不解析原生 EPRJ3。",
    terms: "嘉立创 easyeda eprj3 工程 project 格式 parser",
  },
  {
    title: "KiCad 到 EasyEDA EPRJ3 转换器",
    url: "https://github.com/easyeda/kicad-to-easyeda-eprj3",
    note: "官方组织的开源转换器候选；使用前自行复核许可与输出。",
    terms: "kicad easyeda eprj3 转换 PCB 开源 板",
  },
  {
    title: "嘉立创 EDA 专业版用户指南",
    url: "https://prodocs.lceda.cn/cn/introduction/introduction/index.html",
    note: "官方功能与扩展接入说明。",
    terms: "嘉立创 EDA 文档 接入 pcb 电源",
  },
  {
    title: "KiCad EasyEDA 导入格式文档",
    url: "https://dev-docs.kicad.org/en/import-formats/easyeda",
    note: "第三方开源 EDA 对 EasyEDA 结构的说明；不是本包 native parser。",
    terms: "kicad easyeda parser PCB JSON 格式",
  },
] as const;
export function searchReferences(query: string, maxResults = 5): ReferenceResult {
  const terms = query.toLocaleLowerCase("en-US").split(/\s+/).filter(Boolean);
  const ranked = CATALOG.map((entry, index) => ({
    entry,
    index,
    score: terms.filter((term) =>
      (entry.title + " " + entry.terms).toLocaleLowerCase("en-US").includes(term),
    ).length,
  }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return refOutputSchema.parse({
    results: ranked
      .slice(0, maxResults)
      .map(({ entry }) => ({ title: entry.title, url: entry.url, note: entry.note })),
    searchedSources: ["local-catalog"],
    mode: "offline-catalog",
  });
}
