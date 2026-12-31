// slide-14.js — 本章小结与实验衔接
const { C, FONT, sectionTitle, numBadge, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 14, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结与实验衔接", C.bgWhite, "实验 24");

    const items = [
      "Device Plugin 痛点：纯整数资源模型在多租户 AI 场景暴露整卡浪费、拓扑盲区与逐 Pod 训练死锁三大硬伤",
      "DRA（resource.k8s.io/v1）：四对象协作 + CEL 精准筛选；v1.38 实现可分区设备、可消耗容量与绑定条件三项 GA",
      "Gang Scheduling：All-or-Nothing 根治死锁；多租户配额选 Kueue，重度 HPC 拓扑选 Volcano，轻依赖关注 PodGroup",
      "AI 推理弹性：CPU 失灵，改用 KEDA 基于队列、KV Cache 与 P95 TTFT 扩缩（含缩容至 0 与冷启动权衡）",
    ];
    items.forEach((g, i) => {
      const y = 1.22 + i * 0.64;
      numBadge(s, 0.65, y + 0.05, i + 1);
      s.addText(g, {
        x: 1.24, y, w: 8.2, h: 0.52,
        fontSize: 11.4, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.18
      });
    });

    card(s, 0.55, 3.92, 8.9, 0.94, C.cyan);
    s.addText("配套可选实验：实验 24（无需物理 GPU 即可演练核心机制）", {
      x: 0.75, y: 4.02, w: 6.2, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText("Lab 1（可选·进阶）：DRA 对象模型与无卡环境模拟演练（DeviceClass + ResourceClaimTemplate + CEL）\nLab 2（可选·进阶）：面向 AI 推理队列的事件驱动扩缩演练（KEDA Redis 队列 + Scale-to-Zero）", {
      x: 0.75, y: 4.3, w: 8.5, h: 0.46,
      fontSize: 9.4, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.3, margin: 0
    });

    s.addText("课程衔接：本章为企业进阶选修；返回考证主线可前往第 25 章《CKA & CKAD 双证考试指南与高频速查》。", {
      x: 0.55, y: 5.0, w: 8.9, h: 0.26,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0
    });
    slideFooter(s, "第 24 章 · 云原生 AI 算力与异构调度（选修）");
  }
};
