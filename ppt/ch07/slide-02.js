// slide-02.js — 学习目标
const { C, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "学习目标", C.bgLight, "第 7 章");
    const goals = [
      "解释指标链路：kubelet（cAdvisor）→ metrics-server → metrics API → kubectl top / HPA",
      "解释 HPA v2 工作原理（15s 控制循环 + 期望副本公式）、稳定窗口与 behavior 策略",
      "掌握 In-Place Pod Vertical Scaling（原地垂直扩缩，v1.35 GA）的触发机制、状态流转与边界",
      "理解 Pod-level resources（Pod 级共享资源预算，v1.38 GA）及升级准入校验注意点",
      "对比五大弹性工具定位：HPA v2 / VPA / KEDA / Cluster Autoscaler / Karpenter",
      "掌握资源治理三层防线：requests/limits → LimitRange → ResourceQuota 准入拦截",
      "能结合业务特征设计“应用级 + 节点级 + 规格基线”的完整弹性与多租户治理方案",
    ];
    goals.forEach((g, i) => {
      const y = 1.18 + i * 0.54;
      numBadge(s, 0.7, y + 0.04, i + 1, (i === 2 || i === 3) ? C.accent : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.48,
        fontSize: 12, fontFace: "Microsoft YaHei",
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    slideFooter(s, "第 7 章 自动扩缩与资源治理 · Kubernetes v1.38");
  }
};
