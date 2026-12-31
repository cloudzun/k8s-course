// slide-07.js — 分隔页：Linux 内核双闸门
const { divider, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "divider", index: 7, title: "Linux 内核双闸门：AppArmor 与 Seccomp" },
  createSlide(pres) {
    const s = pres.addSlide();
    divider(s, "PART 02", "AppArmor 与 Seccomp 内核双闸门", [
      "容器内进程越权防线：拦截系统调用与路径访问，压缩逃逸窗口",
      "AppArmor：Ubuntu 默认 LSM，K8s v1.30+ 原生 appArmorProfile GA",
      "Seccomp：BPF 系统调用过滤，/var/lib/kubelet/seccomp/ 相对路径",
    ]);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · CKS 域 3 / 域 4", true);
  },
};
