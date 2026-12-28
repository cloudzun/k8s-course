// ppt/shared/notes.js — 统一加载并注入每页讲师备注（供单章 compile.js、完整版 merge_ppt.js 与网页版 render_slides.js 共用）
"use strict";
const fs = require("fs");
const path = require("path");

function loadChapterNotes(chapterDir) {
  const notesPath = path.join(chapterDir, "notes.js");
  if (!fs.existsSync(notesPath)) return {};
  try {
    delete require.cache[require.resolve(notesPath)];
    const data = require(notesPath);
    return data && typeof data === "object" ? data : {};
  } catch (err) {
    console.warn(`⚠️ 读取讲师备注失败 (${notesPath}): ${err.message}`);
    return {};
  }
}

function runSlideWithNotes(pres, chapterDir, slideFile, notesMap) {
  const fullPath = path.join(chapterDir, slideFile);
  delete require.cache[require.resolve(fullPath)];
  const mod = require(fullPath);
  if (typeof mod.createSlide !== "function") return 0;

  const before = Array.isArray(pres.slides) ? pres.slides.length : 0;
  mod.createSlide(pres);
  const after = Array.isArray(pres.slides) ? pres.slides.length : 0;

  if (after > before) {
    const map = notesMap || loadChapterNotes(chapterDir);
    const key = slideFile.replace(/\.js$/, "");
    const note = map[key];
    const slide = pres.slides[after - 1];
    if (note && slide && typeof slide.addNotes === "function") {
      slide.addNotes(String(note).trim());
    }
  }
  return after - before;
}

module.exports = { loadChapterNotes, runSlideWithNotes };
