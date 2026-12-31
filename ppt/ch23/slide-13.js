// slide-13.js — CRD 与 Operator 生态（集群扩展机制）
const { C, FONT, sectionTitle, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 13, title: "CRD 与 Operator 生态" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "CRD 与 Operator：Kubernetes 的现代扩展底座", C.bgLight, "新版 CKA 考点");

    card(s, 0.58, 1.15, 4.3, 1.48, C.primary);
    s.addText("CRD（CustomResourceDefinition）", { x: 0.85, y: 1.25, w: 3.85, h: 0.3, fontSize: 12.2, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0 });
    s.addText("向 API Server 注册“新名词”与 OpenAPI Schema 校验——如 Gateway、HTTPRoute、Certificate。CRD 本身只是“数据表”，不自带执行逻辑。", {
      x: 0.85, y: 1.6, w: 3.85, h: 0.9, fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.3, margin: 0
    });

    card(s, 5.12, 1.15, 4.3, 1.48, C.accent);
    s.addText("Operator = CRD + 自定义控制器", { x: 5.4, y: 1.25, w: 3.85, h: 0.3, fontSize: 12.2, fontFace: FONT.SANS, bold: true, color: C.accent, margin: 0 });
    s.addText("把资深运维的 SOP 写成持续运行的代码：监听自定义资源变化，自动完成安装、主从切换、备份恢复、证书续期与故障自愈。", {
      x: 5.4, y: 1.6, w: 3.85, h: 0.9, fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.3, margin: 0
    });

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.2 };
    const cA = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.5, color: C.textDark, valign: "middle" };
    const cB = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.5, color: C.textDark, valign: "middle" };
    const mF = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.MONO, fontSize: 10.2, color: C.primary, bold: true, valign: "middle" });
    const rows = [
      [{ text: "代表 Operator / 扩展", options: hdr }, { text: "典型 CRD 资源", options: hdr }, { text: "自动化托管的能力", options: hdr }],
      [{ text: "Envoy Gateway", options: mF(0) }, { text: "GatewayClass / Gateway / HTTPRoute", options: cA }, { text: "声明式翻译七层路由与 Envoy 配置", options: cA }],
      [{ text: "cert-manager", options: mF(1) }, { text: "Certificate / ClusterIssuer", options: cB }, { text: "TLS 证书自动申请、校验、写入与续期", options: cB }],
      [{ text: "Prometheus Operator", options: mF(2) }, { text: "Prometheus / ServiceMonitor", options: cA }, { text: "自动发现抓取目标与告警规则热重载", options: cA }],
      [{ text: "MySQL / PG Operator", options: mF(3) }, { text: "InnoDBCluster / Cluster", options: cB }, { text: "主从复制、故障转移、定时备份与恢复", options: cB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.58, y: 2.82, w: 8.84, colW: [2.25, 3.05, 3.54],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: [0.38, 0.36, 0.36, 0.36, 0.36],
    });

    calloutBar(s, "Helm vs Operator 分工：Helm 解决“怎么打包安装（Day 1）”；Operator 解决“装完怎么自我运维（Day 2）”。", 4.76);
    slideFooter(s, "第 23 章 综合实战：WordPress 全流程");
  }
};
