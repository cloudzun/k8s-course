// slide-11.js — VPA 与 ClusterAutoscaler / Karpenter
const { C, FONT, sectionTitle, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "compare", index: 11, title: "VPA 与节点级扩缩" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "VPA 与节点级扩缩：另外两个维度", C.bgWhite, "多维弹性");

    // 左卡：VPA
    card(s, 0.6, 1.18, 4.3, 3.3, C.primary);
    s.addText("VPA（Vertical Pod Autoscaler）", {
      x: 0.86, y: 1.3, w: 3.85, h: 0.36,
      fontSize: 14, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0
    });
    const vpa = [
      "▸ 原理：依据历史资源水位自动校准 Pod 的 requests / limits（而非副本数）",
      "▸ 痛点：业务峰谷与内存变化大，人工维护 requests 极易拍脑袋",
      "▸ 传统方式：建议 → 改模板 → 驱逐重建 Pod 生效",
      "▸ 避坑：勿与 HPA 同时盯 CPU/内存——生产常用“VPA Off 模式出建议 + HPA 管副本”",
    ];
    vpa.forEach((b, i) => {
      s.addText(b, {
        x: 0.86, y: 1.76 + i * 0.50, w: 3.85, h: 0.46,
        fontSize: 10.6, fontFace: FONT.SANS, color: C.textDark, lineSpacingMultiple: 1.18, valign: "top", margin: 0
      });
    });
    s.addText("⭐ v1.35 GA：In-Place 原地垂直扩缩正式转正；v1.38 GA：Pod-level 共享资源池 + 原地扩缩！（见下两页）", {
      x: 0.86, y: 3.82, w: 3.85, h: 0.54,
      fontSize: 10, fontFace: FONT.SANS, bold: true, color: C.accentWarm, lineSpacingMultiple: 1.2, valign: "top", margin: 0
    });

    // 右卡：CA & Karpenter
    card(s, 5.1, 1.18, 4.3, 3.3, C.accent);
    s.addText("Cluster Autoscaler 与 Karpenter", {
      x: 5.36, y: 1.3, w: 3.85, h: 0.36,
      fontSize: 14, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    const ca = [
      "▸ 触发：Pod 挤满现有节点（过滤失败 Pending）→ 自动加节点；长期空闲 → 安全 drain 并回收",
      "▸ Cluster Autoscaler（CA）：调用云 API 扩缩预定义节点组（ASG / VMSS / MIG），分钟级生效",
      "▸ Karpenter（新一代）：跳过固定节点组，按 Pending Pod 约束直接拉起最匹配机型 + 碎片整理",
      "▸ 前提：需云上/虚拟化 API 集成——纯裸机集群无法自动加机器",
    ];
    ca.forEach((b, i) => {
      s.addText(b, {
        x: 5.36, y: 1.76 + i * 0.50, w: 3.85, h: 0.46,
        fontSize: 10.6, fontFace: FONT.SANS, color: C.textDark, lineSpacingMultiple: 1.18, valign: "top", margin: 0
      });
    });
    s.addText("排障线索：Pod 长期 Pending → 先 describe 看 Events，再查 CA / Karpenter 扩容日志", {
      x: 5.36, y: 3.82, w: 3.85, h: 0.54,
      fontSize: 10, fontFace: FONT.SANS, bold: true, color: C.secondary, lineSpacingMultiple: 1.2, valign: "top", margin: 0
    });

    calloutBar(s, "生产黄金组合：HPA / KEDA（应用层副本）+ CA / Karpenter（节点层算力）+ VPA Off（定期规格校准）。", 4.72);
    slideFooter(s, "第 7 章 自动扩缩与资源治理 · Kubernetes v1.38");
  }
};
