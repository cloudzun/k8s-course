// slide-12.js — Addons 升级管理（Envoy Gateway 替代退役 ingress-nginx）
const { C, FONT, sectionTitle, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 12, title: "Addons 升级管理" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Addons 升级管理（最容易遗漏的一环）", C.bgWhite, "v1.38 对齐");
    s.addText("kubeadm upgrade 只升级核心组件（控制面 / CoreDNS / kube-proxy / kubelet）——不会自动升级第三方 Addons：", {
      x: 0.55, y: 1.06, w: 8.9, h: 0.34,
      fontSize: 12, fontFace: FONT.SANS, color: C.textBody, margin: 0
    });

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10.5, color: C.primaryDark, bold: true, valign: "middle" });
    const rows = [
      [{ text: "Addon 组件", options: hdr }, { text: "升级核对要点", options: hdr }, { text: "风险与迁移提示", options: hdr }],
      [{ text: "CNI（Calico v3.32+）", options: mkF(0) }, { text: "查与 K8s v1.38 官方兼容矩阵，按 Operator 滚动升级", options: celA }, { text: "高风险：须选低峰期，防新建 Pod IP / 策略中断", options: celA }],
      [{ text: "CoreDNS", options: mkF(1) }, { text: "upgrade plan 提示目标版本；升级后核对 Ready", options: celB }, { text: "若改过 Corefile，提前备份 ConfigMap 防覆盖", options: celB }],
      [{ text: "Envoy Gateway\n（Gateway API）", options: mkF(0) }, { text: "先升 Gateway API CRD，再升控制器版本", options: celA }, { text: "原 ingress-nginx 已于 2026-03 归档退役 (EOL)", options: celA }],
      [{ text: "metrics-server / CSI\n/ 可观测性栈", options: mkF(1) }, { text: "随 Helm Chart 升级，核对弃用 API 告警清零", options: celB }, { text: "避免升级后监控栈失联导致“盲飞”", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.5, w: 8.9, colW: [2.1, 3.6, 3.2],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.72,
    });

    calloutBar(s, "生产教训：K8s 升级后“节点全绿但业务异常”，八成是 Addons 不兼容；存量 ingress-nginx 须规划迁往 Gateway API。", 4.74);
    slideFooter(s, "第 18 章 · 集群维护与运维");
  }
};
