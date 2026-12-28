// slide-09.js — 模板化原理与 values 优先级
const { C, FONT, sectionTitle, card, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 9, title: "模板化原理" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "模板化原理（values 层叠注入 + 类型避坑）", C.bgWhite);
    const code = [
      "# templates/deployment.yaml（片段）",
      "replicas: {{ .Values.replicaCount }}",
      "image: \"{{ .Values.image.repository }}:{{ .Values.image.tag }}\"",
      "",
      "# values.yaml（默认）",
      "replicaCount: 3",
      "image:",
      "  repository: nginx",
      "  tag: \"1.27\"",
      "",
      "# 渲染结果（helm template demo ./myapp -f values-prod.yaml）",
      "replicas: 5",
      "image: \"nginx:1.28\"",
    ];
    codeBlock(s, 0.6, 1.18, 5.75, 3.42, code.join("\n"), 10.5);
    const notes = [
      { t: "values 覆盖优先级", d: "从高到低：--set > 靠后的 -f 文件 > 靠前的 -f 文件 > Chart 默认 values.yaml。", c: C.primary },
      { t: "先渲染检查再部署", d: "helm template myapp ./myapp --debug 离线展开全部 YAML，提前暴露缩进与空值错误。", c: C.accent },
      { t: "--set-string 防类型坑", d: "如 --set image.tag=00123 会被误转数字 123，版本号/纯数字字符串必用 --set-string。", c: C.accentWarm },
    ];
    notes.forEach((n, i) => {
      const y = 1.18 + i * 1.15;
      card(s, 6.58, y, 2.82, 1.05, n.c);
      s.addText(n.t, {
        x: 6.82, y: y + 0.1, w: 2.4, h: 0.28,
        fontSize: 11.8, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0
      });
      s.addText(n.d, {
        x: 6.82, y: y + 0.4, w: 2.4, h: 0.58,
        fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.24, margin: 0
      });
    });
    warnBar(s, "生产规范：复杂配置严禁堆叠超长 --set；统一收口到 Git 管理的 values-<env>.yaml 中审查留痕。", 4.76);
    slideFooter(s, "第 17 章 Helm v4 与 Kustomize");
  }
};
