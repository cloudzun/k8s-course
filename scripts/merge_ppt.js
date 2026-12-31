// scripts/merge_ppt.js — 从统一 slide 源码直接合成全课程完整版 PPTX（总封面+目录 → ch01..ch26 → 课程结尾）
// 用法: NODE_PATH=<pptxgenjs目录> node scripts/merge_ppt.js
"use strict";
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const { loadChapterNotes, runSlideWithNotes } = require("../ppt/shared/notes");

const ROOT = path.resolve(__dirname, "..");
const PPT_DIR = path.join(ROOT, "ppt");
const OUT_FILE = path.join(PPT_DIR, "Kubernetes-容器云原生实战课程-完整版.pptx");

async function main() {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_16x9";
  pres.author = "Kubernetes 容器云原生实战课程";
  pres.title = "Kubernetes 容器云原生实战课程（v4.0 完整版 · CKA + CKAD + CKS · K8s v1.38）";

  let count = 0;

  // 1. 总封面 + 目录（course-master slide-01..03）
  const masterDir = path.join(PPT_DIR, "course-master");
  const masterNotes = loadChapterNotes(masterDir);
  for (const name of ["slide-01.js", "slide-02.js", "slide-03.js"]) {
    const p = path.join(masterDir, name);
    if (fs.existsSync(p)) count += runSlideWithNotes(pres, masterDir, name, masterNotes);
  }

  // 2. 第 1–26 章全部页面
  for (let ch = 1; ch <= 26; ch++) {
    const pad = String(ch).padStart(2, "0");
    const dir = path.join(PPT_DIR, `ch${pad}`);
    if (!fs.existsSync(dir)) continue;
    const notesMap = loadChapterNotes(dir);
    const files = fs.readdirSync(dir).filter((f) => /^slide-\d+\.js$/.test(f)).sort();
    for (const f of files) {
      count += runSlideWithNotes(pres, dir, f, notesMap);
    }
  }

  // 3. 课程结尾页（course-master slide-04）
  const endSlide = path.join(masterDir, "slide-04.js");
  if (fs.existsSync(endSlide)) count += runSlideWithNotes(pres, masterDir, "slide-04.js", masterNotes);

  await pres.writeFile({ fileName: OUT_FILE });
  console.log(`✅ 完整版 PPTX 合成成功：共 ${count} 页 → ${path.relative(ROOT, OUT_FILE)}`);
}

main().catch((err) => {
  console.error("❌ 合成失败:", err);
  process.exit(1);
});
