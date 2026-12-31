// render_slides.js — 把 ppt/chXX/slide-NN.js 渲染为 reveal.js 现代云原生网页课件（HTML）
// 同一套 slide 源码：compile.js → PPTX；本脚本 → reveal.js 网页课件
// 用法: node scripts/render_slides.js   （本地与 CI 通用，输出到 build/slides/）
"use strict";
const fs = require("fs");
const path = require("path");
const { loadChapterNotes, runSlideWithNotes } = require("../ppt/shared/notes");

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
    this.notes = "";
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
  addNotes(text) {
    if (!text) return;
    this.notes = this.notes ? `${this.notes}\n${text}` : String(text);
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
  const notesHtml = slide.notes
    ? `<aside class="notes">${escapeHtml(slide.notes).replace(/\n/g, "<br>")}</aside>`
    : "";
  return `<section><div style="position:relative;width:${W}px;height:${H}px;background:${bg};overflow:hidden;">${html}</div>${notesHtml}</section>`;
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
  #notes-toggle {
    position: fixed; bottom: 12px; left: 14px; z-index: 50;
    background: rgba(15,23,42,0.82); color: #e2e8f0; border: 1px solid rgba(148,163,184,0.35);
    border-radius: 8px; padding: 5px 11px; font-size: 12.5px; cursor: pointer;
    font-family: ${FONT_STACK_SANS}; backdrop-filter: blur(6px);
  }
  #notes-toggle:hover { background: #326CE5; color: #fff; border-color: #326CE5; }
  #notes-drawer {
    position: fixed; left: 14px; right: 14px; bottom: 48px; z-index: 49;
    max-height: 36vh; overflow-y: auto; display: none;
    background: rgba(15,23,42,0.94); color: #f1f5f9; border: 1px solid rgba(56,189,248,0.45);
    border-radius: 10px; padding: 14px 18px; font-size: 14px; line-height: 1.65;
    font-family: ${FONT_STACK_SANS}; box-shadow: 0 12px 32px rgba(0,0,0,0.45);
  }
  #notes-drawer.open { display: block; }
  #notes-drawer .notes-head { font-size: 12px; color: #38bdf8; font-weight: 700; margin-bottom: 6px; letter-spacing: 0.04em; }
</style>
</head>
<body>
<div class="reveal"><div class="slides">
${slidesHtml}
</div></div>
<button id="notes-toggle" type="button" title="快捷键 N 切换讲师备注">📝 讲师备注 (N)</button>
<div id="notes-drawer" aria-live="polite"><div class="notes-head">讲师授课备注（快捷键 N 显隐）</div><div id="notes-body"></div></div>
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
  (function() {
    var btn = document.getElementById("notes-toggle");
    var drawer = document.getElementById("notes-drawer");
    var body = document.getElementById("notes-body");
    function syncNotes() {
      var cur = Reveal.getCurrentSlide();
      var aside = cur ? cur.querySelector("aside.notes") : null;
      body.innerHTML = aside ? aside.innerHTML : "<span style='color:#94a3b8'>本页暂无讲师备注</span>";
    }
    function toggleNotes() {
      drawer.classList.toggle("open");
      syncNotes();
    }
    btn.addEventListener("click", toggleNotes);
    Reveal.on("ready", syncNotes);
    Reveal.on("slidechanged", syncNotes);
    document.addEventListener("keydown", function(e) {
      if ((e.key === "n" || e.key === "N") && !e.ctrlKey && !e.metaKey && !e.altKey) {
        toggleNotes();
      }
    });
  })();
