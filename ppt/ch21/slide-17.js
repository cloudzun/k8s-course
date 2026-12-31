// slide-17.js — 本章小结
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 17, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结", C.bgWhite, "要点回顾");
    const items = [
      "裸 YAML 痛点：重复 / 无法参数化 / 无版本回滚——必须通过工具链将“结构”与“差异”分离",
      "Helm v4.3 核心模型：OCI Chart（包）→ Values 渲染 → SSA 提交 → Release（revision 版本历史）",
      "v3 → v4 迁移要点：Helm v3 将于 2027-02-10 EOL；重点检查 --rollback-on-failure / kstatus / registry login 纯域名 / 插件化 post-renderer",
      "Kustomize：无模板声明式覆盖（base + overlay + configMapGenerator 哈希滚动），内置 kubectl apply -k",
      "选型与组合：第三方/分发用 Helm；环境差异定制用 Kustomize；生产常见二者组合",
      "GitOps 闭环：Argo CD / Flux 在集群内 Pull 同步 Git 期望状态，消除 Push 凭据风险与手工漂移",
    ];
    items.forEach((g, i) => {
      const y = 1.15 + i * 0.64;
      numBadge(s, 0.7, y + 0.05, i + 1, i === 2 ? C.accentWarm : (i === 5 ? C.accent : C.primary));
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.56,
        fontSize: 12.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.2
      });
    });
    slideFooter(s, "第 21 章 Helm v4 与 Kustomize · 下章：平台扩展（CRD / Operator）与 GitOps");
  }
};
