// slide-06.js — 端口审计基线与主机防火墙（ss -tulnp + ufw）
const { C, FONT, sectionTitle, codeBlock, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 6, title: "监听端口审计基线与主机防火墙" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "端口审计（ss -tulnp）与主机防火墙基线", C.bgWhite, "网络收敛");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.6 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.0, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.0, color: C.textDark, valign: "middle" };
    const mkP = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 8.8, color: C.primary, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "角色", options: hdr }, { text: "协议 / 端口", options: hdr }, { text: "所属组件", options: hdr }, { text: "放行范围建议", options: hdr }],
      [{ text: "控制面", options: celA }, { text: "TCP 6443", options: mkP(0) }, { text: "kube-apiserver", options: celA }, { text: "堡垒机、集群节点及 LB", options: celA }],
      [{ text: "控制面", options: celB }, { text: "TCP 2379–2380", options: mkP(1) }, { text: "etcd 客户端 / 对等", options: celB }, { text: "仅控制面节点间（禁 Worker/公网）", options: celB }],
      [{ text: "控制面", options: celA }, { text: "TCP 10257 / 10259", options: mkP(0) }, { text: "CM / Scheduler", options: celA }, { text: "仅 127.0.0.1（跨节点抓指标需 TLS）", options: celA }],
      [{ text: "全节点", options: celB }, { text: "TCP 10250", options: mkP(1) }, { text: "kubelet API", options: celB }, { text: "控制面与监控（禁公网）", options: celB }],
      [{ text: "Worker", options: celA }, { text: "TCP 30000–32767", options: mkP(0) }, { text: "NodePort 范围", options: celA }, { text: "按需放行或仅限 LB 网段", options: celA }],
      [{ text: "Calico", options: celB }, { text: "179/4789/51820", options: mkP(1) }, { text: "BGP/VXLAN/WG", options: celB }, { text: "仅集群节点间（UDP 4789 / 51820）", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.06, w: 8.9, colW: [0.95, 1.8, 2.05, 4.1],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.34,
    });

    // 下左：ufw 关键放行顺序
    codeBlock(s, 0.55, 3.6, 5.45, 1.62,
`# 先放行 SSH / kubelet / CNI，再考虑 enable
ufw default deny incoming
ufw default allow outgoing
ufw allow from 192.168.0.0/24 to any port 22 proto tcp
ufw allow from 192.168.0.0/24 to any port 10250 proto tcp
ufw allow from 192.168.0.0/24 to any port 4789 proto udp
ufw --dry-run status   # 核对无误后再启用`, 8.8);

    // 下右：两条工程红线
    card(s, 6.2, 3.6, 3.25, 1.62, C.danger);
    s.addText("主机防火墙两条工程红线", {
      x: 6.38, y: 3.72, w: 2.9, h: 0.28,
      fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0,
    });
    s.addText(
      "1. 先放行 SSH (TCP 22) 与控制面端口，再 enable，并预留云端带外 VNC/Serial Console。\n\n2. 务必放行 CNI 隧道（VXLAN 4789 / BGP 179 / WG 51820）；新节点跨网超时优先查 ufw / iptables 丢包计数。",
      {
        x: 6.38, y: 4.04, w: 2.92, h: 1.08,
        fontSize: 9.2, fontFace: FONT.SANS, color: C.textBody, valign: "top", margin: 0, lineSpacingMultiple: 1.2,
      }
    );

    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
