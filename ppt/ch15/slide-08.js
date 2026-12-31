// slide-08.js — 内核防线请求拦截全景（calloutBar #1）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 8, title: "内核防线请求拦截全景" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Linux 内核防线请求拦截全景", C.bgWhite, "核心架构图");

    // 主链路（横向 5 节点）
    archBox(s, 0.55, 1.5, 1.52, 1.2, "容器进程发起", "如 open /etc/shadow\n或 mkdir / chmod", "amber");
    arrowRight(s, 2.11, 1.99, 0.28, "syscall", C.primary);
    archBox(s, 2.43, 1.5, 1.62, 1.2, "① Seccomp-BPF", "系统调用入口过滤\nALLOW / LOG / ERRNO", "blue");
    arrowRight(s, 4.09, 1.99, 0.28, "放行", C.secondary);
    archBox(s, 4.41, 1.5, 1.55, 1.2, "② DAC & Caps", "属主/权限位检查\nLinux Capabilities", "slate");
    arrowRight(s, 6.0, 1.99, 0.28, "通过", C.primary);
    archBox(s, 6.32, 1.5, 1.6, 1.2, "③ AppArmor LSM", "路径 / 网络 / 能力\nEnforce / Complain", "cyan");
    arrowRight(s, 7.96, 1.99, 0.28, "允许", C.accent);
    archBox(s, 8.28, 1.5, 1.18, 1.2, "Linux 内核", "执行目标\n系统操作", "green");

    // 拒绝与审计分支
    arrowDown(s, 3.13, 2.74, 0.42, "", C.danger);
    archBox(s, 2.18, 3.22, 2.12, 1.05, "拦截 / 审计（Seccomp）", "ERRNO 返回 EPERM\nKILL 发送 SIGSYS (159)\nLOG 放行并写内核日志", "red");

    arrowDown(s, 5.08, 2.74, 0.42, "", C.danger);
    archBox(s, 4.44, 3.22, 1.5, 1.05, "越权拒绝", "返回 EACCES\n或 EPERM", "red");

    arrowDown(s, 7.01, 2.74, 0.42, "", C.danger);
    archBox(s, 6.1, 3.22, 2.18, 1.05, "拦截 / 采集（AppArmor）", "Enforce → Permission denied\n写 apparmor=\"DENIED\"\nComplain → 放行记 ALLOWED", "red");

    // 左上角说明小字
    s.addText("执行顺序：容器进程 → Seccomp（入口 syscall 过滤） → DAC / Capabilities → AppArmor（LSM 路径钩子） → 内核", {
      x: 0.55, y: 1.08, w: 8.9, h: 0.28,
      fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });

    // 金句条 calloutBar #1
    calloutBar(s, "纵深拦截价值：三道闸门串联生效，任一层拒绝即终止操作；哪怕单一策略遗漏，也不会让攻击直达内核关键路径。", 4.8);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
