// slide-03.js — 分隔页：宿主机减面与网络暴露面收敛
const { divider, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 3, title: "宿主机减面与网络暴露面收敛" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 01", "宿主机减面与网络暴露面收敛", [
      "缩小攻击面：停用无关 systemd 服务，清理编译与探测工具",
      "最小权限 IAM 与 SSH 加固：禁 root、禁密码、强制公钥与 sudo 留痕",
      "端口审计与主机防火墙：ss -tulnp 基线核对 + ufw 分层放行",
    ]);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · CKS 域 3（10%）", true);
  },
};
