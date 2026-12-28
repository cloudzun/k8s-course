// compile.js — 第18章 PPT 编译脚本
const pptxgen = require("pptxgenjs");
const { loadChapterNotes, runSlideWithNotes } = require("../shared/notes");
const NOTES_MAP = loadChapterNotes(__dirname);
const pres = new pptxgen();
pres.layout = "LAYOUT_16x9";
pres.title = "第18章 综合实战：WordPress 全流程与 Operator";
pres.author = "Kubernetes 容器云原生实战课程";

const TOTAL = 17;
for (let i = 1; i <= TOTAL; i++) {
  runSlideWithNotes(pres, __dirname, `slide-${String(i).padStart(2, "0")}.js`, NOTES_MAP);
}

pres.writeFile({ fileName: "./output/ch18-综合实战：应用发布全流程.pptx" })
  .then(() => console.log(`✅ ch18 生成成功 (${TOTAL}页)`))
  .catch(err => console.error(err));
