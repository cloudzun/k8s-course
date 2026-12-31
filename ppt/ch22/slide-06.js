// slide-06.js — 多版本演进、CEL 跨字段校验与 Aggregated API 选型
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 6, title: "多版本演进与 CEL 校验" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "多版本演进、CEL 校验与扩展选型", C.bgWhite, "Schema 契约");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.8 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.1, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.1, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 9.0, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    // 左上：served / storage 黄金法则
    s.addText("多版本演进法则（v1alpha1 → v1beta1 → v1）", {
      x: 0.55, y: 1.06, w: 4.4, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addTable([
      [{ text: "字段", options: hdr }, { text: "数量约束", options: hdr }, { text: "演进含义", options: hdr }],
      [{ text: "served: true", options: mkF(0) }, { text: "允许多个", options: celA }, { text: "过渡期新旧 API 并行读写", options: celA }],
      [{ text: "storage: true", options: mkF(1) }, { text: "严格仅 1 个", options: celB }, { text: "写入 etcd 的唯一持久化版本", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.34, w: 4.45, colW: [1.18, 1.02, 2.25],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.44
    });

    // 左下：CRD vs Aggregated API Server
    s.addText("扩展机制选型：CRD vs Aggregated API Server", {
      x: 0.55, y: 2.86, w: 4.45, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    s.addTable([
      [{ text: "维度", options: hdr }, { text: "CRD（95% 场景）", options: hdr }, { text: "Aggregated API", options: hdr }],
      [{ text: "成本", options: mkF(0) }, { text: "一份 YAML，免维护进程", options: celA }, { text: "独立服务与 TLS 证书", options: celA }],
      [{ text: "存储", options: mkF(1) }, { text: "自动托管于 etcd", options: celB }, { text: "可自定义后端/内存", options: celB }],
      [{ text: "场景", options: mkF(0) }, { text: "声明式控制对象", options: celA }, { text: "高频指标流(metrics)", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 3.14, w: 4.45, colW: [0.68, 1.92, 1.85],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.36
    });

    // 右侧：CEL 跨字段校验 + 不可变字段 + 高频命令
    s.addText("CEL 跨字段校验与不可变字段（免写 Webhook）", {
      x: 5.2, y: 1.06, w: 4.25, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 5.2, 1.34, 4.25, 2.02, [
      "spec:",
      "  x-kubernetes-validations:",
      "  - rule: \"self.retentionDays <= 30 ||",
      "           self.storageClass != 'local-path'\"",
      "    message: \"超过30天禁止存 local-path\"",
      "  properties:",
      "    targetService:",
      "      x-kubernetes-validations:",
      "      - rule: \"self == oldSelf\"",
      "        message: \"创建后不允许原地修改\"",
    ].join("\n"), 8.3);

    s.addText("高频发现与排查命令", {
      x: 5.2, y: 3.48, w: 4.25, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 5.2, 3.74, 4.25, 0.88, [
      "kubectl api-resources --api-group=db.example.com",
      "kubectl explain httproute.spec.rules.backendRefs",
      "kubectl describe crd backups.db.example.com",
    ].join("\n"), 7.9);

    warnBar(s, "生产红线：严禁随意 kubectl delete crd（级联销毁全集群所有同名 CR）；升级务必“先升 CRD，再升控制器”。", 4.74);
    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
