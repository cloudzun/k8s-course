// slide-17.js — CKAD 五大能力域权重与 24 项考点全景
const { C, FONT, sectionTitle, card, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 17, title: "CKAD 五大能力域权重全景" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "CKAD 五大能力域权重与 24 项考点全景", C.bgLight, "CKAD 24 项考点");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.5 };
    const celA = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.8, color: C.textDark, valign: "middle" };
    const mkW = (i, hot) => ({
      fill: { color: i % 2 ? C.bgCard : C.bgWhite },
      fontFace: FONT.SANS, fontSize: 10.5, bold: true,
      color: hot ? C.danger : C.primaryDark, align: "center", valign: "middle"
    });
    const rows = [
      [{ text: "能力域（CNCF v1.37 官方大纲）", options: hdr }, { text: "权重", options: hdr }, { text: "核心考核聚焦", options: hdr }, { text: "对应章节 / 实验", options: hdr }],
      [{ text: "域 4  应用环境、配置与安全", options: celA }, { text: "25%", options: mkW(0, true) }, { text: "CRD/Operator、RBAC/SA、配额、ConfigMap/Secret、SecurityContext", options: celA }, { text: "Ch07/08/12/13/22", options: celA }],
      [{ text: "域 1  应用设计与构建", options: celB }, { text: "20%", options: mkW(1, false) }, { text: "Dockerfile 与镜像导出、工作负载选型、多容器模式、卷", options: celB }, { text: "Ch01/04/05/11", options: celB }],
      [{ text: "域 2  应用部署", options: celA }, { text: "20%", options: mkW(0, false) }, { text: "原生蓝绿/金丝雀、Deployment 滚动更新/回滚、Helm、Kustomize", options: celA }, { text: "Ch05/21（实验 05/21）", options: celA }],
      [{ text: "域 5  服务与网络", options: celB }, { text: "20%", options: mkW(1, false) }, { text: "NetworkPolicy 隔离、Service 访问排障、Ingress 规则暴露", options: celB }, { text: "Ch09/10（实验 09/10）", options: celB }],
      [{ text: "域 3  应用可观测性与维护", options: celA }, { text: "15%", options: mkW(0, false) }, { text: "API 弃用迁移、探针健康检查、CLI 资源监控、日志与排障", options: celA }, { text: "Ch04/18/19/20", options: celA }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 0.55, y: 1.08, w: 8.9, colW: [2.72, 0.85, 3.45, 1.88],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.49,
    });

    card(s, 0.55, 4.14, 8.9, 0.50, C.accent);
    s.addText("CKAD 六大增量实验直达：实验 01（镜像构建）· 04（多容器）· 05（蓝绿/金丝雀）· 10（Traefik Ingress TLS）· 18（API 迁移）· 22（CRD）", {
      x: 0.82, y: 4.19, w: 8.42, h: 0.40, fontSize: 10.0, fontFace: FONT.SANS, bold: true, color: C.textDark, valign: "middle", margin: 0,
    });

    calloutBar(s, "权重洞察：CKAD 分布均衡，85% 集中在“配置安全 + 构建 + 部署 + 网络”，其中约 75%–80% 与 CKA 底座重合。", 4.74, C.bgBlue);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
