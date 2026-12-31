// slide-16.js — 考场 7 大高频无声扣分项
const { C, FONT, sectionTitle, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "list", index: 16, title: "考场高频无声扣分项" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "考场 7 大高频无声扣分项（交卷前逐条核对）", C.bgLight, "排雷清单");
    const items = [
      "selector 与 Pod 标签不一致：Service / Deployment 匹配为空，EndpointSlice 零地址",
      "漏带 -n <namespace>：资源误建在 default 命名空间，评分器找不到直接零分",
      "RBAC 的 apiGroups 写错：Pod/Service/Secret 等核心资源组必须是 \"\"（空字符串）",
      "RoleBinding vs ClusterRoleBinding 混淆：看清题目要求“单命名空间”还是“全集群”",
      "NetworkPolicy 短横线陷阱：- podSelector + namespaceSelector 写两项变成 OR（放宽！）而非 AND",
      "PVC 静态绑定忘写 storageClassName: \"\"：被默认 SC 抢走走动态供应导致 Pending",
      "Gateway API 跨 ns 引用漏配 ReferenceGrant：HTTPRoute 报 ResolvedRefs=False（RefNotPermitted）",
    ];
    items.forEach((it, i) => {
      const y = 1.12 + i * 0.51;
      numBadge(s, 0.65, y + 0.05, i + 1, i >= 4 ? C.danger : C.primary);
      s.addText(it, {
        x: 1.25, y, w: 8.15, h: 0.44,
        fontSize: 11.4, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    calloutBar(s, "以上 7 个坑全部来自真实学员与实验排障高频错题——交卷前 15 分钟对照自查可挽回 15%+ 分数！", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
