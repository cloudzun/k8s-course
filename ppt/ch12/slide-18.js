// slide-18.js — 实验演练指引（实验 12）
const { C, sectionTitle } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 18, title: "实验演练指引" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "实验演练指引（实验 12“认证与授权”Lab 1–8）");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: "Microsoft YaHei", fontSize: 10.5 };
    const celA = { fill: { color: C.bgCard }, fontFace: "Microsoft YaHei", fontSize: 9.8, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: "Microsoft YaHei", fontSize: 9.8, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: "Consolas", fontSize: 10, color: C.primary, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "实验", options: hdr }, { text: "内容", options: hdr }, { text: "对应章节", options: hdr }],
      [{ text: "Lab 1", options: mkF(0) }, { text: "查看 Kubernetes 证书目录：梳理集群 PKI 签发与过期时间", options: celA }, { text: "§12.2", options: celB }],
      [{ text: "Lab 2", options: mkF(1) }, { text: "生成用户证书及 kubeconfig：体验“认证通过但 Forbidden”", options: celB }, { text: "§12.2–12.3", options: celA }],
      [{ text: "Lab 3", options: mkF(0) }, { text: "创建 ServiceAccount：kubectl create token 短期签发机制", options: celA }, { text: "§12.2", options: celB }],
      [{ text: "Lab 4", options: mkF(1) }, { text: "给用户授权：ClusterRole / RoleBinding 三要素写法", options: celB }, { text: "§12.3", options: celA }],
      [{ text: "Lab 5", options: mkF(0) }, { text: "给 ServiceAccount 授权：命名空间级边界与跨 ns 失败对照", options: celA }, { text: "§12.3", options: celB }],
      [{ text: "Lab 6", options: mkF(1) }, { text: "安装 Web UI（Headlamp）并用 SA / Token 登录全链路演练", options: celB }, { text: "§12.2–12.4", options: celA }],
      [{ text: "Lab 7", options: mkF(0) }, { text: "kubectl auth can-i 权限验证（推荐）：impersonation 核验边界", options: celA }, { text: "§12.3 审计", options: celB }],
      [{ text: "Lab 8", options: mkF(1) }, { text: "SA 最小化与 RBAC 审计收紧（推荐）：禁用自动挂载 Token", options: celB }, { text: "CKS 加固", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: "Microsoft YaHei",
      x: 0.6, y: 1.08, w: 8.8, colW: [0.95, 6.15, 1.7],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.39,
    });
    s.addText("教学建议：Lab 2 重点体验“认证通过但 Forbidden”；Lab 4/5 对比两种 Binding 的生效范围；Lab 6 用 Headlamp 串联全章机制；Lab 8 衔接 CKS 最小权限加固。", {
      x: 0.6, y: 4.76, w: 8.8, h: 0.56, fontSize: 10.6, fontFace: "Microsoft YaHei", color: C.textMid, margin: 0, lineSpacingMultiple: 1.2
    });
  }
};
