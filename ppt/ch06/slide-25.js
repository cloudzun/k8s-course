// slide-24.js — 本章小结
const { C, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 25, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "本章小结", C.bgWhite, "v3.0 总结");
    const items = [
      "调度本质：Pending → 两阶段（过滤硬条件 + 打分选最优）→ 写 nodeName → kubelet Watch 拉起",
      "节点选择：nodeSelector（等值）→ nodeAffinity（表达式 + 软硬约束）；nodeName 仅调试",
      "Pod 亲和与拓扑分布：podAntiAffinity 强互斥；topologySpreadConstraints（maxSkew）跨区均匀打散",
      "污点 / 容忍：节点主动排斥（NoSchedule / NoExecute + tolerationSeconds）；内置污点保护控制面",
      "维护三步曲与 PDB：cordon → drain → uncordon；PDB 保护主动驱逐（ALLOWED = 可用 − minAvailable）",
      "DRA 硬件调度（v1.38 GA 增强）：DeviceClass / ResourceSlice / ResourceClaim + CEL；分区/共享/绑定条件",
      "生产三层设计：副本数（第 5 章）+ 落点约束/DRA（本章）+ 运行期保护（PDB / 探针）",
    ];
    items.forEach((g, i) => {
      const y = 1.15 + i * 0.53;
      numBadge(s, 0.7, y + 0.03, i + 1, i === 5 ? C.accent : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.46,
        fontSize: 11.5, fontFace: "Microsoft YaHei",
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.08
      });
    });
    s.addText("衔接：第 7 章《自动扩缩与资源治理》——HPA v2、In-Place 原地垂直扩缩（v1.35 GA）、Pod-level resources（v1.38 GA）与三层资源防线", {
      x: 0.6, y: 4.96, w: 8.8, h: 0.36,
      fontSize: 10.5, fontFace: "Microsoft YaHei", color: C.textMid, valign: "middle", margin: 0
    });
    slideFooter(s, "第 6 章 调度与 Pod 放置 · Kubernetes v1.38");
  }
};
