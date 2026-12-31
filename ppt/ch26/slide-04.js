// slide-04.js — PSI 官方文档白名单与考场纪律
"use strict";
const { C, FONT, sectionTitle, card, pillTag, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "twoCol", index: 4, title: "PSI 白名单与考场纪律" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "PSI 白名单文档与考场纪律", C.bgLight, "合规红线");

    // 左卡：全局基础白名单 8 大域名
    card(s, 0.55, 1.12, 4.38, 3.45, C.primary);
    pillTag(s, 0.78, 1.28, 2.35, "基础全局白名单（LF 现行）", C.bgBlue, C.primary);
    const domains = [
      "• https://kubernetes.io/docs/（禁点外链）",
      "• https://kubernetes.io/blog/",
      "• https://falco.org/docs/（规则语法参考）",
      "• https://kubernetes-sigs.github.io/bom/cli-reference/",
      "• https://etcd.io/docs/",
      "• https://docs.cilium.io/",
      "• https://istio.io/latest/docs/",
      "• https://kubernetes.github.io/ingress-nginx/",
      "  user-guide/nginx-configuration/（暂留兼容）",
    ];
    s.addText(domains.join("\n"), {
      x: 0.78, y: 1.72, w: 3.98, h: 2.68,
      fontSize: 9.7, fontFace: FONT.MONO, color: C.textDark,
      valign: "top", margin: 0, lineSpacingMultiple: 1.42,
    });

    // 右上卡：Quick Reference 与本地资料
    card(s, 5.12, 1.12, 4.33, 1.56, C.accentWarm);
    pillTag(s, 5.35, 1.26, 2.4, "Quick Reference 授权边界", C.bgWarn, C.accentWarm);
    s.addText("• Trivy、AppArmor 等未进全局白名单的工具文档，以具体题面 Quick Reference 框内链接为准。\n• 允许查阅终端预装 man、/usr/share/ 文档与 kubectl explain（浏览器加载慢，优先练熟速写卡）。", {
      x: 5.35, y: 1.66, w: 3.9, h: 0.9,
      fontSize: 9.6, fontFace: FONT.SANS, color: C.textBody,
      valign: "middle", margin: 0, lineSpacingMultiple: 1.28,
    });

    // 右下卡：多集群与 SSH 三纪律
    card(s, 5.12, 2.86, 4.33, 1.71, C.accent);
    pillTag(s, 5.35, 3.0, 2.1, "多集群 · SSH · 工具纪律", C.bgAccent, C.accent);
    s.addText("1. 先切 context 再动手：kubectl config use-context <名>\n2. 非嵌套 SSH + 显式提权：ssh <节点> → sudo -i，完事连续 exit 回 base 机\n3. 预装工具即开即用：kube-bench / trivy / falco / apparmor_parser / crictl / strace / jq / cosign", {
      x: 5.35, y: 3.4, w: 3.9, h: 1.06,
      fontSize: 9.5, fontFace: FONT.SANS, color: C.textBody,
      valign: "middle", margin: 0, lineSpacingMultiple: 1.28,
    });

    warnBar(s, "红线警示：切错集群 context 整题 0 分！擅自手敲打开未授权域名（如 trivy.dev）可能触发监考警告甚至终止考试。", 4.76);
    slideFooter(s, "第 26 章 · CKS 安全专家考试指南与攻防速查");
  },
};
