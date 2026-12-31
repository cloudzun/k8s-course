// slide-11.js — 分隔页 03
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 11, title: "AI 推理弹性扩缩与前沿演进" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 03", "AI 推理弹性扩缩与前沿演进", [
      "为什么基于 CPU 利用率的原生 HPA 在 LLM 推理场景失灵",
      "KEDA 事件驱动：队列深度、KV Cache 与 P95 TTFT + Scale-to-Zero",
      "冷启动缓解、Dynamic Pods 演进趋势与三大生产避坑微案例",
    ]);
  }
};
