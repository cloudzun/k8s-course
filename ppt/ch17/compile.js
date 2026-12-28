// compile.js — 第17章 PPT 编译脚本
const pptxgen = require("pptxgenjs");
const { loadChapterNotes, runSlideWithNotes } = require("../shared/notes");
const NOTES_MAP = loadChapterNotes(__dirname);
const pres = new pptxgen();
pres.layout = "LAYOUT_16x9";
pres.title = "第17章 Helm v4 与 Kustomize";
pres.author = "Kubernetes 容器云原生实战课程";

const TOTAL = 18;
for (let i = 1; i <= TOTAL; i++) {
  runSlideWithNotes(pres, __dirname, `slide-${String(i).padStart(2, "0")}.js`, NOTES_MAP);
}

pres.writeFile({ fileName: "./output/ch17-Helm 与 Kustomize.pptx" })
  .then(() => console.log(`✅ ch17 生成成功 (${TOTAL}页)`))
  .catch(err => console.error(err));
