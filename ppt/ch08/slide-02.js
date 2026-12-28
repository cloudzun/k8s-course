// slide-02.js — 学习目标
const { C, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgLight };
    sectionTitle(s, "学习目标", C.bgLight, "第 8 章");
    const goals = [
      "解释“配置外部化”的必要性：镜像不可变、多环境复用、敏感信息不落镜像三大痛点",
      "掌握 ConfigMap 的两种消费方式（卷挂载 vs 环境变量）及选型原则",
      "讲清卷挂载热更新的 ..data 原子软链机制与 subPath 丧失热更新的底层原因（inode 绑定）",
      "解释 Secret 与 ConfigMap 的同构关系，理解“base64 是编码不是加密”的安全边界",
      "说出 Secret 的四种类型（Opaque / tls / dockerconfigjson / service-account-token）",
      "对比 External Secrets Operator（ESO v3）与 Secrets Store CSI Driver 的架构与选型",
      "区分外部配置（ConfigMap / Secret）与自身元数据（Downward API）的界限",
      "设计一个应用的完整配置方案：非敏感 / 敏感 / 外部密钥 / 自身元数据",
    ];
    goals.forEach((g, i) => {
      const y = 1.15 + i * 0.5;
      numBadge(s, 0.7, y + 0.03, i + 1, (i === 2 || i === 5) ? C.accent : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.45,
        fontSize: 11.6, fontFace: "Microsoft YaHei",
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    slideFooter(s, "第 8 章 配置管理：ConfigMap 与 Secret · Kubernetes v1.38");
  }
};
