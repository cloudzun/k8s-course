// slide-14.js — Sigstore / Cosign 签名：密钥对与无密钥 OIDC
const { C, SHAPE, FONT, sectionTitle, card, archBox, arrowRight, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 14, title: "Sigstore / Cosign 签名原理" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Sigstore / Cosign 签名与验签信任模型", C.bgWhite, "OCI Artifact");

    // 上部双模式卡
    card(s, 0.55, 1.08, 4.3, 1.38, C.primary);
    s.addText("模式一：密钥对签名（Key-pair Signing）", {
      x: 0.74, y: 1.18, w: 3.96, h: 0.28,
      fontSize: 11.4, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    s.addText("• cosign generate-key-pair 生成 cosign.key / cosign.pub（或用 KMS）\n• CI 用私钥签镜像 @sha256 并以 OCI Artifact 存入仓库\n• 验签侧持 cosign.pub 核验来源；适合离线内网、私有集群与实验", {
      x: 0.74, y: 1.5, w: 3.96, h: 0.88,
      fontSize: 9.2, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.24,
    });

    card(s, 5.15, 1.08, 4.3, 1.38, C.accent);
    s.addText("模式二：无密钥签名（Keyless OIDC Signing）", {
      x: 5.34, y: 1.18, w: 3.96, h: 0.28,
      fontSize: 11.4, fontFace: FONT.SANS, bold: true, color: "065F46", margin: 0,
    });
    s.addText("• 彻底消灭长期静态私钥的保管、泄露与轮换难题\n• CI 凭 OIDC 身份向 Fulcio 换取约 10 分钟短期签名证书\n• 签名时间与事件写入只追加、防篡改的 Rekor 透明审计日志", {
      x: 5.34, y: 1.5, w: 3.96, h: 0.88,
      fontSize: 9.2, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.24,
    });

    // 下部：无密钥信任流程框
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 2.66, w: 8.9, h: 1.94,
      rectRadius: 0.06, fill: { color: C.bgLight }, line: { color: C.border, width: 1 },
    });
    s.addText("无密钥 OIDC 验签关键：为什么短期证书过期后，几个月后再验签依然有效？靠 Rekor 时间戳证明！", {
      x: 0.72, y: 2.74, w: 8.5, h: 0.26,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0,
    });
    archBox(s, 0.72, 3.12, 1.48, 1.18, "CI 构建任务", "GitHub Actions\n等受信任流水线", "blue");
    arrowRight(s, 2.25, 3.6, 0.28, "OIDC", C.primary);
    archBox(s, 2.58, 3.12, 1.42, 1.18, "IdP 身份源", "签发短期\nIdentity Token", "slate");
    arrowRight(s, 4.05, 3.6, 0.28, "换证", C.accentWarm);
    archBox(s, 4.38, 3.12, 1.48, 1.18, "Fulcio CA", "签发 10 分钟\n短期代码证书", "amber");
    arrowRight(s, 5.91, 3.6, 0.28, "签名", C.accent);
    archBox(s, 6.24, 3.12, 1.42, 1.18, "OCI 仓库", "镜像 @sha256\n+ 签名附件", "green");
    arrowRight(s, 7.71, 3.6, 0.24, "存证", C.cyan);
    archBox(s, 8.0, 3.12, 1.28, 1.18, "Rekor 日志", "不可篡改审计\n锁定签发时间", "cyan");

    warnBar(s, "铁律：无论哪种模式，Cosign 必须对 image@sha256:... 不可变摘要签名，严禁只签可变 :tag！", 4.8);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
