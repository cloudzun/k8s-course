// slide-14.js — 真实生产排障微案例
const { C, FONT, sectionTitle, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "cases", index: 14, title: "真实生产排障微案例" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "真实生产排障微案例", C.bgLight, "排障实战");

    // 案例 1
    card(s, 0.55, 1.12, 4.3, 3.5, C.danger);
    s.addText("案例一：AppArmor / Seccomp 误杀系统调用", {
      x: 0.74, y: 1.24, w: 3.96, h: 0.34,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.danger, valign: "middle", margin: 0,
    });
    s.addText(
      "现象：绑定自定义 Localhost Seccomp 与 k8s-deny-write 后，Pod 陷入 CrashLoopBackOff，报 Operation not permitted 或 exit code 159。\n\n" +
      "证据链：\n" +
      "• exit code 159 (128+31=SIGSYS) 锁定 SCMP_ACT_KILL；\n" +
      "• AppArmor 查 dmesg -T | grep apparmor=\"DENIED\"；\n" +
      "• Seccomp 查 journalctl -k | grep seccomp，用 scmp_sys_resolver 反查 syscall 编号（如漏放 fchmodat/futex）。\n\n" +
      "根因与修复：跳过学习阶段直接全量拒绝。改为“先 complain / SCMP_ACT_LOG 采集压测 → 再切 enforce / SCMP_ACT_ERRNO”，并为 /tmp 挂 emptyDir。",
      {
        x: 0.74, y: 1.66, w: 3.94, h: 2.84,
        fontSize: 9.6, fontFace: FONT.SANS, color: C.textBody,
        valign: "top", margin: 0, lineSpacingMultiple: 1.22,
      }
    );

    // 案例 2
    card(s, 5.15, 1.12, 4.3, 3.5, C.accentWarm);
    s.addText("案例二：RuntimeClass 未注册致创建失败", {
      x: 5.34, y: 1.24, w: 3.96, h: 0.34,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.gold, valign: "middle", margin: 0,
    });
    s.addText(
      "现象：Pod 指定 runtimeClassName: gvisor 后卡在 CreateContainerError，事件报 no runtime for \"runsc\" is configured。\n\n" +
      "证据链：\n" +
      "• kubectl get runtimeclass gvisor -o yaml 发现缺失 scheduling.nodeSelector，Pod 落到了未装 gVisor 的 node3；\n" +
      "• 在已装节点核查 which runsc 与 config.toml 顶部 version 行——误把旧版 grpc.v1.cri 抄进了 containerd 2.x (version = 3)。\n\n" +
      "根因与修复：统一打标 sandbox=gvisor 并在 RuntimeClass 强制声明 nodeSelector；每次修改后用 containerd config dump | grep -A5 runsc 确认生效。",
      {
        x: 5.34, y: 1.66, w: 3.94, h: 2.84,
        fontSize: 9.6, fontFace: FONT.SANS, color: C.textBody,
        valign: "top", margin: 0, lineSpacingMultiple: 1.22,
      }
    );

    warnBar(s, "排障共性：内核与沙箱异常切忌只看 kubectl logs，必须下沉节点查阅 dmesg、journalctl -k 与 containerd config dump。", 4.8);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
