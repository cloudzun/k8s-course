// slide-21.js — 本章小结
const { C, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 21, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "本章小结", C.bgLight, "v3.0 总结");
    const items = [
      "指标链路：kubelet（cAdvisor）→ metrics-server → metrics API → kubectl top / HPA（实时，不存历史）",
      "HPA v2：15s 控制循环，ceil(当前 × 利用率比)；分母是 requests；默认缩容稳定窗口 5 分钟防抖动",
      "原地垂直扩缩（v1.35 GA）：resize 子资源在线改规格，免重启免换 IP；前提 cgroup v2、不改 QoS",
      "Pod-level 资源（v1.38 GA）：spec.resources 共享池消除 Sidecar 碎片；升级须查 Init limits 与旧门控",
      "五大弹性工具：HPA v2 / VPA（In-Place）/ KEDA（可缩 0）/ CA / Karpenter（按需选型）",
      "三层资源防线：requests/limits → LimitRange（单对象）→ ResourceQuota（命名空间总量，准入拦截）",
    ];
    items.forEach((g, i) => {
      const y = 1.18 + i * 0.58;
      numBadge(s, 0.7, y + 0.04, i + 1, (i === 2 || i === 3) ? C.accent : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.5,
        fontSize: 11.8, fontFace: "Microsoft YaHei",
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    s.addText("衔接：第 8 章《配置管理：ConfigMap 与 Secret》——..data 原子软链热更新、subPath 避坑与 ESO / CSI 外部密钥管理。", {
      x: 0.6, y: 4.92, w: 8.8, h: 0.36,
      fontSize: 10.8, fontFace: "Microsoft YaHei", color: C.textMid, valign: "middle", margin: 0
    });
    slideFooter(s, "第 7 章 自动扩缩与资源治理 · Kubernetes v1.38");
  }
};
