// slide-15.js — GitOps（Argo CD / Flux）拉取式持续交付闭环（archBox 重绘）
const { C, FONT, SHAPE, sectionTitle, archBox, arrowRight, arrowLeft, arrowDown, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 15, title: "GitOps 拉取式持续交付闭环" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "GitOps：Argo CD / Flux 拉取式持续交付闭环", C.bgWhite, "架构重绘");

    // 集群外部虚线区标签
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.48, y: 1.08, w: 3.15, h: 2.38, rectRadius: 0.08,
      fill: { color: "FFFBEB" }, line: { color: "F59E0B", width: 1, dashType: "dash" },
    });
    s.addText("集群外部（唯一可信源 SSOT）", {
      x: 0.58, y: 1.13, w: 2.95, h: 0.24,
      fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: "92400E", align: "center", margin: 0,
    });

    // 集群内部虚线区
    s.addShape(SHAPE.ROUND_RECT, {
      x: 3.92, y: 1.08, w: 5.6, h: 2.38, rectRadius: 0.08,
      fill: { color: "EFF6FF" }, line: { color: "326CE5", width: 1, dashType: "dash" },
    });
    s.addText("Kubernetes 集群内部（无需对外暴露 apiserver 写权限）", {
      x: 4.05, y: 1.13, w: 5.34, h: 0.24,
      fontSize: 9.2, fontFace: FONT.SANS, bold: true, color: "1E3A8A", align: "center", margin: 0,
    });

    // 外部节点
    archBox(s, 0.65, 1.46, 2.8, 0.82, "① Git 仓库（PR 审查）", "Helm values / Kustomize Overlay\n全部变更可审计 · 一键 Revert", "amber");
    archBox(s, 0.65, 2.46, 2.8, 0.82, "② OCI Registry", "签名容器镜像 + Chart 包\n不可变 Digest 引用", "slate");

    // 拉取箭头跨越边界
    arrowRight(s, 3.51, 1.76, 0.52, "Pull", C.primary);
    arrowRight(s, 3.51, 2.76, 0.52, "Pull", C.cyan);

    // 内部控制循环
    archBox(s, 4.1, 1.46, 2.35, 1.82, "③ GitOps 控制器\n(Argo CD / Flux)", "持续监听 Git / OCI\n• Diff（Desired vs Live）\n• Sync（SSA 自动同步）\n• Self-Heal（防手工篡改）", "blue");
    arrowRight(s, 6.51, 2.25, 0.44, "调和", C.accent);
    archBox(s, 7.02, 1.46, 2.32, 1.82, "④ API Server\n与实际工作负载", "Deployment / Service\nGateway / HTTPRoute\n实时健康状态回传\n(Synced / Healthy)", "green");

    // 底部反馈条
    arrowLeft(s, 6.51, 2.6, 0.44, "", C.accentWarm);

    // 下方 Push vs Pull 对比双卡
    card(s, 0.5, 3.64, 4.35, 0.96, C.danger);
    s.addText("传统 CI/CD Push 痛点", {
      x: 0.76, y: 3.72, w: 3.9, h: 0.28,
      fontSize: 11.5, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0,
    });
    s.addText("• CI 须持有集群高权 kubeconfig（泄密面大）\n• 部署后人工 kubectl edit 漂移无人知晓", {
      x: 0.76, y: 4.02, w: 3.9, h: 0.52,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0,
    });

    card(s, 5.15, 3.64, 4.35, 0.96, C.accent);
    s.addText("Argo CD vs Flux 选型速记", {
      x: 5.41, y: 3.72, w: 3.9, h: 0.28,
      fontSize: 11.5, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0,
    });
    s.addText("• Argo CD：带直观 Web UI / SSO，适合平台团队统一展示\n• Flux：纯声明式微控制器，轻量无缝融合 GitHub Actions", {
      x: 5.41, y: 4.02, w: 3.9, h: 0.52,
      fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0,
    });

    calloutBar(s, "核心认知：GitOps 本质是把 Kubernetes“声明式控制循环”从集群内工作负载扩展到了“整个应用交付层”。", 4.76);
    slideFooter(s, "第 17 章 Helm v4 与 Kustomize");
  }
};
