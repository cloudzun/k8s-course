// slide-03.js — 分隔页：供应链威胁全景与镜像攻击面瘦身
const { divider, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 3, title: "供应链威胁全景与镜像攻击面瘦身" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 01", "供应链威胁全景与镜像瘦身", [
      "SLSA Build L0–L3 框架与“构建 → 扫描 → 签名 → 准入”六段闭环",
      "基础镜像选型：Distroless / Scratch 剥离“就地取材”工具与 CVE",
      "消除 Dockerfile 反模式，用不可变 @sha256 摘要取代 :latest",
    ]);
    slideFooter(s, "第 16 章 容器与软件供应链安全 · CKS 域 5（20%）", true);
  },
};
