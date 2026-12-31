// slide-10.js — PodGroup / Volcano / Kueue 选型与 Kueue 架构
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 10, title: "PodGroup、Volcano 与 Kueue 选型" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "成组调度方案选型：PodGroup / Volcano / Kueue", C.bgLight, "选型指南");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.8 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.0, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "方案", options: hdr }, { text: "架构定位", options: hdr }, { text: "核心强项", options: hdr }, { text: "适用场景", options: hdr }],
      [{ text: "原生 PodGroup\n(v1.37+/v1.38 Beta)", options: mkF(0) }, { text: "上游 kube-scheduler\n内置成组语义", options: celA }, { text: "零额外重型调度器，直接与 DRA 和核心调度框架协同", options: celA }, { text: "紧跟上游新版本、追求极简组件栈的团队", options: celA }],
      [{ text: "Volcano\n(CNCF 项目)", options: mkF(1) }, { text: "独立批处理/AI 调度器\n(schedulerName: volcano)", options: celB }, { text: "成熟度高，内置 Gang / DRF / Binpack / HPC 拓扑插件", options: celB }, { text: "离线训练密集、大规模 HPC 与 AI 专用集群", options: celB }],
      [{ text: "Kueue\n(K8s SIGs)", options: mkF(0) }, { text: "作业级队列管理器\n(不替换 kube-scheduler)", options: celA }, { text: "多租户配额、Cohort 借用与抢占，适配 Job / Ray / PyTorch", options: celA }, { text: "多团队共享算力池、混合推理与训练首选", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.08, w: 8.9, colW: [1.55, 2.05, 2.95, 2.35],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.59
    });

    // 下半部：Kueue 多租户配额与借用模型简图
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 3.44, w: 8.9, h: 1.44,
      rectRadius: 0.08, fill: { color: "EFF6FF" }, line: { color: C.primary, width: 1.1 }
    });
    s.addText("深入理解 Kueue 巧妙之处：只控制“何时放行”，不接管“落哪台节点”", {
      x: 0.72, y: 3.52, w: 6.5, h: 0.24,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });

    archBox(s, 0.75, 3.84, 1.5, 0.88, "Job / PyTorch", "挂起提交\nsuspended", "slate");
    arrowRight(s, 2.3, 4.17, 0.28, "", C.secondary);
    archBox(s, 2.63, 3.84, 1.45, 0.88, "LocalQueue", "团队命名空间\n本地队列", "green");
    arrowRight(s, 4.13, 4.17, 0.28, "", C.accent);
    archBox(s, 4.46, 3.84, 1.72, 0.88, "ClusterQueue", "配额 8 张 H100\n绑定 Flavor", "blue");
    arrowRight(s, 6.23, 4.17, 0.28, "借用", C.accentWarm);
    archBox(s, 6.56, 3.84, 1.18, 0.88, "Cohort", "共享池\n借用/回收", "amber");
    arrowRight(s, 7.79, 4.17, 0.28, "放行", C.primary);
    archBox(s, 8.12, 3.84, 1.15, 0.88, "kube-\nscheduler", "含 DRA /\n拓扑打分", "cyan");

    s.addText("决策口诀：多租户配额借用与成本分账选 Kueue；重度 HPC 拓扑选 Volcano；轻依赖关注上游 PodGroup GA。", {
      x: 0.55, y: 4.98, w: 8.9, h: 0.28,
      fontSize: 9.4, fontFace: FONT.SANS, bold: true, color: C.primaryDark, align: "center", valign: "middle", margin: 0
    });
    slideFooter(s, "第 24 章 · 云原生 AI 算力与异构调度（选修）");
  }
};
