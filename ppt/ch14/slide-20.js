// slide-20.js — 思考题
const { C, FONT, sectionTitle, numBadge, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 20, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题");
    const qs = [
      "为什么 kubeadm 默认拆出集群主 CA、etcd 专属 CA 与聚合代理 CA？各自保护哪些组件？",
      "与本地 aescbc 相比，KMS v2 信封加密中 DEK 与 KEK 各自职责是什么？为何能兼顾安全与性能？",
      "修改 EncryptionConfiguration 时漏掉末尾的 identity: {} 会导致什么严重后果？",
      "为什么在 audit-policy.yaml 中推荐 omitStages: [\"RequestReceived\"] 且 secrets 最高只记 Metadata？",
      "kubelet 的 anonymous 改成允许或 authorization.mode 改成 AlwaysAllow 会带来什么风险？",
      "使用 kube-bench 做 CIS 核查时，Control Plane 文件权限与 etcd 数据目录分别应设为多少？",
    ];
    qs.forEach((q, i) => {
      const y = 1.15 + i * 0.56;
      numBadge(s, 0.7, y + 0.04, i + 1);
      s.addText(q, {
        x: 1.32, y, w: 8.1, h: 0.5,
        fontSize: 11.6, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    warnBar(s, "CKA 考点（域 1/3/5）：kubeadm certs renew · EncryptionConfiguration · kubelet Webhook · 排障 x509 certificate expired。", 4.82);
  }
};
