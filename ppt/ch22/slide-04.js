// slide-04.js — 四层抽象演进与职责边界
const { C, FONT, sectionTitle, calloutBar, card, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "table", index: 4, title: "四层抽象演进：各司其职" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "为什么需要扩展 Kubernetes：四层抽象", C.bgWhite, "核心认知");

    // 顶部三类业务意图小卡片
    const intents = [
      { title: "数据库运维意图", desc: "高可用 MySQL、凌晨 2 点全量备份、保留 7 天、主库故障自动切换", c: C.primary },
      { title: "证书生命周期意图", desc: "为域名自动签发 TLS 证书，到期前 30 天无感续期并刷新 Secret", c: C.cyan },
      { title: "持续交付意图", desc: "40 个微服务与 Git main 分支一致，人工改坏副本数几秒内自动拉回", c: C.accent },
    ];
    intents.forEach((it, i) => {
      const x = 0.55 + i * 3.04;
      card(s, x, 1.08, 2.82, 0.96, it.c);
      s.addText(it.title, {
        x: x + 0.16, y: 1.18, w: 2.52, h: 0.26,
        fontSize: 11.2, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0
      });
      s.addText(it.desc, {
        x: x + 0.16, y: 1.46, w: 2.52, h: 0.5,
        fontSize: 9.4, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.2, margin: 0
      });
    });

    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 10.2 };
    const celA = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.6, color: C.textDark, valign: "middle" };
    const celB = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.6, color: C.textDark, valign: "middle" };
    const mkF = (i) => ({ fill: { color: i % 2 ? C.bgWhite : C.bgCard }, fontFace: FONT.SANS, fontSize: 9.6, color: C.primaryDark, bold: true, valign: "middle", align: "center" });

    s.addTable([
      [{ text: "抽象层级", options: hdr }, { text: "代表手段", options: hdr }, { text: "核心解决什么问题", options: hdr }, { text: "运行形态", options: hdr }],
      [{ text: "脚本 / 命令式", options: mkF(0) }, { text: "kubectl apply / Shell / Ansible", options: celA }, { text: "临时一次性执行操作", options: celA }, { text: "人或流水线触发，执行即退出", options: celA }],
      [{ text: "打包 / 参数化", options: mkF(1) }, { text: "Helm v4 / Kustomize", options: celB }, { text: "资源复用、参数化、升级与回滚", options: celB }, { text: "部署态渲染工具，无常驻大脑", options: celB }],
      [{ text: "平台扩展", options: mkF(0) }, { text: "CRD + Operator", options: celA }, { text: "复杂领域运维固化为原生 API", options: celA }, { text: "运行态自定义控制器，7×24h 调和", options: celA }],
      [{ text: "持续交付闭环", options: mkF(1) }, { text: "GitOps（Argo CD / Flux）", options: celB }, { text: "以 Git 为唯一事实源持续纠偏", options: celB }, { text: "交付层控制器，自动 Pull 与自愈", options: celB }],
    ], {
      fontFace: FONT.SANS, x: 0.55, y: 2.24, w: 8.9, colW: [1.55, 2.25, 2.55, 2.55],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.46
    });

    calloutBar(s, "核心认知：内置资源、Operator、GitOps 本质是同一套“声明式 API + 控制循环”在不同抽象层的复用。", 4.74);
    slideFooter(s, "第 22 章 · 平台扩展与 GitOps 持续交付");
  }
};
