// slide-10.js — 保护与安全隔离层
const { C, FONT, sectionTitle, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 10, title: "保护与安全隔离层" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "保护与安全隔离层：从“能跑”到“生产可用”", C.bgWhite, "生产 Checklist");
    const items = [
      { t: "探针与生命周期", d: "readinessProbe + livenessProbe + preStop sleep 排空，配合 terminationGracePeriodSeconds 避免滚动更新 502。", c: C.primary },
      { t: "PDB 中断预算", d: "minAvailable: 1（或 maxUnavailable: 1），防止节点 drain 维护时瞬时打空全部副本。", c: C.cyan },
      { t: "NetworkPolicy 隔离", d: "默认拒绝入站，仅允许 WordPress Pod 访问 MySQL:3306，并显式放行 CoreDNS 53/UDP+TCP。", c: C.danger },
      { t: "配额与安全上下文", d: "ResourceQuota / LimitRange 限流防雪崩；runAsNonRoot + drop ALL + PSA v1.38 基线。", c: C.accent },
      { t: "证书与备份演练", d: "TLS Secret 交给 cert-manager 自动续期；MySQL 定时逻辑备份 + PVC 快照异地恢复验证。", c: C.accentWarm },
    ];
    items.forEach((it, i) => {
      const y = 1.15 + i * 0.68;
      numBadge(s, 0.68, y + 0.08, i + 1, it.c);
      s.addText([
        { text: it.t + "　", options: { bold: true, color: C.primaryDark } },
        { text: it.d, options: { color: C.textBody } },
      ], { x: 1.3, y, w: 8.1, h: 0.56, fontSize: 11.8, fontFace: FONT.SANS, valign: "middle", margin: 0, lineSpacingMultiple: 1.2 });
    });
    calloutBar(s, "“能跑起来”与“敢上生产”的差距就在这 5 层护城河——教材 §18.3.2 提供完整 12 项上线前 Checklist。", 4.76);
    slideFooter(s, "第 23 章 综合实战：WordPress 全流程");
  }
};
