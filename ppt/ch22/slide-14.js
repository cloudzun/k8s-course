// slide-14.js — Application CR、App-of-Apps 与 Argo CD vs Flux 选型
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 14, title: "Application CR 与 Argo CD vs Flux" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Application CR 与 Argo CD vs Flux 选型", C.bgLight, "规模化交付");

    // 左侧：Application CR 示例
    s.addText("声明式 Application CR（自动清理与漂移自愈）", {
      x: 0.55, y: 1.06, w: 4.45, h: 0.24,
      fontSize: 10.4, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.55, 1.34, 4.45, 3.24, [
      "apiVersion: argoproj.io/v1alpha1",
      "kind: Application",
      "metadata:",
      "  name: shop-prod",
      "  namespace: argocd",
      "  finalizers:",
      "  - resources-finalizer.argoproj.io",
      "spec:",
      "  source:",
      "    repoURL: https://github.com/org/gitops.git",
      "    targetRevision: main",
      "    path: apps/shop/overlays/prod",
      "  destination:",
      "    server: https://kubernetes.default.svc",
      "    namespace: prod",
      "  syncPolicy:",
      "    automated:",
      "      prune: true      # 删 Git 自动清孤儿",
      "      selfHeal: true   # 人工改坏自动拉回",
      "    syncOptions:",
      "    - CreateNamespace=true",
      "    - ServerSideApply=true  # 对齐 Helm v4",
    ].join("\n"), 8.0);

    // 右上：Argo CD vs Flux
    s.addText("Argo CD vs Flux 选型对比（均为 CNCF 毕业项目）", {
      x: 5.2, y: 1.06, w: 4.25, h: 0.24,
      fontSize: 10.4, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.5 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.6, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.6, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.6, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "维度", options: hdr }, { text: "Argo CD", options: hdr }, { text: "Flux", options: hdr }],
      [{ text: "UI", options: mkF(0) }, { text: "内置强 Web UI / Diff", options: celA }, { text: "纯 CLI + CRD 极轻量", options: celA }],
      [{ text: "模型", options: mkF(1) }, { text: "Application / Set", options: celB }, { text: "GitRepo + Kustomization", options: celB }],
      [{ text: "多集群", options: mkF(0) }, { text: "中心控制面统管极强", options: celA }, { text: "偏好每集群独立自治", options: celA }],
      [{ text: "场景", options: mkF(1) }, { text: "多团队可视化自助平台", options: celB }, { text: "极简原生/基础设施派", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 5.2, y: 1.34, w: 4.25, colW: [0.68, 1.82, 1.75],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.41
    });

    // 右下：App-of-Apps 与仓库解耦
    s.addText("规模化编排与仓库目录最佳实践", {
      x: 5.2, y: 3.48, w: 4.25, h: 0.24,
      fontSize: 10.4, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 5.2, 3.74, 4.25, 0.84, [
      "gitops-config/           # 与业务代码仓分离",
      "├── bootstrap/root-app.yaml  # App-of-Apps 入口",
      "├── platform/            # 网关 / cert-manager",
      "└── apps/shop/{base,overlays/{dev,prod}}/",
    ].join("\n"), 7.8);

    warnBar(s, "安全红线：GitOps 严禁明文 Secret 入库！必须使用 External Secrets Operator、Sealed Secrets 或 SOPS。", 4.74);
    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
