// slide-04.js — API Server 安全模型：认证 → 授权 → 准入三道门
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 4, title: "安全模型三道门" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "安全模型总览：API Server 三道门", C.bgWhite, "核心架构图");

    // 顶部请求入口标签 + 三道门主流程（archBox + arrowRight）
    archBox(s, 0.55, 1.18, 1.98, 1.04, "① 认证", "Authentication\n你是谁？", "blue");
    arrowRight(s, 2.58, 1.59, 0.3, "", C.primary);
    archBox(s, 2.93, 1.18, 1.98, 1.04, "② 授权", "Authorization\n你能干什么？", "amber");
    arrowRight(s, 4.96, 1.59, 0.3, "", C.accentWarm);
    archBox(s, 5.31, 1.18, 1.98, 1.04, "③ 准入控制", "Admission\n请求合法合规吗？", "cyan");
    arrowRight(s, 7.34, 1.59, 0.3, "", C.accent);
    archBox(s, 7.69, 1.18, 1.76, 1.04, "持久化 etcd", "状态校验通过\n写入集群真源", "green");

    // 拒绝出口（下箭头 + 语义红胶囊）
    arrowDown(s, 1.43, 2.25, 0.25, "", C.danger);
    arrowDown(s, 3.81, 2.25, 0.25, "", C.danger);
    arrowDown(s, 6.19, 2.25, 0.25, "", C.danger);
    const rejects = [
      { x: 0.65, t: "401 Unauthorized" },
      { x: 3.03, t: "403 Forbidden" },
      { x: 5.41, t: "准入拒绝（策略拦截）" },
    ];
    rejects.forEach((r) => {
      s.addShape(SHAPE.ROUND_RECT, {
        x: r.x, y: 2.53, w: 1.78, h: 0.34, rectRadius: 0.1,
        fill: { color: C.bgDanger }, line: { color: C.danger, width: 0.9 }
      });
      s.addText(r.t, {
        x: r.x, y: 2.53, w: 1.78, h: 0.34,
        fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: C.danger,
        align: "center", valign: "middle", margin: 0
      });
    });

    // 三道门对照表
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.5 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.primary, bold: true, valign: "middle", align: "center" });
    s.addTable([
      [{ text: "门", options: hdr }, { text: "典型机制", options: hdr }, { text: "拒绝状态", options: hdr }, { text: "对应章节 / 实验", options: hdr }],
      [{ text: "认证", options: mkF(0) }, { text: "X.509 / OIDC / Bound SA Token", options: celA }, { text: "401 Unauthorized", options: celB }, { text: "第 11 章 · Lab 1/2", options: celA }],
      [{ text: "授权", options: mkF(1) }, { text: "RBAC（Role / ClusterRole / Binding）", options: celB }, { text: "403 Forbidden", options: celA }, { text: "第 11 章 · Lab 3/4/5", options: celB }],
      [{ text: "准入", options: mkF(0) }, { text: "PSA / CEL 原生策略 / Webhook", options: celA }, { text: "Forbidden（策略不符）", options: celB }, { text: "第 12 章 · Lab 7/8", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 3.06, w: 8.9, colW: [0.95, 3.35, 2.3, 2.3],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.39
    });

    calloutBar(s, "核心排障思路：遇到拒绝先看报错码——401 查身份凭据/CA；403 查 RBAC 绑定；带策略名拒绝查第 12 章准入控制。", 4.82);
  }
};
