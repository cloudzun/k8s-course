// slide-03.js — 分隔页 19.1
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 3, title: "新版 CKA 考试概览与环境规则" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "19.1", "新版 CKA 考试概览与环境规则", [
      "120 分钟 · 15–20 道实操题 · 66% 及格 · 有效期 2 年（含 1 次免费补考）",
      "PSI Secure Browser 允许查阅官方白名单文档（告别“纯盲考”误区）",
      "远程桌面操作铁律：每题先 use-context 切换 + 严禁嵌套 SSH"
    ]);
  }
};
