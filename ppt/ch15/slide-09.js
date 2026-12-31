// slide-09.js — AppArmor 深度实战与 Kubernetes 原生字段（v1.30+ GA）
const { C, FONT, sectionTitle, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "code", index: 9, title: "AppArmor 实战与原生字段" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "AppArmor 策略与原生 appArmorProfile", C.bgLight, "v1.30+ GA");

    // 左侧：Profile 文件 + Pod 原生 YAML
    codeBlock(s, 0.55, 1.1, 4.45, 1.85,
`# /etc/apparmor.d/k8s-deny-write
#include <tunables/global>

profile k8s-deny-write flags=(attach_disconnected) {
  #include <abstractions/base>
  file,
  deny /** w,   # 拒绝所有写入权限
}
# 加载：apparmor_parser -q /etc/apparmor.d/k8s-deny-write`, 8.3);

    codeBlock(s, 0.55, 3.08, 4.45, 1.56,
`# Pod 或容器级原生字段（推荐，容器级优先）
securityContext:
  appArmorProfile:
    type: Localhost          # RuntimeDefault / Unconfined
    localhostProfile: k8s-deny-write`, 8.9);

    // 右侧：旧 Beta 注解 vs GA 原生字段对照表
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.4 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 8.8, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 8.8, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "对比维度", options: hdr }, { text: "旧 Beta 注解（弃用）", options: hdr }, { text: "v1.30+ GA 原生字段", options: hdr }],
      [{ text: "配置位置", options: mkF(0) }, { text: "metadata.annotations", options: celA }, { text: "securityContext.appArmorProfile", options: celB }],
      [{ text: "写法格式", options: mkF(1) }, { text: "localhost/<name>", options: celB }, { text: "type: Localhost + localhostProfile", options: celA }],
      [{ text: "准入校验", options: mkF(0) }, { text: "自由文本易拼错失效", options: celA }, { text: "强类型 Schema · PSA 原生识别", options: celB }],
      [{ text: "支持取值", options: mkF(1) }, { text: "runtime/default 等", options: celB }, { text: "RuntimeDefault / Localhost / Unconfined", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 5.2, y: 1.1, w: 4.25, colW: [0.9, 1.55, 1.8],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.44,
    });

    // 右下：三种模式说明
    s.addTable([
      [{ text: "运行模式", options: hdr }, { text: "内核行为与运维用途", options: hdr }],
      [{ text: "enforce", options: mkF(0) }, { text: "严格拒绝违规并写 apparmor=\"DENIED\" 日志", options: celA }],
      [{ text: "complain", options: mkF(1) }, { text: "仅记录 ALLOWED 日志不拦截，用于上线前采集", options: celB }],
      [{ text: "unconfined", options: mkF(0) }, { text: "完全不限制（生产高敏负载严禁使用）", options: celA }],
    ], {
      fontFace: FONT.SANS, x: 5.2, y: 3.16, w: 4.25, colW: [1.15, 3.1],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.37,
    });

    warnBar(s, "关键避坑：K8s 不会自动下发 Profile——需在目标节点预先加载，且 localhostProfile 必须等于 profile 声明名而非文件名。", 4.8);
    slideFooter(s, "第 15 章 操作系统、内核加固与微服务隔离 · Kubernetes v1.38");
  },
};
