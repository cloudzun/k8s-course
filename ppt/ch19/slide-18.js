// slide-18.js — 本章小结
const { C, FONT, sectionTitle, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 18, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结", C.bgLight, "要点回顾");
    const items = [
      "新版规则：2 小时 15–20 题实操（66% 及格），PSI 允许查 kubernetes.io/docs、blog、helm.sh/docs 与 gateway-api.sigs.k8s.io",
      "三大增量焦点：Gateway API（3–5 题速记骨架与 Conditions 排障）、Helm v4/Kustomize、CRD/Operator 排查",
      "核心权重：域 5 排障（30%）+ 域 1 架构（25%）= 55%；etcd 备份恢复与 kubeadm 升级为稳拿高分盘",
      "极速武器：alias / $do / vim / kuberc（v1.38 GA）/ dry-run / jsonpath / custom-columns / tmux",
      "版本避坑：exec --、autoscale --cpu=60%、create token、WebSockets 强制、ingress-nginx EOL、Helm v4 新参数",
    ];
    items.forEach((g, i) => {
      const y = 1.18 + i * 0.66;
      numBadge(s, 0.7, y + 0.05, i + 1, i === 1 ? C.accent : C.primary);
      s.addText(g, {
        x: 1.32, y, w: 8.05, h: 0.56,
        fontSize: 12.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.2
      });
    });
    calloutBar(s, "结语：给你一个真实集群，装得起、跑得稳、查得清、守得住——CKA 证书只是你工程能力的自然证明。", 4.76);
    slideFooter(s, "第 19 章 新版 CKA 考试指南");
  }
};
