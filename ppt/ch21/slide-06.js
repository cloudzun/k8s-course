// slide-06.js — 分隔页 17.2
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 6, title: "Helm v4：Kubernetes 的包管理器" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "17.2", "Helm v4：Kubernetes 的包管理器", [
      "OCI Registry 一等公民：Chart 渲染 → SSA 提交 → Release 版本化",
      "Chart 结构解剖、values 优先级与 --set-string 避坑",
      "Helm v3 → v4 迁移必读：2027-02-10 EOL 与四大破坏性变更"
    ]);
  }
};
