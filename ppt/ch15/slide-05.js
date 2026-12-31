// slide-05.js — 内核 sysctl 安全基线与避坑
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 5, title: "内核 sysctl 安全基线与避坑" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "内核 sysctl 安全基线与常见陷阱", C.bgLight, "99-k8s-hardening");

    codeBlock(s, 0.55, 1.12, 4.95, 3.52,
`# /etc/sysctl.d/99-k8s-hardening.conf
# 防内核信息泄露与注入
kernel.dmesg_restrict = 1
kernel.kptr_restrict = 2
kernel.yama.ptrace_scope = 1
kernel.unprivileged_bpf_disabled = 1

# 网络抗泛洪与防路由劫持
net.ipv4.tcp_syncookies = 1
net.ipv4.conf.all.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.default.accept_redirects = 0
net.ipv4.conf.all.accept_source_route = 0

# K8s 与 Calico 必须保留项
net.ipv4.ip_forward = 1
net.ipv4.conf.all.rp_filter = 2`, 9.2);

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.8 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.2, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.2, color: C.textDark, valign: "middle" };
    const mkP = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 8.6, color: C.primaryDark, bold: true, valign: "middle" });

    s.addTable([
      [{ text: "参数", options: hdr }, { text: "安全效果 / K8s 兼容提示", options: hdr }],
      [{ text: "kptr_restrict = 2", options: mkP(0) }, { text: "隐藏 /proc/kallsyms，增加 KASLR 绕过难度", options: celA }],
      [{ text: "dmesg_restrict = 1", options: mkP(1) }, { text: "禁止非特权用户读取内核启动与报错日志", options: celB }],
      [{ text: "ptrace_scope = 1", options: mkP(0) }, { text: "仅允父子进程调试，阻断同用户注入劫持", options: celA }],
      [{ text: "unprivileged_bpf_disabled", options: mkP(1) }, { text: "禁止非特权加载 eBPF，防探针篡改", options: celB }],
      [{ text: "ip_forward = 1", options: mkP(0) }, { text: "绝不可设 0，否则跨 Pod 转发瞬间中断", options: celA }],
      [{ text: "rp_filter = 2", options: mkP(1) }, { text: "宽松模式；Calico 下误设 1 会丢弃回包", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 5.68, y: 1.12, w: 3.77, colW: [1.72, 2.05],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.44,
    });

    s.addText("执行顺序提示：变更前核对 kubelet protectKernelDefaults: true 所校验的 vm.* 与 kernel.* 默认参数，单台 Worker cordon 后灰度生效。", {
      x: 5.68, y: 4.24, w: 3.77, h: 0.42,
      fontSize: 8.9, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0, lineSpacingMultiple: 1.18,
    });

    warnBar(s, "生产避坑：切勿照搬传统单机基线将 ip_forward 改为 0 或 rp_filter 改为 1，在叠加网络下会直接触发全网断流。", 4.8);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
