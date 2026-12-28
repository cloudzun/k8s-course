// slide-04.js — 裸 YAML 管理的三大痛点
const { C, FONT, sectionTitle, card, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 4, title: "裸 YAML 管理的三个痛点" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "裸 YAML 管理的三大痛点", C.bgWhite);
    const pains = [
      { t: "大量重复", d: "dev / staging / prod 各复制一份几乎相同的 YAML，只差镜像 tag、副本数与域名——改一处漏三处，配置漂移失控。" },
      { t: "无法参数化", d: "相同 Deployment 模板在不同环境数值不同——原生 YAML 没有“变量”“条件判断”或“循环”抽象。" },
      { t: "无版本与回滚", d: "几十个 YAML 文件散落目录，缺乏“应用包”概念——无法整体升级、依赖锁定或按 release 一键回滚。" },
    ];
    pains.forEach((p, i) => {
      const x = 0.6 + i * 3.02;
      card(s, x, 1.32, 2.76, 2.28, i === 2 ? C.danger : (i === 1 ? C.accentWarm : C.primary));
      numBadge(s, x + 0.18, 1.5, i + 1, i === 2 ? C.danger : (i === 1 ? C.accentWarm : C.primary));
      s.addText(p.t, {
        x: x + 0.2, y: 2.04, w: 2.38, h: 0.38,
        fontSize: 14.5, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0
      });
      s.addText(p.d, {
        x: x + 0.2, y: 2.48, w: 2.38, h: 0.98,
        fontSize: 11, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.3, margin: 0
      });
    });
    card(s, 0.6, 3.88, 8.8, 0.62, C.accentWarm);
    s.addText("教学清晰 ≠ 生产可用：第 18 章 WordPress 含十余份资源清单，生产多环境必须引入交付工具链。", {
      x: 0.9, y: 3.96, w: 8.2, h: 0.46,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.textDark, valign: "middle", margin: 0
    });
    calloutBar(s, "解题思路：结构写一次（模板/Base）→ 差异外部化（values/Overlay）→ 状态版本化（OCI/GitOps）。", 4.74);
    slideFooter(s, "第 17 章 Helm v4 与 Kustomize");
  }
};
