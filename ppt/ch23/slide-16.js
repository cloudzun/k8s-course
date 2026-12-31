// slide-16.js — 本章小结
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 16, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结", C.bgWhite, "要点回顾");
    const items = [
      "架构原则：数据与应用分离——WordPress 前端无状态可扩缩，MySQL 数据库有状态独立 PVC + Secret",
      "现代入口：Gateway API（Gateway + HTTPRoute，Envoy Gateway v1.10）全面替代已退役的 ingress-nginx",
      "存储边界：local-path（RWO）仅限单节点；生产多副本跨节点须用 RWX 共享存储或外置对象存储",
      "防护与验证：NetworkPolicy + HPA + PDB + 探针 + preStop；三层验证（通不通 / 丢不丢 / 够不够）",
      "清理规范：先入口（HTTPRoute/HPA）→ 再应用 → 后数据（PVC 删除不可逆）→ 最后凭据/Namespace",
      "扩展机制：CRD 定义新资源 + Operator 调和循环（Informer → WorkQueue → 幂等 Reconcile）",
    ];
    items.forEach((g, i) => {
      const y = 1.15 + i * 0.64;
      numBadge(s, 0.7, y + 0.05, i + 1, i === 1 || i === 5 ? C.accent : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.56,
        fontSize: 12.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.2
      });
    });
    slideFooter(s, "第 23 章 综合实战：WordPress 全流程 · 下章：AI 算力选修与双证冲刺");
  }
};
