// render_slides.js — 把 ppt/chXX/slide-NN.js 渲染为 reveal.js 现代云原生网页课件（HTML）
// 同一套 slide 源码：compile.js → PPTX；本脚本 → reveal.js 网页课件
// 用法: node scripts/render_slides.js   （本地与 CI 通用，输出到 build/slides/）
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PPT_DIR = path.join(ROOT, "ppt");
const OUT_DIR = path.join(ROOT, "build", "slides");

// ---------- HTML 渲染适配器（pptxgenjs 兼容接口） ----------
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

class HtmlSlide {
  constructor() {
    this.elems = [];
    this.bg = "#FFFFFF";
    this.bgImg = null;
  }
  set background(v) {
    if (typeof v === "string") {
      this.bg = v;
      return;
    }
    if (v && v.color) this.bg = "#" + String(v.color).replace(/^#/, "");
    if (v && v.image) this.bgImg = v.image;
  }
  addText(text, opts = {}) {
    this.elems.push({ type: "text", text, opts });
  }
  addShape(shape, opts = {}) {
    this.elems.push({ type: "shape", shape, opts });
  }
  addTable(rows, opts = {}) {
    this.elems.push({ type: "table", rows, opts });
  }
}

class HtmlPres {
  constructor() {
    this.slides = [];
    this._layout = "16x9";
  }
  set layout(v) { this._layout = v; }
  get layout() { return this._layout; }
  addSlide() {
    const s = new HtmlSlide();
    this.slides.push(s);
    return s;
  }
  writeFile() { /* 由本脚本自行输出 */ }
}

// ---------- 元素 → HTML ----------
const SCALE = 96; // 10in x 5.625in → 960 x 540 px
const W = 960, H = 540;

const FONT_STACK_SANS = "'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', 'Microsoft YaHei', sans-serif";
const FONT_STACK_MONO = "'JetBrains Mono', 'Fira Code', 'SFMono-Regular', Consolas, monospace";

function fontStack(face) {
  if (!face) return FONT_STACK_SANS;
  const f = String(face).toLowerCase();
  if (f.includes("consolas") || f.includes("mono") || f.includes("courier")) {
    return FONT_STACK_MONO;
  }
  return FONT_STACK_SANS;
}

function cssColor(c) {
  if (!c) return null;
  const s = String(c).replace(/^#/, "");
  if (s.length === 6 || s.length === 3) return "#" + s;
  return c;
}

function num(v) {
  const n = parseFloat(v);
  return isNaN(n) ? 0 : n;
}

function shadowCss(sh) {
  if (!sh) return "";
  return `box-shadow:0 ${num(sh.offset) || 2}px ${num(sh.blur) || 8}px rgba(15,23,42,${num(sh.opacity) || 0.08});`;
}

function renderRichText(text) {
  if (Array.isArray(text)) {
    return text.map((part) => {
      if (typeof part === "string") return escapeHtml(part).replace(/\n/g, "<br>");
      const po = part.options || {};
      const st = [];
      if (po.bold) st.push("font-weight:700");
      if (po.italic) st.push("font-style:italic");
      if (po.color) st.push(`color:${cssColor(po.color)}`);
      if (po.fontSize) st.push(`font-size:${num(po.fontSize)}pt`);
      const inner = escapeHtml(part.text || "").replace(/\n/g, "<br>");
      const br = po.breakLine ? "<br>" : "";
      return (st.length ? `<span style="${st.join(";")}">${inner}</span>` : inner) + br;
    }).join("");
  }
  return String(text).split("\n").map(escapeHtml).join("<br>");
}

function renderText(el) {
  const o = el.opts;
  const x = num(o.x) * SCALE, y = num(o.y) * SCALE;
  const w = num(o.w) * SCALE, h = num(o.h) * SCALE;
  const size = num(o.fontSize) || 14;
  const color = cssColor(o.color) || "#0F172A";
  const align = o.align || "left";
  const valign = o.valign || "top";
  const bold = o.bold ? "font-weight:700;" : "";
  const italic = o.italic ? "font-style:italic;" : "";
  const family = fontStack(o.fontFace);
  const spacing = o.lineSpacingMultiple ? `line-height:${num(o.lineSpacingMultiple)};` : "line-height:1.25;";
  const isMono = family === FONT_STACK_MONO;
  const ws = isMono ? "white-space:pre-wrap;word-break:break-word;" : "";
  const txt = renderRichText(el.text);

  let vAlignCss = "";
  if (valign === "middle") vAlignCss = "display:flex;flex-direction:column;justify-content:center;";
  else if (valign === "bottom") vAlignCss = "display:flex;flex-direction:column;justify-content:flex-end;";

  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;overflow:hidden;box-sizing:border-box;text-align:${align};font-size:${size}pt;font-family:${family};color:${color};${bold}${italic}${spacing}${ws}${vAlignCss}"><span>${txt}</span></div>`;
}

function renderShape(el) {
  const o = el.opts;
  const x = num(o.x) * SCALE, y = num(o.y) * SCALE;
  const w = Math.max(1, num(o.w) * SCALE), h = Math.max(1, num(o.h) * SCALE);
  const fillColor = (o.fill && o.fill.color) ? cssColor(o.fill.color) : null;

  // 矢量箭头 SVG 渲染
  if (el.shape === "rightArrow") {
    const c = fillColor || "#326CE5";
    return `<svg style="position:absolute;left:${x}px;top:${y}px;overflow:visible;" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polygon points="0,${h * 0.28} ${Math.max(0, w - h * 0.55)},${h * 0.28} ${Math.max(0, w - h * 0.55)},0 ${w},${h / 2} ${Math.max(0, w - h * 0.55)},${h} ${Math.max(0, w - h * 0.55)},${h * 0.72} 0,${h * 0.72}" fill="${c}"/></svg>`;
  }
  if (el.shape === "leftArrow") {
    const c = fillColor || "#326CE5";
    const head = Math.min(w * 0.5, h * 0.55);
    return `<svg style="position:absolute;left:${x}px;top:${y}px;overflow:visible;" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polygon points="${w},${h * 0.28} ${head},${h * 0.28} ${head},0 0,${h / 2} ${head},${h} ${head},${h * 0.72} ${w},${h * 0.72}" fill="${c}"/></svg>`;
  }
  if (el.shape === "downArrow") {
    const c = fillColor || "#326CE5";
    return `<svg style="position:absolute;left:${x}px;top:${y}px;overflow:visible;" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polygon points="${w * 0.28},0 ${w * 0.72},0 ${w * 0.72},${Math.max(0, h - w * 0.55)} ${w},${Math.max(0, h - w * 0.55)} ${w / 2},${h} 0,${Math.max(0, h - w * 0.55)} ${w * 0.28},${Math.max(0, h - w * 0.55)}" fill="${c}"/></svg>`;
  }
  if (el.shape === "line") {
    const lc = (o.line && o.line.color) ? cssColor(o.line.color) : "#64748B";
    const lw = (o.line && num(o.line.width)) || 1.5;
    return `<svg style="position:absolute;left:${x}px;top:${y}px;overflow:visible;" width="${w}" height="${h}"><line x1="0" y1="0" x2="${w}" y2="${h}" stroke="${lc}" stroke-width="${lw}"/></svg>`;
  }

  const fill = fillColor ? `background:${fillColor};` : "";
  let radius = "";
  if (el.shape === "ellipse") {
    radius = "border-radius:50%;";
  } else if (el.shape === "roundRect") {
    const r = Math.min(w, h) * (num(o.rectRadius) || 0.08);
    radius = `border-radius:${Math.max(4, Math.round(r))}px;`;
  }

  let border = "";
  if (o.line && o.line.color) {
    const bw = num(o.line.width) || 1;
    border = `border:${bw}pt solid ${cssColor(o.line.color)};`;
  }
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;box-sizing:border-box;${fill}${radius}${border}${shadowCss(o.shadow)}"></div>`;
}

function renderTable(el) {
  const o = el.opts;
  const x = num(o.x) * SCALE, y = num(o.y) * SCALE;
  const w = num(o.w) * SCALE;
  const colW = (o.colW || []).map((c) => num(c) * SCALE);
  const borderColor = o.border && o.border.color ? cssColor(o.border.color) : "#DCE3EC";
  let html = `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;border-radius:8px;overflow:hidden;box-shadow:0 2px 8px rgba(15,23,42,0.06);">`;
  html += `<table style="border-collapse:collapse;width:100%;font-family:${FONT_STACK_SANS};">`;
  el.rows.forEach((row) => {
    html += "<tr>";
    row.forEach((cell, ci) => {
      const isObj = cell && typeof cell === "object";
      const co = (isObj && cell.options) || {};
      const cellText = isObj ? cell.text : cell;
      const cw = colW[ci] ? `width:${colW[ci]}px;` : "";
      const fill = co.fill && co.fill.color ? `background:${cssColor(co.fill.color)};` : "";
      const size = num(co.fontSize) || 11.5;
      const color = cssColor(co.color) || "#0F172A";
      const bold = co.bold ? "font-weight:700;" : "";
      const al = co.align || "left";
      const va = co.valign || "middle";
      const vCss = va === "middle" ? "vertical-align:middle;" : "";
      const pad = "padding:5px 9px;";
      html += `<td style="border:0.5pt solid ${borderColor};${cw}${fill}${pad}font-size:${size}pt;color:${color};${bold}text-align:${al};${vCss}line-height:1.3;">${escapeHtml(cellText || "")}</td>`;
    });
    html += "</tr>";
  });
  html += "</table></div>";
  return html;
}

function renderSlide(slide) {
  let html = "";
  for (const el of slide.elems) {
    if (el.type === "text") html += renderText(el);
    else if (el.type === "shape") html += renderShape(el);
    else if (el.type === "table") html += renderTable(el);
  }
  const bg = cssColor(slide.bg) || "#FFFFFF";
  return `<section><div style="position:relative;width:${W}px;height:${H}px;background:${bg};overflow:hidden;">${html}</div></section>`;
}

// ---------- 页面骨架 ----------
function buildHtml(title, slidesHtml) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)}</title>
<link rel="stylesheet" href="../assets/reveal/reveal.css">
<link rel="stylesheet" href="../assets/reveal/white.css">
<style>
  html, body { background: #0f172a; margin: 0; padding: 0; }
  .reveal { font-family: ${FONT_STACK_SANS}; }
  .reveal .slides > section { top: 0 !important; box-shadow: 0 18px 48px rgba(0,0,0,0.38); border-radius: 6px; overflow: hidden; }
  .reveal .slide-number { font-size: 13px; background: rgba(15,23,42,0.72); color: #e2e8f0; padding: 3px 8px; border-radius: 6px; bottom: 12px; right: 14px; }
  .reveal .controls, .reveal .progress { color: #326CE5; }
  .reveal .progress { height: 4px; }
  ::selection { background: #326CE5; color: #fff; }
</style>
</head>
<body>
<div class="reveal"><div class="slides">
${slidesHtml}
</div></div>
<script src="../assets/reveal/reveal.js"></script>
<script>
  Reveal.initialize({
    width: ${W}, height: ${H},
    margin: 0.04,
    hash: true, controls: true, progress: true,
    slideNumber: "c/t", center: true, transition: "fade",
    transitionSpeed: "fast",
    keyboard: true, overview: true
  });
</script>
</body>
</html>
`;
}

// 章节与教材/实验映射，便于在课件顶部提供一键跳转
const CHAPTERS = [
  [1,  "第 1 章 容器与云原生基础",       "ch01-containers-and-cloud-native",            null],
  [2,  "第 2 章 Kubernetes 概述与架构",   "ch02-kubernetes-overview-and-architecture",   "01-cluster-installation"],
  [3,  "第 3 章 集群安装与配置",         "ch03-cluster-installation-and-configuration", "01-cluster-installation"],
  [4,  "第 4 章 Pod 与容器",             "ch04-pod-and-containers",                     "02-pod"],
  [5,  "第 5 章 工作负载控制器",         "ch05-workload-controllers",                   "03-workload-scheduling"],
  [6,  "第 6 章 调度与 Pod 放置",        "ch06-scheduling-and-pod-placement",           "04-resource-scheduling"],
  [7,  "第 7 章 自动扩缩与资源治理",     "ch07-autoscaling-and-resource-governance",    "05-performance-and-monitoring"],
  [8,  "第 8 章 配置管理",               "ch08-configuration-management",               "06-configmap-and-secret"],
  [9,  "第 9 章 服务、负载均衡与网络",   "ch09-services-load-balancing-networking",     "07-network-and-service"],
  [10, "第 10 章 存储",                  "ch10-storage",                                "08-storage"],
  [11, "第 11 章 认证与授权",            "ch11-authentication-and-authorization",       "09-authentication-and-authorization"],
  [12, "第 12 章 准入与容器安全",        "ch12-admission-and-container-security",       "09-authentication-and-authorization"],
  [13, "第 13 章 集群安全加固",          "ch13-cluster-security-hardening",             "09-authentication-and-authorization"],
  [14, "第 14 章 集群维护与运维",        "ch14-cluster-maintenance-and-operations",     "12-cluster-maintenance"],
  [15, "第 15 章 可观测性",              "ch15-observability-monitoring-logging-events","14-observability-optional"],
  [16, "第 16 章 故障排查与可靠性",      "ch16-troubleshooting-and-reliability",        "10-troubleshooting"],
  [17, "第 17 章 Helm 与 Kustomize",     "ch17-helm-and-kustomize",                     "13-helm-delivery"],
  [18, "第 18 章 综合实战",              "ch18-comprehensive-practical-wordpress",      "11-wordpress-app"],
  [19, "第 19 章 CKA 考试指南",          "ch19-cka-exam-guide",                         null],
];

function buildWrapperMd(chapter, title, slideCount, tbSlug, labSlug) {
  const pad = String(chapter).padStart(2, "0");
  const labBtn = labSlug
    ? `<a class="slide-action-btn" href="../../manual/${labSlug}/">🧪 配套实验</a>`
    : "";
  return `# ${title}（网页课件）

<div class="slide-toolbar">
  <div><strong>共 ${slideCount} 页</strong> · 快捷键：<kbd>←</kbd> <kbd>→</kbd> 翻页 · <kbd>F</kbd> 全屏 · <kbd>O</kbd> 缩略总览</div>
  <div class="slide-toolbar-actions">
    <a class="slide-action-btn slide-action-btn--primary" href="../ch${pad}.html" target="_blank" rel="noopener">⛶ 新窗口全屏演示</a>
    <a class="slide-action-btn" href="../../textbook/${tbSlug}/">📖 阅读对应教材</a>
    ${labBtn}
  </div>
</div>

<div class="slide-frame-wrap">
  <iframe src="../ch${pad}.html" title="${escapeHtml(title)}" allowfullscreen></iframe>
</div>

> 同源 PPTX 离线版位于仓库 \`ppt/ch${pad}/output/\`，与本网页课件由同一套 \`slide-NN.js\` 源码生成。
`;
}

// ---------- 主流程 ----------
fs.mkdirSync(OUT_DIR, { recursive: true });
let total = 0;
for (const [ch, title, tbSlug, labSlug] of CHAPTERS) {
  const pad = String(ch).padStart(2, "0");
  const dir = path.join(PPT_DIR, "ch" + pad);
  const files = fs.readdirSync(dir).filter((f) => /^slide-\d+\.js$/.test(f)).sort();
  if (files.length === 0) {
    console.log(`跳过 ch${ch}（无 slide 文件）`);
    continue;
  }
  const pres = new HtmlPres();
  for (const f of files) {
    const full = path.join(dir, f);
    delete require.cache[require.resolve(full)];
    const mod = require(full);
    if (typeof mod.createSlide === "function") mod.createSlide(pres);
  }
  const slidesHtml = pres.slides.map(renderSlide).join("\n");
  const html = buildHtml(title, slidesHtml);
  fs.writeFileSync(path.join(OUT_DIR, `ch${pad}.html`), html, "utf-8");
  fs.writeFileSync(path.join(OUT_DIR, `ch${pad}.md`), buildWrapperMd(ch, title, pres.slides.length, tbSlug, labSlug), "utf-8");
  total += pres.slides.length;
  console.log(`ch${pad}: ${pres.slides.length} 页 → ch${pad}.html`);
}
console.log(`✅ 网页课件渲染完成：${CHAPTERS.length} 章共 ${total} 页 → ${OUT_DIR}`);
