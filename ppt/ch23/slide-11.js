// slide-11.js — 验证体系：三层验证
const { C, FONT, sectionTitle, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 11, title: "验证体系：三层验证" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "验证体系：三层承诺，逐一实证", C.bgLight);
    s.addText("通不通（全链路） · 丢不丢（持久化） · 够不够（弹性扩展）", {
      x: 0.6, y: 1.0, w: 8.8, h: 0.32,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0, valign: "middle"
    });

    card(s, 0.6, 1.44, 8.8, 1.18, C.primary);
    s.addText("① 全链路验证 —— 证明“流量链路通了”", { x: 0.88, y: 1.54, w: 8.2, h: 0.28, fontSize: 12.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    s.addText("curl -L -H \"Host: wp.example.com\" http://<GATEWAY_IP>/wp-admin/install.php  →  返回安装页", {
      x: 0.88, y: 1.88, w: 8.2, h: 0.3, fontSize: 10.4, fontFace: FONT.MONO, color: C.textDark, margin: 0
    });
    s.addText("证明：Gateway / HTTPRoute（Accepted + ResolvedRefs）✓ → Service / EndpointSlice ✓ → Pod ✓ → MySQL ✓", {
      x: 0.88, y: 2.22, w: 8.2, h: 0.28, fontSize: 10.4, fontFace: FONT.SANS, color: C.textMid, margin: 0
    });

    card(s, 0.6, 2.78, 8.8, 1.12, C.accent);
    s.addText("② 持久化验证 —— 证明“重启删除数据不丢”", { x: 0.88, y: 2.88, w: 8.2, h: 0.28, fontSize: 12.6, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0 });
    s.addText("写入 /var/www/html/persist.txt → 删除全部 WordPress Pod → 新 Pod cat 读取仍返回原内容", {
      x: 0.88, y: 3.22, w: 8.2, h: 0.3, fontSize: 10.4, fontFace: FONT.MONO, color: C.textDark, margin: 0
    });
    s.addText("证明：PVC 挂载持久化生效（同时对 MySQL 验证数据库发文记录重建后完整保留）", {
      x: 0.88, y: 3.55, w: 8.2, h: 0.26, fontSize: 10.4, fontFace: FONT.SANS, color: C.textMid, margin: 0
    });

    card(s, 0.6, 4.06, 8.8, 1.05, C.accentWarm);
    s.addText("③ 扩展与隔离验证 —— 证明“能扛流量且最小权限”", { x: 0.88, y: 4.16, w: 8.2, h: 0.28, fontSize: 12.6, fontFace: FONT.SANS, bold: true, color: C.gold, margin: 0 });
    s.addText("kubectl scale / HPA 压测观测副本弹性变化；临时无关 Pod 测试访问 mysql:3306 应被 NetworkPolicy 阻断", {
      x: 0.88, y: 4.5, w: 8.2, h: 0.45, fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.25
    });

    slideFooter(s, "第 18 章 综合实战：WordPress 全流程");
  }
};
