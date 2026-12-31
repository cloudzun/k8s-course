// slide-13.js — 现代准入对照：ImagePolicyWebhook vs CEL vs Kyverno（calloutBar #3）
const { C, FONT, sectionTitle, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 13, title: "现代镜像准入方案对照" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "ImagePolicyWebhook vs CEL vs Kyverno", C.bgLight, "选型对照");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.5, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.5, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.7, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "对比维度", options: hdr }, { text: "ImagePolicyWebhook", options: hdr }, { text: "CEL ValidatingAdmissionPolicy", options: hdr }, { text: "Kyverno verifyImages", options: hdr }],
      [{ text: "执行位置", options: mkF(0) }, { text: "外部 HTTPS Webhook", options: celA }, { text: "kube-apiserver 进程内（GA）", options: celB }, { text: "集群内独立策略控制器", options: celA }],
      [{ text: "侵入性", options: mkF(1) }, { text: "高（改启动参数 + 挂载证书）", options: celB }, { text: "零侵入（纯声明式 API 资源）", options: celA }, { text: "低（Helm 部署，不改控制面）", options: celB }],
      [{ text: "白名单/禁 latest", options: mkF(0) }, { text: "支持", options: celA }, { text: "✅ 原生极低延迟、零死锁风险", options: celB }, { text: "支持（含 PolicyReport）", options: celA }],
      [{ text: "Cosign 验签", options: mkF(1) }, { text: "需自行编写校验后端", options: celB }, { text: "❌ 不支持（无外部网络/验签）", options: celA }, { text: "✅ 开箱即用 + 自动改写摘要", options: celB }],
      [{ text: "定位建议", options: mkF(0) }, { text: "CKS 必会考点 / 老系统维护", options: celA }, { text: "生产纯白名单/标签校验首选", options: celB }, { text: "生产密码学验签治理首选", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.06, w: 8.9, colW: [1.3, 2.35, 2.75, 2.5],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.31,
    });

    codeBlock(s, 0.55, 3.04, 4.42, 1.58,
`# 现代方案 A：CEL（零外部依赖）
apiVersion: admissionregistration.k8s.io/v1
kind: ValidatingAdmissionPolicy
spec:
  failurePolicy: Fail
  validations:
  - expression: >
      object.spec.containers.all(c,
        c.image.startsWith('registry.corp.internal/')
        && !c.image.endsWith(':latest'))`, 7.9);

    codeBlock(s, 5.13, 3.04, 4.32, 1.58,
`# 现代方案 B：Kyverno verifyImages（验签）
apiVersion: kyverno.io/v1
kind: ClusterPolicy
spec:
  validationFailureAction: Enforce
  rules:
  - name: check-image-signature
    verifyImages:
    - imageReferences: ["registry.corp.internal/*"]
      mutateDigest: true
      attestors: [{ entries: [{ keys: ... }] }]`, 7.9);

    // 金句条 calloutBar #3
    calloutBar(s, "一句话决策：考场必会 ImagePolicyWebhook；v1.38 生产白名单交给 CEL，Cosign 验签与摘要改写交给 Kyverno。", 4.8);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
