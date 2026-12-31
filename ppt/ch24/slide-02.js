// slide-02.js — 学习目标
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "选修 · 5 项能力");
    const goals = [
      "说明传统整数计数型 Device Plugin 在 AI/LLM 场景下的三大痛点：整卡浪费、拓扑盲区、训练死锁",
      "画出 DRA（resource.k8s.io/v1）四对象协作链路，解释 K8s v1.38 三项 GA 特性",
      "掌握 Gang Scheduling 全有或全无语义，能在原生 PodGroup、Volcano 与 Kueue 间合理选型",
      "设计大模型推理服务弹性策略，理解 CPU 为何失灵以及队列 / 显存 / TTFT 与 KEDA 的协同",
      "识别 GPU 碎片化、部分调度死锁与 v1.38 旧特性门控移除等高频生产陷阱",
    ];
    goals.forEach((g, i) => {
      const y = 1.32 + i * 0.68;
      numBadge(s, 0.7, y + 0.06, i + 1);
      s.addText(g, {
        x: 1.35, y, w: 8.0, h: 0.56,
        fontSize: 12.6, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.2
      });
    });
    slideFooter(s, "第 24 章 · 云原生 AI 算力与异构调度（选修）");
  }
};
