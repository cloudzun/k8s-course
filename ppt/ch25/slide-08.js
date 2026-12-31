// slide-08.js — 域 1 集群架构、安装与配置（25%）
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 8, title: "域 1 集群架构安装配置" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "域 1：集群架构、安装与配置（25%）", C.bgLight, "高频重仓");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.2 };
    const cA = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const cB = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.2, color: C.textDark, valign: "middle" };
    const mF = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.2, color: C.primary, bold: true, valign: "middle" });
    const mL = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.MONO, fontSize: 9.6, color: C.accent, valign: "middle" });
    const rows = [
      [{ text: "考点", options: hdr }, { text: "关键命令 / 核心机制", options: hdr }, { text: "教材 / 实验", options: hdr }],
      [{ text: "控制面通信", options: mF(0) }, { text: "apiserver(6443)、etcd(2379)、kubelet(10250)、静态 Pod", options: cA }, { text: "Ch2–3", options: mL(0) }],
      [{ text: "kubeadm 安装/扩容", options: mF(1) }, { text: "kubeadm init/join、token create --print-join-command", options: cB }, { text: "Ch3 / Lab01", options: mL(1) }],
      [{ text: "etcd 备份恢复 ★必考", options: mF(2) }, { text: "ETCDCTL_API=3 snapshot save/status/restore（验权限）", options: cA }, { text: "Ch14 / Lab12", options: mL(2) }],
      [{ text: "集群升级", options: mF(3) }, { text: "v1.37→v1.38：cordon/drain → upgrade plan/apply → worker", options: cB }, { text: "Ch14 / Lab12", options: mL(3) }],
      [{ text: "证书与安全加密", options: mF(4) }, { text: "kubeadm certs check-expiration/renew；KMS v2 信封加密", options: cA }, { text: "Ch13 / Lab09", options: mL(4) }],
      [{ text: "RBAC 授权", options: mF(5) }, { text: "create role/clusterrole/rolebinding + auth can-i --as=", options: cB }, { text: "Ch11 / Lab09", options: mL(5) }],
      [{ text: "Helm / Kustomize / CRD", options: mF(6) }, { text: "Chart 安装升级回滚、apply -k、get crd / explain", options: cA }, { text: "Ch17–18 / Lab13", options: mL(6) }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.15, w: 8.9, colW: [2.15, 5.15, 1.6],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: [0.38, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 0.42],
    });
    calloutBar(s, "etcd 恢复后必查：静态 Pod /etc/kubernetes/manifests/etcd.yaml 的数据目录挂载路径与属主权限。", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
