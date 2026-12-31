// slide-19.js — 思考题
const { C, FONT, sectionTitle, numBadge, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 19, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题");
    const qs = [
      "为什么 Mutating 准入控制器必须在 Validating 准入控制器之前执行？",
      "为什么生产环境不推荐将 PSA 设置为 enforce-version=latest，而应显式锁定 v1.38？",
      "相比外部 Kyverno/OPA Webhook，ValidatingAdmissionPolicy（CEL）解决了哪三大工程痛点？",
      "什么场景仍需保留 Kyverno / OPA Gatekeeper？（提示：Mutate 与 Cosign 镜像验签）",
      "启用 restricted 后，只加 runAsNonRoot: true 的官方 nginx:1.27 Pod 会报什么错？如何优雅修复？",
      "私有仓库拉取镜像报 ImagePullBackOff，排查哪些点？高敏业务为何推荐 @sha256 摘要替代标签？",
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
    calloutBar(s, "CKA 考点（域 1/2/3/5）：PSA v1.38 标签、SecurityContext 字段、imagePullSecrets；排障 violates PodSecurity / CreateContainerConfigError。", 4.82);
  }
};
