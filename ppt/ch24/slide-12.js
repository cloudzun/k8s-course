// slide-12.js — KEDA 推理扩缩与指标分层对比
const { C, FONT, sectionTitle, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 12, title: "KEDA 推理扩缩与 TTFT 指标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "AI 推理弹性：KEDA、队列与 P95 TTFT", C.bgWhite, "Scale-to-Zero");

    // 左：ScaledObject YAML
    s.addText("ScaledObject 示例（双触发器：队列 + 首字延迟）", {
      x: 0.55, y: 1.06, w: 4.5, h: 0.24,
      fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.55, 1.34, 4.5, 3.22, [
      "apiVersion: keda.sh/v1alpha1",
      "kind: ScaledObject",
      "metadata: { name: llm-scaler, namespace: ai-serving }",
      "spec:",
      "  scaleTargetRef: { name: vllm-qwen-deployment }",
      "  minReplicaCount: 0      # 无请求缩容至 0 省钱",
      "  maxReplicaCount: 8",
      "  pollingInterval: 10     # 每 10s 拉取指标",
      "  cooldownPeriod: 300     # 冷却 300s 防冷启动抖动",
      "  triggers:",
      "  - type: prometheus",
      "    metadata:",
      "      query: sum(vllm:num_requests_waiting)",
      "      threshold: \"5\"      # 等待队列 > 5 即扩容",
      "  - type: prometheus",
      "    metadata:",
      "      query: histogram_quantile(0.95,",
      "        sum(rate(vllm:time_to_first_token_seconds_bucket[1m])) by (le))",
      "      threshold: \"1.5\"    # P95 TTFT > 1.5s 兜底扩容",
    ].join("\n"), 7.6);

    // 右：4 类扩缩信号对照
    s.addText("为什么 CPU 失灵？四类扩缩信号对照", {
      x: 5.25, y: 1.06, w: 4.2, h: 0.24,
      fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.5, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.5, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.6, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "指标信号", options: hdr }, { text: "优势 / 本质", options: hdr }, { text: "注意与搭配", options: hdr }],
      [{ text: "CPU 利用率", options: mkF(0) }, { text: "零额外组件", options: celA }, { text: "GPU 打满时 CPU 仅 15%，严重失真", options: celA }],
      [{ text: "等待队列深度", options: mkF(1) }, { text: "响应最快，支持缩 0", options: celB }, { text: "结合单卡吞吐标定阈值", options: celB }],
      [{ text: "显存 / KV Cache", options: mkF(0) }, { text: "预警 OOM 与排队雪崩", options: celA }, { text: "设 70%–80% 提前扩容线", options: celA }],
      [{ text: "P95 TTFT", options: mkF(1) }, { text: "对齐用户真实 SLA", options: celB }, { text: "宜与队列深度双触发器并存", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 5.25, y: 1.34, w: 4.2, colW: [1.05, 1.45, 1.7],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.42
    });

    // 右下：节点弹性联动说明
    codeBlock(s, 5.25, 3.58, 4.2, 0.98, [
      "# 端到端弹性联动：",
      "# Pod 层: KEDA（队列/TTFT 驱动 0→8 副本）",
      "# 节点层: Karpenter / Cluster Autoscaler 拉 GPU 节点",
      "# 稳态层: PDB + terminationGracePeriodSeconds 保 SSE",
    ].join("\n"), 7.7);

    calloutBar(s, "关键权衡：开启 minReplicaCount: 0 可在夜间省下高昂 GPU 费用，但 cooldownPeriod 必须大于模型冷启动耗时。", 4.74);
    slideFooter(s, "第 24 章 · 云原生 AI 算力与异构调度（选修）");
  }
};
