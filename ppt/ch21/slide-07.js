// slide-07.js — Helm 核心模型与 OCI Chart 模板渲染流程（archBox 重绘）
const { C, FONT, sectionTitle, archBox, arrowRight, arrowDown, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 7, title: "OCI Chart 模板渲染流程" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "OCI Chart 仓库与 Helm v4 模板渲染全流程", C.bgWhite, "架构重绘");

    // 上排：拉取与参数合并
    archBox(s, 0.55, 1.18, 2.05, 1.25, "① OCI Registry", "Harbor / GHCR / ECR\noci://registry/chart:ver\n支持 Digest 摘要锁定", "amber");
    arrowRight(s, 2.66, 1.69, 0.36, "pull", C.accentWarm);
    archBox(s, 3.08, 1.18, 2.0, 1.25, "② Chart 包解包", "Chart.yaml + charts/\ntemplates/*.yaml\n默认 values.yaml", "blue");
    arrowRight(s, 5.14, 1.69, 0.36, "合并", C.primary);
    archBox(s, 5.56, 1.18, 1.9, 1.25, "③ Values 层叠", "默认值 < -f 文件\n< --set / --set-string\n严格遵循优先级", "slate");
    arrowRight(s, 7.52, 1.69, 0.36, "注入", C.primary);
    archBox(s, 7.94, 1.18, 1.5, 1.25, "④ Go 渲染", "模板引擎生成\n最终纯 YAML\n(helm template)", "cyan");

    // 向下折返（标注放在箭头左侧，避免超出右边界）
    arrowDown(s, 8.58, 2.48, 0.36, "", C.accent);
    s.addText("SSA 校验 / 提交", {
      x: 7.25, y: 2.5, w: 1.26, h: 0.3,
      fontSize: 9, fontFace: FONT.SANS, bold: true,
      color: C.accent, align: "right", valign: "middle", margin: 0,
    });

    // 下排（从右向左流转到集群持久化）
    archBox(s, 6.72, 2.9, 2.72, 1.22, "⑤ API Server（SSA）", "Helm v4 默认 Server-Side Apply\n消除三方 Merge 冲突\n支持 kstatus --wait 校验 CRD", "green");
    s.addText("← 记录状态", {
      x: 5.9, y: 3.36, w: 0.8, h: 0.3,
      fontSize: 9, fontFace: FONT.SANS, bold: true, color: C.accent, align: "center", valign: "middle", margin: 0
    });
    archBox(s, 3.65, 2.9, 2.25, 1.22, "⑥ Release 历史", "以 Secret 存于目标 ns\nrevision 1 → 2 → 3\n支持一键 helm rollback", "blue");
    s.addText("← 驱动部署", {
      x: 2.83, y: 3.36, w: 0.8, h: 0.3,
      fontSize: 9, fontFace: FONT.SANS, bold: true, color: C.primary, align: "center", valign: "middle", margin: 0
    });
    archBox(s, 0.55, 2.9, 2.28, 1.22, "⑦ 集群工作负载", "Deployment / Service /\nHTTPRoute / PVC\n同一 Chart 可装多 Release", "slate");

    // 底部要点卡片
    card(s, 0.55, 4.26, 8.9, 0.38, C.primary);
    s.addText("OCI 优势：镜像与 Chart 复用同一制品仓库、同一套 RBAC 与签名（Cosign），告别传统 index.yaml 并发冲突。", {
      x: 0.82, y: 4.28, w: 8.45, h: 0.34,
      fontSize: 10.8, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
    });

    calloutBar(s, "排障习惯：生产 install/upgrade 前先执行 helm template 或 --dry-run=server 预检最终渲染 YAML。", 4.76);
    slideFooter(s, "第 21 章 Helm v4 与 Kustomize");
  }
};
