// slide-03.js — 章节分隔页
"use strict";
const { divider } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 3, title: "运行时行为分析与 Falco 架构" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "01", "运行时行为分析与 Falco 架构", [
      "安全工程第一铁律：假设突破总会发生（Assume Breach）",
      "部署前静态扫描回答“能否启动”，运行期检测回答“正在干什么”",
      "无论漏洞多隐蔽，异常操作最终都必须经过 Linux 内核系统调用",
    ]);
  },
};
