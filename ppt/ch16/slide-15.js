// slide-15.js — 真实生产排障微案例与本章小结（实验 16 对照）
const { C, FONT, sectionTitle, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "cases", index: 15, title: "生产排障微案例与本章小结" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "生产排障微案例与实验 16 小结", C.bgLight, "排障 & Lab 1–5");

    // 案例 1
    card(s, 0.55, 1.06, 4.32, 2.02, C.danger);
    s.addText("微案例一：Webhook 证书过期锁死全集群", {
      x: 0.72, y: 1.14, w: 3.98, h: 0.28,
      fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0,
    });
    s.addText(
      "现象：defaultAllow: false 下后端证书过期，扩容 Pod 与重启的 CoreDNS 均无法创建，报错 failed calling webhook / x509 expired。\n" +
      "排查：查 crictl logs <apiserver-cid> → 确认 admission_config.yaml 闭锁态 → openssl x509 核对到期时间。\n" +
      "根因与防复发：单点部署无监控；至少 2 副本 + cert-manager 自动轮换；纯白名单优先迁往进程内 CEL 消除死锁。",
      {
        x: 0.72, y: 1.46, w: 3.98, h: 1.54,
        fontSize: 8.8, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.18,
      }
    );

    // 案例 2
    card(s, 5.13, 1.06, 4.32, 2.02, C.accentWarm);
    s.addText("微案例二：Trivy 全量阻断引发告警风暴", {
      x: 5.3, y: 1.14, w: 3.98, h: 0.28,
      fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.gold, margin: 0,
    });
    s.addText(
      "现象：CI 强加 --severity HIGH,CRITICAL --exit-code 1，首日 70% 服务构建失败，官方基础镜像也报数十个 HIGH。\n" +
      "排查：抽检发现多为 will_not_fix / 未修复漏洞或不可达依赖库，且基础镜像半年未重建。\n" +
      "根因与防复发：缺分级治理。先收敛为 --severity CRITICAL --ignore-unfixed；推 Distroless 周度重建；.trivyignore/VEX 必填负责人与 TTL。",
      {
        x: 5.3, y: 1.46, w: 3.98, h: 1.54,
        fontSize: 8.8, fontFace: FONT.SANS, color: C.textBody, margin: 0, lineSpacingMultiple: 1.18,
      }
    );

    // 底部：本章小结 + 实验 16 Lab 1–5 速览表
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.0 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.4, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.4, color: C.textDark, valign: "middle" };
    const mkL = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.6, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "实验", options: hdr }, { text: "级别", options: hdr }, { text: "核心实操与对应本章知识点小结", options: hdr }],
      [{ text: "Lab 1", options: mkL(0) }, { text: "必做", options: celA }, { text: "Trivy image / config 扫描漏洞与替换高危镜像（左移漏洞与配置审计）", options: celA }],
      [{ text: "Lab 2", options: mkL(1) }, { text: "必做", options: celB }, { text: "Syft / Trivy 生成 SPDX 与 CycloneDX SBOM，jq 检索与 trivy sbom 离线复查", options: celB }],
      [{ text: "Lab 3", options: mkL(0) }, { text: "必做", options: celA }, { text: "Kubesec 与 KubeLinter 审计并修复缺陷 YAML 与 Dockerfile 反模式", options: celA }],
      [{ text: "Lab 4", options: mkL(1) }, { text: "必做", options: celB }, { text: "ImagePolicyWebhook 三文件联动与 defaultAllow: false + CEL 对照", options: celB }],
      [{ text: "Lab 5", options: mkL(0) }, { text: "推荐", options: celA }, { text: "Cosign 密钥对签名验签与 @sha256 摘要锁定部署（registry:2）", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 3.16, w: 8.9, colW: [0.8, 0.7, 7.4],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.27,
    });

    s.addText("衔接下一章：第 17 章《运行时威胁检测、审计溯源与应急取证》将用 Falco（modern_ebpf）守住运行期最后一块拼图。", {
      x: 0.55, y: 4.9, w: 8.9, h: 0.32,
      fontSize: 9.8, fontFace: FONT.SANS, color: C.textMid, valign: "middle", margin: 0,
    });
    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
