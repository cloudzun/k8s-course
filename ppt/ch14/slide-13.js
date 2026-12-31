// slide-13.js — KMS v2 信封加密（Envelope Encryption：DEK / KEK，GA）
const { C, SHAPE, FONT, sectionTitle, archBox, arrowRight, codeBlock, calloutBar } = require("./common");
module.exports = {
  slideConfig: { type: "diagram", index: 13, title: "KMS v2 信封加密" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "KMS v2 信封加密（DEK / KEK）", C.bgWhite, "v1.29+ GA");

    // 写入加密流程（主框）
    s.addShape(SHAPE.ROUND_RECT, {
      x: 0.55, y: 1.06, w: 8.9, h: 1.62,
      rectRadius: 0.06, fill: { color: C.bgLight }, line: { color: C.border, width: 1 }
    });
    s.addText("写入加密流程：DEK（数据密钥）加密业务数据，KEK（主密钥）永不离开云端 KMS / HSM", {
      x: 0.72, y: 1.12, w: 8.5, h: 0.24,
      fontSize: 9.8, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    archBox(s, 0.72, 1.44, 2.02, 1.06, "① kube-apiserver", "本地生成随机 DEK\n加密 Secret 数据体\n（内存缓存 DEK）", "blue");
    arrowRight(s, 2.79, 1.86, 0.34, "发 DEK", C.primary);
    archBox(s, 3.18, 1.44, 1.78, 1.06, "② KMS v2 插件", "本地 Unix Socket\ngRPC 接口通信", "cyan");
    arrowRight(s, 5.01, 1.86, 0.34, "调 HSM", C.accentWarm);
    archBox(s, 5.4, 1.44, 1.82, 1.06, "③ 外部 KMS/HSM", "用 KEK 加密 DEK\n返回密文 DEK+key_id", "amber");
    arrowRight(s, 7.27, 1.86, 0.34, "落盘", C.accent);
    archBox(s, 7.66, 1.44, 1.62, 1.06, "④ etcd 存储", "密文数据 +\n密文 DEK + key_id", "green");

    // 下部左：KMS v2 配置；右：Provider 选型对比
    codeBlock(s, 0.55, 2.86, 4.45, 1.76,
`apiVersion: apiserver.config.k8s.io/v1
kind: EncryptionConfiguration
resources:
- resources: ["secrets"]
  providers:
  - kms:
      apiVersion: v2   # v1 已弃用移除
      name: corp-vault-kms
      endpoint: unix:///var/run/kmsplugin/socket.sock
      timeout: 3s
  - identity: {}       # 存量兜底放最后`, 8.6);

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.8 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.3, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.3, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.MONO, fontSize: 9.2, color: C.primary, bold: true, valign: "middle", align: "center" });
    s.addTable([
      [{ text: "Provider", options: hdr }, { text: "安全性 / 轮换", options: hdr }, { text: "适用场景", options: hdr }],
      [{ text: "identity", options: mkF(0) }, { text: "无加密（明文）", options: celA }, { text: "仅放末尾兜底读旧数据", options: celB }],
      [{ text: "aescbc", options: mkF(1) }, { text: "中（本地文件 · 轮换繁）", options: celB }, { text: "教学实验 / 离线小集群", options: celA }],
      [{ text: "secretbox", options: mkF(0) }, { text: "中（性能极高 · 本地密钥）", options: celA }, { text: "现代本地静态加密替代", options: celB }],
      [{ text: "kms v2", options: mkF(1) }, { text: "最高（KEK 托管 · key_id）", options: celB }, { text: "云上/合规企业生产首选", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 5.2, y: 2.86, w: 4.25, colW: [0.95, 1.65, 1.65],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.35
    });

    calloutBar(s, "读路径优化：apiserver 命中内存 DEK 缓存直接解密返回；未命中才按 key_id 调 KMS 解密 DEK，兼顾安全与低延迟。", 4.8);
  }
};
