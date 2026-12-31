// compile.js — 第 17 章 PPT 编译脚本
"use strict";
const pptxgen = require("pptxgenjs");
const { loadChapterNotes, runSlideWithNotes } = require("../shared/notes");
const NOTES_MAP = loadChapterNotes(__dirname);
const pres = new pptxgen();
pres.layout = "LAYOUT_16x9";
pres.title = "第17章 运行时威胁检测、审计溯源与应急取证";
pres.author = "Kubernetes 容器云原生实战课程";

const TOTAL = 16;
for (let i = 1; i <= TOTAL; i++) {
  runSlideWithNotes(pres, __dirname, `slide-${String(i).padStart(2, "0")}.js`, NOTES_MAP);
}

pres.writeFile({ fileName: "./output/ch17-运行时威胁检测与应急取证.pptx" })
  .then(() => console.log(`✅ ch17 生成成功 (${TOTAL}页)`))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
