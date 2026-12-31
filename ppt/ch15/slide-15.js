// slide-15.js — 本章小结与实验演练指引
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 15, title: "本章小结与实验指引" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结与实验 15 演练指引", C.bgWhite, "Lab 1–5");

    const items = [
      "底座减面：停无关服务、清 gcc/nc、收紧 sudoers 与 SSH 公钥登录、按 K8s 兼容基线调 sysctl",
      "网络收敛：ss -tulnp 审计监听端口，配合角色端口表与 ufw 先放 SSH/CNI 再启用",
      "内核双闸门：AppArmor（v1.30+ 原生 GA）管路径 + Seccomp 管 syscall，二者叠加互补",
      "强隔离沙箱：无 KVM 选 gVisor (runsc)，有 KVM 且重兼容选 Kata，RuntimeClass 绑 nodeSelector",
      "东西向加密：WireGuard 低开销加密跨节点；Istio STRICT 实现全程 mTLS + SPIFFE 身份",
    ];
    items.forEach((g, i) => {
      const y = 1.18 + i * 0.7;
      numBadge(s, 0.58, y + 0.06, i + 1, i < 2 ? C.primary : i < 4 ? C.cyan : C.accent);
      s.addText(g, {
        x: 1.12, y, w: 3.7, h: 0.56,
        fontSize: 10.2, fontFace: FONT.SANS, color: C.textDark,
        valign: "middle", margin: 0, lineSpacingMultiple: 1.18,
      });
    });

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.6, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.6, color: C.textDark, valign: "middle" };
    const mkL = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "实验", options: hdr }, { text: "级别", options: hdr }, { text: "核心验证动作", options: hdr }],
      [{ text: "Lab 1", options: mkL(0) }, { text: "必做", options: celA }, { text: "OS 减面、SSH 审计、ss -tulnp 与 ufw 规划", options: celA }],
      [{ text: "Lab 2", options: mkL(1) }, { text: "必做", options: celB }, { text: "加载 k8s-deny-write 并原生字段绑定 Pod", options: celB }],
      [{ text: "Lab 3", options: mkL(0) }, { text: "必做", options: celA }, { text: "Seccomp audit/violation JSON 审计与拦截", options: celA }],
      [{ text: "Lab 4", options: mkL(1) }, { text: "必做", options: celB }, { text: "containerd 2.x 部署 runsc 与 RuntimeClass", options: celB }],
      [{ text: "Lab 5", options: mkL(0) }, { text: "推荐", options: celA }, { text: "Calico WireGuard + Istio STRICT mTLS", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 5.02, y: 1.18, w: 4.43, colW: [0.72, 0.65, 3.06],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.52,
    });

    s.addText("衔接下一章：第 16 章《容器与软件供应链安全》将防线左移到构建、SBOM、漏洞扫描与签名验签阶段。", {
      x: 0.55, y: 4.82, w: 8.9, h: 0.36,
      fontSize: 10.6, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
