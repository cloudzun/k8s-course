// slide-09.js — 部分调度死锁 vs Gang Scheduling 成组放行
const { C, SHAPE, FONT, sectionTitle, archBox, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 9, title: "训练死锁 vs Gang Scheduling" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "部分调度死锁 vs Gang Scheduling 成组放行", C.bgWhite, "All-or-Nothing");

    // 左侧红框：默认调度器死锁
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.08, w: 4.25, h: 3.46,
      rectRadius: 0.08, fill: { color: "FEF2F2" }, line: { color: C.danger, width: 1.25 }
    });
    s.addText("默认 kube-scheduler（逐个 Pod 贪心）", {
      x: 0.72, y: 1.2, w: 3.9, h: 0.28,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.danger, align: "center", margin: 0
    });
    s.addText("场景：共 8 张空闲 GPU，Job A 需 6 卡、Job B 需 6 卡", {
      x: 0.72, y: 1.5, w: 3.9, h: 0.24,
      fontSize: 9.0, fontFace: FONT.SANS, color: C.textBody, align: "center", margin: 0
    });
    archBox(s, 0.75, 1.86, 1.82, 0.96, "Job A（需 6 卡）", "先抢到 4 卡\n还差 2 卡等待中", "amber");
    archBox(s, 2.78, 1.86, 1.82, 0.96, "Job B（需 6 卡）", "同时抢到 4 卡\n还差 2 卡等待中", "amber");
    arrowDown(s, 1.55, 2.88, 0.34, "", C.danger);
    arrowDown(s, 3.58, 2.88, 0.34, "", C.danger);
    archBox(s, 0.75, 3.28, 3.85, 1.02, "8 张卡 100% 被占满 → 永久死锁！", "NCCL AllReduce 无法启动\n双方互等超时，高占用、零算力产出", "red");

    // 右侧绿框：Gang Scheduling
    s.addShape(SHAPE.ROUND_RECT, {
      x: 5.2, y: 1.08, w: 4.25, h: 3.46,
      rectRadius: 0.08, fill: { color: "ECFDF5" }, line: { color: C.accent, width: 1.25 }
    });
    s.addText("Gang Scheduling（All-or-Nothing 成组调度）", {
      x: 5.37, y: 1.2, w: 3.9, h: 0.28,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: "065F46", align: "center", margin: 0
    });
    s.addText("准入规则：先校验整组 minMember，再批量绑定", {
      x: 5.37, y: 1.5, w: 3.9, h: 0.24,
      fontSize: 9.0, fontFace: FONT.SANS, color: C.textBody, align: "center", margin: 0
    });
    archBox(s, 5.4, 1.86, 3.85, 0.78, "核验总需求：Job A 需 6 卡 / 当前空闲 8 卡", "满足 minMember = 6 → 准备原子放行", "blue");
    arrowDown(s, 7.22, 2.7, 0.34, "", C.accent);
    archBox(s, 5.4, 3.1, 1.82, 1.2, "Job A（6 卡）", "一次性全部放行\n6 个 Pod 协同训练 ✓", "green");
    archBox(s, 7.43, 3.1, 1.82, 1.2, "Job B（6 卡）", "仅剩 2 卡不满足\n整组排队，0 卡锁定", "slate");

    calloutBar(s, "核心本质：Gang Scheduling 把调度原子粒度从“单 Pod”提升为“整组 Pod”，配合队列与公平共享防饿死。", 4.74);
    slideFooter(s, "第 24 章 · 云原生 AI 算力与异构调度（选修）");
  }
};
