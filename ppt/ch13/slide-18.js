// slide-18.js — 本章小结
const { C, FONT, sectionTitle, numBadge } = require("./common");
module.exports = {
  slideConfig: { type: "summary", index: 18, title: "本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "本章小结", C.bgLight);
    const items = [
      "准入流水线：认证授权 → Mutating 变更 → Schema 校验 → Validating 校验 → etcd（先改后校）",
      "PSA（v1.38）：privileged / baseline / restricted 三级 + enforce / audit / warn 三动作，生产显式锁定 v1.38",
      "ValidatingAdmissionPolicy（CEL GA）：进程内毫秒级校验，Policy + Binding 双对象分离，替代简单 Webhook",
      "策略引擎分层：PSA 定 Pod 底线 → CEL 做纯资源校验 → Kyverno / OPA 按需负责 Mutate 与签名校验",
      "SecurityContext：runAsNonRoot / runAsUser / readOnlyRootFilesystem / drop ALL + seccompProfile",
      "供应链安全闭环：imagePullSecrets + Distroless + Trivy 扫描 + Cosign 签名 + @sha256 + Falco 运行时告警",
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
    s.addText("衔接：第 13 章上升到集群级安全加固——三大 CA 信任链、KMS v2 信封加密、审计四阶段与 CIS Benchmark。", {
      x: 0.6, y: 4.95, w: 8.8, h: 0.36, fontSize: 10.6, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0
    });
  }
};
