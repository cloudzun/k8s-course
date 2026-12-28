// slide-02.js — 学习目标
const { C, FONT, sectionTitle, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "全书总装");
    const goals = [
      "从业务需求拆解出符合生产原则的“数据与应用分离”集群架构",
      "用全书机制逐层总装：Secret/PVC/StatefulSet → Deployment/探针 → Service/Gateway API → HPA/PDB/NetworkPolicy",
      "理解多副本前端共享存储的边界（local-path RWO vs NFS/云盘 RWX）",
      "执行三层验证（全链路 / 持久化 / 弹性扩展）与 12 项上线前 Checklist",
      "按“先入口、再应用、后数据”的规范顺序安全清理整套应用",
      "走查 CRD 与 Operator 调和循环（Informer → WorkQueue → Reconcile）",
    ];
    goals.forEach((g, i) => {
      const y = 1.15 + i * 0.56;
      numBadge(s, 0.7, y + 0.04, i + 1, i === 5 ? C.accent : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.48,
        fontSize: 12.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.18
      });
    });
    calloutBar(s, "本章将第 4–17 章核心机制串成完整生产链路——配套实验 11“综合演练：WordPress 应用发布”（共 6 个 Lab）。", 4.76);
    slideFooter(s, "第 18 章 综合实战：WordPress 全流程");
  }
};
