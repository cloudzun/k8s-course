// slide-11.js — 生产发布策略选型矩阵（衔接 Gateway API HTTPRoute）
const { C, FONT, sectionTitle, calloutBar, warnBar } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 11, title: "发布策略选型矩阵" },
  createSlide(pres) {
    const s = pres.addSlide();
    s.background = { color: C.bgWhite };
    sectionTitle(s, "生产发布策略选型矩阵", C.bgWhite, "Gateway API");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.8 };
    const celA = { fill: { color: C.bgLight }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgLight }, fontFace: FONT.SANS, fontSize: 10, color: C.primary, bold: true, valign: "middle" });
    const rows = [
      [{ text: "策略", options: hdr }, { text: "切流原理", options: hdr }, { text: "回滚速度", options: hdr }, { text: "资源开销", options: hdr }, { text: "现代 K8s 标准实现", options: hdr }],
      [{ text: "滚动更新", options: mkF(0) }, { text: "分批新旧交替（maxSurge / maxUnavailable）", options: celA }, { text: "中（反向滚动）", options: celB }, { text: "低（+1 Pod）", options: celA }, { text: "Deployment 原生 RollingUpdate", options: celB }],
      [{ text: "蓝绿部署", options: mkF(1) }, { text: "同时两套环境，瞬间全量切流", options: celB }, { text: "极快（秒级改指）", options: celA }, { text: "高（2× 资源）", options: celB }, { text: "双 Deployment + 切 Service selector / HTTPRoute", options: celA }],
      [{ text: "金丝雀发布", options: mkF(0) }, { text: "先切 5%–10% 真实流量验证，再放量", options: celA }, { text: "极快（权重归 0）", options: celB }, { text: "中（主+少量灰度）", options: celA }, { text: "双 Deployment + HTTPRoute 原生 weight（或 Argo Rollouts）", options: celB }],
      [{ text: "A/B 测试", options: mkF(1) }, { text: "按 Header / Cookie / Path 精准导流", options: celB }, { text: "极快", options: celA }, { text: "中", options: celB }, { text: "Gateway API HTTPRoute matches.headers", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS,
      x: 0.55, y: 1.15, w: 8.9, colW: [1.1, 2.35, 1.15, 1.1, 3.2],
      border: { type: "solid", pt: 0.5, color: C.border },
      rowH: 0.52,
    });
    warnBar(s, "关键变更：ingress-nginx 已于 2026-03 归档退役（EOL）！课程统一改用 Gateway API HTTPRoute 原生权重与 Header 路由替代旧注解。", 4.2);
    calloutBar(s, "回滚红线：灰度观察 ≥15 分钟；错误率 > 基线 2× 或 P99 延迟 > 基线 3× → 立即将 HTTPRoute 权重切回 100% 旧版本。", 4.78);
  }
};
