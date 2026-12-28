// slide-14.js — 2.2.7 六个核心概念关系图（修复物理节点 vs Namespace 逻辑边界）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowLeft, arrowDown, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 14, title: "六个核心概念关系图" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "六个核心概念关系图", C.bgLight, "核心架构图");

    // 最外层：集群物理边界
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.08, w: 8.9, h: 3.68,
      rectRadius: 0.05, fill: { color: C.bgWhite },
      line: { color: C.primary, width: 1.5 }
    });
    s.addText("Kubernetes 集群（Cluster · 集群级边界）", {
      x: 0.72, y: 1.14, w: 4.5, h: 0.28,
      fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0
    });

    // 左侧：物理节点层（集群级，不属于 Namespace！）
    archBox(s, 0.75, 1.5, 2.75, 1.25, "控制面节点（集群级）", "apiserver / etcd\nscheduler / controller-manager", "blue");
    archBox(s, 0.75, 3.15, 2.75, 1.35, "工作节点 Worker × N（集群级）", "kubelet / kube-proxy / containerd\n真正承载业务 Pod 运行", "green");
    arrowDown(s, 2.02, 2.8, 0.3, "调度与心跳", C.primary);

    // 右侧：Namespace 逻辑边界
    s.addShape(SHAPE.ROUND_RECT, {
      x: 4.18, y: 1.45, w: 5.05, h: 3.1,
      rectRadius: 0.06, fill: { color: "FFFBEB" },
      line: { color: C.accentWarm, width: 1.25 }
    });
    s.addText("命名空间 Namespace（逻辑边界 · 隔离名称 / 权限 / 配额）", {
      x: 4.32, y: 1.52, w: 4.8, h: 0.26,
      fontSize: 10.5, fontFace: FONT.SANS, bold: true, color: "92400E", margin: 0
    });

    archBox(s, 4.35, 1.9, 2.05, 0.85, "工作负载控制器", "Deployment / StatefulSet", "blue");
    archBox(s, 6.95, 1.9, 2.1, 0.85, "Service", "稳定虚拟 IP + DNS 入口", "amber");
    archBox(s, 5.55, 3.15, 2.35, 0.75, "Pod × N（最小调度单元）", "共享 IP / 卷 / 生命周期", "cyan");

    // 关联箭头与标签选择器说明
    arrowDown(s, 5.25, 2.78, 0.32, "", C.primary);
    arrowDown(s, 7.85, 2.78, 0.32, "", C.accentWarm);
    s.addShape(SHAPE.ROUND_RECT, {
      x: 4.35, y: 4.02, w: 4.7, h: 0.38,
      rectRadius: 0.08, fill: { color: C.bgCard }, line: { color: C.border, width: 0.75 }
    });
    s.addText("Label Selector：控制器与 Service 通过标签松耦合选中 Pod", {
      x: 4.42, y: 4.02, w: 4.56, h: 0.38,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.secondary, align: "center", valign: "middle", margin: 0
    });

    // 跨层左箭头：Pod 调度运行到左侧 Worker Node（干净居中于两框间隙）
    arrowLeft(s, 3.6, 3.55, 0.5, "", C.accent);
    s.addText("调度运行", {
      x: 3.52, y: 3.82, w: 0.66, h: 0.24,
      fontSize: 9, fontFace: FONT.SANS, bold: true, color: C.accent, align: "center", margin: 0
    });

    calloutBar(s, "关键边界：Node 是集群级物理资源（不在 Namespace 内）；Namespace 仅隔离逻辑对象，Pod 最终被调度到工作节点运行。", 4.92);
  }
};
