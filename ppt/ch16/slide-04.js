// slide-04.js — SLSA 框架与供应链安全六段闭环（calloutBar #1）
const { C, SHAPE, FONT, sectionTitle, card, archBox, arrowRight, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 4, title: "SLSA 框架与供应链安全闭环" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "SLSA 等级与供应链安全六段闭环", C.bgWhite, "核心架构图");

    // 上方：SLSA Build L0–L3 四级卡片
    const levels = [
      { x: 0.55, color: C.danger, title: "Build L0 · 无保障", desc: "手工打包，无自动化脚本，无法追溯制品来源与构建参数" },
      { x: 2.82, color: C.accentWarm, title: "Build L1 · 来源证明", desc: "脚本化自动构建，产出 Provenance 记录仓库、commit 与命令" },
      { x: 5.09, color: C.cyan, title: "Build L2 · 托管签名", desc: "在受托管 CI 平台构建，构建平台对来源证明数字签名防伪造" },
      { x: 7.36, color: C.accent, title: "Build L3 · 强隔离", desc: "每次构建临时隔离，签名密钥与用户代码严格隔离防篡改" },
    ];
    levels.forEach((lv) => {
      card(s, lv.x, 1.08, 2.09, 1.24, lv.color);
      s.addText(lv.title, {
        x: lv.x + 0.14, y: 1.18, w: 1.84, h: 0.28,
        fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: lv.color, valign: "middle", margin: 0,
      });
      s.addText(lv.desc, {
        x: lv.x + 0.14, y: 1.5, w: 1.84, h: 0.72,
        fontSize: 9.0, fontFace: FONT.SANS, color: C.textBody, valign: "top", margin: 0, lineSpacingMultiple: 1.2,
      });
    });

    // 下方：六段闭环流程框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 2.52, w: 8.9, h: 2.04,
      rectRadius: 0.06, fill: { color: C.bgLight }, line: { color: C.border, width: 1 },
    });
    s.addText("Kubernetes 供应链六段闭环（每一段均以前一段产出的 @sha256 不可变摘要为锚点）", {
      x: 0.72, y: 2.6, w: 8.5, h: 0.26,
      fontSize: 10.0, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    archBox(s, 0.72, 2.98, 1.78, 1.26, "① 构建与瘦身", "安全 Dockerfile\n多阶段 / Distroless\n产出 @sha256", "blue");
    arrowRight(s, 2.55, 3.5, 0.3, "OCI", C.primary);
    archBox(s, 2.9, 2.98, 1.82, 1.26, "② 扫描与物料", "生成 SBOM\nTrivy / Kubesec\nKubeLinter 审计", "amber");
    arrowRight(s, 4.77, 3.5, 0.3, "过审", C.accentWarm);
    archBox(s, 5.12, 2.98, 1.82, 1.26, "③ 签名与存储", "Cosign 签 @sha256\n镜像 + 签名 + SBOM\n共入私有仓库", "green");
    arrowRight(s, 6.99, 3.5, 0.3, "验签", C.accent);
    archBox(s, 7.34, 2.98, 1.94, 1.26, "④ 准入与运行", "ImagePolicyWebhook\nCEL / Kyverno 门禁\n→ 运行期接 Falco", "cyan");

    // 金句条 calloutBar #1
    calloutBar(s, "核心认知：供应链安全回答四个递进问题——装得够少吗、里面有什么、是不是正品、集群放不放它进来。", 4.8);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
