// slide-16.js — ValidatingAdmissionPolicy（CEL 原生准入策略，GA）
const { C, FONT, sectionTitle, archBox, arrowRight, codeBlock, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 16, title: "ValidatingAdmissionPolicy（CEL GA）" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "ValidatingAdmissionPolicy (CEL)", C.bgWhite, "v1.30+ GA");

    // 顶部双对象分离架构（类比 RBAC）
    archBox(s, 0.55, 1.08, 3.55, 0.96, "ValidatingAdmissionPolicy（规则）", "matchConstraints · variables\nCEL validations 表达式（无副作用）", "blue");
    arrowRight(s, 4.16, 1.45, 0.44, "绑定", C.primary);
    archBox(s, 4.66, 1.08, 3.05, 0.96, "ValidatingAdmissionPolicyBinding", "namespaceSelector 范围\nvalidationActions: Deny/Warn/Audit", "green");
    arrowRight(s, 7.77, 1.45, 0.34, "", C.accent);
    archBox(s, 8.17, 1.08, 1.28, 0.96, "进程内\n毫秒级", "零外部网络\n零证书运维", "cyan");

    // 实战 YAML 示例
    codeBlock(s, 0.55, 2.2, 8.9, 2.42,
`apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
metadata: { name: prod-workload-guardrails }
spec:
  matchConstraints:
    resourceRules: [{ apiGroups: ["apps"], apiVersions: ["v1"], operations: ["CREATE","UPDATE"], resources: ["deployments"] }]
  variables:
  - { name: containers, expression: "object.spec.template.spec.containers" }
  validations:
  - expression: "variables.containers.all(c, !c.image.endsWith(':latest') && c.image.contains(':'))"
    message: "禁止使用 :latest 或无标签镜像"
  - expression: "variables.containers.all(c, c.image.startsWith('registry.company.internal/'))"
    message: "生产镜像必须来自受信任私有仓库 registry.company.internal/"
  - expression: "variables.containers.all(c, has(c.resources.limits) && has(c.resources.limits.memory))"
    message: "所有容器必须显式设置 resources.limits.memory"`, 8.5);

    calloutBar(s, "为什么做进内核？告别外部 Webhook Pod 崩溃导致的控制面锁死风险——纯校验策略首选 CEL 原生引擎。", 4.82);
  }
};
