// slide-13.js — Kustomize base/overlay 机制
const { C, FONT, sectionTitle, card, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 13, title: "Kustomize base 与 overlay" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Kustomize：无模板声明式覆盖（base + overlay）", C.bgWhite);
    const code = [
      "app/",
      "├── base/                    # 标准基础资源",
      "│   ├── deployment.yaml      # replicas: 2, nginx:1.27",
      "│   ├── service.yaml",
      "│   └── kustomization.yaml   # resources + configMapGenerator",
      "└── overlays/",
      "    ├── dev/                 # 开发差异（低副本/调试）",
      "    └── prod/                # 生产差异",
      "        ├── kustomization.yaml  # patches / images / namespace",
      "        └── replica-patch.yaml  # replicas: 5",
    ];
    codeBlock(s, 0.6, 1.18, 5.2, 3.25, code.join("\n"), 10.3);
    const notes = [
      { t: "原样声明 + 补丁叠加", d: "不引入 Go template；每个 YAML 本身都是合法 K8s 资源，易读易 diff。", c: C.primary },
      { t: "configMapGenerator 哈希", d: "自动为 ConfigMap 生成内容哈希后缀并触发 Deployment 滚动更新。", c: C.accent },
      { t: "patches 与 images", d: "按环境精准改副本数、资源限额、镜像 Tag、命名空间与标签前缀。", c: C.cyan },
    ];
    notes.forEach((n, i) => {
      const y = 1.18 + i * 1.1;
      card(s, 6.02, y, 3.38, 0.98, n.c);
      s.addText(n.t, {
        x: 6.26, y: y + 0.1, w: 2.98, h: 0.28,
        fontSize: 11.8, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0
      });
      s.addText(n.d, {
        x: 6.26, y: y + 0.4, w: 2.98, h: 0.52,
        fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.24, margin: 0
      });
    });
    calloutBar(s, "kubectl 内置支持：先 kubectl kustomize overlays/prod 预览，再 kubectl apply -k overlays/prod 应用（实验 21 Lab 3）。", 4.76);
    slideFooter(s, "第 21 章 Helm v4 与 Kustomize");
  }
};
