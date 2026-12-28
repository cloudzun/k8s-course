// slide-25.js — 本章小结（同步原生 Sidecar、Pod 级 resources 与实验 02 13 个 Lab）
const { C, FONT, sectionTitle, numBadge, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 27, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "本章小结", C.bgLight);
    const items = [
      "Pod = 最小调度单元：共享网络 / 存储 / 生命周期；Sidecar / 适配器 / 大使三种协作模式",
      "容器配置：拉取策略默认由 tag 决定；command / args 覆盖 ENTRYPOINT / CMD；文件配置走 ConfigMap",
      "Init 与原生 Sidecar：普通 Init“做完就撤”；原生 Sidecar（restartPolicy: Always，GA）“先起、后死、全程护航”",
      "探针三兄弟：startup 慢启动保护 / readiness 摘 EndpointSlice（不重启）/ liveness 重启自愈",
      "优雅终止：异步摘流竞态下用 preStop sleep 等规则收敛 → SIGTERM 排空 → 宽限期 / SIGKILL → 逆序停 Sidecar",
      "资源模型：requests 管调度、limits 管运行；CPU 可压缩（节流），内存不可压缩（OOM Exit 137）",
      "Pod 级 resources（v1.38 GA）：声明共享资源池，免除为原生 Sidecar 切碎 limits 的烦恼",
      "配套实验 02 共 13 个 Lab（含 Lab 13 原生 Sidecar），完整覆盖本章机制",
    ];
    items.forEach((t, i) => {
      const y = 1.12 + i * 0.44;
      numBadge(s, 0.7, y + 0.01, i + 1);
      s.addText(t, {
        x: 1.35, y, w: 8.1, h: 0.42,
        fontSize: 11, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "衔接：第 5 章进入“管 Pod 的人”——Deployment / StatefulSet / DaemonSet / Job 与 Gateway API 灰度发布。", 4.78);
  }
};
