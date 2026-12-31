// slide-15.js — 实验演练指引（实验 11 共 6 个 Lab）
const { C, FONT, sectionTitle, numBadge, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 15, title: "实验演练指引（实验 11）" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "实验演练指引：实验 11 WordPress 应用发布", C.bgLight, "6 个 Lab");
    const labs = [
      { t: "Lab 1 MySQL 数据库", d: "Secret + PVC + StatefulSet / Service（数据层落地）", c: C.primary },
      { t: "Lab 2 发布 WordPress", d: "Deployment + Service + PVC + readinessProbe（应用层落地）", c: C.primary },
      { t: "Lab 3 水平扩展", d: "多副本 + HPA（验证弹性与 local-path RWO 边界）", c: C.primary },
      { t: "Lab 4 Gateway API 域名发布", d: "Gateway + HTTPRoute 挂载 Envoy Gateway + 全链路验证", c: C.accent },
      { t: "Lab 5 数据持久化验证与清理", d: "删全部 Pod 数据仍在 + 按序安全清理", c: C.primary },
      { t: "Lab 6 WordPress 生产化（可选·进阶）", d: "PDB + ResourceQuota + NetworkPolicy 完整防护", c: C.accentWarm },
    ];
    labs.forEach((lb, i) => {
      const y = 1.12 + i * 0.54;
      numBadge(s, 0.68, y + 0.04, i + 1, lb.c);
      s.addText([
        { text: lb.t + "　", options: { bold: true, color: C.primaryDark } },
        { text: lb.d, options: { color: C.textBody } },
      ], { x: 1.3, y, w: 8.1, h: 0.48, fontSize: 11.8, fontFace: FONT.SANS, valign: "middle", margin: 0 });
    });
    card(s, 0.6, 4.46, 8.8, 0.72, C.primary);
    s.addText("毕业验收标准：合上教材独立跑通 Lab 1–5（含 Gateway API 全链路与数据持久化），并能解释每一行资源清单的设计动机。\n提示：Lab 4 中 Envoy Gateway 替代已退役 ingress-nginx，新增特性标注待 GCP v1.38 集群实测回填。", {
      x: 0.88, y: 4.53, w: 8.25, h: 0.58, fontSize: 10.6, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.28
    });
    slideFooter(s, "第 18 章 综合实战：WordPress 全流程");
  }
};
