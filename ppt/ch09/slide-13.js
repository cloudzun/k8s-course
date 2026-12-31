// slide-13.js — 本章小结与实验 09 指引
const { C, FONT, sectionTitle, numBadge, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 13, title: "本章小结与实验 09 指引" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结与实验 09 指引", C.bgWhite, "4 个必做 Lab");

    const items = [
      "四层网络与 CNI：节点 / Pod / Service / 外部四网段互不重叠；Calico 提供成熟 BGP/VXLAN 与标准 NetworkPolicy，Cilium 以 eBPF 引领高性能与可观测融合。",
      "Service 底层原理：EndpointSlice 追踪 Ready Pod + kube-proxy 把规则同步进 Linux 内核（iptables / IPVS / nftables），业务流量全程内核态 DNAT；externalTrafficPolicy: Local 可保留真实源 IP。",
      "四种类型与 Headless：ClusterIP 内部互访，NodePort / LoadBalancer 外部接入，ExternalName 返回 CNAME；Headless（clusterIP: None）返回 Pod IP 列表，是 StatefulSet 稳定 DNS 的基石。",
      "CoreDNS 服务发现：同命名空间可简写，跨命名空间须写 <svc>.<ns>.svc；高并发调用外网域名时留意 ndots:5 放大效应与 NodeLocal DNSCache。",
    ];
    items.forEach((g, i) => {
      const y = 1.06 + i * 0.64;
      numBadge(s, 0.65, y + 0.08, i + 1);
      s.addText(g, {
        x: 1.24, y, w: 8.16, h: 0.54,
        fontSize: 10.8, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.2,
      });
    });

    s.addText("配套实验 09：集群内部网络、Service 与 CoreDNS（4 必做 / 0 推荐）", {
      x: 0.6, y: 3.74, w: 8.8, h: 0.26,
      fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    const labs = [
      { n: "Lab 1（必做）", t: "创建 3 副本 katacoda Deployment，直连 Pod IP 体会临时性" },
      { n: "Lab 2（必做）", t: "创建 ClusterIP Service，核查 EndpointSlice 与负载均衡" },
      { n: "Lab 3（必做）", t: "创建 NodePort Service，固定端口 30080 验证外部访问" },
      { n: "Lab 4（必做）", t: "创建 Headless Service，nslookup 对比 CoreDNS 解析差异" },
    ];
    labs.forEach((l, i) => {
      const x = 0.6 + i * 2.24;
      card(s, x, 4.04, 2.08, 0.86, C.accent);
      s.addText(l.n, { x: x + 0.16, y: 4.1, w: 1.82, h: 0.22, fontSize: 9.6, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0 });
      s.addText(l.t, { x: x + 0.16, y: 4.34, w: 1.82, h: 0.5, fontSize: 8.8, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.18 });
    });

    s.addText("衔接下一章：第 10 章《南北向流量与微隔离》将打通 Gateway API（Envoy Gateway）、Traefik Ingress TLS 与 NetworkPolicy。", {
      x: 0.6, y: 4.98, w: 8.8, h: 0.28, fontSize: 10, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 9 章 集群内部网络、Service 与 CoreDNS · v4.0 (K8s v1.38)");
  },
};
