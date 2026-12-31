// slide-08.js — Service 四种类型与流量路径
const { C, FONT, sectionTitle, card, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 8, title: "Service 四种类型与流量路径" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "Service 四种类型与流量路径", C.bgWhite, "选型对比");
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.6 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.7, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.7, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 10, color: C.primaryDark, bold: true, valign: "middle", align: "center" });
    const rows = [
      [{ text: "Service 类型", options: hdr }, { text: "作用域", options: hdr }, { text: "核心机制", options: hdr }, { text: "适用场景", options: hdr }],
      [{ text: "ClusterIP（默认）", options: mkF(0) }, { text: "集群内部", options: { ...celA, align: "center" } }, { text: "分配虚拟 IP（10.96.x.x），仅集群内可达", options: celA }, { text: "微服务内部互访（默认首选）", options: celA }],
      [{ text: "NodePort", options: mkF(1) }, { text: "集群外部", options: { ...celB, align: "center" } }, { text: "在所有节点开放同一端口（30000–32767）转发", options: celB }, { text: "开发测试、裸机接入外部 LB", options: celB }],
      [{ text: "LoadBalancer", options: mkF(0) }, { text: "集群外部", options: { ...celA, align: "center" } }, { text: "调用云 API 创建公网/内网 LB 指向 NodePort", options: celA }, { text: "公有云生产四层服务或网关入口", options: celA }],
      [{ text: "ExternalName", options: mkF(1) }, { text: "外部别名", options: { ...celB, align: "center" } }, { text: "返回 DNS CNAME（无 ClusterIP、不做转发）", options: celB }, { text: "封装云数据库或第三方域名", options: celB }],
    ];
    s.addTable(rows, {
      fontFace: FONT.SANS, x: 0.6, y: 1.08, w: 8.8, colW: [1.75, 1.0, 3.35, 2.7],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.48,
    });

    card(s, 0.6, 3.64, 8.8, 0.98, C.cyan);
    s.addText("外部流量访问链（NodePort 与 LoadBalancer）：", {
      x: 0.85, y: 3.72, w: 8.3, h: 0.24,
      fontSize: 10.6, fontFace: FONT.SANS, bold: true, color: C.cyan, margin: 0,
    });
    s.addText(
      "NodePort：     外部客户端 → 任意节点 IP:30080 → 内核 kube-proxy 规则 → 目标 Pod IP:80\n" +
      "LoadBalancer： 外部客户端 → 云厂商 LB 公网 IP → 节点 IP:NodePort → 内核规则 → 目标 Pod IP:80",
      {
        x: 0.85, y: 3.98, w: 8.3, h: 0.56,
        fontSize: 9.6, fontFace: FONT.MONO, color: C.textDark, margin: 0, lineSpacingMultiple: 1.32,
      }
    );

    warnBar(s, "保留真实源 IP：NodePort 跨节点转发会触发 SNAT，可设 externalTrafficPolicy: Local（仅路由本机就绪 Pod）。", 4.78);
    slideFooter(s, "第 9 章 集群内部网络、Service 与 CoreDNS · v4.0 (K8s v1.38)");
  },
};
