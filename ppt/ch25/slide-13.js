// slide-13.js — 时间管理 · 上下文切换 · 保存验证
const { C, FONT, sectionTitle, card, codeBlock, calloutBar, slideFooter } = require("./common");
module.exports = {
  slideConfig: { type: "cards", index: 13, title: "时间管理与上下文切换" },
  createSlide(pres) {
    const s = pres.addSlide();
    sectionTitle(s, "时间管理 · 上下文切换 · 非嵌套 SSH 纪律", C.bgLight);

    const mkCard = (x, strip, title, items) => {
      card(s, x, 1.18, 4.3, 2.08, strip);
      s.addText(title, {
        x: x + 0.2, y: 1.28, w: 3.9, h: 0.32,
        fontSize: 12.4, fontFace: FONT.SANS, bold: true, color: strip, margin: 0
      });
      items.forEach((it, i) => {
        const y = 1.66 + i * 0.5;
        s.addText("①②③"[i], {
          x: x + 0.2, y, w: 0.28, h: 0.42,
          fontSize: 11, fontFace: FONT.SANS, bold: true, color: strip, valign: "middle", margin: 0
        });
        s.addText(it, {
          x: x + 0.5, y, w: 3.6, h: 0.46,
          fontSize: 10.6, fontFace: FONT.SANS, color: C.textBody, valign: "middle", margin: 0, lineSpacingMultiple: 1.2
        });
      });
    };

    mkCard(0.58, C.primary, "时间管理（120 分钟黄金配比）", [
      "前 90 分钟：扫荡高权重与熟题（每题均值 ≤ 6–7 分钟）",
      "卡壳纪律：满 5 分钟没思路立刻旗标跳过，保住后续大分题",
      "最后 15 分钟：回归复查，逐题核对对象在正确 ns 与集群",
    ]);
    mkCard(5.12, C.accent, "做完即验（防静默失分）", [
      "创建类：kubectl get <obj> -n <ns> 确认状态 Running / Ready",
      "Gateway 类：describe 确认 Accepted=True 与 ResolvedRefs=True",
      "导出文件类：cat 复查输出文件路径、格式与是否多出表头",
    ]);

    s.addText("每题第一动作：切 context + 验证（SSH 操作节点结束务必 exit 回 base！）", {
      x: 0.58, y: 3.42, w: 8.84, h: 0.28,
      fontSize: 12, fontFace: FONT.SANS, bold: true, color: C.primaryDark, margin: 0
    });
    codeBlock(s, 0.58, 3.74, 8.84, 0.88,
      "kubectl config use-context <题目指定集群>    # ① 答错集群 = 零分！\n" +
      "kubectl get nodes                            # ② 确认切对且集群健康\n" +
      "ssh <node>  # → 修复操作 → exit 回 base 机   # ③ 严禁多层嵌套 SSH",
      10.1);
    calloutBar(s, "铁律：切换 context 与退出节点 SSH 要形成肌肉记忆——这比多背 10 个参数更能稳住及格线。", 4.76);
    slideFooter(s, "第 25 章 CKA & CKAD 双证考试指南");
  }
};
