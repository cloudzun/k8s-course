// slide-10.js — Helm v4.3 高频命令与 OCI 实战
const { C, FONT, sectionTitle, card, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 10, title: "Helm v4 高频命令与回滚" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Helm v4.3 高频命令、OCI 推送与回滚", C.bgLight, "CLI 实战");
    const code = [
      "# 1. OCI 登录与安装（v4 仅接受纯域名，禁带 https://）",
      "helm registry login ghcr.io -u <user> --password-stdin",
      "helm upgrade --install wp oci://ghcr.io/org/wordpress --version 1.2.0 -n prod \\",
      "  -f values-prod.yaml --rollback-on-failure --wait",
      "",
      "# 2. 摘要锁定（防 Tag 被覆盖，生产推荐）",
      "helm pull oci://ghcr.io/org/wordpress@sha256:9f86d081...",
      "",
      "# 3. 历史查看与一键回滚 / 卸载",
      "helm history wp -n prod          # 查看 revision 1, 2, 3...",
      "helm rollback wp 1 -n prod       # 原子回滚整个应用包到 revision 1",
      "helm uninstall wp -n prod        # 卸载（默认保留历史需加 --keep-history）",
    ];
    codeBlock(s, 0.6, 1.15, 8.8, 2.75, code.join("\n"), 10.3);
    card(s, 0.6, 4.05, 8.8, 0.56, C.primary);
    s.addText("revision 机制：install → rev 1 → upgrade → rev 2 → rollback 1 → 新增 rev 3（内容同 rev 1），全程可审计可追溯。", {
      x: 0.88, y: 4.11, w: 8.28, h: 0.44,
      fontSize: 11.8, fontFace: FONT.SANS, bold: true, color: C.textDark, valign: "middle", margin: 0
    });
    calloutBar(s, "提示：helm upgrade --install 是 CI/CD 幂等标配；实验 21 同步覆盖 Helm v4.3 打包、升级与回滚。", 4.76);
    slideFooter(s, "第 21 章 Helm v4 与 Kustomize");
  }
};
