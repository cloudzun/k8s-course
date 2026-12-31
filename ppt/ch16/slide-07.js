// slide-07.js — 可变标签 :latest 与不可变摘要 @sha256
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 7, title: "可变标签与不可变摘要锁定" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "可变标签 :latest 与 @sha256 摘要锁定", C.bgLight, "不可变锚点");

    codeBlock(s, 0.55, 1.15, 8.9, 1.48,
`# ❌ 可变标签：标签是仓库里的可变指针，扫描后若被覆盖则供应链最后一公里瞬间失效
image: registry.corp.internal/payments/api:latest

# ✅ 摘要锁定：保留人类可读 tag 作提示，containerd 实际按 SHA-256 校验（改 1 比特即拉取失败）
image: registry.corp.internal/payments/api:1.4.2@sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08`, 8.9);

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.0 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.6, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.6, color: C.textDark, valign: "middle" };
    const mkR = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 9.0, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "镜像引用形式", options: hdr }, { text: "默认 imagePullPolicy", options: hdr }, { text: "安全风险与运行行为", options: hdr }],
      [{ text: "app:latest（或无标签）", options: mkR(0) }, { text: "Always", options: celA }, { text: "每次启动强依赖仓库在线；标签被覆盖瞬间扩散全集群", options: celA }],
      [{ text: "app:1.4.2（可变语义标签）", options: mkR(1) }, { text: "IfNotPresent", options: celB }, { text: "节点 A 与节点 B 可能缓存到同名不同内容的镜像，产生幽灵差异", options: celB }],
      [{ text: "app:1.4.2@sha256:<hex>", options: mkR(0) }, { text: "IfNotPresent", options: celA }, { text: "推荐：内容寻址不可变，兼顾本地缓存速度与防覆盖完整性", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 2.86, w: 8.9, colW: [2.65, 1.75, 4.5],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.44,
    });

    warnBar(s, "CKAD & CKS 双考点：标签随时可能被改写，唯有 @sha256 内容寻址摘要能作为扫描、签名与准入的统一可信锚点。", 4.8);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · Kubernetes v1.38");
  },
};
