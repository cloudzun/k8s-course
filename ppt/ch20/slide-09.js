// slide-09.js — CrashLoopBackOff 退出码全解与诊断流
const { C, FONT, sectionTitle, archBox, arrowRight, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 9, title: "CrashLoopBackOff 与退出码全解" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "CrashLoopBackOff：诊断流与容器退出码全解", C.bgWhite, "退出码必背");

    // 顶部迷你诊断流
    archBox(s, 0.55, 1.06, 2.05, 0.66, "① logs --previous", "查崩溃前一刻堆栈", "blue");
    arrowRight(s, 2.66, 1.28, 0.3, "", C.primary);
    archBox(s, 3.02, 1.06, 2.15, 0.66, "② describe pod", "看 Last State 退出码", "cyan");
    arrowRight(s, 5.23, 1.28, 0.3, "", C.primary);
    archBox(s, 5.59, 1.06, 1.9, 0.66, "③ 查 command/args", "核对注入与路径", "amber");
    arrowRight(s, 7.55, 1.28, 0.3, "", C.accent);
    archBox(s, 7.91, 1.06, 1.54, 0.66, "④ 定向修复", "切勿盲目重启", "green");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.4, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.4, color: C.textDark, valign: "middle" };
    const mkC = (i, hot) => ({ fill: { color: hot ? C.bgDanger : (i % 2 ? C.bgWhite : C.bgCard) }, fontFace: FONT.MONO, fontSize: 10, color: hot ? C.danger : C.primaryDark, bold: true, align: "center", valign: "middle" });
    const rows = [
      [{ text: "Exit Code", options: hdr }, { text: "信号 / 含义", options: hdr }, { text: "高频根因", options: hdr }, { text: "第一排查动作", options: hdr }],
      [{ text: "0", options: mkC(0) }, { text: "正常退出", options: celA }, { text: "一次性任务误配 Always 重启策略", options: celA }, { text: "改用 Job / CronJob", options: celA }],
      [{ text: "1", options: mkC(1) }, { text: "通用应用错误", options: celB }, { text: "配置错、连不上 DB、端口被占", options: celB }, { text: "logs --previous 看堆栈", options: celB }],
      [{ text: "2", options: mkC(0) }, { text: "Shell 语法错", options: celA }, { text: "启动脚本或命令参数拼写错误", options: celA }, { text: "检查 command / args", options: celA }],
      [{ text: "126", options: mkC(1) }, { text: "权限不足不可执行", options: celB }, { text: "入口脚本缺 +x 或 CRLF 换行", options: celB }, { text: "chmod +x / 转 LF", options: celB }],
      [{ text: "127", options: mkC(0, true) }, { text: "命令不存在", options: celA }, { text: "busybox/alpine 无 bash 或路径错", options: celA }, { text: "改用 /bin/sh 或核对镜像", options: celA }],
      [{ text: "137", options: mkC(1, true) }, { text: "SIGKILL 强杀", options: celB }, { text: "OOMKilled 超内存 limit（最常见）", options: celB }, { text: "describe 看 OOM，调 limit", options: celB }],
      [{ text: "139", options: mkC(0) }, { text: "SIGSEGV 段错误", options: celA }, { text: "内存越界或 CPU 架构不兼容", options: celA }, { text: "核对镜像架构与动态库", options: celA }],
      [{ text: "143", options: mkC(1, true) }, { text: "SIGTERM 优雅终止", options: celB }, { text: "滚动更新 / liveness 探针失败重启", options: celB }, { text: "对照 Events 查 Unhealthy", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.88, w: 8.9, colW: [1.05, 1.8, 3.35, 2.7],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.31,
    });

    calloutBar(s, "记忆规律：128 + 信号编号 = 终止退出码（137 = 128+9 SIGKILL；139 = 128+11 SIGSEGV；143 = 128+15 SIGTERM）。", 4.78);
    slideFooter(s, "第 16 章 · 故障排查与可靠性");
  }
};
