// slide-07.js — Helm v4 / Kustomize 与 CRD / Operator 考点速查
const { C, FONT, sectionTitle, card, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 7, title: "Helm Kustomize 与 CRD 考点" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Helm v4 / Kustomize 与 CRD 排查高频考点", C.bgWhite, "新版增量");

    // 左列：Helm v4 & Kustomize
    card(s, 0.55, 1.12, 4.35, 3.48, C.primary);
    s.addText("Helm v4 & Kustomize（考场常用命令）", { x: 0.8, y: 1.22, w: 3.9, h: 0.3, fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    codeBlock(s, 0.78, 1.58, 3.9, 2.38,
      "# Helm（先 template 预览再装，查 helm.sh/docs）\n" +
      "helm repo add bitnami https://charts.bitnami.com/bitnami\n" +
      "helm template app ./chart -f values-prod.yaml\n" +
      "helm install app repo/chart -n ns --create-namespace\n" +
      "helm upgrade app repo/chart --set replicaCount=3\n" +
      "helm rollback app 1 -n ns\n\n" +
      "# Kustomize（kubectl 内置 -k）\n" +
      "kubectl kustomize overlays/prod > rendered.yaml\n" +
      "kubectl apply -k overlays/prod",
      8.7);
    s.addText("避坑：考场先跑 helm version 区分 v3/v4（v4 已将 --atomic/--force 改为 --rollback-on-failure/--force-replace）。", {
      x: 0.78, y: 4.02, w: 3.9, h: 0.5, fontSize: 9.5, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.22, margin: 0
    });

    // 右列：CRD & Operator 排查
    card(s, 5.1, 1.12, 4.35, 3.48, C.accent);
    s.addText("CRD 与 Operator（查看、导出与排查）", { x: 5.35, y: 1.22, w: 3.9, h: 0.3, fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0 });
    codeBlock(s, 5.33, 1.58, 3.9, 2.38,
      "# 1. 查集群已安装 CRD 与导出到题目指定文件\n" +
      "kubectl get crd | grep -i cert\n" +
      "kubectl get crd <name> -o yaml > ~/crd.yaml\n\n" +
      "# 2. 查 CRD Schema 文档（无需翻源码）\n" +
      "kubectl explain certificate.spec --recursive\n\n" +
      "# 3. 排查 CR 未生效 / 状态异常\n" +
      "kubectl get <cr-kind> -A\n" +
      "kubectl describe <cr-kind> <name> -n <ns>\n" +
      "kubectl logs -n <op-ns> deploy/<operator>",
      8.7);
    s.addText("考点常见题型：列出某组件 CRD、用 explain 提取 spec 字段解释写入文件、安装/升级 Helm Chart 并指定 ns。", {
      x: 5.33, y: 4.02, w: 3.9, h: 0.5, fontSize: 9.5, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.22, margin: 0
    });

    calloutBar(s, "白名单提示：考场可访问 https://helm.sh/docs 快速核对 Helm 子命令与 values 示例。", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
