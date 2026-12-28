// slide-11.js — 版本偏斜策略与失败回滚预案
const { C, FONT, sectionTitle, card, codeBlock, warnBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "cards", index: 11, title: "版本偏斜策略与失败回滚" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "版本偏斜策略与失败回滚预案", C.bgLight, "±1 窗口");

    // 左卡：失败回滚预案
    card(s, 0.55, 1.18, 4.3, 3.32, C.danger);
    s.addText("升级失败与回滚预案", {
      x: 0.8, y: 1.32, w: 3.8, h: 0.34,
      fontSize: 14, fontFace: FONT.SANS, bold: true, color: C.danger, margin: 0
    });
    s.addText(
      "• 预检查/中途报错：先看 upgrade plan 与 journalctl -u kubelet -n 100；修复后直接重跑 upgrade apply（幂等）\n\n" +
      "• 单台 Worker 异常：单独隔离重装或重建重新 join，绝不要为 1 台 Worker 回滚整个集群\n\n" +
      "• 控制面灾难性失败：kubeadm 无 downgrade 降级命令！唯一可靠回滚 = 用升级前 etcd 快照恢复 + 回退静态清单与二进制",
      {
        x: 0.8, y: 1.76, w: 3.85, h: 2.55,
        fontSize: 10.8, fontFace: FONT.SANS, color: C.textBody, lineSpacingMultiple: 1.3, margin: 0
      }
    );

    // 右卡：版本偏斜窗口
    card(s, 5.15, 1.18, 4.3, 3.32, C.primary);
    s.addText("版本偏斜策略（严禁跨版本跳跃）", {
      x: 5.4, y: 1.32, w: 3.8, h: 0.34,
      fontSize: 14, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 5.4, 1.76, 3.8, 0.82,
      "正确：v1.37 → v1.38（每次仅升 1 个次版本）\n错误：v1.37 → v1.39（严禁跳版本！）", 9.6
    );
    const hdr = { bold: true, color: C.textLight, fill: { color: C.primary }, align: "center", valign: "middle", fontFace: FONT.SANS, fontSize: 9.8 };
    const cel = { fill: { color: C.bgCard }, fontFace: FONT.SANS, fontSize: 9.4, color: C.textDark, align: "center", valign: "middle" };
    const celW = { fill: { color: C.bgWhite }, fontFace: FONT.SANS, fontSize: 9.4, color: C.textDark, align: "center", valign: "middle" };
    s.addTable([
      [{ text: "组件", options: hdr }, { text: "相对 apiserver 偏斜", options: hdr }],
      [{ text: "kube-apiserver (HA)", options: cel }, { text: "最多差 1 个次版本", options: cel }],
      [{ text: "cm / scheduler", options: celW }, { text: "≤ apiserver（-1 ~ 0）", options: celW }],
      [{ text: "kubelet / kube-proxy", options: cel }, { text: "不可高于 apiserver（-3 ~ 0）", options: cel }],
      [{ text: "kubectl", options: celW }, { text: "±1 个次版本", options: celW }],
    ], {
      fontFace: FONT.SANS, x: 5.4, y: 2.72, w: 3.8, colW: [1.85, 1.95],
      border: { type: "solid", pt: 0.5, color: C.border }, rowH: 0.32,
    });

    warnBar(s, "为何控制面必须先行？因为 kubelet、controller-manager 与 scheduler 均不得高于 apiserver 版本。", 4.76);
    slideFooter(s, "第 14 章 · 集群维护与运维");
  }
};
