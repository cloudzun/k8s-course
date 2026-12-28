// slide-02.js — 学习目标
const { C, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "学习目标", C.bgLight, "第 6 章");
    const goals = [
      "解释调度器的两阶段决策过程（过滤 → 打分），知道哪些因素参与过滤与打分",
      "对比四种节点选择手段（nodeSelector / 节点亲和 / 污点容忍 / 手动指定），说出适用场景",
      "解释节点亲和与反亲和的软硬约束（required / preferred）与表达式语法",
      "掌握 Pod 亲和/反亲和与 topologySpreadConstraints，能设计跨可用区高可用分布",
      "解释污点与容忍的机制、三种 effect 的语义（含 NoExecute 驱逐时间）及内置控制面污点",
      "解释 cordon / drain / uncordon 维护流程与 PDB（ALLOWED DISRUPTIONS）驱逐保护",
      "理解面向 AI / GPU 的 DRA（Dynamic Resource Allocation，v1.38 GA 增强）核心 API 与选型",
      "综合运用：为一个多副本或 GPU 推理服务规划完整的落点控制与运行期保护方案",
    ];
    goals.forEach((g, i) => {
      const y = 1.15 + i * 0.50;
      numBadge(s, 0.7, y + 0.03, i + 1, i === 6 ? C.accent : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.46,
        fontSize: 11.5, fontFace: "Microsoft YaHei",
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    slideFooter(s, "第 6 章 调度与 Pod 放置 · Kubernetes v1.38");
  }
};
