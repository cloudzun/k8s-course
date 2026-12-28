// slide-04.js — 指标链路：扩缩容的数据基础（archBox + 矢量箭头重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 4, title: "指标链路" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "指标链路：扩缩容的数据基础", C.bgLight, "数据平面");
    s.addText("requests/limits 是静态声明；“实际用了多少”需要实时动态数据——这就是 metrics-server 的角色。", {
      x: 0.6, y: 1.06, w: 8.8, h: 0.36,
      fontSize: 11.8, fontFace: FONT.SANS, color: C.textDark, margin: 0
    });

    // 链路图：archBox + arrowRight
    archBox(s, 0.55, 1.62, 1.98, 1.2, "① 节点容器运行时", "kubelet（cAdvisor）\n采集 CPU / 内存实时值", "slate");
    arrowRight(s, 2.58, 2.11, 0.34, "拉取", C.primary);
    archBox(s, 2.97, 1.62, 1.98, 1.2, "② metrics-server", "聚合各节点指标\n轻量内存存储（无历史）", "green");
    arrowRight(s, 5.0, 2.11, 0.34, "注册", C.accent);
    archBox(s, 5.39, 1.62, 2.02, 1.2, "③ metrics.k8s.io", "API Server 聚合层\n对外暴露标准 REST 接口", "amber");
    arrowRight(s, 7.46, 2.11, 0.34, "消费", C.accentWarm);
    archBox(s, 7.85, 1.62, 1.6, 1.2, "④ 消费方", "kubectl top（人看）\nHPA v2（自动扩缩）", "blue");

    // 下方说明卡片
    card(s, 0.6, 3.12, 4.3, 1.42, C.primary);
    s.addText("谁提供“用量数据”？", {
      x: 0.86, y: 3.24, w: 3.85, h: 0.32,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.primary, margin: 0
    });
    s.addText("metrics-server（kube-system 中的轻量 Deployment，实验 05 Lab 1 安装）：定期从所有节点 kubelet（cAdvisor）抓取资源用量并聚合，通过 APIService 注册至 kube-apiserver。", {
      x: 0.86, y: 3.60, w: 3.85, h: 0.84,
      fontSize: 10.8, fontFace: FONT.SANS, color: C.textDark, lineSpacingMultiple: 1.28, valign: "top", margin: 0
    });

    card(s, 5.1, 3.12, 4.3, 1.42, C.accent);
    s.addText("关键边界：仅实时、不存历史", {
      x: 5.36, y: 3.24, w: 3.85, h: 0.32,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0
    });
    s.addText("metrics-server 只服务于实时扩缩容与 kubectl top；历史曲线、SLO 告警与自定义业务指标需要接入 Prometheus + Prometheus Adapter / KEDA（见第 15 章可观测性）。", {
      x: 5.36, y: 3.60, w: 3.85, h: 0.84,
      fontSize: 10.8, fontFace: FONT.SANS, color: C.textDark, lineSpacingMultiple: 1.28, valign: "top", margin: 0
    });

    calloutBar(s, "排障铁律：没有 metrics-server，kubectl top 报错、HPA 显示 <unknown> 无法决策——实验 05 Lab 1 是全部 HPA 演练的前提。", 4.74);
    slideFooter(s, "第 7 章 自动扩缩与资源治理 · Kubernetes v1.38");
  }
};
