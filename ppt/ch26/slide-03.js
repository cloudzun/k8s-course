// slide-03.js — 考试核心规则与 CARE 联动续期政策
"use strict";
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 3, title: "考试规则与 CARE 续期政策" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "考试核心规则与 CARE 续期政策", C.bgWhite, "2026 新政");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.6 };
    const mkCol0 = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.primaryDark, bold: true, valign: "middle", align: "center" });
    const mkCel = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10, color: C.textDark, valign: "middle" });

    s.addTable([
      [{ text: "考试项目", options: hdr }, { text: "官方规则与备考说明", options: hdr }],
      [{ text: "前置要求", options: mkCol0(0) }, { text: "必须持有效 CKA 认证（可先买考位，但须先通过 CKA 方可预约开考）", options: mkCel(0) }],
      [{ text: "形式与语言", options: mkCol0(1) }, { text: "100% 在线实操（远程监考真实多集群终端），支持英文 / 简体中文 / 日文实时切换", options: mkCel(1) }],
      [{ text: "时长与题量", options: mkCol0(2) }, { text: "2 小时（120 分钟），通常 15–16 道实操题（每题标明权重，存在部分得分）", options: mkCel(2) }],
      [{ text: "及格线与福利", options: mkCol0(3) }, { text: "66% 通过；证书有效期 2 年（报名含 1 次免费补考 + 2 次 Killer.sh 模拟考）", options: mkCel(3) }],
      [{ text: "版本基线", options: mkCol0(4) }, { text: "对齐 Kubernetes v1.37 官方大纲（v1.38 发布后通常 4–8 周切换，以 LF FAQ 为准）", options: mkCel(4) }],
      [{ text: "CARE 联动续期", options: mkCol0(5) }, { text: "2026-06-18 起，通过或续期 CKS 自动顺延 / 恢复 CKA，并级联续期 KCSA 与 KCNA", options: mkCel(5) }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.15, w: 8.9, colW: [1.85, 7.05],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.5,
    });

    calloutBar(s, "CARE 政策要点：仅适用于 2026-06-18 及之后通过/续期的 CKS（不追溯既往）；只能续期已获证书，多账号需联系客服合并。", 4.76);
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
