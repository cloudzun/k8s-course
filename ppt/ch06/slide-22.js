// slide-22.js — 新增：面向 AI / GPU 的 DRA 核心架构（resource.k8s.io/v1）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 22, title: "DRA 核心架构与四个关键 API" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "DRA 动态资源分配核心架构", C.bgLight, "v1.38 GA 增强");

    // 痛点提示
    s.addText("传统 Device Plugin 只能报“整数计数”（nvidia.com/gpu: 2），无法按显存/互联拓扑切分共享。DRA（resource.k8s.io/v1）升级为“描述能力 + CEL 结构化申请”。", {
      x: 0.6, y: 1.04, w: 8.8, h: 0.42, fontSize: 10.5, fontFace: FONT.SANS,
      color: C.textDark, valign: "middle", margin: 0
    });

    // 左侧：平台 / 厂商 DRA 驱动
    s.addShape(SHAPE.ROUND_RECT, { x: 0.55, y: 1.56, w: 2.65, h: 2.28, rectRadius: 0.08, fill: { color: "EFF6FF" }, line: { color: C.primary, width: 1 } });
    s.addText("平台 / 厂商 DRA 驱动", { x: 0.65, y: 1.62, w: 2.45, h: 0.24, fontSize: 9.5, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", margin: 0 });
    archBox(s, 0.72, 1.94, 2.31, 0.78, "DeviceClass", "设备类别模板（类比 StorageClass）\n如 gpu.example.com", "blue");
    archBox(s, 0.72, 2.86, 2.31, 0.82, "ResourceSlice", "驱动上报每张卡的详细属性\n显存 / 分区 / NVLink 拓扑", "cyan");

    // 中间：业务工作负载
    s.addShape(SHAPE.ROUND_RECT, { x: 3.65, y: 1.56, w: 2.75, h: 2.28, rectRadius: 0.08, fill: { color: "ECFDF5" }, line: { color: C.accent, width: 1 } });
    s.addText("业务工作负载", { x: 3.75, y: 1.62, w: 2.55, h: 0.24, fontSize: 9.5, fontFace: FONT.SANS, bold: true, color: "065F46", align: "center", margin: 0 });
    archBox(s, 3.82, 1.94, 2.41, 0.78, "ResourceClaimTemplate", "声明设备申请模板\nCEL 过滤（如显存 ≥ 40Gi）", "green");
    archBox(s, 3.82, 2.86, 2.41, 0.82, "ResourceClaim + Pod", "按 Pod 自动生成申领单\nspec.resourceClaims 引用", "green");

    // 右侧：控制面调度
    s.addShape(SHAPE.ROUND_RECT, { x: 6.85, y: 1.56, w: 2.6, h: 2.28, rectRadius: 0.08, fill: { color: "FFFBEB" }, line: { color: C.accentWarm, width: 1 } });
    s.addText("控制面调度", { x: 6.95, y: 1.62, w: 2.4, h: 0.24, fontSize: 9.5, fontFace: FONT.SANS, bold: true, color: "92400E", align: "center", margin: 0 });
    archBox(s, 7.02, 2.08, 2.26, 1.48, "kube-scheduler", "Filter / Score / Binding\n• 零重叠物理分区分配\n• 等待驱动就绪再绑定\n  （Binding conditions）", "amber");

    // 箭头
    arrowRight(s, 3.24, 2.22, 0.36, "引用", C.primary);
    arrowDown(s, 4.92, 2.74, 0.14, "", C.accent);
    arrowRight(s, 6.44, 3.16, 0.36, "匹配", C.accentWarm);
    arrowRight(s, 3.24, 3.22, 0.36, "清单", C.cyan);

    // 底部四个里程碑条
    const milestones = [
      { t: "v1.34 GA", d: "Core DRA 核心 API 稳定", c: C.primary },
      { t: "v1.37 GA", d: "Extended Resource 兼容老 Pod", c: C.cyan },
      { t: "v1.38 GA", d: "分区 / 共享容量 / 绑定条件", c: C.accent },
      { t: "v1.38 Beta", d: "Gang Scheduling（PodGroup）", c: C.accentWarm },
    ];
    milestones.forEach((m, i) => {
      const mx = 0.55 + i * 2.27;
      card(s, mx, 4.02, 2.1, 0.64, m.c);
      s.addText(m.t, { x: mx + 0.14, y: 4.08, w: 1.85, h: 0.24, fontSize: 10.5, fontFace: FONT.SANS, bold: true, color: m.c, margin: 0 });
      s.addText(m.d, { x: mx + 0.14, y: 4.33, w: 1.85, h: 0.28, fontSize: 9.2, fontFace: FONT.SANS, color: C.textDark, margin: 0 });
    });

    calloutBar(s, "记忆类比：DeviceClass ≈ StorageClass（平台定义）；ResourceSlice = 节点硬件清单；ResourceClaim ≈ PVC（应用按需申领）。", 4.78);
    slideFooter(s, "第 6 章 调度与 Pod 放置 · Kubernetes v1.38");
  }
};
