// slide-09.js — Headless Service：无头服务与稳定 DNS
const { C, FONT, sectionTitle, card, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 9, title: "Headless Service：无头服务与稳定 DNS" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Headless Service：无头服务与稳定 DNS", C.bgLight, "clusterIP: None");
    s.addText("将 spec.clusterIP 设为 None 即创建无头服务——不分配虚拟 IP，也无需 kube-proxy 写规则，CoreDNS 直接返回健康后端 Pod 的 A 记录列表。", {
      x: 0.6, y: 1.06, w: 8.8, h: 0.44,
      fontSize: 11.4, fontFace: FONT.SANS, color: C.textBody, margin: 0, valign: "middle", lineSpacingMultiple: 1.25,
    });

    codeBlock(s, 0.6, 1.58, 8.8, 1.22, [
      "# 普通 Service vs Headless Service 的 CoreDNS 解析差异",
      "普通 Service：DNS 查询 web-svc  →  返回 1 个固定虚拟 IP（10.96.12.8） → 由内核转发负载均衡",
      "Headless：    DNS 查询 web-svc  →  返回 N 个后端 Pod IP（10.244.x.1, .2, .3）→ 调用方自行挑选",
    ].join("\n"), 10.6);

    card(s, 0.6, 3.02, 4.25, 1.56, C.primary);
    s.addText("典型用途 ①：配合 StatefulSet", {
      x: 0.85, y: 3.12, w: 3.8, h: 0.3,
      fontSize: 11.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    s.addText("为 MySQL 主从、Kafka Broker 等有状态集群的每个有序 Pod 生成永久稳定的独立域名：\nweb-0.web-svc.<ns>.svc.cluster.local\n重启或漂移后域名不变，自动指向新 Pod IP。", {
      x: 0.85, y: 3.46, w: 3.8, h: 1.02,
      fontSize: 10.1, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.28,
    });

    card(s, 5.15, 3.02, 4.25, 1.56, C.accent);
    s.addText("典型用途 ②：客户端自控负载均衡", {
      x: 5.4, y: 3.12, w: 3.8, h: 0.3,
      fontSize: 11.8, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0,
    });
    s.addText("适用于 gRPC 长连接或数据库驱动等场景：客户端需要感知全部健康后端实例 IP 列表，并自行维护连接池、主从读写分离或自定义负载策略。", {
      x: 5.4, y: 3.46, w: 3.8, h: 1.02,
      fontSize: 10.1, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.28,
    });

    warnBar(s, "关键边界：单 Pod 稳定 DNS 名（pod-0.svc.<ns>.svc）只有绑定 StatefulSet 时才会注册，普通 Deployment 不会生成。", 4.78);
    slideFooter(s, "第 9 章 集群内部网络、Service 与 CoreDNS · v4.0 (K8s v1.38)");
  },
};
