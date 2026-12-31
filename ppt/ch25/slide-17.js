// slide-17.js — 4–6 周备考路线图与模拟演练
const { C, FONT, sectionTitle, card, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "roadmap", index: 17, title: "备考路线图与模拟演练" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "4–6 周备考冲刺路线图与模拟自检", C.bgWhite);
    const phases = [
      { t: "阶段一（第 1–2 周）体系建立", d: "通读教材第 1–18 章 + 完成实验 01–14 必做 Lab；重点打通装集群（01）、Pod/控制器（02–03）、Gateway API（07）与排障（10）。", c: C.primary },
      { t: "阶段二（第 3–4 周）按域刷熟", d: "按五大域计时重刷：域 1（01/09/12/13：etcd 备份 + 升级 + Helm）、域 2（02–05）、域 3（07：Gateway API/NP）、域 4（08）、域 5（10）。", c: C.cyan },
      { t: "阶段三（第 5–6 周）模拟冲刺", d: "刷完赠送的 2 次 Killer.sh 模拟（比真题难，卡 2h）；独立脱稿跑通实验 11（WordPress Gateway API）；完成 PSI 设备兼容性检测。", c: C.accentWarm },
    ];
    phases.forEach((p, i) => {
      const y = 1.15 + i * 1.0;
      card(s, 0.58, y, 8.84, 0.88, p.c);
      numBadge(s, 0.74, y + 0.22, i + 1, p.c);
      s.addText(p.t, { x: 1.38, y: y + 0.08, w: 7.8, h: 0.28, fontSize: 12.2, fontFace: FONT.SANS, bold: true, color: C.textDark, margin: 0 });
      s.addText(p.d, { x: 1.38, y: y + 0.38, w: 7.85, h: 0.44, fontSize: 10.4, fontFace: FONT.SANS, color: C.textBody, valign: "top", margin: 0, lineSpacingMultiple: 1.2 });
    });

    card(s, 0.58, 4.18, 8.84, 0.48, C.accent);
    s.addText("考前 24h 检查：✓ 证件与干净桌面   ✓ 关闭 VPN / 副屏   ✓ PSI 浏览器自检通过   ✓ 复看本套白名单链接与 7 大扣分项", {
      x: 0.84, y: 4.22, w: 8.35, h: 0.4, fontSize: 10.8, fontFace: FONT.SANS, bold: true, color: C.textDark, valign: "middle", margin: 0
    });

    calloutBar(s, "自测黄金线：不看笔记 10 分钟内完成 kubeadm 升级（v1.37→v1.38）+ etcd 备份恢复 + HTTPRoute 排障 = 稳过！", 4.76);
    slideFooter(s, "第 19 章 新版 CKA 考试指南");
  }
};
