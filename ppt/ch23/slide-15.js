// slide-15.js — 实验演练指引（实验 23 共 7 个 Lab）
const { C, FONT, sectionTitle, numBadge, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 15, title: "实验演练指引（实验 23）" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "实验演练指引：实验 23 WordPress 应用发布", C.bgLight, "7 个 Lab");
    const labs = [
      { t: "Lab 1 MySQL 数据库", d: "Secret + PVC + StatefulSet / Service（数据层落地）", c: C.primary },
      { t: "Lab 2 发布 WordPress", d: "Deployment + Service + PVC + readinessProbe（应用层落地）", c: C.primary },
      { t: "Lab 3 水平扩展", d: "多副本 + HPA（验证弹性与 local-path RWO 边界）", c: C.primary },
      { t: "Lab 4 Gateway API 域名发布", d: "Gateway + HTTPRoute 挂载 Envoy Gateway + 全链路验证", c: C.accent },
      { t: "Lab 5 数据持久化验证与清理", d: "删全部 Pod 数据仍在 + 按序安全清理", c: C.primary },
      { t: "Lab 6 WordPress 生产化（可选·进阶）", d: "PDB + ResourceQuota + NetworkPolicy 完整防护", c: C.accentWarm },
      { t: "Lab 7 安全合规验收（可选·进阶）", d: "PSA 基线告警、禁挂 SA Token、精细 NP 与 Trivy 扫描", c: C.danger },
    ];
    labs.forEach((lb, i) => {
      const y = 1.04 + i * 0.475;
      numBadge(s, 0.68, y + 0.02, i + 1, lb.c);
      s.addText([
        { text: lb.t + "　", options: { bold: true, color: C.primaryDark } },
        { text: lb.d, options: { color: C.textBody } },
      ], { x: 1.3, y, w: 8.1, h: 0.44, fontSize: 11.2, fontFace: FONT.SANS, valign: "middle", margin: 0 });
    });
    card(s, 0.6, 4.48, 8.8, 0.72, C.primary);
    s.addText("毕业验收标准：合上教材独立跑通 Lab 1–5（含 Gateway API 全链路与数据持久化），进阶完成 Lab 6–7 安全合规验收。\n提示：Lab 4 采用 Envoy Gateway 替代已退役 ingress-nginx；Lab 7 依赖实验 16 安装的 trivy 扫描镜像基线。", {
      x: 0.88, y: 4.55, w: 8.25, h: 0.58, fontSize: 10.4, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.25
    });
    slideFooter(s, "第 23 章 综合实战：安全合规企业级发布");
  }
};
