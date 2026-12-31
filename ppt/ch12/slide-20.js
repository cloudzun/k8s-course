// slide-20.js — 思考题
const { C, FONT, sectionTitle, numBadge, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "questions", index: 20, title: "思考题" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "思考题");
    const qs = [
      "“签发一张用户证书”在 Kubernetes 里相当于“创建一个用户”——为什么？",
      "与传统 --oidc-* 启动参数相比，StructuredAuthenticationConfiguration 有哪些核心优势？",
      "v1.24+ 的 Bound ServiceAccount Token 相比旧版长期 Secret Token 解决了哪些安全风险？",
      "Role 与 ClusterRole、RoleBinding 与 ClusterRoleBinding 的交叉组合，生效范围分别是什么？",
      "自定义 Role 里 apiGroups: [\"\"] 是什么意思？写成 core/v1 会怎样？",
      "用户 train 证书有效但 get pods 报 Forbidden——问题出在哪道门？如何用一条命令快速验证？",
    ];
    qs.forEach((q, i) => {
      const y = 1.15 + i * 0.56;
      numBadge(s, 0.7, y + 0.04, i + 1);
      s.addText(q, {
        x: 1.32, y, w: 8.1, h: 0.5,
        fontSize: 11.8, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    warnBar(s, "CKA 考点（域 1/2/3/5）：create role/clusterrole/rolebinding · Bound SA Token · rules 三要素 · auth can-i 排障。", 4.82);
  }
};
