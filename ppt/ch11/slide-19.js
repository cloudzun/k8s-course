// slide-19.js — 本章小结
const { C, FONT, sectionTitle, numBadge } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 19, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结", C.bgLight);
    const items = [
      "三道门：认证（401 你是谁）→ 授权（403 你能干啥）→ 准入（策略拒绝 请求合法吗）",
      "认证三路径：X.509 客户端证书 / OIDC（StructuredAuthenticationConfiguration GA）/ Bound SA Token（v1.24+）",
      "SA 安全基线：kubectl create token 动态签发短期 JWT；普通业务 Pod 设为 automountServiceAccountToken: false",
      "RBAC 四对象：Subject + Role/ClusterRole + Binding——Role 定权限内容，Binding 定生效范围",
      "交叉组合规则：RoleBinding 绑 ClusterRole 收窄至本命名空间；ClusterRoleBinding 禁止绑 Role",
      "rules 三要素：apiGroups（核心组 \"\"）/ resources（复数）/ verbs；最小权限优先配合 Group 与内置角色",
      "认证 ≠ 授权：Forbidden 代表第一道门已过、第二道门被拒；授权变更即时生效，无需重启",
      "验证排障：变更前后使用 kubectl auth can-i <verb> <res> --as=<identity> 验证权限",
    ];
    items.forEach((g, i) => {
      const y = 1.15 + i * 0.48;
      numBadge(s, 0.7, y + 0.03, i + 1);
      s.addText(g, {
        x: 1.32, y, w: 8.1, h: 0.44,
        fontSize: 11.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    s.addText("衔接：第 12 章讲第三道门（PSA v1.38、CEL 原生准入策略、SecurityContext）；第 13 章讲集群信任链与 KMS v2 静态加密。", {
      x: 0.6, y: 5.05, w: 8.8, h: 0.34, fontSize: 10.6, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0
    });
  }
};
