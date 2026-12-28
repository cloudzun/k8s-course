// slide-08.js — 两种方式对比与热更新原理
const { C, FONT, sectionTitle, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 8, title: "两种方式对比与热更新原理" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "两种方式对比与热更新概述", C.bgWhite, "消费对比");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.5 };
    const mkA = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 11, color: C.textDark, valign: "middle" });
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 11, color: C.primary, bold: true, valign: "middle" });
    const hot = { fill: { color: C.bgAccent }, fontFace: FONT.SANS, fontSize: 11, color: C.textDark, bold: true, valign: "middle" };
    const rows = [
      [{ text: "维度", options: hdr }, { text: "卷挂载（Volume）", options: hdr }, { text: "env 注入", options: hdr }],
      [{ text: "形态", options: mkF(0) }, { text: "键 → 文件", options: mkA(1) }, { text: "键 → 环境变量", options: mkA(0) }],
      [{ text: "应用读取", options: mkF(1) }, { text: "读文件（配置类应用）", options: mkA(0) }, { text: "读环境变量", options: mkA(1) }],
      [{ text: "热更新", options: { ...mkF(0), fill: { color: C.bgAccent } } }, { text: "自动更新（..data 原子软链，详见下页）", options: hot }, { text: "不支持，必须重建 Pod", options: hot }],
      [{ text: "场景", options: mkF(1) }, { text: "配置文件、整个 conf 目录", options: mkA(0) }, { text: "少量开关、连接参数", options: mkA(1) }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.6, y: 1.18, w: 8.8, colW: [1.6, 3.8, 3.4],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.42,
    });
    card(s, 0.6, 3.44, 4.3, 1.16, C.accent);
    s.addText("卷挂载 → 为什么能热更新？", {
      x: 0.85, y: 3.54, w: 3.85, h: 0.3,
      fontSize: 12.2, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    s.addText("kubelet 定期同步至隐藏时间戳目录，并通过 rename(2) 原子切换 ..data 符号链接（零撕裂）；但应用进程仍需自行监听 inotify 或接收 SIGHUP 重载。", {
      x: 0.85, y: 3.88, w: 3.85, h: 0.66,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textDark, margin: 0, lineSpacingMultiple: 1.22
    });
    card(s, 5.1, 3.44, 4.3, 1.16, C.accentWarm);
    s.addText("env → 为什么永远不能热更新？", {
      x: 5.35, y: 3.54, w: 3.85, h: 0.3,
      fontSize: 12.2, fontFace: FONT.SANS, bold: true, color: C.accentWarm, margin: 0
    });
    s.addText("环境变量是 Linux execve(2) 启动进程时写入栈帧的只读快照——进程跑起来后外部无法安全改写，只能销毁重建 Pod。", {
      x: 5.35, y: 3.88, w: 3.85, h: 0.66,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textDark, margin: 0, lineSpacingMultiple: 1.22
    });
    calloutBar(s, "决策逻辑：需频繁修改、应用读文件 → 卷挂载（避开 subPath）；少量一次性参数 → env 注入。", 4.78);
    slideFooter(s, "第 8 章 配置管理：ConfigMap 与 Secret · Kubernetes v1.38");
  }
};
