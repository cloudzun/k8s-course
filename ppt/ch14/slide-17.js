// slide-17.js — Secret 三道保护与四层纵深防御全景
const { C, FONT, sectionTitle, card, archBox, arrowRight, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 17, title: "四层纵深防御全景" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "密钥与数据安全：四层纵深防御全景", C.bgWhite, "课程串联");

    // 左卡：Secret 三道保护
    card(s, 0.55, 1.12, 4.35, 2.08, C.primary);
    s.addText("Secret 的三道保护（缺一不可）", {
      x: 0.8, y: 1.24, w: 3.9, h: 0.3,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    const three = [
      "① RBAC 最小权限：谁能读 Secret（第 12 章）",
      "② 静态加密：KMS v2 / aescbc 落盘密文（本章）",
      "③ 审计仅记 Metadata：防密码泄露进日志（本章）",
    ];
    three.forEach((t, i) => {
      s.addText(t, {
        x: 0.8, y: 1.62 + i * 0.44, w: 3.9, h: 0.38,
        fontSize: 10.5, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });

    // 右卡：网络隔离
    card(s, 5.1, 1.12, 4.35, 2.08, C.accentWarm);
    s.addText("网络隔离（第 10 章 NetworkPolicy 视角）", {
      x: 5.35, y: 1.24, w: 3.9, h: 0.3,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.accentWarm, margin: 0
    });
    const net = [
      "• 默认拒绝 + podSelector 白名单放行",
      "• 数据库仅允许业务 Pod 访问，收敛横向移动",
      "• 静态加密防“被读走”，网络隔离防“到不了”",
    ];
    net.forEach((t, i) => {
      s.addText(t, {
        x: 5.35, y: 1.62 + i * 0.44, w: 3.9, h: 0.38,
        fontSize: 10.5, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });

    // 底部：第 9-13 章四层纵深防御架构图
    s.addText("四层纵深防御全景（串联第 9–13 章）", {
      x: 0.55, y: 3.38, w: 5.0, h: 0.28,
      fontSize: 11.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    archBox(s, 0.55, 3.72, 2.0, 0.9, "第 1 层 · 网络隔离", "NetworkPolicy 默认拒绝\n流量到不了（第 10 章）", "blue");
    arrowRight(s, 2.59, 4.06, 0.25, "", C.primary);
    archBox(s, 2.88, 3.72, 2.0, 0.9, "第 2 层 · 身份权限", "OIDC + Bound Token\nRBAC 最小权限（11章）", "amber");
    arrowRight(s, 4.92, 4.06, 0.25, "", C.accentWarm);
    archBox(s, 5.21, 3.72, 2.0, 0.9, "第 3 层 · 准入加固", "PSA v1.38 + CEL 策略\nCosign 验签（12章）", "cyan");
    arrowRight(s, 7.25, 4.06, 0.25, "", C.cyan);
    archBox(s, 7.54, 3.72, 1.91, 0.9, "第 4 层 · 基础设施", "mTLS + KMS v2 加密\nAudit 留痕（本章）", "green");

    calloutBar(s, "纵深防御核心思想：任何单点失守都不致命——流量到不了、权限拿不到、读走解不开、出事查得到。", 4.82);
  }
};
