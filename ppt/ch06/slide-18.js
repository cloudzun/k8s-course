// slide-18.js — 选型决策图：亲和性、污点与拓扑分布约束怎么选（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 18, title: "选型图：亲和性、污点与拓扑分布约束" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "亲和性、污点与拓扑分布约束选型图", C.bgLight, "决策树");

    // 顶层起点
    archBox(s, 3.15, 1.06, 3.7, 0.62, "有一个 Pod 调度诉求：核心目标是？", "", "blue");

    // 三条分叉箭头
    arrowDown(s, 1.68, 1.72, 0.3, "", C.danger);
    arrowDown(s, 4.89, 1.72, 0.3, "", C.primary);
    arrowDown(s, 8.08, 1.72, 0.3, "", C.accent);

    // 左分支：节点排斥
    archBox(s, 0.55, 2.06, 2.5, 0.82, "① 隔离节点，拒收无关 Pod", "节点 → Pod 主动排斥\n（专用节点 / 维护隔离）", "slate");
    arrowDown(s, 1.68, 2.92, 0.3, "", C.danger);
    archBox(s, 0.55, 3.26, 2.5, 1.28, "Taint + Toleration", "污点打在节点上排斥\n容忍写在 Pod 上放行\n• GPU 专用池\n• 控制面内置污点", "red");

    // 中分支：Pod 选节点
    archBox(s, 3.45, 2.06, 3.1, 0.82, "② 把 Pod 定向到特定节点", "Pod → 节点 主动挑选\n（硬件/标签/机房）", "slate");
    arrowDown(s, 4.1, 2.92, 0.3, "简单等值", C.accent);
    arrowDown(s, 5.65, 2.92, 0.3, "OR/NOT/软", C.primary);
    archBox(s, 3.45, 3.26, 1.48, 1.28, "nodeSelector", "最简等值匹配\n键值对 =", "green");
    archBox(s, 5.07, 3.26, 1.48, 1.28, "nodeAffinity", "复杂表达式\nrequired /\npreferred", "blue");

    // 右分支：Pod 间关系
    archBox(s, 6.95, 2.06, 2.5, 0.82, "③ 控制多副本相对位置", "Pod ↔ Pod 聚合或分散\n（按 topologyKey）", "slate");
    arrowDown(s, 8.08, 2.92, 0.3, "", C.accent);
    archBox(s, 6.95, 3.26, 2.5, 0.58, "聚合降延迟 → podAffinity", "", "cyan");
    archBox(s, 6.95, 3.92, 2.5, 0.62, "分散保高可用 → antiAffinity\n或 topologySpreadConstraints", "", "amber");

    // 小贴士：antiAffinity vs TSC
    s.addText("副本数 ≤ 域数选 antiAffinity；需跨区均匀打散（maxSkew）选 topologySpreadConstraints", {
      x: 6.85, y: 4.56, w: 2.65, h: 0.24, fontSize: 7.4, fontFace: FONT.SANS,
      color: C.textMid, align: "center", margin: 0
    });

    calloutBar(s, "生产标准组合：GPU 推理服务 = nodeAffinity（选 GPU 节点）+ tolerations（过 GPU 污点）+ topologySpreadConstraints（跨节点均匀分散）。", 4.82);
    slideFooter(s, "第 6 章 调度与 Pod 放置 · Kubernetes v1.38");
  }
};
