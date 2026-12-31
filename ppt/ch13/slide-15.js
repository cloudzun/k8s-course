// slide-15.js — 供应链镜像安全闭环（imagePullSecrets + Cosign / Sigstore）
const { C, FONT, sectionTitle, archBox, arrowRight, codeBlock, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 15, title: "镜像与供应链安全" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "镜像安全与 Cosign 供应链闭环", C.bgLight, "供应链闭环");

    // 顶部五步供应链闭环（archBox + arrowRight）
    archBox(s, 0.55, 1.12, 1.56, 0.98, "① CI 构建", "Distroless 精简\n生成 SBOM 清单", "blue");
    arrowRight(s, 2.15, 1.5, 0.24, "", C.primary);
    archBox(s, 2.43, 1.12, 1.56, 0.98, "② 漏洞扫描", "Trivy / Grype\n阻断 Critical CVE", "amber");
    arrowRight(s, 4.03, 1.5, 0.24, "", C.accentWarm);
    archBox(s, 4.31, 1.12, 1.56, 0.98, "③ Cosign 签名", "OIDC 无密钥 / KMS\n随镜像存 OCI 仓库", "cyan");
    arrowRight(s, 5.91, 1.5, 0.24, "", C.cyan);
    archBox(s, 6.19, 1.12, 1.56, 0.98, "④ 准入验签", "Kyverno verifyImages\n锁定 @sha256 摘要", "green");
    arrowRight(s, 7.79, 1.5, 0.24, "", C.accent);
    archBox(s, 8.07, 1.12, 1.38, 0.98, "⑤ 运行时防御", "只读根 + seccomp\nFalco (eBPF) 告警", "slate");

    // 下部：左 imagePullSecrets，右 Cosign 与摘要最佳实践
    s.addText("私有仓库凭据：imagePullSecrets（命名空间级 Secret）", {
      x: 0.55, y: 2.34, w: 5.2, h: 0.26,
      fontSize: 11, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.55, 2.66, 5.25, 1.92,
`# ① 在目标命名空间创建仓库凭据（每个 ns 单独建）
kubectl create secret docker-registry regcred -n app-prod \\
  --docker-server=registry.company.internal \\
  --docker-username=<user> --docker-password=<token>

# ② Pod 显式引用（也可配到 ServiceAccount 自动继承）
spec:
  imagePullSecrets:
  - name: regcred`, 8.8);

    archBox(s, 6.02, 2.66, 3.43, 0.9, "Cosign / Sigstore 供应链要点", "防镜像标签被篡改或构建投毒\n签名作为 OCI Artifact 随镜像流转", "cyan");
    archBox(s, 6.02, 3.68, 3.43, 0.9, "生产高敏推荐：锁定 @sha256", "不可变摘要替代 :v1.2 可变标签\n结合 Falco 捕获意外 /bin/sh 行为", "green");

    warnBar(s, "提示：imagePullSecrets 按命名空间生效；仅禁 :latest 无法防投毒，高敏业务应引入 Cosign 签名与准入验签。", 4.8);
  }
};
