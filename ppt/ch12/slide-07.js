// slide-07.js — OIDC 企业集成与 StructuredAuthenticationConfiguration (GA)
const { C, FONT, sectionTitle, archBox, arrowRight, codeBlock, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 7, title: "OIDC 结构化认证配置" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "OIDC 企业认证与结构化配置", C.bgWhite, "v1.34+ GA");

    // 顶部四步 OIDC 矢量流程
    archBox(s, 0.55, 1.1, 1.98, 1.0, "① 登录企业 SSO", "Keycloak / Okta / AD\n签发短期 ID Token (JWT)", "slate");
    arrowRight(s, 2.58, 1.49, 0.3, "", C.primary);
    archBox(s, 2.93, 1.1, 1.98, 1.0, "② kubectl 携带 Token", "kubelogin 插件自动刷新\n发送 Bearer JWT", "blue");
    arrowRight(s, 4.96, 1.49, 0.3, "", C.primary);
    archBox(s, 5.31, 1.1, 1.98, 1.0, "③ API Server 验签", "CEL 校验/过滤声明\n提取 username / groups", "cyan");
    arrowRight(s, 7.34, 1.49, 0.3, "", C.accent);
    archBox(s, 7.69, 1.1, 1.76, 1.0, "④ RBAC 照常授权", "基于 oidc:user 与\ncorp:group 匹配绑定", "green");

    // 中部：StructuredAuthenticationConfiguration YAML vs 说明
    s.addText("现代标准：--authentication-config 加载 YAML（支持多 OIDC 源 · CEL 映射 · 热加载无需重启）", {
      x: 0.55, y: 2.26, w: 8.9, h: 0.28,
      fontSize: 10.5, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.55, 2.58, 5.55, 2.08,
`apiVersion: apiserver.config.k8s.io/v1
kind: AuthenticationConfiguration
jwt:
- issuer:
    url: https://sso.company.internal/realms/k8s
    audiences: ["kubernetes-prod"]
  claimMappings:
    username:
      expression: "'oidc:' + claims.email"
    groups:
      expression: "claims.groups.map(g, 'corp:' + g)"
  claimValidationRules:
  - expression: "claims.email_verified == true"`, 8.8);

    // 右侧优势卡片
    archBox(s, 6.28, 2.58, 3.17, 0.98, "传统 Flag 参数 vs 结构化配置", "传统：--oidc-issuer-url 等只能配 1 个源\n现代：支持多 IdP + CEL 动态校验与前缀隔离", "blue");
    archBox(s, 6.28, 3.68, 3.17, 0.98, "企业级安全收益", "员工离职在 SSO 禁用即失权\n天然支持 MFA · 零接触静态 K8s 证书", "green");

    calloutBar(s, "核心定位：X.509 证书适合少量集群管理员；OIDC + StructuredAuthenticationConfiguration 是企业大规模人员的事实标准。", 4.82);
  }
};
