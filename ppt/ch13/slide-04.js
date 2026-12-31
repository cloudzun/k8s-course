// slide-04.js — 完整准入流水线（archBox + 矢量箭头重绘）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, card, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 4, title: "完整准入流水线" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "完整准入流水线：API Server 第三道门", C.bgWhite, "核心架构图");

    // 上层：请求 → 认证/授权 → Mutating → Schema → Validating → etcd
    archBox(s, 0.55, 1.18, 1.5, 1.1, "认证 + 授权", "401 / 403\n已通过", "slate");
    arrowRight(s, 2.09, 1.62, 0.25, "", C.primary);

    archBox(s, 2.38, 1.18, 1.88, 1.1, "Mutating 变更准入", "补默认值 / 注入 Sidecar\nMutatingWebhook", "amber");
    arrowRight(s, 4.3, 1.62, 0.25, "", C.accentWarm);

    archBox(s, 4.59, 1.18, 1.38, 1.1, "Schema 校验", "字段类型与\nAPI 结构合法性", "blue");
    arrowRight(s, 6.01, 1.62, 0.25, "", C.primary);

    archBox(s, 6.3, 1.18, 1.9, 1.1, "Validating 校验准入", "PSA / CEL 原生策略\nValidatingWebhook", "cyan");
    arrowRight(s, 8.24, 1.62, 0.25, "", C.accent);

    archBox(s, 8.53, 1.18, 0.92, 1.1, "写入\netcd", "持久化", "green");

    // 准入范围虚线高亮标签
    s.addShape(SHAPE.ROUND_RECT, {
      x: 2.38, y: 2.42, w: 5.82, h: 0.34, rectRadius: 0.08,
      fill: { color: C.bgBlue }, line: { color: C.primary, width: 0.9 }
    });
    s.addText("第三道门（准入阶段）：先 Mutating（可修改对象）→ Schema 校验 → 再 Validating（只读校验，可一票否决）", {
      x: 2.46, y: 2.42, w: 5.66, h: 0.34,
      fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", valign: "middle", margin: 0
    });

    // 下方拒绝分支
    arrowDown(s, 7.14, 2.79, 0.24, "", C.danger);
    s.addShape(SHAPE.ROUND_RECT, {
      x: 6.18, y: 3.06, w: 2.15, h: 0.32, rectRadius: 0.1,
      fill: { color: C.bgDanger }, line: { color: C.danger, width: 0.9 }
    });
    s.addText("任一拒绝 → 403 Forbidden", {
      x: 6.18, y: 3.06, w: 2.15, h: 0.32,
      fontSize: 9, fontFace: FONT.SANS, bold: true, color: C.danger, align: "center", valign: "middle", margin: 0
    });

    // 两张说明卡片
    card(s, 0.55, 3.5, 4.35, 1.12, C.accentWarm);
    s.addText("为什么 Mutating 必须在 Validating 之前？", {
      x: 0.8, y: 3.59, w: 3.9, h: 0.28,
      fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.accentWarm, margin: 0
    });
    s.addText("Validating 必须看到“最终将被落盘的完整对象”——例如 LimitRange 补完默认 limits 后，ResourceQuota 与策略校验才能准确计数。", {
      x: 0.8, y: 3.9, w: 3.9, h: 0.62,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0
    });

    card(s, 5.1, 3.5, 4.35, 1.12, C.cyan);
    s.addText("v1.38 准入主力组合", {
      x: 5.35, y: 3.59, w: 3.9, h: 0.28,
      fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.cyan, margin: 0
    });
    s.addText("① PSA（内置 Pod 安全底线，锁 v1.38）\n② ValidatingAdmissionPolicy（CEL 进程内校验，GA）\n③ Kyverno / OPA Webhook（按需做 Mutate / 验签）", {
      x: 5.35, y: 3.9, w: 3.9, h: 0.66,
      fontSize: 9.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0
    });

    calloutBar(s, "准入是资源落盘前的最后一道闸：认证授权管“能不能来”，准入控制管“来的是不是合规”。", 4.82);
  }
};
