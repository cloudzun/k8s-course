// slide-04.js — 传统 Device Plugin 三大结构性痛点与对比
const { C, FONT, sectionTitle, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "compare", index: 4, title: "传统 Device Plugin 三大痛点" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "为什么传统 Device Plugin 不够用", C.bgWhite, "问题根源");

    const pains = [
      {
        t: "① 整卡分配，严重浪费",
        d: "仅支持正整数（不能写 0.5）。80GB H100 若只跑 14GB 的 7B 轻量推理，剩余 66GB 显存彻底锁定闲置；外部切卡逻辑对调度器透明。",
        c: C.danger
      },
      {
        t: "② 拓扑盲区，只认数量",
        d: "调度器看不出显存大小、架构代数、NVLink 互联与 RDMA 同 NUMA 拓扑；只能堆砌节点标签，单卡 XID 故障常拖累整台 8 卡机器。",
        c: C.accentWarm
      },
      {
        t: "③ 逐 Pod 调度引发死锁",
        d: "默认调度器以单 Pod 为原子单位。两项各需 8 卡的训练任务各抢到 4 卡互等 NCCL AllReduce，整座集群“高占用、零产出”。",
        c: C.primary
      },
    ];
    pains.forEach((p, i) => {
      const x = 0.55 + i * 3.04;
      card(s, x, 1.08, 2.82, 1.46, p.c);
      s.addText(p.t, {
        x: x + 0.16, y: 1.18, w: 2.52, h: 0.28,
        fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: p.c, margin: 0
      });
      s.addText(p.d, {
        x: x + 0.16, y: 1.5, w: 2.52, h: 0.94,
        fontSize: 9.1, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.24, margin: 0
      });
    });

    // 传统 vs 现代 AI 调度体系对照表
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.0 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.2, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.2, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.3, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "维度", options: hdr }, { text: "传统 Device Plugin + 默认调度器", options: hdr }, { text: "现代 AI 调度体系（DRA + Gang + KEDA）", options: hdr }],
      [{ text: "资源建模", options: mkF(0) }, { text: "纯整数计数（nvidia.com/gpu: 2）", options: celA }, { text: "结构化属性字典 + CEL 精确筛选显存与拓扑", options: celA }],
      [{ text: "切分共享", options: mkF(1) }, { text: "依赖外部脚本，调度器盲视", options: celB }, { text: "原生可分区设备与可消耗容量（v1.38 GA）", options: celB }],
      [{ text: "多机原子性", options: mkF(0) }, { text: "逐 Pod 贪心，易部分占卡死锁", options: celA }, { text: "成组调度（All-or-Nothing）+ 队列仲裁", options: celA }],
      [{ text: "初始化竞态", options: mkF(1) }, { text: "盲调，切卡失败滞后至容器启动期", options: celB }, { text: "Binding conditions 等驱动就绪再绑定", options: celB }],
      [{ text: "推理弹性", options: mkF(0) }, { text: "CPU 指标失真，难缩容至 0", options: celA }, { text: "队列深度 / 显存 / TTFT + KEDA 缩容至 0", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 2.68, w: 8.9, colW: [1.3, 3.6, 4.0],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.35
    });

    s.addText("选型建议：小规模、整卡独占的存量集群可继续用 Device Plugin；多租户共享 GPU、异构卡池与大规模分布式训练建议演进至 DRA + Kueue/Volcano。", {
      x: 0.55, y: 4.88, w: 8.9, h: 0.32,
      fontSize: 9.2, fontFace: FONT.SANS, color: C.textMid, align: "center", valign: "middle", margin: 0
    });
    slideFooter(s, "第 24 章 · 云原生 AI 算力与异构调度（选修）");
  }
};
