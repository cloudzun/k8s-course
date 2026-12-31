// slide-16.js — 企业发布流程与供应链安全
const { C, FONT, sectionTitle, archBox, arrowRight, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 16, title: "企业发布流程" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "企业发布流程：CI 构建 + OCI 签名 + GitOps 交付", C.bgLight, "生产闭环");

    // 5 步流水线（archBox + 矢量右箭头）
    const steps = [
      { t: "① 构建镜像", d: "多阶段构建\n不可变 Tag/SHA", th: "slate" },
      { t: "② 漏洞与签名", d: "Trivy 扫描\nCosign 签名", th: "amber" },
      { t: "③ 推 OCI 制品", d: "镜像 + Chart\n统一存 Harbor", th: "blue" },
      { t: "④ 更新 Git", d: "自动提 PR 改\nvalues-<env>", th: "cyan" },
      { t: "⑤ 集群 Pull", d: "Argo CD/Flux\nSSA + 自愈", th: "green" },
    ];
    steps.forEach((st, i) => {
      const x = 0.52 + i * 1.84;
      archBox(s, x, 1.25, 1.6, 1.18, st.t, st.d, st.th);
      if (i < 4) {
        arrowRight(s, x + 1.62, 1.73, 0.2, "", C.primary);
      }
    });

    // 多环境卡片
    card(s, 0.52, 2.72, 8.96, 1.1, C.primary);
    s.addText("多环境推进策略：一套 Helm Chart 驱动 dev → staging → prod（差异全收口在 Git Overlay / values）", {
      x: 0.8, y: 2.82, w: 8.4, h: 0.3,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    s.addText("• dev：自动同步最新提交，单副本，测试域名    • staging：集成验收，双副本，模拟生产配置\n• prod：PR 审批 + 固定版本号/Digest，多副本 + HPA/PDB + TLS（严禁 latest 标签）", {
      x: 0.8, y: 3.16, w: 8.4, h: 0.58,
      fontSize: 10.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.32, margin: 0,
    });

    // 供应链安全三防线
    const sec = [
      { t: "防篡改", d: "Chart 与镜像用 Cosign 签名 + Digest 锁定", c: C.accent },
      { t: "防投毒", d: "私有 OCI 仓启用 RBAC 隔离与 Trivy 门禁", c: C.accentWarm },
      { t: "防误删", d: "Git PR 审查 + Argo CD Self-Heal 回滚", c: C.cyan },
    ];
    sec.forEach((sc, i) => {
      const x = 0.52 + i * 3.04;
      card(s, x, 4.02, 2.86, 0.62, sc.c);
      s.addText(sc.t + "：" + sc.d, {
        x: x + 0.16, y: 4.06, w: 2.58, h: 0.54,
        fontSize: 10, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0,
      });
    });

    calloutBar(s, "安全底线：CI 与集群之间最小权限解耦——镜像签发用 OIDC 免密，部署端启用只读拉取 + 准入校验。", 4.78);
    slideFooter(s, "第 17 章 Helm v4 与 Kustomize");
  }
};
