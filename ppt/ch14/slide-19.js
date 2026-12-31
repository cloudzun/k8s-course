// slide-19.js — 本章小结
const { C, FONT, sectionTitle, numBadge } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 19, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结", C.bgLight);
    const items = [
      "三大独立 CA 信任链：集群主 CA / etcd 专属 CA / 聚合代理 CA（根 10 年，叶子 1 年）；ca.key / sa.key 严控 600",
      "证书续期：控制面 kubeadm certs renew all（同步重生成 admin.conf）；Worker kubelet 默认自动轮换",
      "etcd 静态加密：教学用 aescbc + identity 兜底；生产首选 KMS v2 信封加密（DEK 本地加密 + KEK 云端托管）",
      "kubelet 安全：关闭匿名与 10255 只读口，认证授权全 Webhook 委托 apiserver（TokenReview + SAR）",
      "API Server 审计：四阶段（omitStages 跳过 RequestReceived 砍半日志量）；secrets 最高仅记 Metadata",
      "CIS Benchmark 与纵深防御：kube-bench 自动化核查，串联网络隔离 → 身份 RBAC → 准入加固 → 基础设施审计",
    ];
    items.forEach((g, i) => {
      const y = 1.2 + i * 0.58;
      numBadge(s, 0.7, y + 0.04, i + 1);
      s.addText(g, {
        x: 1.32, y, w: 8.1, h: 0.5,
        fontSize: 11.4, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.15
      });
    });
    s.addText("衔接：第 15 章进阶操作系统/内核加固与 mTLS（运维见第 18 章）与运维（etcd 快照备份恢复、节点排空 drain 与 kubeadm 版本升级）。", {
      x: 0.6, y: 4.95, w: 8.8, h: 0.36, fontSize: 10.6, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0
    });
  }
};
