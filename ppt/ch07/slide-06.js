// slide-06.js — HPA 原理：控制循环 + 计算示例（archBox + 矢量箭头重绘）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowLeft, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 6, title: "HPA 原理" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "原理：又一个声明式控制循环", C.bgWhite, "HPA v2");
    s.addText("HPA 把第 2 章的控制循环应用在“副本数”上——声明目标 CPU 60%、副本范围 2–10，其余交给控制器自动调和。", {
      x: 0.6, y: 1.06, w: 8.8, h: 0.36,
      fontSize: 11.8, fontFace: FONT.SANS, color: C.textDark, margin: 0
    });

    // 四步控制循环
    archBox(s, 0.55, 1.62, 1.98, 1.15, "① 读实时指标", "向 metrics API 查询\n当前平均利用率", "blue");
    arrowRight(s, 2.58, 2.09, 0.34, "每 15s", C.primary);
    archBox(s, 2.97, 1.62, 2.02, 1.15, "② 计算期望副本", "ceil(当前 × 利用率比)\n结合容差/稳定窗口", "amber");
    arrowRight(s, 5.04, 2.09, 0.34, "比对", C.accentWarm);
    archBox(s, 5.43, 1.62, 1.98, 1.15, "③ 期望 ≠ 当前？", "否 → 保持现状\n是 → 触发扩缩", "red");
    arrowRight(s, 7.46, 2.09, 0.34, "更新", C.accent);
    archBox(s, 7.85, 1.62, 1.6, 1.15, "④ 改 replicas", "ReplicaSet 自动\n补齐或缩减 Pod", "green");

    // 底部回环指示线
    s.addShape(SHAPE.RECT, { x: 1.54, y: 2.84, w: 7.12, h: 0.03, fill: { color: "94A3B8" } });
    s.addShape(SHAPE.RECT, { x: 1.54, y: 2.77, w: 0.03, h: 0.1, fill: { color: "94A3B8" } });
    s.addShape(SHAPE.RECT, { x: 8.63, y: 2.77, w: 0.03, h: 0.1, fill: { color: "94A3B8" } });
    arrowLeft(s, 4.78, 2.87, 0.44, "", C.secondary);
    s.addText("持续闭环调和（默认周期 15 秒，v1.37+ 支持自定义容差 tolerance）", {
      x: 1.9, y: 2.92, w: 6.2, h: 0.24,
      fontSize: 9.2, fontFace: FONT.SANS, color: C.secondary, align: "center", margin: 0
    });

    // 计算示例卡片
    card(s, 0.6, 3.36, 8.8, 1.15, C.primary);
    s.addText("计算示例：当前副本 3  ·  目标 CPU 60%  ·  当前平均利用率 90%", {
      x: 0.9, y: 3.48, w: 8.2, h: 0.36,
      fontSize: 13.5, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0
    });
    s.addText("期望副本 = ceil(3 × 90% / 60%) = ceil(4.5) = 5   →   replicas: 3 → 5（扩容）", {
      x: 0.9, y: 3.9, w: 8.2, h: 0.45,
      fontSize: 13, fontFace: FONT.MONO, bold: true, color: C.primary, margin: 0
    });

    calloutBar(s, "关键细节：Utilization 的分母是 Pod 的 requests（不是 limits！）——没写 requests 的 Pod 会导致 HPA 无法计算利用率。勿与 GitOps 硬编码 replicas 冲突。", 4.74);
    slideFooter(s, "第 7 章 自动扩缩与资源治理 · Kubernetes v1.38");
  }
};
