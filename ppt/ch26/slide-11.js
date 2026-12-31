// slide-11.js — 速写卡 5 & 6：AppArmor、Seccomp、gVisor 与 Pod-to-Pod 加密
"use strict";
const { C, FONT, sectionTitle, codeBlock, pillTag, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 11, title: "速写卡：AppArmor、Seccomp 与加密" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "攻防速写卡：内核加固、沙箱与加密", C.bgWhite, "速写卡 5 & 6");

    pillTag(s, 0.55, 1.06, 2.75, "卡 5 · AppArmor (GA) + Seccomp", C.bgBlue, C.primary);
    codeBlock(s, 0.55, 1.44, 4.35, 3.28, [
      "# 在目标 Worker 节点加载并确认 enforce",
      "apparmor_parser -q /etc/apparmor.d/k8s-deny-write",
      "aa-status | grep k8s-deny-write",
      "ls -la /var/lib/kubelet/seccomp/profiles/audit.json",
      "",
      "# K8s v1.30+ 原生 GA 字段（非旧版注解！）",
      "spec:",
      "  securityContext:",
      "    seccompProfile:",
      "      type: Localhost",
      "      localhostProfile: profiles/audit.json",
      "  containers:",
      "  - name: app",
      "    securityContext:",
      "      appArmorProfile:",
      "        type: Localhost",
      "        localhostProfile: k8s-deny-write",
    ].join("\n"), 8.1);

    pillTag(s, 5.1, 1.06, 2.75, "卡 6 · gVisor 与 Pod-to-Pod 加密", C.bgAccent, C.accent);
    codeBlock(s, 5.1, 1.44, 4.35, 1.78, [
      "apiVersion: node.k8s.io/v1",
      "kind: RuntimeClass",
      "metadata: { name: gvisor }",
      "handler: runsc  # 对齐 containerd config.toml",
      "# Pod 中加 spec.runtimeClassName: gvisor",
      "# 验证：kubectl exec <pod> -- dmesg (Starting gVisor)",
    ].join("\n"), 8.1);

    const hdr = { bold: true, color: C.textLight, fill: { color: C.accent }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 8.6 };
    const mkCol = (i, b) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.0, color: b ? C.primaryDark : C.textDark, bold: !!b, valign: "middle" });
    s.addTable([
      [{ text: "加密路线", options: hdr }, { text: "层级", options: hdr }, { text: "核心配置 / 验证", options: hdr }],
      [{ text: "Istio mTLS", options: mkCol(0, true) }, { text: "L7", options: mkCol(0) }, { text: "PeerAuthentication STRICT + 注入重启", options: mkCol(0) }],
      [{ text: "Cilium 透明", options: mkCol(1, true) }, { text: "L3/L4", options: mkCol(1) }, { text: "wireguard · cilium status / hubble", options: mkCol(1) }],
      [{ text: "Calico WG", options: mkCol(2, true) }, { text: "L3/L4", options: mkCol(2) }, { text: "felixconfiguration wireguardEnabled", options: mkCol(2) }],
    ], {
      fontFace: FONT.SANS, x: 5.1, y: 3.36, w: 4.35, colW: [1.15, 0.72, 2.48],
      border: { type: "solid", pt: 0.4, color: C.border }, rowH: 0.34,
    });

    s.addText("细节提醒：Seccomp localhostProfile 路径相对 /var/lib/kubelet/seccomp/；AppArmor 名称须与文件内定义完全一致。", {
      x: 0.55, y: 4.88, w: 8.9, h: 0.34, fontSize: 9.8, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
