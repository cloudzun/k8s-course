// slide-20.js — 4–6 周双证备考路线图与模拟演练
const { C, FONT, sectionTitle, card, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "roadmap", index: 20, title: "双证备考路线图与模拟演练" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "4–6 周双证备考冲刺路线图与模拟自检", C.bgWhite);
    const phases = [
      { t: "阶段一（第 1–2 周）体系建立", d: "通读教材第 1–23 章 + 完成实验 01–23 必做 Lab；打通镜像构建（01）、装集群（03）、Pod/控制器（04–05）、网络（09–10）与排障（20）。", c: C.primary },
      { t: "阶段二（第 3–4 周）按域刷熟", d: "按 CKA/CKAD 权重计时重刷：排障（20）、etcd/升级/API 迁移（18）、Helm/CRD（21–22）、Ingress TLS/NP（10）、RBAC/PSA（12–13）。", c: C.cyan },
      { t: "阶段三（第 5–6 周）模拟冲刺", d: "卡 2h 刷完 Killer.sh（比真题难）；脱稿跑通实验 23（WordPress + 安全合规验收）；完成 PSI 设备与网络检测。", c: C.accentWarm },
    ];
    phases.forEach((p, i) => {
      const y = 1.15 + i * 1.0;
      card(s, 0.58, y, 8.84, 0.88, p.c);
      numBadge(s, 0.74, y + 0.22, i + 1, p.c);
      s.addText(p.t, { x: 1.38, y: y + 0.08, w: 7.8, h: 0.28, fontSize: 12.2, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0 });
      s.addText(p.d, { x: 1.38, y: y + 0.38, w: 7.85, h: 0.44, fontSize: 10.2, fontFace: FONT.SANS, color: C.textBody, valign: "top", margin: 0, lineSpacingMultiple: 1.2 });
    });

    card(s, 0.58, 4.18, 8.84, 0.48, C.accent);
    s.addText("考前 24h 检查：✓ 证件与干净桌面   ✓ 关闭 VPN / 副屏   ✓ PSI 浏览器自检通过   ✓ 复看白名单链接与 7 大扣分项", {
      x: 0.84, y: 4.22, w: 8.35, h: 0.4, fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.textDark, valign: "middle", margin: 0
    });

    calloutBar(s, "自测黄金线：不看笔记 10 分钟内完成 kubeadm 升级 + etcd 恢复 + HTTPRoute / Ingress 排障 = 双证稳过！", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
