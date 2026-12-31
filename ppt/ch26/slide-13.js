// slide-13.js — 速写卡 8 & 9：供应链扫描与 ImagePolicyWebhook
"use strict";
const { C, FONT, sectionTitle, codeBlock, pillTag, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 13, title: "速写卡：供应链与 Webhook" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "攻防速写卡：供应链与 ImagePolicyWebhook", C.bgWhite, "速写卡 8 & 9");

    pillTag(s, 0.55, 1.06, 2.75, "卡 8 · Trivy / SBOM / Cosign", C.bgBlue, C.primary);
    codeBlock(s, 0.55, 1.44, 4.35, 3.28, [
      "# ① Trivy 扫描漏洞、配置与生成 SBOM",
      "trivy image --severity HIGH,CRITICAL \\",
      "  --exit-code 1 nginx:1.27",
      "trivy config ./manifests/",
      "trivy image --format spdx-json \\",
      "  -o /tmp/sbom.spdx.json nginx:1.27",
      "",
      "# ② Syft / bom 生成 SBOM",
      "syft nginx:1.27 -o spdx-json=/tmp/app.spdx.json",
      "bom generate --image nginx:1.27 \\",
      "  --format json --output /tmp/bom.spdx.json",
      "",
      "# ③ 静态评分与签名校验",
      "kubesec scan deploy.yaml",
      "kube-linter lint deploy.yaml",
      "cosign verify --key /opt/cosign.pub <image>",
    ].join("\n"), 8.0);

    pillTag(s, 5.1, 1.06, 2.95, "卡 9 · ImagePolicyWebhook 全链路", C.bgDanger, C.danger);
    codeBlock(s, 5.1, 1.44, 4.35, 3.28, [
      "# ① /etc/kubernetes/epconfig/admission_config.yaml",
      "apiVersion: apiserver.config.k8s.io/v1",
      "kind: AdmissionConfiguration",
      "plugins:",
      "  - name: ImagePolicyWebhook",
      "    configuration:",
      "      imagePolicy:",
      "        kubeConfigFile: /etc/kubernetes/epconfig/kubeconfig.yaml",
      "        allowTTL: 50",
      "        denyTTL: 50",
      "        retryBackoff: 500",
      "        defaultAllow: false   # 后端不可达默认拒绝！",
      "",
      "# ② apiserver 三处改动（先备份到 /tmp！）：",
      "#  --enable-admission-plugins=NodeRestriction,ImagePolicyWebhook",
      "#  --admission-control-config-file=/.../admission_config.yaml",
      "#  volumes + volumeMounts 只读挂载 epconfig 目录",
    ].join("\n"), 7.9);

    s.addText("必做负向验证：提交一个引用黑名单镜像（如 :latest）的 Pod，确认 API Server 返回 image policy webhook backend denied。", {
      x: 0.55, y: 4.88, w: 8.9, h: 0.34, fontSize: 9.8, fontFace: FONT.SANS, color: C.danger, bold: true, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
