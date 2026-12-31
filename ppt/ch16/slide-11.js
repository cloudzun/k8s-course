// slide-11.js — 分隔页：制品准入门禁与 Sigstore 签名验签
const { divider, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 11, title: "制品准入门禁与 Sigstore 签名验签" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 03", "制品准入门禁与 Cosign 签名", [
      "CKS 经典必考：ImagePolicyWebhook 三文件联动与 Fail-Closed",
      "现代选型对照：CEL ValidatingAdmissionPolicy vs Kyverno",
      "Sigstore / Cosign：密钥对与无密钥 OIDC 签名（绑定 @sha256）",
    ]);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · CKS 域 5（20%）", true);
  },
};
