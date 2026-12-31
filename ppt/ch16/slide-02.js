// slide-02.js — 学习目标
const { C, FONT, sectionTitle, numBadge, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "objectives", index: 2, title: "学习目标" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "学习目标", C.bgLight, "CKS 域 5 · 20%");
    const goals = [
      "运用 SLSA 框架识别代码提交、CI 构建、镜像仓库到集群运行全链路中的关键供应链威胁",
      "识别并消除 Dockerfile 安全反模式，掌握多阶段构建、Distroless、非 root UID 与 @sha256 锁定",
      "对比 SPDX 与 CycloneDX 两大 SBOM 标准，掌握物料清单留存、离线复查与 VEX 降噪流程",
      "横向选型并协同使用 Trivy、Kubesec 与 KubeLinter，覆盖镜像、Dockerfile 与 YAML 静态分析",
      "掌握 ImagePolicyWebhook 三文件联动与 defaultAllow: false，对比 CEL 与 Kyverno verifyImages",
      "理解 Sigstore / Cosign 密钥对与无密钥 OIDC 信任模型，排查 Webhook 失联与告警风暴",
    ];
    goals.forEach((g, i) => {
      const y = 1.24 + i * 0.62;
      numBadge(s, 0.65, y + 0.05, i + 1, i < 2 ? C.primary : i < 4 ? C.cyan : C.accent);
      s.addText(g, {
        x: 1.25, y, w: 8.15, h: 0.52,
        fontSize: 12.2, fontFace: FONT.SANS,
        color: C.textDark, valign: "middle", margin: 0, lineSpacingMultiple: 1.18,
      });
    });
    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
