// slide-05.js — Falco modern eBPF 架构全景
"use strict";
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, arrowDown, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 5, title: "Falco modern eBPF 架构全景" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Falco modern eBPF 架构全景", C.bgLight, "CO-RE 探针");

    // 顶层：用户态业务 Pod + 内核态容器框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.08, w: 8.9, h: 1.72,
      rectRadius: 0.08, fill: { color: "FEF2F2" }, line: { color: C.danger, width: 1.2 },
    });
    s.addText("Linux 内核态（Ubuntu 24.04 / Kernel 5.8+，6.8 原生支持）", {
      x: 0.72, y: 1.14, w: 6.2, h: 0.25,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: "991B1B", margin: 0,
    });
    archBox(s, 0.78, 1.48, 2.0, 1.08, "业务 / 异常进程", "execve / openat\nconnect 系统调用", "amber");
    arrowRight(s, 2.86, 1.91, 0.36, "触发", C.danger);
    archBox(s, 3.3, 1.48, 1.8, 1.08, "Syscall Tracepoints", "系统调用入口\n无法被用户态绕过", "red");
    arrowRight(s, 5.18, 1.91, 0.36, "只读挂载", C.danger);
    archBox(s, 5.62, 1.48, 1.8, 1.08, "modern_ebpf 探针", "CO-RE 内置二进制\n免内核模块与头文件", "red");
    arrowRight(s, 7.5, 1.91, 0.36, "写入", C.danger);
    archBox(s, 7.94, 1.48, 1.32, 1.08, "Ring Buffer", "低开销\n共享内存", "slate");

    arrowDown(s, 8.49, 2.84, 0.26, "", C.primary);
    s.addText("批量拉取至用户态", {
      x: 7.12, y: 2.84, w: 1.3, h: 0.26,
      fontSize: 9, fontFace: FONT.SANS, bold: true,
      color: C.primary, align: "right", valign: "middle", margin: 0,
    });

    // 下层：用户态 Falco DaemonSet
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 3.16, w: 8.9, h: 1.56,
      rectRadius: 0.08, fill: { color: "EFF6FF" }, line: { color: C.primary, width: 1.2 },
    });
    s.addText("用户态 Falco DaemonSet（观测而非拦截 · 规则计算全在用户态）", {
      x: 0.72, y: 3.22, w: 6.4, h: 0.25,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    archBox(s, 0.78, 3.55, 1.95, 1.0, "containerd / K8s API", "补齐 k8s.ns.name\n与 k8s.pod.name", "cyan");
    arrowRight(s, 2.81, 3.94, 0.34, "元数据", C.cyan);
    archBox(s, 3.23, 3.55, 1.9, 1.0, "libscap / libsinsp", "解析 syscall 事件\n关联容器上下文", "blue");
    arrowRight(s, 5.21, 3.94, 0.34, "匹配", C.primary);
    archBox(s, 5.63, 3.55, 1.75, 1.0, "规则匹配引擎", "default + local\nYAML 规则集", "blue");
    arrowRight(s, 7.46, 3.94, 0.34, "告警", C.accent);
    archBox(s, 7.88, 3.55, 1.38, 1.0, "多路输出", "stdout / file\nHTTP / Sidekick", "green");

    // 底部结论说明
    s.addText("Falco 0.44 重要变更：传统遗留 ebpf 探针、gVisor 引擎与 gRPC 服务已移除；modern_ebpf 免 falco-driver-loader init 容器开箱即用。经 Falcosidekick 可转发至 Slack、Loki、SIEM 与异步隔离响应。", {
      x: 0.6, y: 4.82, w: 8.8, h: 0.44,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0, lineSpacingMultiple: 1.25,
    });
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
