// slide-02.js — 学习目标
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "应用交付");
    const goals = [
      "说出裸 YAML 管理的三大痛点，以及 Helm / Kustomize / GitOps 的分工边界",
      "解释 Helm 核心模型（Chart / Release / OCI 仓库）与模板渲染完整流程",
      "掌握 Helm v4.3 核心变更与迁移要点（注明 Helm v3 将于 2027-02-10 EOL）",
      "掌握 Kustomize 的 base / overlay 机制与“Helm 打包 + Kustomize 定制”组合模式",
      "画出 GitOps（Argo CD / Flux）拉取式持续交付闭环并对比 Push vs Pull",
      "设计含签名/摘要锁定的企业应用发布流程，并衔接第 18 章 CRD 与 Operator",
    ];
    goals.forEach((g, i) => {
      const y = 1.18 + i * 0.62;
      numBadge(s, 0.7, y + 0.04, i + 1, i === 2 ? C.accentWarm : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.5,
        fontSize: 13, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0
      });
    });
    slideFooter(s, "第 17 章 Helm v4 与 Kustomize · 学习目标");
  }
};
