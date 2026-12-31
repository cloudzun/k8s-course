// slide-04.js — 新版 CKA 考试形式与 PSI 浏览器白名单
const { C, FONT, sectionTitle, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 4, title: "考试形式与 PSI 白名单" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "新版 CKA 考试参数与 PSI 浏览器白名单", C.bgWhite, "2026/2027");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.5 };
    const cA = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.6, color: C.textDark, valign: "middle" };
    const cB = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.6, color: C.textDark, valign: "middle" };
    const mF = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.8, color: C.primary, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "项目", options: hdr }, { text: "2026/2027 官方规则与要点", options: hdr }],
      [{ text: "时长 / 题量", options: mF(0) }, { text: "120 分钟 · 15–20 道真实集群实操题 · 按期望结果给部分分（Partial Credit）", options: cA }],
      [{ text: "及格 / 有效期", options: mF(1) }, { text: "66% 通过 · 证书有效期 2 年（报名含 1 次免费补考 + 2 次 Killer.sh 模拟）", options: cB }],
      [{ text: "K8s 版本", options: mF(2) }, { text: "当前 v1.37（v1.38 已于 2026-12-16 发布，通常 4–8 周内切换，考前核对 FAQ）", options: cA }],
      [{ text: "交付平台", options: mF(3) }, { text: "PSI Secure Browser（内嵌 Ubuntu 远程桌面：终端 + Firefox 白名单浏览器）", options: cB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.58, y: 1.12, w: 8.84, colW: [1.65, 7.19],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: [0.38, 0.42, 0.42, 0.42, 0.42],
    });

    card(s, 0.58, 3.34, 4.3, 1.26, C.accent);
    s.addText("PSI 浏览器官方白名单（可查文档！）", { x: 0.84, y: 3.43, w: 3.85, h: 0.28, fontSize: 11.4, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0 });
    s.addText(
      "• https://kubernetes.io/docs（含站内搜索）\n" +
      "• https://kubernetes.io/blog\n" +
      "• https://helm.sh/docs\n" +
      "• https://gateway-api.sigs.k8s.io",
      { x: 0.84, y: 3.74, w: 3.85, h: 0.8, fontSize: 9.9, fontFace: FONT.MONO, color: C.textDark, lineSpacingMultiple: 1.24, margin: 0 }
    );

    card(s, 5.12, 3.34, 4.3, 1.26, C.danger);
    s.addText("远程桌面与纪律红线", { x: 5.38, y: 3.43, w: 3.85, h: 0.28, fontSize: 11.4, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0 });
    s.addText(
      "• 严禁打开外链搜索结果、GitHub 或个人笔记\n" +
      "• 禁止嵌套 SSH：从节点返回 base 必敲 exit\n" +
      "• 每题第一动作：use-context + get nodes 验证\n" +
      "• 拷贝粘贴注意 Linux 终端快捷键 Ctrl+Shift+C/V",
      { x: 5.38, y: 3.74, w: 3.85, h: 0.8, fontSize: 10.1, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.24, margin: 0 }
    );

    calloutBar(s, "提效认知：新版不是“无外网纯盲考”——复杂 YAML 直接在 kubernetes.io/docs 或 gateway-api 搜骨架复制修改！", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
