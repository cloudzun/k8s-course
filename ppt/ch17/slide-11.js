// slide-11.js — 节点级取证工具箱
"use strict";
const { C, FONT, sectionTitle, archBox, arrowRight, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 11, title: "节点级取证工具箱" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "节点级取证工具箱（Pod 到内核现场）", C.bgLight, "由外向内");

    // 顶部五步工具链条
    const chain = [
      { t: "1. crictl", th: "blue" },
      { t: "2. /proc/<pid>", th: "green" },
      { t: "3. lsof -nP", th: "cyan" },
      { t: "4. ss -tupn", th: "amber" },
      { t: "5. strace -p", th: "red" },
    ];
    chain.forEach((c, i) => {
      const x = 0.55 + i * 1.82;
      archBox(s, x, 1.08, 1.56, 0.44, c.t, "", c.th);
      if (i < 4) arrowRight(s, x + 1.6, 1.2, 0.18, "", C.secondary);
    });

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.8 };
    const mkCol0 = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.2, color: C.primaryDark, bold: true, valign: "middle" });
    const mkCmd = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 8.2, color: C.textDark, valign: "middle" });
    const mkFocus = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9, color: C.textBody, valign: "middle" });

    s.addTable([
      [{ text: "取证目标", options: hdr }, { text: "推荐命令（containerd 2.4.x 节点）", options: hdr }, { text: "重点关注输出", options: hdr }],
      [{ text: "Pod → 容器 ID", options: mkCol0(0) }, { text: "crictl ps --name <name> / --pod <id>", options: mkCmd(0) }, { text: "容器短 ID、镜像与运行状态", options: mkFocus(0) }],
      [{ text: "容器 → 宿主机 PID", options: mkCol0(1) }, { text: "crictl inspect <cid> | jq '.info.pid'", options: mkCmd(1) }, { text: "宿主机命名空间真实 PID", options: mkFocus(1) }],
      [{ text: "真实参数与环境", options: mkCol0(2) }, { text: "tr '\\0' ' ' < /proc/<pid>/cmdline (environ)", options: mkCmd(2) }, { text: "伪装参数、LD_PRELOAD 注入", options: mkFocus(2) }],
      [{ text: "二进制是否被删", options: mkCol0(3) }, { text: "ls -l /proc/<pid>/exe", options: mkCmd(3) }, { text: "是否带 (deleted) 无文件标记", options: mkFocus(3) }],
      [{ text: "打开文件与套接字", options: mkCol0(4) }, { text: "lsof -nP -p <pid>", options: mkCmd(4) }, { text: "禁用 DNS 反查防隔离节点卡死", options: mkFocus(4) }],
      [{ text: "容器视角网络连接", options: mkCol0(5) }, { text: "nsenter -t <pid> -n ss -tupn", options: mkCmd(5) }, { text: "异常 ESTABLISHED / SYN-SENT", options: mkFocus(5) }],
      [{ text: "短时系统调用采样", options: mkCol0(6) }, { text: "strace -p <pid> -f -e trace=openat,connect -s 128", options: mkCmd(6) }, { text: "ptrace 开销较高，取证完立刻 Ctrl+C", options: mkFocus(6) }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.66, w: 8.9, colW: [1.55, 4.35, 3.0],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.41,
    });

    s.addText("常见陷阱：容器内的“PID 1”只是虚拟命名空间编号，绝不能直接拿它去宿主机查 /proc/1（那是 systemd！）；短命已退出进程需回到 Falco 与 Audit 日志追溯。", {
      x: 0.55, y: 4.92, w: 8.9, h: 0.34,
      fontSize: 9.4, fontFace: FONT.SANS, color: C.danger, bold: true, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 17 章 · 运行时威胁检测、审计溯源与应急取证");
  },
};
