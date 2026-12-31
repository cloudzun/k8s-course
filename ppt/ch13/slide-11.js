// slide-11.js — 违规的后果：读懂 Forbidden 报错（baseline:v1.38）
const { C, FONT, sectionTitle, codeBlock, card, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 11, title: "违规的后果：Forbidden 报错" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "违规的后果：读懂 Forbidden 报错", C.bgWhite, "排障要点");
    codeBlock(s, 0.55, 1.2, 8.9, 1.38, [
      "kubectl -n app-prod run bad --image=busybox --privileged",
      'Error from server (Forbidden): pods "bad" is forbidden: violates PodSecurity "baseline:v1.38":',
      'privileged (container "bad" must not set securityContext.privileged=true)',
    ].join("\n"), 10.5);
    s.addText("报错三要素：", {
      x: 0.55, y: 2.74, w: 3.0, h: 0.3,
      fontSize: 12.5, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    const items = [
      { c: C.primary, t: "① 违反的级别与版本 → baseline:v1.38（来自命名空间 enforce 与 enforce-version 标签）" },
      { c: C.accent, t: "② 违反的具体规则 → privileged（禁止设置 securityContext.privileged=true）" },
      { c: C.accentWarm, t: "③ 直接修复提示 → must not set…：移除违规字段，或切换合规非 root 镜像" },
    ];
    items.forEach((it, i) => {
      const y = 3.12 + i * 0.54;
      card(s, 0.55, y, 8.9, 0.45, it.c);
      s.addText(it.t, {
        x: 0.82, y, w: 8.4, h: 0.45,
        fontSize: 11, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "CKA 排障：报错 violates PodSecurity = PSA 准入拦截——核对命名空间标签与 Pod SecurityContext 配置。", 4.82);
  }
};
