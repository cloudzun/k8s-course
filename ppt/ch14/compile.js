// compile.js — 第14章 PPT 编译脚本
const pptxgen = require("pptxgenjs");
const { loadChapterNotes, runSlideWithNotes } = require("../shared/notes");
const NOTES_MAP = loadChapterNotes(__dirname);
const pres = new pptxgen();
pres.layout = "LAYOUT_16x9";
pres.title = "第14章 集群安全加固与 CIS 合规";
pres.author = "Kubernetes 容器云原生实战课程";

const TOTAL = 20;
for (let i = 1; i <= TOTAL; i++) {
  runSlideWithNotes(pres, __dirname, `slide-${String(i).padStart(2, "0")}.js`, NOTES_MAP);
}

pres.writeFile({ fileName: `./output/ch14-集群安全加固与CIS.pptx` })
  .then(() => console.log(`✅ ch14 生成成功 (${TOTAL}页)`))
  .catch(err => console.error(err));
