// slide-21.js — 本章小结
const { C, FONT, sectionTitle, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 21, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结", C.bgLight, "要点回顾");
    const items = [
      "考试规则：CKA/CKAD 均 2 小时实操（66% 及格），PSI 允许查 kubernetes.io/docs、blog、helm.sh/docs 与 gateway-api.sigs.k8s.io",
      "CKA 核心：域 5 排障（30%）+ 域 1 架构（25%）= 55%；重点攻克 Gateway API、etcd 备份恢复、kubeadm 升级与 CRD 排查",
      "CKAD 增量：约 75%–80% 与 CKA 重合，仅需补齐镜像构建/导出、多容器模式、蓝绿/金丝雀、API 迁移、Capabilities 与 Ingress",
      "极速武器：alias / $do / vim / kuberc（v1.38 GA）/ dry-run / jsonpath / custom-columns / tmux",
      "版本避坑：exec --、autoscale --cpu=60%、create token、WebSockets 强制、ingress-nginx EOL、Helm v4 新参数",
    ];
    items.forEach((g, i) => {
      const y = 1.18 + i * 0.66;
      numBadge(s, 0.7, y + 0.05, i + 1, i === 2 ? C.accent : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.56,
        fontSize: 11.8, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.2
      });
    });
    calloutBar(s, "下一章：第 26 章 CKS 安全专家考试指南与攻防速查——完成“三证合一”最后一跃！", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
