// slide-04.js — 调度的本质与两阶段决策（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, bigCallout, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 4, title: "调度的本质与两阶段决策" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "调度的本质与两阶段决策", C.bgLight, "核心流程");

    // 四步横向主流程
    archBox(s, 0.55, 1.28, 1.85, 1.18, "① 新 Pod 创建", "spec.nodeName 为空\n状态 Pending\n进入调度队列", "slate");
    arrowRight(s, 2.46, 1.76, 0.36, "Watch", C.primary);
    archBox(s, 2.88, 1.28, 2.1, 1.18, "② 过滤 Filter", "资源 / 亲和 / 污点\n端口 / 拓扑硬约束\n一票否决不合规节点", "amber");
    arrowRight(s, 5.04, 1.76, 0.36, "候选集", C.accentWarm);
    archBox(s, 5.46, 1.28, 2.05, 1.18, "③ 打分 Score", "资源均衡 / Pod 分散\n软偏好权重叠加\n总分最高者胜出", "blue");
    arrowRight(s, 7.57, 1.76, 0.36, "Bind", C.accent);
    archBox(s, 7.99, 1.28, 1.46, 1.18, "④ 绑定节点", "写入 Pod 对象\nspec.nodeName\n不直连 kubelet", "green");

    // 流程下方说明
    s.addText("node1 资源不足 ✗ 排除\nnode2 / node3 候选 ✓", {
      x: 2.88, y: 2.52, w: 2.1, h: 0.44, fontSize: 9.2, fontFace: FONT.SANS,
      color: C.textMid, align: "center", valign: "middle", margin: 0
    });
    s.addText("node2：90 分 ✓\nnode3：70 分", {
      x: 5.46, y: 2.52, w: 2.05, h: 0.44, fontSize: 9.2, fontFace: FONT.SANS,
      color: C.textMid, align: "center", valign: "middle", margin: 0
    });
    arrowDown(s, 8.61, 2.50, 0.32, "", C.accent);
    s.addText("kubelet Watch 到\n调 CRI 拉起容器", {
      x: 7.72, y: 2.84, w: 1.9, h: 0.36, fontSize: 8.8, fontFace: FONT.SANS,
      color: C.accent, bold: true, align: "center", valign: "middle", margin: 0
    });

    // 结论条
    bigCallout(s, "过滤 = 一票否决（先保证可行性）；打分 = 择优录取（再追求均衡与高可用）", 3.28, 0.72);

    // 核心认知卡片
    card(s, 0.6, 4.18, 8.8, 0.98, C.primary);
    s.addText("核心认知：kube-scheduler 不直接给 kubelet 发指令——它只通过 API Server 修改 Pod 的 spec.nodeName，由目标节点 kubelet 自己 Watch 到后执行创建（控制面解耦设计的典型体现）。", {
      x: 0.88, y: 4.26, w: 8.24, h: 0.82, fontSize: 11.5, fontFace: FONT.SANS,
      color: C.textDark, bold: true, valign: "middle", margin: 0, lineSpacingMultiple: 1.25
    });
    slideFooter(s, "第 6 章 调度与 Pod 放置 · Kubernetes v1.38");
  }
};
