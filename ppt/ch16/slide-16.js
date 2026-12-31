// slide-16.js — 思考题与 CKS / CKAD 考点标注
const { C, FONT, sectionTitle, numBadge, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 16, title: "思考题与考点标注" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题与 CKS / CKAD 考点标注", C.bgWhite);
    const qs = [
      "为何 Dockerfile 中先 COPY .env 再 RUN rm -f .env 仍会泄露密钥？构建期凭据该如何处理？",
      "distroless/static:nonroot 相比 ubuntu:24.04 有何安全优势？容器无 Shell 怎么排障？",
      "SPDX 与 CycloneDX 定位有何差异？为何要存静态 SBOM 复查而非仅保留单次扫描报告？",
      "Trivy、Kubesec 与 KubeLinter 各解决什么问题？为何只扫镜像 CVE 不足以保障安全？",
      "ImagePolicyWebhook 后端崩溃且 defaultAllow: false 会怎样？v1.38 新集群白名单如何选型？",
      "为何 Cosign 必须签 @sha256 摘要？无密钥 OIDC 模式下短期证书过期后为何验签仍有效？",
    ];
    qs.forEach((q, i) => {
      const y = 1.12 + i * 0.57;
      numBadge(s, 0.65, y + 0.04, i + 1);
      s.addText(q, {
        x: 1.25, y, w: 8.15, h: 0.5,
        fontSize: 11.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.16,
      });
    });
    warnBar(s, "CKS 域 5（20% 全 4 项）：最小化镜像 · ImagePolicyWebhook / Cosign · Kubesec/KubeLinter/Trivy config · Trivy image 与 SBOM。", 4.8);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
