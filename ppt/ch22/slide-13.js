// slide-13.js — Argo CD 核心架构与漂移自愈闭环
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 13, title: "Argo CD 架构与漂移自愈" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Argo CD 核心架构与漂移自愈闭环", C.bgWhite, "v3.6 架构");

    // 外部区：Dev / CI / Git
    archBox(s, 0.55, 1.12, 1.55, 0.9, "开发者 / PR", "代码、values\n与 Overlay", "slate");
    arrowRight(s, 2.15, 1.46, 0.28, "", C.secondary);
    archBox(s, 2.48, 1.12, 1.85, 0.9, "CI 流水线", "构建推 OCI 镜像\n（无集群写凭据）", "amber");
    arrowRight(s, 4.38, 1.46, 0.42, "改 Tag", C.accentWarm);
    archBox(s, 4.86, 1.12, 2.2, 0.9, "Git 配置仓库", "唯一事实源 SSOT\nbootstrap / apps", "blue");
    arrowRight(s, 7.12, 1.46, 0.45, "Pull", C.primary);
    archBox(s, 7.62, 1.12, 1.83, 0.9, "工作负载", "Deployment / Svc\nHTTPRoute 等", "green");

    // 集群内 Argo CD 控制平面框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 2.28, w: 8.9, h: 1.82,
      rectRadius: 0.08, fill: { color: "EFF6FF" }, line: { color: C.primary, width: 1.25 }
    });
    s.addText("Kubernetes 集群内：Argo CD 控制平面（argocd 命名空间）", {
      x: 0.75, y: 2.36, w: 5.8, h: 0.26,
      fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });

    archBox(s, 0.75, 2.7, 2.02, 1.2, "Repo Server", "克隆 Git / OCI 仓库\n调用 Helm / Kustomize\n渲染纯 YAML 清单", "cyan");
    arrowRight(s, 2.82, 3.19, 0.3, "", C.cyan);
    archBox(s, 3.17, 2.7, 2.15, 1.2, "Application Controller", "v3.6 默认 Server-Side Diff\n比对期望 vs 实际\n执行 Sync / selfHeal", "green");
    arrowRight(s, 5.37, 3.19, 0.3, "", C.accent);
    archBox(s, 5.72, 2.7, 1.68, 1.2, "Redis 缓存", "加速渲染清单与\n集群资源状态比对", "slate");
    archBox(s, 7.56, 2.7, 1.7, 1.2, "API Server / UI", "Web 看板 · CLI\nRBAC · SSO 鉴权", "blue");

    // 底部 5 组件排障速查条
    const tips = [
      { n: "app-controller", d: "同步卡住 / 未自愈首选查日志" },
      { n: "repo-server", d: "鉴权失败 / Helm 渲染报错" },
      { n: "argocd-server", d: "UI 登录异常 / CLI 不通" },
      { n: "argocd-redis", d: "大规模高内存 / 缓存超时" },
      { n: "applicationset", d: "多集群 / 多环境模板展开异常" },
    ];
    tips.forEach((t, i) => {
      const x = 0.55 + i * 1.81;
      s.addShape(SHAPE.ROUND_RECT, {
        x, y: 4.28, w: 1.66, h: 0.84,
        rectRadius: 0.06, fill: { color: C.bgCard }, line: { color: C.border, width: 0.75 }
      });
      s.addText(t.n, {
        x: x + 0.08, y: 4.38, w: 1.5, h: 0.24,
        fontSize: 8.8, fontFace: FONT.MONO, bold: true, color: C.primaryDark, align: "center", margin: 0
      });
      s.addText(t.d, {
        x: x + 0.08, y: 4.64, w: 1.5, h: 0.42,
        fontSize: 8.2, fontFace: FONT.SANS, color: C.textBody, align: "center", lineSpacingMultiple: 1.15, margin: 0
      });
    });

    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
