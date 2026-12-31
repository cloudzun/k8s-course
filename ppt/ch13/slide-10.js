// slide-10.js — 实施方式：命名空间标签与 v1.38 版本锁定
const { C, FONT, sectionTitle, codeBlock, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 10, title: "PSA 命名空间标签与 v1.38 锁定" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "实施方式：命名空间标签与 v1.38 版本锁定", C.bgLight, "K8s v1.38");
    s.addText("PSA 通过在 Namespace 上打标签生效（可同时叠加 enforce / audit / warn 三个动作）：", {
      x: 0.55, y: 1.08, w: 8.9, h: 0.3,
      fontSize: 11.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.55, 1.44, 8.9, 1.48,
`# 生产推荐写法：enforce=baseline 显式锁定 v1.38，同时对 restricted 做 audit + warn 预警
kubectl label namespace app-prod \\
  pod-security.kubernetes.io/enforce=baseline \\
  pod-security.kubernetes.io/enforce-version=v1.38 \\
  pod-security.kubernetes.io/audit=restricted \\
  pod-security.kubernetes.io/audit-version=v1.38 \\
  pod-security.kubernetes.io/warn=restricted \\
  pod-security.kubernetes.io/warn-version=v1.38`, 9.4);

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.5, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.5, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 10.5, color: C.primary, bold: true, valign: "middle", align: "center" });
    s.addTable([
      [{ text: "标签动作", options: hdr }, { text: "违规行为", options: hdr }, { text: "典型用途", options: hdr }],
      [{ text: "enforce", options: mkF(0) }, { text: "直接拒绝创建（403 Forbidden）", options: celA }, { text: "已改造合规的命名空间强卡红线", options: celB }],
      [{ text: "audit", options: mkF(1) }, { text: "允许创建，但写入审计日志", options: celB }, { text: "存量业务盘点与合规追踪", options: celA }],
      [{ text: "warn", options: mkF(0) }, { text: "允许创建，向客户端返回警告", options: celA }, { text: "开发联调提示与灰度观察", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 3.06, w: 8.9, colW: [1.35, 3.65, 3.9],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.39
    });

    warnBar(s, "生产避坑：不要用 enforce-version=latest！集群升级到 v1.39 若收紧规则可能直接阻断滚动更新——请显式锁定 v1.38。", 4.8);
  }
};
