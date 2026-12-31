// slide-10.js — Seccomp 系统调用过滤与 Localhost 自定义 Profile
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 10, title: "Seccomp 系统调用过滤" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Seccomp 系统调用过滤与 Localhost 策略", C.bgWhite, "v1.25+ GA");

    // 左侧：JSON Profile + Pod YAML
    codeBlock(s, 0.55, 1.1, 4.5, 2.08,
`// /var/lib/kubelet/seccomp/profiles/violation.json
{
  "defaultAction": "SCMP_ACT_ALLOW",
  "architectures": ["SCMP_ARCH_X86_64", "SCMP_ARCH_AARCH64"],
  "syscalls": [
    {
      "names": ["mkdir", "mkdirat", "chmod", "fchmod", "fchmodat"],
      "action": "SCMP_ACT_ERRNO"
    }
  ]
}`, 8.1);

    codeBlock(s, 0.55, 3.3, 4.5, 1.34,
`# localhostProfile 必须相对 /var/lib/kubelet/seccomp/
securityContext:
  seccompProfile:
    type: Localhost          # 或 RuntimeDefault / Unconfined
    localhostProfile: profiles/violation.json`, 8.6);

    // 右侧：动作表 + 对比选型
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.4 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.7, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.7, color: C.textDark, valign: "middle" };
    const mkM = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 8.1, color: C.primaryDark, bold: true, valign: "middle" });

    s.addTable([
      [{ text: "Action 动作", options: hdr }, { text: "内核行为与典型用途", options: hdr }],
      [{ text: "SCMP_ACT_ALLOW", options: mkM(0) }, { text: "允许执行（白名单放行业务必需 syscall）", options: celA }],
      [{ text: "SCMP_ACT_LOG", options: mkM(1) }, { text: "放行但写审计日志（灰度采集调用画像）", options: celB }],
      [{ text: "SCMP_ACT_ERRNO", options: mkM(0) }, { text: "拦截并返回 EPERM，推荐用于生产阻断", options: celA }],
      [{ text: "SCMP_ACT_KILL", options: mkM(1) }, { text: "发 SIGSYS 立即杀死违规进程（exit 159）", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 5.24, y: 1.1, w: 4.21, colW: [1.62, 2.59],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.4,
    });

    s.addTable([
      [{ text: "维度", options: hdr }, { text: "AppArmor", options: hdr }, { text: "Seccomp", options: hdr }],
      [{ text: "拦截粒度", options: celA }, { text: "路径 / 网络 / Caps", options: celA }, { text: "系统调用号（BPF）", options: celB }],
      [{ text: "部署方式", options: celB }, { text: "apparmor_parser 加载", options: celB }, { text: "放 JSON 到固定目录", options: celA }],
      [{ text: "发行版", options: celA }, { text: "Ubuntu/Debian 默认", options: celA }, { text: "Linux 内核通用", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 5.24, y: 3.16, w: 4.21, colW: [0.95, 1.63, 1.63],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.37,
    });

    warnBar(s, "互补非二选一：mkdir/chmod 在现代 libc 常调 mkdirat/fchmodat 需成组拦截；生产推荐 Seccomp + AppArmor 叠加启用。", 4.8);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
