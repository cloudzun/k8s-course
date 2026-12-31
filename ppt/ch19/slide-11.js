// slide-11.js — kubectl logs 与 stdout 标准
const { C, FONT, sectionTitle, codeBlock, warnBar, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 11, title: "kubectl logs 与 stdout 标准" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "kubectl logs 的边界与 stdout 唯一标准", C.bgLight, "CKA 必考");
    codeBlock(s, 0.55, 1.15, 8.9, 1.25,
      "kubectl logs <pod> --tail=100 -f          # 实时跟踪当前容器最近 100 行日志\n" +
      "kubectl logs <pod> -c <container>         # 多容器 Pod 指定目标容器\n" +
      "kubectl logs <pod> --previous             # 崩溃前上一实例的日志（CrashLoop 核心！）\n" +
      "kubectl logs -l app=order-api --prefix    # 按标签聚合查看多副本日志",
      10
    );
    warnBar(s, "注意：容器重建后直接 kubectl logs 看不到崩溃现场！必须加 --previous；Pod 被删除后本地日志即消失。", 2.58);

    s.addText("为什么 Kubernetes 强制推荐 stdout / stderr？", {
      x: 0.55, y: 3.24, w: 8.9, h: 0.34,
      fontSize: 14, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addText(
      "• 标准链路：容器输出至 stdout/stderr → containerd 自动捕获与日志轮转 → 落盘宿主机 /var/log/containers/\n" +
      "• 运维减负：无需在镜像里自写 logrotate，kubelet 与集中采集 Agent 均可直接按统一路径读取\n" +
      "• 结构化加分：生产应用优先输出 JSON 日志（含 timestamp / level / trace_id），方便检索与联动追踪",
      {
        x: 0.55, y: 3.62, w: 8.9, h: 0.96,
        fontSize: 11.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.32, margin: 0
      }
    );

    calloutBar(s, "容器日志铁律：打日志 = 打 stdout/stderr（JSON 结构化 + 严禁打印密码/Token 等 Secret）。", 4.74);
    slideFooter(s, "第 15 章 · 可观测性：监控、日志与事件");
  }
};