</script>
</body>
</html>
`;
}

// 章节与教材/实验映射（v4.0 26 章 1:1 对齐），便于在课件顶部提供一键跳转
const CHAPTERS = [
  [1,  "第 1 章 容器与云原生基础",                                          "ch01-containers-and-cloud-native",               "01-container-image-build"],
  [2,  "第 2 章 Kubernetes 概述与架构",                                      "ch02-kubernetes-overview-and-architecture",      null],
  [3,  "第 3 章 集群安装与配置",                                            "ch03-cluster-installation-and-configuration",    "03-cluster-installation"],
  [4,  "第 4 章 Pod 与容器",                                                "ch04-pod-and-containers",                        "04-pod"],
  [5,  "第 5 章 工作负载控制器",                                            "ch05-workload-controllers",                      "05-workload-controllers"],
  [6,  "第 6 章 调度器与高级调度策略",                                      "ch06-scheduling-and-pod-placement",              "06-resource-scheduling"],
  [7,  "第 7 章 自动扩缩与资源治理",                                        "ch07-autoscaling-and-resource-governance",       "07-autoscaling-and-resources"],
  [8,  "第 8 章 配置管理",                                                  "ch08-configuration-management",                  "08-configmap-and-secret"],
  [9,  "第 9 章 集群内部网络、Service 与 CoreDNS",                          "ch09-internal-networking-service-dns",           "09-service-and-dns"],
  [10, "第 10 章 南北向流量（Gateway API & Ingress TLS）与 NetworkPolicy",   "ch10-gateway-ingress-and-networkpolicy",         "10-gateway-ingress-networkpolicy"],
  [11, "第 11 章 持久化存储与 CSI",                                         "ch11-storage",                                   "11-storage"],
  [12, "第 12 章 认证、授权（RBAC）与 ServiceAccount 最小权限",             "ch12-authentication-and-authorization",          "12-authentication-and-authorization"],
  [13, "第 13 章 准入控制（PSA / CEL）与容器安全上下文",                    "ch13-admission-and-container-security",          "13-admission-and-container-security"],
  [14, "第 14 章 集群安全加固与 CIS 合规",                                   "ch14-cluster-security-hardening-and-cis",        "14-cluster-security-hardening"],
  [15, "第 15 章 操作系统、内核加固与微服务隔离",                            "ch15-os-kernel-sandbox-and-mtls",                "15-os-kernel-sandbox-mtls"],
  [16, "第 16 章 容器与软件供应链安全",                                      "ch16-supply-chain-security",                     "16-supply-chain-security"],
  [17, "第 17 章 运行时威胁检测、审计溯源与应急取证",                        "ch17-runtime-security-and-forensics",            "17-runtime-security-forensics"],
  [18, "第 18 章 集群运维、升级、API 弃用迁移与灾备",                        "ch18-cluster-maintenance-and-api-migration",     "18-cluster-maintenance"],
  [19, "第 19 章 可观测性：监控、日志、追踪与事件",                          "ch19-observability-monitoring-logging-events",   "19-observability-optional"],
  [20, "第 20 章 故障排查与可靠性工程",                                      "ch20-troubleshooting-and-reliability",           "20-troubleshooting"],
  [21, "第 21 章 Helm v4 与 Kustomize",                                     "ch21-helm-and-kustomize",                        "21-helm-and-kustomize"],
  [22, "第 22 章 平台扩展（CRD / Operator）与 GitOps 持续交付",              "ch22-crd-operator-and-gitops",                   "22-crd-operator-gitops"],
  [23, "第 23 章 综合实战：安全合规的企业级应用发布全流程",                  "ch23-comprehensive-practical-wordpress",         "23-wordpress-app"],
  [24, "第 24 章 【选修】云原生 AI 算力与异构调度",                          "ch24-ai-workloads-dra-and-scheduling",           "24-ai-dra-optional"],
  [25, "第 25 章 CKA & CKAD 双证考试指南",                                   "ch25-cka-ckad-exam-guide",                       null],
  [26, "第 26 章 CKS 安全专家考试指南",                                      "ch26-cks-exam-guide",                            null],
];

function buildWrapperMd(chapter, title, slideCount, tbSlug, labSlug) {
  const pad = String(chapter).padStart(2, "0");
  const labBtn = labSlug
    ? `<a class="slide-action-btn" href="../../manual/${labSlug}/">🧪 配套实验</a>`
    : "";
  return `# ${title}（网页课件）

<div class="slide-toolbar">
  <div><strong>共 ${slideCount} 页</strong> · 快捷键：<kbd>←</kbd> <kbd>→</kbd> 翻页 · <kbd>N</kbd> 讲师备注 · <kbd>F</kbd> 全屏 · <kbd>O</kbd> 缩略总览</div>
  <div class="slide-toolbar-actions">
    <a class="slide-action-btn slide-action-btn--primary" href="../ch${pad}.html" target="_blank" rel="noopener">⛶ 新窗口全屏演示</a>
    <a class="slide-action-btn" href="../../textbook/${tbSlug}/">📖 阅读对应教材</a>
    ${labBtn}
  </div>
</div>

<div class="slide-frame-wrap">
  <iframe src="../ch${pad}.html" title="${escapeHtml(title)}" allowfullscreen></iframe>
</div>

> 同源 PPTX 离线版位于仓库 \`ppt/ch${pad}/output/\`（已内置全部讲师演讲者备注，可在 PowerPoint / Keynote 演讲者视图直接查看），与本网页课件由同一套 \`slide-NN.js\` 与 \`notes.js\` 源码生成。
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
  const notesMap = loadChapterNotes(dir);
  for (const f of files) {
    runSlideWithNotes(pres, dir, f, notesMap);
  }
  const slidesHtml = pres.slides.map(renderSlide).join("\n");
  const html = buildHtml(title, slidesHtml);
  fs.writeFileSync(path.join(OUT_DIR, `ch${pad}.html`), html, "utf-8");
  fs.writeFileSync(path.join(OUT_DIR, `ch${pad}.md`), buildWrapperMd(ch, title, pres.slides.length, tbSlug, labSlug), "utf-8");
  total += pres.slides.length;
  console.log(`ch${pad}: ${pres.slides.length} 页 → ch${pad}.html`);
}
console.log(`✅ 网页课件渲染完成：${CHAPTERS.length} 章共 ${total} 页 → ${OUT_DIR}`);
