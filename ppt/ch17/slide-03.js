// slide-03.js — 分隔页 17.1
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 3, title: "为什么需要应用交付工具链" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "17.1", "为什么需要应用交付工具链", [
      "裸 YAML 管理的三大痛点：重复 / 无法参数化 / 无版本管理",
      "工具链演进：Helm v4（打包发布）+ Kustomize（环境补丁）+ GitOps（持续调和）",
      "核心思想：将“不变的结构”与“变化的环境差异”彻底解耦"
    ]);
  }
};
