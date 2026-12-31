// slide-08.js — Chart 目录结构
const { C, FONT, sectionTitle, card, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 8, title: "Chart 目录结构" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Chart 目录结构（解剖一个应用包）", C.bgLight);
    const tree = [
      "myapp/",
      "├── Chart.yaml          # 元数据 (apiVersion: v2)",
      "│                       # name / version / appVersion",
      "├── Chart.lock          # 锁定子 Chart 依赖版本",
      "├── values.yaml         # 默认配置值（可变项）",
      "├── values-prod.yaml    # 生产环境覆盖值",
      "├── templates/          # Go template 资源模板",
      "│   ├── deployment.yaml",
      "│   ├── service.yaml",
      "│   ├── httproute.yaml  # Gateway API 路由",
      "│   └── _helpers.tpl    # 公共命名/标签片段",
      "└── charts/             # 子 Chart 依赖归档",
    ];
    codeBlock(s, 0.6, 1.18, 5.05, 3.45, tree.join("\n"), 10.5);
    const notes = [
      { t: "Chart.yaml — 包元数据", d: "Helm v4 仍兼容 apiVersion: v2；区分 Chart version 与 appVersion" },
      { t: "values.yaml — 默认值", d: "镜像 tag、副本数、域名、Gateway 规则……变化集中管理" },
      { t: "templates/ — 资源模板", d: "Go template 语法，配合 _helpers.tpl 复用标签与命名" },
      { t: "Chart.lock & charts/", d: "类似 package-lock，保证多环境依赖构建完全可复现" },
    ];
    notes.forEach((n, i) => {
      const y = 1.18 + i * 0.87;
      card(s, 5.88, y, 3.52, 0.78, i === 0 ? C.primary : (i === 1 ? C.accent : C.cyan));
      s.addText(n.t, {
        x: 6.12, y: y + 0.08, w: 3.12, h: 0.28,
        fontSize: 11.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
      });
      s.addText(n.d, {
        x: 6.12, y: y + 0.36, w: 3.12, h: 0.38,
        fontSize: 10, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.18
      });
    });
    calloutBar(s, "核心认知：模板里写“不变结构”、values 里写“可变参数”——一套 Chart 驱动 dev / staging / prod。", 4.78);
    slideFooter(s, "第 17 章 Helm v4 与 Kustomize");
  }
};
