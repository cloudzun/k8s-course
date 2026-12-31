// slide-12.js — 传统 Push 式 CI/CD vs 拉取式（Pull）GitOps
const { C, SHAPE, FONT, sectionTitle, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "compare", index: 12, title: "Push 式 CI/CD vs Pull 式 GitOps" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "传统 Push 式 CI/CD vs Pull 式 GitOps", C.bgLight, "OpenGitOps");

    // 左侧红框：Push 式三大隐患
    card(s, 0.55, 1.12, 4.25, 3.42, C.danger);
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.72, y: 1.24, w: 3.9, h: 0.34,
      rectRadius: 0.05, fill: { color: C.bgDanger }
    });
    s.addText("传统 Push 式（Jenkins / GitLab 直连集群）", {
      x: 0.72, y: 1.24, w: 3.9, h: 0.34,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.danger, align: "center", valign: "middle", margin: 0
    });
    const pushPts = [
      { t: "1. 安全攻击面过大", d: "外部 CI 必须持有生产集群 cluster-admin 写凭据，一旦 CI 服务器沦陷，等同整座集群失守。" },
      { t: "2. 状态漂移无人察觉", d: "有人手工 kubectl edit 改了副本数，不重跑 CI 就长期脱节，下次发版还会意外覆盖热修。" },
      { t: "3. 审计与回滚割裂", d: "线上到底跑着哪版配置需翻查 CI 日志拼凑真相，缺乏单一可信事实源。" },
    ];
    pushPts.forEach((p, i) => {
      const y = 1.78 + i * 0.88;
      s.addText(p.t, {
        x: 0.76, y, w: 3.84, h: 0.24,
        fontSize: 10.5, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0
      });
      s.addText(p.d, {
        x: 0.76, y: y + 0.24, w: 3.84, h: 0.56,
        fontSize: 9.4, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.22, margin: 0
      });
    });

    // 右侧绿框：OpenGitOps 四大原则
    card(s, 5.2, 1.12, 4.25, 3.42, C.accent);
    s.addShape(SHAPE.ROUND_RECT, {
      x: 5.37, y: 1.24, w: 3.9, h: 0.34,
      rectRadius: 0.05, fill: { color: C.bgAccent }
    });
    s.addText("Pull 式 GitOps（OpenGitOps 四大原则）", {
      x: 5.37, y: 1.24, w: 3.9, h: 0.34,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: "065F46", align: "center", valign: "middle", margin: 0
    });
    const pullPts = [
      { t: "① 声明式（Declarative）", d: "应用、路由、配额、网络策略乃至插件全部声明式描述。" },
      { t: "② 版本化且不可变", d: "Git 为唯一事实源，PR 审批留痕，回滚只需 git revert。" },
      { t: "③ 自动拉取（Pulled Automatically）", d: "集群内控制器主动 Pull Git/OCI，外部 CI 零生产写凭据。" },
      { t: "④ 持续调和（Continuously Reconciled）", d: "比对期望与实际，发现 OutOfSync 立即告警或 selfHeal。" },
    ];
    pullPts.forEach((p, i) => {
      const y = 1.72 + i * 0.69;
      s.addText(p.t, {
        x: 5.42, y, w: 3.84, h: 0.22,
        fontSize: 10.2, fontFace: FONT.SANS, bold: true, color: "065F46", margin: 0
      });
      s.addText(p.d, {
        x: 5.42, y: y + 0.22, w: 3.84, h: 0.4,
        fontSize: 9.2, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.18, margin: 0
      });
    });

    calloutBar(s, "安全边界跃迁：外部 CI 权限止步于“推镜像到 OCI + 提 PR 到 Git 配置仓库”，集群内控制器闭环拉取收敛。", 4.74);
    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
