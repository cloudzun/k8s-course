// slide-05.js — 基础镜像瘦身与选型矩阵
const { C, FONT, sectionTitle, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 5, title: "基础镜像瘦身与选型矩阵" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "最小化基础镜像体积与攻击面选型", C.bgLight, "CKS / CKAD");

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.6 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.9, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.9, color: C.textDark, valign: "middle" };
    const mkC = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.0, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "基础镜像类别", options: hdr }, { text: "典型体积", options: hdr }, { text: "Shell/包管", options: hdr }, { text: "CVE 面", options: hdr }, { text: "适用场景与选型判断", options: hdr }],
      [{ text: "通用发行版 (ubuntu)", options: mkC(0) }, { text: "75–120 MB", options: celA }, { text: "有 (bash/apt)", options: celA }, { text: "高", options: celA }, { text: "仅限 builder 构建阶段，严禁用于高敏生产终态", options: celA }],
      [{ text: "精简发行版 (slim)", options: mkC(1) }, { text: "50–80 MB", options: celB }, { text: "有 (sh/apt)", options: celB }, { text: "中", options: celB }, { text: "强依赖 glibc / 动态库的传统应用过渡方案", options: celB }],
      [{ text: "轻量级 (alpine)", options: mkC(0) }, { text: "5–8 MB", options: celA }, { text: "有 (ash/apk)", options: celA }, { text: "较低", options: celA }, { text: "体积敏感；注意 musl 与 glibc DNS 兼容性", options: celA }],
      [{ text: "Distroless", options: mkC(1) }, { text: "2–25 MB", options: celB }, { text: "无", options: celB }, { text: "极低", options: celB }, { text: "生产默认首选（static:nonroot 或语言专属）", options: celB }],
      [{ text: "Scratch（空镜像）", options: mkC(0) }, { text: "0 B + 产物", options: celA }, { text: "无", options: celA }, { text: "最小", options: celA }, { text: "纯静态 Go/Rust，需自行拷 CA 根证书与时区", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 1.1, w: 8.9, colW: [1.85, 1.05, 1.15, 0.85, 4.0],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.41,
    });

    const tips = [
      { x: 0.55, color: C.primary, t: "剥离“就地取材”工具", d: "移除 bash、curl、tar、perl 后，即便应用出现 RCE，攻击者也难以拉起交互壳或下载外源木马回连 C2。" },
      { x: 3.6, color: C.accent, t: "无 Shell 怎么排障？", d: "保留 bash/curl 不再是借口——使用 K8s 原生 kubectl debug 临时调试容器附加排障工具，不污染生产镜像。" },
      { x: 6.65, color: C.cyan, t: "多构建器原则一致", d: "本课程主线 nerdctl + buildkitd 与 docker build 均原生支持多阶段构建与 BuildKit --secret 凭据挂载。" },
    ];
    tips.forEach((tp) => {
      card(s, tp.x, 3.74, 2.8, 1.38, tp.color);
      s.addText(tp.t, {
        x: tp.x + 0.16, y: 3.86, w: 2.5, h: 0.3,
        fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: tp.color, margin: 0, valign: "middle",
      });
      s.addText(tp.d, {
        x: tp.x + 0.16, y: 4.2, w: 2.5, h: 0.82,
        fontSize: 9.2, fontFace: FONT.SANS, color: C.textBody, margin: 0, valign: "top", lineSpacingMultiple: 1.2,
      });
    });

    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
