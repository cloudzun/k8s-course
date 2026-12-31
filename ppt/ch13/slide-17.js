// slide-17.js — 全景对比：PSA vs CEL 原生策略 vs Kyverno / OPA Gatekeeper
const { C, FONT, sectionTitle, card, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 17, title: "PSA vs CEL vs Webhook 策略对比" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "PSA vs CEL vs Kyverno / OPA", C.bgLight, "选型对比");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.8, color: C.primary, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "对比维度", options: hdr }, { text: "内置 PSA", options: hdr }, { text: "ValidatingAdmissionPolicy (CEL)", options: hdr }, { text: "Kyverno / OPA Gatekeeper", options: hdr }],
      [{ text: "执行位置", options: mkF(0) }, { text: "apiserver 进程内", options: celA }, { text: "apiserver 进程内（GA）", options: celB }, { text: "外部 Webhook Pod（HTTP）", options: celA }],
      [{ text: "延迟 / 故障域", options: mkF(1) }, { text: "极低 · 无外部依赖", options: celB }, { text: "微秒/毫秒级 · 零锁死风险", options: celA }, { text: "较高 · 需保障 HA 与 TLS 证书", options: celB }],
      [{ text: "策略语言", options: mkF(0) }, { text: "预置 3 级（不可定制）", options: celA }, { text: "CEL 表达式（强类型简洁）", options: celB }, { text: "Kyverno YAML / OPA Rego", options: celA }],
      [{ text: "管辖资源", options: mkF(1) }, { text: "仅 Pod 安全标准", options: celB }, { text: "任意 K8s 资源与 CRD", options: celA }, { text: "任意 K8s 资源与 CRD", options: celB }],
      [{ text: "Mutate 修改", options: mkF(0) }, { text: "不支持", options: celA }, { text: "仅校验（MutatingPolicy 演进中）", options: celB }, { text: "完整支持（改字段/生成资源）", options: celA }],
      [{ text: "镜像签名验签", options: mkF(1) }, { text: "不支持", options: celB }, { text: "不支持（无法发起外部查签）", options: celA }, { text: "原生支持（直验 Cosign）", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.12, w: 8.9, colW: [1.35, 2.05, 2.75, 2.75],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.42
    });

    // 三层选型建议卡
    const tiers = [
      { x: 0.55, c: C.primary, t: "第一层（必开）· PSA", d: "锁定 v1.38 版本标签\n守住 baseline/restricted 底线" },
      { x: 3.6, c: C.cyan, t: "第二层（优先）· CEL", d: "禁 :latest / 仓库白名单 / limits\n性能最优、零额外组件运维" },
      { x: 6.65, c: C.accent, t: "第三层（按需）· Webhook", d: "需 Mutate / 自动生成资源 /\nCosign 签名校验时引 Kyverno" },
    ];
    tiers.forEach((tr) => {
      card(s, tr.x, 4.18, 2.8, 0.52, tr.c);
      s.addText(tr.t + "\n" + tr.d, {
        x: tr.x + 0.16, y: 4.21, w: 2.55, h: 0.46,
        fontSize: 8.4, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.12
      });
    });

    calloutBar(s, "一句话决策：Pod 基线用 PSA，纯资源校验优先用原生 CEL，复杂变更与镜像验签再引入 Kyverno / OPA。", 4.84);
  }
};
