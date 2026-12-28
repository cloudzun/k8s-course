// slide-07.js — 数据层：MySQL StatefulSet + Secret + PVC
const { C, FONT, sectionTitle, card, numBadge, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "content", index: 7, title: "数据层：MySQL StatefulSet" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "数据层：MySQL + Secret + PVC（StatefulSet）", C.bgLight);
    const items = [
      { t: "Secret：mysql-pass", d: "数据库密码仅存 Secret，清单零明文；生产衔接 ESO 与 etcd KMS v2 加密（第 8 / 13 章）。", c: C.primary },
      { t: "volumeClaimTemplates", d: "每个副本自动申请独立 PVC，Pod 重建后仍挂回原卷（第 10 章）。", c: C.accent },
      { t: "StatefulSet：mysql-0", d: "稳定网络标识、有序启停、env 从 secretKeyRef 注入凭据（第 5 章）。", c: C.cyan },
      { t: "Headless Service", d: "clusterIP: None 提供稳定 DNS mysql-0.mysql.wordpress.svc（第 9 章）。", c: C.accentWarm },
    ];
    const pos = [
      { x: 0.6, y: 1.2 }, { x: 5.1, y: 1.2 },
      { x: 0.6, y: 2.55 }, { x: 5.1, y: 2.55 },
    ];
    items.forEach((it, i) => {
      const p = pos[i];
      card(s, p.x, p.y, 4.3, 1.15, it.c);
      numBadge(s, p.x + 0.18, p.y + 0.2, i + 1, it.c);
      s.addText(it.t, { x: p.x + 0.78, y: p.y + 0.14, w: 3.35, h: 0.34, fontSize: 12.8, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0 });
      s.addText(it.d, { x: p.x + 0.78, y: p.y + 0.5, w: 3.35, h: 0.54, fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.25, margin: 0 });
    });
    card(s, 0.6, 3.92, 8.8, 0.64, C.primary);
    s.addText("为何不用多副本共享单 PVC？数据库需主从复制而非共享块设备——教学单副本，生产推荐主从或数据库 Operator。", {
      x: 0.9, y: 4.0, w: 8.2, h: 0.48,
      fontSize: 11.5, fontFace: FONT.SANS, color: C.textDark, valign: "middle", margin: 0
    });
    warnBar(s, "反模式警示：Deployment 跑有状态数据库 = Pod 名随机、存储难一一绑定——数据库工作负载首选 StatefulSet。", 4.76);
    slideFooter(s, "第 18 章 综合实战：WordPress 全流程");
  }
};
