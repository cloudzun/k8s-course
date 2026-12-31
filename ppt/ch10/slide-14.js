// slide-14.js — 阻断节点元数据服务：模板与纵深防护
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 14, title: "IMDS 精准阻断模板与纵深防护" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "IMDS 精准阻断模板与纵深防护", C.bgWhite, "169.254.169.254/32");

    codeBlock(s, 0.6, 1.06, 4.55, 3.58, [
      "apiVersion: networking.k8s.io/v1",
      "kind: NetworkPolicy",
      "metadata:",
      "  name: deny-cloud-metadata",
      "  namespace: prod  # 勿盲目套用到 kube-system!",
      "spec:",
      "  podSelector: {}  # 选中本命名空间全部 Pod",
      "  policyTypes: [Egress]",
      "  egress:",
      "  - to:",
      "    - ipBlock:",
      "        cidr: 0.0.0.0/0",
      "        except:",
      "        - 169.254.169.254/32  # 精准剔除 IMDS",
      "  - to:            # 后续收紧为白名单仍须留 DNS",
      "    - namespaceSelector:",
      "        matchLabels:",
      "          kubernetes.io/metadata.name: kube-system",
      "      podSelector:",
      "        matchLabels: { k8s-app: kube-dns }",
      "    ports:",
      "    - { protocol: UDP, port: 53 }",
      "    - { protocol: TCP, port: 53 }",
    ].join("\n"), 7.7);

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.6 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.0, color: C.primaryDark, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "防护层", options: hdr }, { text: "机制与拦截效果", options: hdr }, { text: "局限与注意", options: hdr }],
      [{ text: "云侧协议加固", options: mkF(0) }, { text: "AWS IMDSv2 强制 PUT 会话令牌 + hop-limit=1；GCP 强制 Metadata-Flavor: Google 头", options: celA }, { text: "单靠 Header 难挡 hostNetwork 或自定义头 SSRF", options: celA }],
      [{ text: "K8s 网络层", options: mkF(1) }, { text: "Egress ipBlock.except 丢弃 169.254.169.254/32（连同域名解析一并拦截）", options: celB }, { text: "不约束 hostNetwork: true Pod；需 Calico / Cilium", options: celB }],
      [{ text: "工作负载身份", options: mkF(0) }, { text: "Workload Identity / IRSA / GKE Metadata Server 为 Pod 签发独立最小权限", options: celA }, { text: "需云平台支持与改造，但为最彻底终局方案", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 5.34, y: 1.06, w: 4.06, colW: [1.02, 1.74, 1.3],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.84,
    });

    warnBar(s, "三大避坑：① 勿盲目套用 kube-system；② 同 ns 若另有裸 0.0.0.0/0 策略会 OR 并集覆盖放通；③ 可追加 IPv6 fd00:ec2::254/128。", 4.78);
    slideFooter(s, "第 10 章 南北向流量与微隔离 · v4.0 (K8s v1.38)");
  },
};
