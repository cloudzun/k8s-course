// slide-11.js — 分隔页 03
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 11, title: "GitOps 声明式持续交付闭环" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 03", "GitOps 声明式持续交付闭环", [
      "告别高权限 Push：由集群内控制器主动 Pull Git 期望状态",
      "Argo CD 核心架构、漂移自愈（selfHeal）与 App-of-Apps",
      "Argo CD vs Flux 选型与三大高频生产排障微案例",
    ]);
  }
};
