// slide-12.js — NetworkPolicy 白名单语义与 AND/OR 陷阱
const { C, FONT, sectionTitle, codeBlock, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 12, title: "NetworkPolicy 语义与 AND/OR 陷阱" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "NetworkPolicy 语义与 AND/OR 陷阱", C.bgWhite, "CKA · CKS 高频");

    codeBlock(s, 0.6, 1.06, 5.15, 3.58, [
      "apiVersion: networking.k8s.io/v1",
      "kind: NetworkPolicy",
      "metadata: { name: db-allow-app, namespace: prod }",
      "spec:",
      "  podSelector: { matchLabels: { app: mysql } }",
      "  policyTypes: [Ingress, Egress]",
      "  ingress:",
      "  - from:",
      "    - namespaceSelector:  # 同一 - 下 = 【AND】",
      "        matchLabels: { kubernetes.io/metadata.name: prod }",
      "      podSelector:",
      "        matchLabels: { app: order-api }",
      "    - ipBlock:            # 独立 - 之间 = 【OR】",
      "        cidr: 10.20.0.0/16",
      "        except: [10.20.99.0/24]",
      "    ports: [{ protocol: TCP, port: 3306 }]",
      "  egress:                 # 务必显式放行 DNS 53",
      "  - to:",
      "    - namespaceSelector:",
      "        matchLabels: { kubernetes.io/metadata.name: kube-system }",
      "      podSelector:",
      "        matchLabels: { k8s-app: kube-dns }",
      "    ports:",
      "    - { protocol: UDP, port: 53 }",
      "    - { protocol: TCP, port: 53 }",
    ].join("\n"), 7.7);

    card(s, 5.95, 1.06, 3.45, 1.72, C.primary);
    s.addText("白名单三条铁律（依赖 Calico/Cilium）", { x: 6.18, y: 1.16, w: 3.04, h: 0.28, fontSize: 10.4, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    s.addText(
      "① 无策略 = 全通（默认扁平风险）\n" +
      "② 一旦选中 = 默认拒绝（仅放行声明的来源，未声明方向不受影响）\n" +
      "③ 多策略叠加取并集（OR），没有显式 Deny 规则",
      {
        x: 6.18, y: 1.48, w: 3.04, h: 1.18,
        fontSize: 9.4, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.3,
      }
    );

    card(s, 5.95, 2.94, 3.45, 1.7, C.accent);
    s.addText("生产三层微隔离基线", { x: 6.18, y: 3.04, w: 3.04, h: 0.28, fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0 });
    s.addText(
      "• 命名空间兜底：podSelector: {} + ingress: [] 默认拒绝入站\n" +
      "• 数据层白名单：MySQL / Redis 仅放行后端 Pod 标签 3306 / 6379\n" +
      "• 出站必留 DNS：声明 Egress 必放行 kube-dns 53/UDP + TCP",
      {
        x: 6.18, y: 3.36, w: 3.04, h: 1.18,
        fontSize: 9.3, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.3,
      }
    );

    warnBar(s, "头号陷阱：一个短横线 - 下同时写 namespaceSelector + podSelector 是 AND；拆成两个 - 会变成 OR 导致严重越权！", 4.78);
    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
