// slide-08.js — 速写卡 1：kube-bench 与 CIS 合规修复
"use strict";
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 8, title: "速写卡：kube-bench 与 CIS 修复" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "攻防速写卡：CIS 扫描与核心组件修复", C.bgLight, "速写卡 1");

    codeBlock(s, 0.55, 1.08, 8.9, 1.98, [
      "# ① 铁律：静态 Pod 清单与 kubelet 配置永远先备份到 /tmp（切勿留在 manifests/ 目录！）",
      "cp /etc/kubernetes/manifests/kube-apiserver.yaml /tmp/kube-apiserver.yaml.bak",
      "cp /etc/kubernetes/manifests/etcd.yaml /tmp/etcd.yaml.bak",
      "cp /var/lib/kubelet/config.yaml /tmp/kubelet-config.yaml.bak",
      "",
      "# ② 按角色运行 kube-bench 扫描 FAIL 项，修复 kubelet 后务必重启服务！",
      "kube-bench run --targets master --check 1.2.1,1.2.5,1.2.6,1.2.16",
      "kube-bench run --targets etcd && kube-bench run --targets node --check 4.2.1,4.2.2",
      "systemctl daemon-reload && systemctl restart kubelet && systemctl status kubelet --no-pager",
    ].join("\n"), 8.6);

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.8 };
    const mkKey = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 9.2, color: C.primaryDark, bold: true, valign: "middle", align: "center" });
    const mkVal = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 8.6, color: C.textDark, valign: "middle" });

    s.addTable([
      [{ text: "组件", options: hdr }, { text: "考场高频 FAIL 修复参数", options: hdr }],
      [{ text: "kube-apiserver", options: mkKey(0) }, { text: "--anonymous-auth=false · --authorization-mode=Node,RBAC · --enable-admission-plugins=NodeRestriction · --profiling=false · --kubelet-certificate-authority=/etc/kubernetes/pki/ca.crt", options: mkVal(0) }],
      [{ text: "etcd", options: mkKey(1) }, { text: "--client-cert-auth=true · --peer-client-cert-auth=true · --auto-tls=false · --peer-auto-tls=false", options: mkVal(1) }],
      [{ text: "kubelet\n(config.yaml)", options: mkKey(2) }, { text: "authentication.anonymous.enabled: false · authorization.mode: Webhook · protectKernelDefaults: true · readOnlyPort: 0", options: mkVal(2) }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 3.2, w: 8.9, colW: [1.7, 7.2],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.48,
    });

    warnBar(s, "修改 kubelet 配置后必须 systemctl restart kubelet；修改 manifests/*.yaml 后等待约 20–40 秒让静态 Pod 自动重建。", 4.78);
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
