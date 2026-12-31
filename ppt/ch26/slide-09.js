// slide-09.js — 速写卡 2：NetworkPolicy、IMDS 与 Ingress TLS
"use strict";
const { C, FONT, sectionTitle, codeBlock, pillTag, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 9, title: "速写卡：NetworkPolicy 与 Ingress TLS" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "攻防速写卡：IMDS 阻断与 Ingress TLS", C.bgWhite, "速写卡 2");

    pillTag(s, 0.55, 1.06, 2.75, "默认拒绝 + 阻断 169.254.169.254/32", C.bgBlue, C.primary);
    codeBlock(s, 0.55, 1.44, 4.6, 3.28, [
      "# ① 命名空间默认拒绝所有入站与出站",
      "apiVersion: networking.k8s.io/v1",
      "kind: NetworkPolicy",
      "metadata: { name: default-deny-all, namespace: prod }",
      "spec:",
      "  podSelector: {}",
      "  policyTypes: [\"Ingress\", \"Egress\"]",
      "---",
      "# ② 放行其他出站，唯独阻断云元数据 IMDS",
      "apiVersion: networking.k8s.io/v1",
      "kind: NetworkPolicy",
      "metadata: { name: deny-metadata-access, namespace: prod }",
      "spec:",
      "  podSelector: {}",
      "  policyTypes: [\"Egress\"]",
      "  egress:",
      "  - to:",
      "    - ipBlock:",
      "        cidr: 0.0.0.0/0",
      "        except: [\"169.254.169.254/32\"]",
    ].join("\n"), 8.1);

    pillTag(s, 5.35, 1.06, 2.3, "Ingress + TLS 速写", C.bgAccent, C.accent);
    codeBlock(s, 5.35, 1.44, 4.1, 2.28, [
      "# 先 kubectl get ingressclass 确认类名！",
      "kubectl create secret tls web-tls \\",
      "  --cert=tls.crt --key=tls.key -n prod",
      "",
      "kubectl create ingress web-ing -n prod \\",
      "  --class=traefik \\",
      "  --rule=\"secure.example.com/*=web-svc:80,\\",
      "tls=web-tls\" --dry-run=client -o yaml > ing.yaml",
      "",
      "# 端到端验证证书与路由",
      "curl -sk https://secure.example.com \\",
      "  --resolve secure.example.com:443:<IP>",
    ].join("\n"), 8.2);

    // 右下关键提醒框
    codeBlock(s, 5.35, 3.86, 4.1, 0.86, [
      "# 考场关键避坑：",
      "# 1. 课程实验 10 用 traefik，考场照抄题面类名",
      "# 2. 若要求仅 HTTPS，须补强制跳转注解",
    ].join("\n"), 8.2);

    s.addText("提示：考前做到不看文档 3 分钟内手写 default-deny 与 ipBlock.except 阻断元数据端点 169.254.169.254/32。", {
      x: 0.55, y: 4.88, w: 8.9, h: 0.34, fontSize: 10, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
