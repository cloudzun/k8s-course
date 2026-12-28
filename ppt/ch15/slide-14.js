// slide-14.js — 事件（Events）与审计日志（Audit Logs）
const { C, FONT, sectionTitle, codeBlock, warnBar, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 14, title: "事件与审计日志边界" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "事件（Events）与审计日志（Audit Logs）", C.bgLight, "排障第一手");
    s.addText("事件（Events）：对象状态变化的短期流水账", {
      x: 0.55, y: 1.08, w: 8.9, h: 0.28,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.55, 1.4, 8.9, 0.86,
      "kubectl get events -A --sort-by=.lastTimestamp    # 全集群按时间顺序查看最新事件\n" +
      "kubectl get events -n prod --field-selector type=Warning  # 只看异常告警事件\n" +
      "kubectl describe pod <pod>                        # 单对象详情底部的 Events 段",
      9.6
    );
    s.addText("高频关键事件：Scheduled（已调度） · Pulled（拉镜完成） · FailedScheduling（调度失败） · Unhealthy（探针失败） · Killing / BackOff", {
      x: 0.55, y: 2.34, w: 8.9, h: 0.34,
      fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });
    warnBar(s, "注意：Event 默认约 1 小时后自动回收——出故障要“趁热看”，生产可借助 Event Exporter 持久化。", 2.74);

    s.addText("审计日志（Audit Logs）：API Server 请求全记录", {
      x: 0.55, y: 3.36, w: 8.9, h: 0.28,
      fontSize: 13, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.55, 3.68, 8.9, 0.54,
      "kubectl delete secret db-pass  →  Audit: user=ops-alice verb=delete resource=secrets/db-pass code=200",
      9.6
    );
    s.addText("• 默认不开启，需在 kube-apiserver 配置 AuditPolicy（None / Metadata / Request / RequestResponse）\n• 核心用途：安全溯源（谁删了生产 Secret？）、等保合规、事后取证", {
      x: 0.55, y: 4.28, w: 8.9, h: 0.42,
      fontSize: 10.4, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.2, margin: 0
    });
    calloutBar(s, "一句话区分：Events = “集群对象发生了什么”；Audit = “谁在何时对 API Server 做了什么操作”。", 4.76);
    slideFooter(s, "第 15 章 · 可观测性：监控、日志与事件");
  }
};
