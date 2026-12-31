// slide-14.js — 思考题与认证考点
const { C, FONT, sectionTitle, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 14, title: "思考题与认证考点" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题与认证考点", C.bgLight, "CKA · CKAD");
    const qs = [
      "业务流量真的经过 kube-proxy 进程吗？iptables、IPVS 与 nftables 三种模式的本质差异是什么？",
      "Headless Service 的 DNS 查询返回什么？为什么 StatefulSet 必须依赖 Headless Service？",
      "跨命名空间访问 prod 里的 mysql Service，DNS 名称应该怎么写？只写 mysql 会发生什么？",
      "Service 创建后一直超时而直连 Pod IP 正常；同时 NodePort 希望看到客户端真实源 IP，分别怎么处理？",
    ];
    qs.forEach((q, i) => {
      const y = 1.24 + i * 0.78;
      numBadge(s, 0.7, y + 0.08, i + 1);
      s.addText(q, {
        x: 1.32, y, w: 8.08, h: 0.6,
        fontSize: 12.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.25,
      });
    });

    calloutBar(s, "考点聚焦：CKA 域 3（20%）kubectl expose / EndpointSlice / CoreDNS · CKAD 域 5（20%）四类 Service / Headless / 多端口命名。", 4.78);
    slideFooter(s, "第 9 章 集群内部网络、Service 与 CoreDNS · v4.0 (K8s v1.38)");
  },
};
