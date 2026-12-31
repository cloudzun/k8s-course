// slide-12.js — CoreDNS 解析机制与命名空间作用域
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 12, title: "CoreDNS 解析机制与命名空间作用域" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "CoreDNS 解析机制与命名空间作用域", C.bgLight, "高频避坑");

    s.addText("Pod 启动时，kubelet 自动注入 /etc/resolv.conf（指向 kube-system 中 CoreDNS Service，默认 10.96.0.10）：", {
      x: 0.6, y: 1.04, w: 8.8, h: 0.28,
      fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    codeBlock(s, 0.6, 1.34, 8.8, 0.92, [
      "nameserver 10.96.0.10",
      "search default.svc.cluster.local svc.cluster.local cluster.local",
      "options ndots:5",
    ].join("\n"), 10.6);

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.4 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.6, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.6, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 9.4, color: C.primaryDark, bold: true, valign: "middle" });
    const rows = [
      [{ text: "域名写法", options: hdr }, { text: "解析范围", options: hdr }, { text: "示例", options: hdr }],
      [{ text: "<svc名>", options: mkF(0) }, { text: "仅当前命名空间（自动补全）", options: celA }, { text: "mysql  →  default.svc.cluster.local", options: { ...celA, fontFace: FONT.MONO } }],
      [{ text: "<svc名>.<命名空间>", options: mkF(1) }, { text: "跨命名空间简写", options: celB }, { text: "mysql.prod", options: { ...celB, fontFace: FONT.MONO } }],
      [{ text: "<svc名>.<命名空间>.svc", options: mkF(0) }, { text: "跨命名空间推荐写法", options: { ...celA, color: C.accent, bold: true } }, { text: "mysql.prod.svc", options: { ...celA, fontFace: FONT.MONO } }],
      [{ text: "<svc名>.<ns>.svc.cluster.local", options: mkF(1) }, { text: "完整 FQDN（少走 search 链）", options: celB }, { text: "mysql.prod.svc.cluster.local", options: { ...celB, fontFace: FONT.MONO } }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 0.6, y: 2.4, w: 8.8, colW: [2.9, 2.55, 3.35],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.35,
    });

    s.addText("排障命令：测试 Pod 内执行 nslookup <svc>.<ns>.svc；若超时，先查 kubectl get pods -n kube-system -l k8s-app=kube-dns，再排查 NetworkPolicy 是否误拦 53/UDP（第 10 章）。", {
      x: 0.6, y: 4.24, w: 8.8, h: 0.44,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textBody, margin: 0, valign: "middle", lineSpacingMultiple: 1.2,
    });

    warnBar(s, "ndots:5 放大效应：查 api.github.com（2 个点 < 5）会先试探 3 次内网域！高并发可用尾点 api.github.com.、调低 ndots 或上 NodeLocal DNSCache。", 4.78);
    slideFooter(s, "第 9 章 集群内部网络、Service 与 CoreDNS · v4.0 (K8s v1.38)");
  },
};
