// slide-06.js — 排障纪律：三条铁律
const { C, FONT, sectionTitle, card, numBadge, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "cards", index: 6, title: "排障纪律：三条铁律" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "排障纪律：三条铁律", C.bgWhite, "工程素养");
    const rules = [
      {
        n: 1, t: "报错即答案", c: C.primary,
        d: "仔细逐字读完报错信息与 Events，80% 的根因已经明文写在里面。\n\n例：0/3 nodes are available: Insufficient memory → 直接指明资源不足。",
      },
      {
        n: 2, t: "先恢复再排查", c: C.danger,
        d: "生产故障首要目标是“止血”——先回滚/扩缩容/摘流量恢复业务，同时保留现场日志与状态。\n\n严禁一边影响线上用户，一边慢慢在生产环境做实验。",
      },
      {
        n: 3, t: "一次只改一个变量", c: C.accent,
        d: "每次变更后立刻验证效果。如果同时改了镜像、探针、资源限额和环境变量，就算恢复了也永远不知道真正根因是什么。\n\n好习惯：变更前后 kubectl diff / 记录版本。",
      },
    ];
    rules.forEach((r, i) => {
      const x = 0.55 + i * 3.05;
      card(s, x, 1.32, 2.8, 3.1, r.c);
      numBadge(s, x + 0.22, 1.5, r.n, r.c);
      s.addText(r.t, {
        x: x + 0.74, y: 1.52, w: 1.9, h: 0.38,
        fontSize: 13.5, fontFace: FONT.SANS, bold: true, color: r.c, valign: "middle", margin: 0
      });
      s.addText(r.d, {
        x: x + 0.22, y: 2.08, w: 2.38, h: 2.15,
        fontSize: 10.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.32, margin: 0
      });
    });

    calloutBar(s, "切忌见到 CrashLoopBackOff 就盲目 delete pod——退避重启不会自愈配置错误，还会销毁排障现场！", 4.74);
    slideFooter(s, "第 20 章 · 故障排查与可靠性");
  }
};
