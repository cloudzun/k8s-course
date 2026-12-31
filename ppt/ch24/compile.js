// compile.js — 第24章 PPT 编译脚本
const pptxgen = require("pptxgenjs");
const { loadChapterNotes, runSlideWithNotes } = require("../shared/notes");
const NOTES_MAP = loadChapterNotes(__dirname);
const pres = new pptxgen();
pres.layout = "LAYOUT_16x9";
pres.title = "第24章 云原生 AI 算力与异构调度（DRA / Gang Scheduling）";
pres.author = "Kubernetes 容器云原生实战课程";

const TOTAL = 14;
for (let i = 1; i <= TOTAL; i++) {
  runSlideWithNotes(pres, __dirname, `slide-${String(i).padStart(2, "0")}.js`, NOTES_MAP);
}

pres.writeFile({ fileName: "./output/ch24-云原生AI算力与异构调度.pptx" })
  .then(() => console.log(`✅ ch24 生成成功 (${TOTAL}页)`))
  .catch(err => console.error(err));
