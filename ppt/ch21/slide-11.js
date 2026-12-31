// slide-11.js — Helm v3 → v4 升级与迁移指南（2027-02-10 EOL）
const { C, FONT, sectionTitle, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 11, title: "Helm v3 到 v4 迁移" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Helm v3 → v4 迁移指南（v3 将于 2027-02 EOL）", C.bgWhite, "重要变更");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primaryDark }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 11.5 };
    const cA = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.6, color: C.textDark, valign: "middle" };
    const cB = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 10.6, color: C.textDark, valign: "middle" };
    const mF = (i) => ({ fill: { color: i % 2 ? C.bgCard : C.bgWhite }, fontFace: FONT.SANS, fontSize: 10.6, color: C.danger, bold: true, valign: "middle" });
    const rows = [
      [{ text: "变更维度", options: hdr }, { text: "Helm v3（2027-02-10 EOL）", options: hdr }, { text: "Helm v4（v4.3.x 基线）", options: hdr }, { text: "CI/CD 迁移影响", options: hdr }],
      [{ text: "应用引擎", options: mF(0) }, { text: "Client-Side Three-Way Merge", options: cA }, { text: "默认 Server-Side Apply (SSA)", options: cA }, { text: "大幅减少字段所有权冲突", options: cA }],
      [{ text: "失败回滚参数", options: mF(1) }, { text: "--atomic / --force", options: cB }, { text: "--rollback-on-failure / --force-replace", options: cB }, { text: "流水线旧参数需批量替换", options: cB }],
      [{ text: "--wait 就绪判定", options: mF(2) }, { text: "仅内置轮询部分资源", options: cA }, { text: "改用 kstatus 并检查 CRD", options: cA }, { text: "CI 的 SA 需具备 watch 权限", options: cA }],
      [{ text: "OCI 登录地址", options: mF(3) }, { text: "部分允许带 https://", options: cB }, { text: "仅接受纯域名（如 ghcr.io）", options: cB }, { text: "带协议或路径会直接报错", options: cB }],
      [{ text: "Post-Renderer", options: mF(4) }, { text: "直接传本地脚本路径", options: cA }, { text: "改为插件机制注册调用", options: cA }, { text: "脚本需封装为 Helm 插件", options: cA }],
      [{ text: "遗留环境变量/子命令", options: mF(5) }, { text: "HELM_EXPERIMENTAL_OCI=1 / version --client", options: cB }, { text: "已移除（OCI 默认内置）", options: cB }, { text: "显式设置会直接失败", options: cB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.15, w: 8.9, colW: [1.55, 2.45, 2.65, 2.25],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: [0.42, 0.48, 0.48, 0.48, 0.48, 0.48, 0.48],
    });
    warnBar(s, "迁移利好：现有 apiVersion: v2 Chart 本身完全兼容；迁移前重点审计 CI 脚本参数与 RBAC watch 权限。", 4.76);
    slideFooter(s, "第 21 章 Helm v4 与 Kustomize");
  }
};
